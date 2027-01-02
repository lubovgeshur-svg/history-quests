// Універсальний адаптер запитань для командної гри «Хроно-Експедиція: Штурм Вершини»
import { supabase } from '../lib/supabase';
import { BUILTIN_MARKER_PACKS } from '../data/markerDetectorPacks';
import { BUILTIN_LESSON_PACKS } from '../data/builtinLessons';
import { pickFlashcardDistractors, pickThreeCluesDistractors } from './distractorPicker';

export const EXPEDITION_ROUTES = [
  {
    id: 'safe',
    title: 'Безпечна стежка',
    subtitle: 'Перевірені факти та базові орієнтири теми',
    winMeters: 100,
    loseMeters: 0,
    accent: 'emerald',
    badgeLabel: '+100 м',
    riskLabel: 'Без штрафу',
  },
  {
    id: 'rock',
    title: 'Скельний підйом',
    subtitle: 'Питання на аналіз, порівняння та візуальні деталі',
    winMeters: 250,
    loseMeters: 0,
    accent: 'amber',
    badgeLabel: '+250 м',
    riskLabel: 'Без штрафу',
  },
  {
    id: 'avalanche',
    title: 'Лавинний штурм',
    subtitle: 'Висока ціна помилки — найскладніші виклики НМТ',
    winMeters: 400,
    loseMeters: -100,
    accent: 'rose',
    badgeLabel: '+400 м / -100 м',
    riskLabel: 'Ризик лавини',
  },
];

export const TEAM_PRESETS = [
  'Вектор',
  'Хроно-Гвардія',
  'Альфа-Схід',
  'Карпатський Штурм',
  'Експедиція 5',
  'Олімп',
];

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function uniqueStrings(list) {
  const seen = new Set();
  const out = [];
  list.forEach((raw) => {
    const clean = String(raw || '').trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push(clean);
  });
  return out;
}

function buildFourOptions(correctAnswer, candidateDistractors) {
  const correctClean = String(correctAnswer || '').trim();
  const distractors = uniqueStrings(candidateDistractors).filter(
    (d) => d.toLowerCase() !== correctClean.toLowerCase()
  );
  if (distractors.length < 3) return null;
  const picked = shuffleArray(distractors).slice(0, 3);
  const combined = shuffleArray([correctClean, ...picked]);
  return {
    options: combined,
    correct: combined.findIndex((x) => x === correctClean),
  };
}

function detectPackKindLabel(pack) {
  const type = pack?.meta?.type;
  if (type === 'marker_detector') return 'НМТ-Детектор';
  if (type === 'visual_sniper') return 'НМТ-Снайпер';
  if (type === 'logic_pairs') return 'Логічні пари';
  return 'Урок';
}

/**
 * Перетворює будь-який JSON-пакет Clio.UA (урок або НМТ-розминку)
 * у 3 збалансовані пули запитань для маршрутів safe / rock / avalanche.
 */
export function buildExpeditionPools(pack) {
  const pools = { safe: [], rock: [], avalanche: [] };
  if (!pack || typeof pack !== 'object') return pools;

  const metaType = pack.meta?.type || 'lesson';
  const allCollected = [];

  const pushQuestion = (q, preferredRoute) => {
    if (!q || !Array.isArray(q.options) || q.options.length < 2) return;
    if (typeof q.correct !== 'number' || q.correct < 0 || q.correct >= q.options.length) return;
    allCollected.push({ ...q, preferredRoute });
  };

  // 1. Формат marker_detector
  if (metaType === 'marker_detector' && Array.isArray(pack.items)) {
    pack.items.forEach((it, idx) => {
      if (!it || !Array.isArray(it.options) || it.options.length < 2) return;
      pushQuestion(
        {
          id: `md-${it.id || idx}`,
          sourceType: 'marker_detector',
          category: it.sourceLabel || 'Історичне джерело',
          contextText: it.excerpt ? `«${it.excerpt}»` : '',
          question: it.question || 'Проаналізуйте наведене джерело та оберіть правильну відповідь.',
          options: it.options.slice(0, 4),
          correct: Number(it.correct) || 0,
          anchor: it.nmtTip || '',
          image: it.image || it.image_url || null,
          imageCaption: it.imageCaption || null,
        },
        idx % 3 === 0 ? 'avalanche' : 'rock'
      );
    });
  }

  // 2. Формат visual_sniper
  if (metaType === 'visual_sniper' && Array.isArray(pack.items)) {
    pack.items.forEach((it, idx) => {
      if (!it || !Array.isArray(it.options) || it.options.length < 2) return;
      pushQuestion(
        {
          id: `vs-${it.id || idx}`,
          sourceType: 'visual_sniper',
          category: it.category || 'Візуальне завдання',
          contextText: '',
          question: it.question || 'Хто або що зображено на ілюстрації?',
          options: it.options.slice(0, 4),
          correct: Number(it.correct) || 0,
          anchor: it.visualAnchor || it.imageCaption || '',
          image: it.image || it.image_url || null,
          imageCaption: it.imageCaption || null,
        },
        idx % 2 === 0 ? 'rock' : 'safe'
      );
    });
  }

  // 3. Формат logic_pairs -> 4-варіантні питання на відповідність
  if (metaType === 'logic_pairs' && Array.isArray(pack.rounds)) {
    const allRights = pack.rounds.flatMap((r) => (r.pairs || []).map((p) => p.right));
    pack.rounds.forEach((round, rIdx) => {
      (round.pairs || []).forEach((pair, pIdx) => {
        const built = buildFourOptions(pair.right, allRights);
        if (!built) return;
        pushQuestion(
          {
            id: `lp-${rIdx}-${pair.id || pIdx}`,
            sourceType: 'logic_pairs',
            category: round.title || 'Відповідність',
            contextText: '',
            question: `Доберіть правильний відповідник: «${pair.left}»`,
            options: built.options,
            correct: built.correct,
            anchor: `${pair.left} — ${pair.right}`,
            image: null,
            imageCaption: null,
          },
          rIdx % 2 === 0 ? 'rock' : 'avalanche'
        );
      });
    });
  }

  // 4. Звичайний JSON-урок: quick_quiz
  if (Array.isArray(pack.quick_quiz)) {
    pack.quick_quiz.forEach((q, idx) => {
      if (!q || !Array.isArray(q.options) || q.options.length < 2) return;
      const gr = String(q.gr || '').toUpperCase();
      const route = gr === 'ГР3' ? 'avalanche' : gr === 'ГР2' ? 'rock' : idx % 3 === 2 ? 'avalanche' : 'rock';
      pushQuestion(
        {
          id: `qq-${q.id || idx}`,
          sourceType: 'quick_quiz',
          category: q.gr ? `Тест · ${q.gr}` : 'Швидкий тест',
          contextText: '',
          question: q.question || '',
          options: q.options.slice(0, 4),
          correct: Number(q.correct) || 0,
          anchor: q.explanation || '',
          image: q.image || q.image_url || null,
          imageCaption: q.imageCaption || null,
        },
        route
      );
    });
  }

  // 5. factcheck -> 2 варіанти («Історичний факт» / «Міф або фейк»)
  if (Array.isArray(pack.factcheck)) {
    pack.factcheck.forEach((fc, idx) => {
      if (!fc || !fc.statement) return;
      const anchorParts = [fc.correction, fc.insight].filter(Boolean);
      pushQuestion(
        {
          id: `fc-${fc.id || idx}`,
          sourceType: 'factcheck',
          category: 'Факт або фейк',
          contextText: '',
          question: fc.statement,
          options: ['Історичний факт', 'Міф або фейк'],
          correct: fc.isFake ? 1 : 0,
          anchor: anchorParts.join(' '),
          image: fc.image || fc.image_url || null,
          imageCaption: fc.imageCaption || null,
        },
        'safe'
      );
    });
  }

  // 6. warmup.three_clues
  if (Array.isArray(pack.warmup?.three_clues)) {
    pack.warmup.three_clues.forEach((tc, idx) => {
      if (!tc || !tc.answer) return;
      let optionsData = null;
      if (Array.isArray(tc.options) && tc.options.length >= 2) {
        optionsData = {
          options: tc.options.slice(0, 4),
          correct: Number(tc.correct) || 0,
        };
      } else {
        const distractors = pickThreeCluesDistractors(
          tc,
          pack.warmup.three_clues,
          pack.flashcards,
          3
        );
        optionsData = buildFourOptions(tc.answer, distractors);
      }
      if (!optionsData) return;
      const cluesText = Array.isArray(tc.clues)
        ? tc.clues.map((c, ci) => `${ci + 1}. ${c}`).join('  ')
        : '';
      pushQuestion(
        {
          id: `tc-${tc.id || idx}`,
          sourceType: 'three_clues',
          category: 'Три підказки',
          contextText: cluesText,
          question: 'Про що або про кого йдеться в підказках?',
          options: optionsData.options,
          correct: optionsData.correct,
          anchor: tc.explanation || `Правильна відповідь: ${tc.answer}`,
          image: tc.image || tc.image_url || null,
          imageCaption: tc.imageCaption || null,
        },
        'avalanche'
      );
    });
  }

  // 7. flashcards (якщо є щонайменше 4 картки)
  if (Array.isArray(pack.flashcards) && pack.flashcards.length >= 4) {
    pack.flashcards.forEach((fc, idx) => {
      if (!fc || !fc.front || !fc.back) return;
      const distractors = pickFlashcardDistractors(fc, pack.flashcards, 3, {
        field: 'back',
        useCustomDistractors: false,
      });
      const built = buildFourOptions(fc.back, distractors);
      if (!built) return;
      pushQuestion(
        {
          id: `fl-${fc.id || idx}`,
          sourceType: 'flashcards',
          category: fc.category || 'Терміни та факти',
          contextText: '',
          question: `Що означає: «${fc.front}»?`,
          options: built.options,
          correct: built.correct,
          anchor: fc.mnemonic || `${fc.front}: ${fc.back}`,
          image: fc.image || fc.image_url || null,
          imageCaption: fc.imageCaption || null,
        },
        idx % 2 === 0 ? 'safe' : 'rock'
      );
    });
  }

  // Розподіляємо за preferredRoute, а потім м'яко балансуємо порожні пули
  const shuffledAll = shuffleArray(allCollected);
  shuffledAll.forEach((q) => {
    const r = q.preferredRoute;
    if (r === 'safe' || r === 'rock' || r === 'avalanche') {
      pools[r].push(q);
    } else {
      pools.rock.push(q);
    }
  });

  // Гарантуємо, що при >= 3 питаннях жоден маршрут не буде порожнім на старті
  const routeKeys = ['safe', 'rock', 'avalanche'];
  routeKeys.forEach((rk) => {
    if (pools[rk].length === 0) {
      const donorKey = routeKeys
        .filter((k) => k !== rk && pools[k].length > 1)
        .sort((a, b) => pools[b].length - pools[a].length)[0];
      if (donorKey) {
        pools[rk].push(pools[donorKey].pop());
      }
    }
  });

  return pools;
}

/** Підраховує загальну кількість доступних питань у пулах */
export function countPoolQuestions(pools) {
  if (!pools) return 0;
  return (pools.safe?.length || 0) + (pools.rock?.length || 0) + (pools.avalanche?.length || 0);
}

/**
 * Розумний вибір наступного невикористаного запитання з fallback по інших маршрутах.
 */
export function pickNextQuestion(pools, routeId, usedIds = []) {
  const usedSet = new Set(Array.isArray(usedIds) ? usedIds : []);
  const order =
    routeId === 'avalanche'
      ? ['avalanche', 'rock', 'safe']
      : routeId === 'rock'
        ? ['rock', 'avalanche', 'safe']
        : ['safe', 'rock', 'avalanche'];

  for (let i = 0; i < order.length; i += 1) {
    const key = order[i];
    const list = pools?.[key] || [];
    const found = list.find((q) => !usedSet.has(q.id));
    if (found) {
      return { question: found, pulledFromFallback: key !== routeId };
    }
  }
  return null;
}

/** Завантажує всі доступні уроки й розминки з Supabase + вбудовані набори */
export async function fetchExpeditionPacks() {
  const byId = new Map();

  // 1. Спочатку вбудовані набори (розминки + вбудовані уроки)
  [...BUILTIN_MARKER_PACKS, ...BUILTIN_LESSON_PACKS].forEach((pack) => {
    const id = String(pack?.meta?.id || '').trim();
    if (!id) return;
    const pools = buildExpeditionPools(pack);
    const total = countPoolQuestions(pools);
    if (total > 0) {
      byId.set(id, {
        topicId: id,
        title: pack.meta.title || id,
        grade: Number(pack.meta.grade) || 11,
        subject: pack.meta.subject || 'Історія України',
        kindLabel: detectPackKindLabel(pack),
        questionCount: total,
        pack,
      });
    }
  });

  // 2. Усі пакети з clio_lesson_packs
  try {
    const { data, error } = await supabase
      .from('clio_lesson_packs')
      .select('topic_id, title, grade, subject, pack_json');

    if (!error && Array.isArray(data)) {
      data.forEach((row) => {
        const pack = row?.pack_json;
        if (!pack || typeof pack !== 'object') return;
        const normalizedPack = {
          ...pack,
          meta: {
            ...(pack.meta || {}),
            id: pack.meta?.id || row.topic_id,
            title: pack.meta?.title || row.title,
            grade: pack.meta?.grade ?? row.grade,
            subject: pack.meta?.subject || row.subject,
          },
        };
        const id = String(normalizedPack.meta.id || '').trim();
        if (!id) return;
        const pools = buildExpeditionPools(normalizedPack);
        const total = countPoolQuestions(pools);
        if (total > 0) {
          byId.set(id, {
            topicId: id,
            title: normalizedPack.meta.title || id,
            grade: Number(normalizedPack.meta.grade) || 0,
            subject: normalizedPack.meta.subject || 'Історія України',
            kindLabel: detectPackKindLabel(normalizedPack),
            questionCount: total,
            pack: normalizedPack,
          });
        }
      });
    }
  } catch {
    // Повертаємо принаймні вбудовані пакети
  }

  return [...byId.values()].sort((a, b) => {
    if (a.grade !== b.grade) return a.grade - b.grade;
    return a.title.localeCompare(b.title, 'uk-UA');
  });
}

/**
 * Формує реальний об'єкт ceremonyData для <OlympicCeremony /> за підсумками «Хроно-Експедиції».
 */
export function buildExpeditionCeremonyData({ packMeta, themeId, teams = [], turnLogs = [] }) {
  const safeTeams = Array.isArray(teams) ? teams : [];
  const safeLogs = Array.isArray(turnLogs) ? turnLogs : [];

  const totalElevation = safeTeams.reduce((sum, t) => sum + Math.max(0, Number(t.elevation) || 0), 0);
  const totalAnswered = safeLogs.length;
  const totalCorrect = safeLogs.filter((l) => l.correct).length;
  const accuracyPercent = totalAnswered > 0 ? Math.round((totalCorrect / totalAnswered) * 100) : 0;

  const sortedByElevation = [...safeTeams].sort((a, b) => {
    if ((b.elevation || 0) !== (a.elevation || 0)) return (b.elevation || 0) - (a.elevation || 0);
    return (b.correct || 0) - (a.correct || 0);
  });

  const podium = sortedByElevation.slice(0, 3).map((t, idx) => {
    const pct = t.answered > 0 ? Math.round((t.correct / t.answered) * 100) : 0;
    return {
      rank: idx + 1,
      name: t.name,
      scoreLabel: `+${Math.max(0, Number(t.elevation) || 0).toLocaleString('uk-UA')} м`,
      highlight:
        t.answered > 0
          ? `Точність: ${pct}% · ${t.correct} із ${t.answered} відповідей`
          : 'Активна участь у штурмі',
    };
  });

  // Реальні переможці номінацій
  const accuracyLeader = [...safeTeams]
    .filter((t) => t.answered > 0)
    .sort((a, b) => b.correct / b.answered - a.correct / a.answered || b.correct - a.correct)[0] || sortedByElevation[0];

  const streakLeader = [...safeTeams].sort((a, b) => (b.bestStreak || 0) - (a.bestStreak || 0))[0] || sortedByElevation[0];

  const hardRouteLeader = [...safeTeams].sort((a, b) => (b.hardPoints || 0) - (a.hardPoints || 0))[0] || sortedByElevation[0];

  const radioLeader = [...safeTeams].sort((a, b) => (b.radioAssists || 0) - (a.radioAssists || 0))[0];

  const avalancheLeader = [...safeTeams].sort((a, b) => (b.avalancheAttempts || 0) - (a.avalancheAttempts || 0))[0] || sortedByElevation[0];

  const nominations = [
    accuracyLeader && {
      id: 'exp-accuracy',
      title: 'Залізна точність',
      winnerName: accuracyLeader.name,
      metric:
        accuracyLeader.answered > 0
          ? `${Math.round((accuracyLeader.correct / accuracyLeader.answered) * 100)}% (${accuracyLeader.correct}/${accuracyLeader.answered})`
          : 'Без помилок на старті',
      icon: 'target',
      accent: 'emerald',
    },
    streakLeader && {
      id: 'exp-streak',
      title: 'Незламна серія',
      winnerName: streakLeader.name,
      metric: `${streakLeader.bestStreak || 0} точних відповідей підряд`,
      icon: 'flame',
      accent: 'amber',
    },
    hardRouteLeader && {
      id: 'exp-breakthrough',
      title: 'Прорив дня',
      winnerName: hardRouteLeader.name,
      metric: `+${hardRouteLeader.hardPoints || 0} м на складних маршрутах`,
      icon: 'trending',
      accent: 'sky',
    },
    {
      id: 'exp-radio',
      title: 'Рятівник експедиції',
      winnerName: radioLeader && radioLeader.radioAssists > 0 ? radioLeader.name : sortedByElevation[0]?.name || 'Експедиція',
      metric:
        radioLeader && radioLeader.radioAssists > 0
          ? `Успішних радіопідтримок: ${radioLeader.radioAssists}`
          : 'Командна взаємодія на маршруті',
      icon: 'handshake',
      accent: 'emerald',
    },
    avalancheLeader && {
      id: 'exp-bold',
      title: 'Сміливість штурму',
      winnerName: avalancheLeader.name,
      metric:
        (avalancheLeader.avalancheAttempts || 0) > 0
          ? `Спроб «Лавинного штурму»: ${avalancheLeader.avalancheAttempts}`
          : 'Готовність до ризикованих кроків',
      icon: 'shield',
      accent: 'violet',
    },
  ].filter(Boolean);

  // Реальні питання для «Скарбнички знань»
  const correctLog =
    safeLogs.find((l) => l.correct && l.routeId === 'avalanche') ||
    safeLogs.find((l) => l.correct && l.routeId === 'rock') ||
    safeLogs.find((l) => l.correct) ||
    null;

  const wrongLog =
    safeLogs.find((l) => !l.correct && l.routeId === 'avalanche') ||
    safeLogs.find((l) => !l.correct) ||
    null;

  const fallbackHardest =
    safeLogs.find((l) => l.routeId === 'avalanche') ||
    safeLogs[safeLogs.length - 1] ||
    null;

  const bossLog = wrongLog || fallbackHardest;

  const gradeText = packMeta?.grade ? `${packMeta.grade} клас` : 'Командна гра';
  const subjectText = packMeta?.subject || 'Історія України';

  return {
    title: packMeta?.title || 'Хроно-Експедиція: Штурм Вершини',
    subtitle: `${gradeText} · ${subjectText}`,
    themeId: themeId || 'summit',
    variant: 'projector',
    classStats: {
      totalElevation,
      accuracyPercent,
      participantsLabel: `${safeTeams.length} команд · ${totalAnswered} зіграних ходів`,
    },
    podium,
    nominations,
    pedagogySummary: {
      strongest: {
        label: correctLog?.question || 'Впевнене проходження маршруту командами',
        stat: correctLog
          ? `Команда «${correctLog.teamName}» взяла +${correctLog.delta} м`
          : `${totalCorrect} із ${totalAnswered} правильних відповідей`,
      },
      hardestBoss: bossLog
        ? {
            question: bossLog.question,
            answer: bossLog.correctAnswer || '—',
            memoryAnchor:
              bossLog.anchor ||
              (wrongLog
                ? 'Запам’ятайте цей момент — він часто трапляється в підсумкових завданнях.'
                : 'Клас пройшов навіть найскладніший маршрут без жодної помилки!'),
          }
        : {
            question: 'Жодного нерозібраного питання не залишилося',
            answer: 'Усі запитання гри опрацьовано успішно.',
            memoryAnchor: 'Натисніть «Далі», щоб перейти до Олімпійського кадру класу.',
          },
    },
  };
}
