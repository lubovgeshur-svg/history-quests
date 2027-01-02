// Адаптер раундів для 60 FPS екшн-гри «ДУЕЛЬ БАСТІОНІВ: Артилерія та Канат»
import { fetchExpeditionPacks } from './expeditionAdapter';
import { pickFlashcardDistractors, pickThreeCluesDistractors } from './distractorPicker';

export const DUEL_WORLDS = [
  {
    id: 'cossack',
    label: 'Козацька Січ',
    shortLabel: 'Січ',
    bgTop: '#131D3B',
    bgBottom: '#060B18',
    groundColor: '#0A1224',
    groundLine: 'rgba(251, 146, 60, 0.35)',
    leftColor: '#38BDF8',
    rightColor: '#FB923C',
    leftBody: '#16294A',
    rightBody: '#3A1E14',
    ropeColor: '#F59E0B',
    swatch: 'from-indigo-500 to-orange-400',
    filmEdges: false,
  },
  {
    id: 'archive20',
    label: 'Архів XX ст.',
    shortLabel: 'Архів XX',
    bgTop: '#1B1917',
    bgBottom: '#0B0C0E',
    groundColor: '#121214',
    groundLine: 'rgba(245, 158, 11, 0.35)',
    leftColor: '#10B981',
    rightColor: '#F59E0B',
    leftBody: '#142620',
    rightBody: '#2B2112',
    ropeColor: '#FCD34D',
    swatch: 'from-stone-500 to-amber-400',
    filmEdges: true,
  },
  {
    id: 'antiquity',
    label: 'Античний Поліс',
    shortLabel: 'Поліс',
    bgTop: '#261D14',
    bgBottom: '#0D0906',
    groundColor: '#16110B',
    groundLine: 'rgba(251, 191, 36, 0.38)',
    leftColor: '#2DD4BF',
    rightColor: '#FBBF24',
    leftBody: '#182A29',
    rightBody: '#332614',
    ropeColor: '#F59E0B',
    swatch: 'from-amber-700 to-amber-300',
    filmEdges: false,
  },
];

function shuffle(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function cleanText(raw) {
  return String(raw || '').replace(/\s+/g, ' ').trim();
}

function buildTriplet(correctRaw, distractorsRaw) {
  const correct = cleanText(correctRaw);
  const seen = new Set([correct.toLowerCase()]);
  const pickedDistractors = [];
  for (let i = 0; i < distractorsRaw.length; i += 1) {
    const clean = cleanText(distractorsRaw[i]);
    if (!clean || seen.has(clean.toLowerCase())) continue;
    seen.add(clean.toLowerCase());
    pickedDistractors.push(clean);
    if (pickedDistractors.length === 2) break;
  }
  if (!correct || pickedDistractors.length < 1) return null;
  const combined = shuffle([correct, ...pickedDistractors]);
  return {
    options: combined,
    correctIdx: combined.findIndex((o) => o === correct),
  };
}

/**
 * Перетворює будь-який JSON-пакет Clio.UA у раунди дуелі:
 * { id, prompt, options[2..3], correctIdx, fullAnswer, anchor }
 * ЖОДНОГО обрізання тексту трикрапкою. Короткі аркадні питання йдуть першими.
 */
export function buildDuelRounds(pack) {
  if (!pack || typeof pack !== 'object') return [];
  const metaType = pack.meta?.type || 'lesson';
  const shortRounds = [];
  const longRounds = [];
  const seenPrompts = new Set();

  const pushRound = (round, isShort) => {
    const promptKey = cleanText(round?.prompt).toLowerCase();
    if (!promptKey || !Array.isArray(round?.options) || round.options.length < 2) return;
    if (seenPrompts.has(promptKey)) return;
    seenPrompts.add(promptKey);
    if (isShort) shortRounds.push(round);
    else longRounds.push(round);
  };

  // 1. flashcards (пріоритет коротким термінам; однорідні дистрактори за category)
  if (Array.isArray(pack.flashcards) && pack.flashcards.length > 0) {
    pack.flashcards.forEach((fc, idx) => {
      if (!fc || !cleanText(fc.front) || !cleanText(fc.back)) return;
      const distractors = pickFlashcardDistractors(fc, pack.flashcards, 2);
      if (distractors.length < 2) return;
      const built = buildTriplet(fc.front, distractors);
      if (!built) return;
      const isShort = built.options.every((o) => o.length <= 52);
      pushRound(
        {
          id: `fl-${fc.id || idx}`,
          prompt: cleanText(fc.back),
          options: built.options,
          correctIdx: built.correctIdx,
          fullAnswer: cleanText(fc.front),
          anchor: cleanText(fc.mnemonic || ''),
        },
        isShort
      );
    });
  }

  // 2. warmup.three_clues -> 3 кнопки (пріоритет)
  if (Array.isArray(pack.warmup?.three_clues)) {
    pack.warmup.three_clues.forEach((tc, idx) => {
      if (!tc || !cleanText(tc.answer)) return;
      const distractors = Array.isArray(tc.options) && tc.options.length >= 2
        ? tc.options.filter((_, i) => i !== Number(tc.correct))
        : pickThreeCluesDistractors(tc, pack.warmup.three_clues, pack.flashcards, 2);
      const built = buildTriplet(tc.answer, distractors);
      if (!built) return;
      const clueText = Array.isArray(tc.clues) ? tc.clues.slice(0, 2).map(cleanText).filter(Boolean).join(' · ') : '';
      pushRound(
        {
          id: `tc-${tc.id || idx}`,
          prompt: clueText || 'Вгадай за підказками',
          options: built.options,
          correctIdx: built.correctIdx,
          fullAnswer: cleanText(tc.answer),
          anchor: cleanText(tc.explanation || ''),
        },
        true
      );
    });
  }

  // 3. factcheck -> 2 кнопки ФАКТ / ФЕЙК (пріоритет)
  if (Array.isArray(pack.factcheck)) {
    pack.factcheck.forEach((fc, idx) => {
      if (!fc || !cleanText(fc.statement)) return;
      const isFake = Boolean(fc.isFake);
      pushRound(
        {
          id: `fc-${fc.id || idx}`,
          prompt: cleanText(fc.statement),
          options: ['ФАКТ', 'ФЕЙК'],
          correctIdx: isFake ? 1 : 0,
          fullAnswer: isFake ? 'ФЕЙК' : 'ФАКТ',
          anchor: cleanText([fc.correction, fc.insight].filter(Boolean).join(' ')),
        },
        true
      );
    });
  }

  // 4. quick_quiz -> 3 кнопки (повний текст без «…»; короткі мають пріоритет)
  if (Array.isArray(pack.quick_quiz)) {
    pack.quick_quiz.forEach((q, idx) => {
      if (!q || !Array.isArray(q.options) || q.options.length < 2) return;
      const cIdx = Number(q.correct);
      if (!Number.isFinite(cIdx) || cIdx < 0 || cIdx >= q.options.length) return;
      const built = buildTriplet(
        q.options[cIdx],
        shuffle(q.options.filter((_, i) => i !== cIdx))
      );
      if (!built) return;
      const isShort = built.options.every((o) => o.length <= 65);
      pushRound(
        {
          id: `qq-${q.id || idx}`,
          prompt: cleanText(q.question),
          options: built.options,
          correctIdx: built.correctIdx,
          fullAnswer: cleanText(q.options[cIdx]),
          anchor: cleanText(q.explanation || ''),
        },
        isShort
      );
    });
  }

  // 5. marker_detector -> 3 кнопки (повний уривок і питання)
  if (metaType === 'marker_detector' && Array.isArray(pack.items)) {
    pack.items.forEach((it, idx) => {
      if (!it || !Array.isArray(it.options) || it.options.length < 2) return;
      const cIdx = Number(it.correct);
      if (!Number.isFinite(cIdx) || cIdx < 0 || cIdx >= it.options.length) return;
      const built = buildTriplet(
        it.options[cIdx],
        shuffle(it.options.filter((_, i) => i !== cIdx))
      );
      if (!built) return;
      const excerpt = cleanText(it.excerpt);
      const qText = cleanText(it.question);
      const prompt = excerpt && qText ? `${excerpt} — ${qText}` : qText || excerpt;
      const isShort = built.options.every((o) => o.length <= 65);
      pushRound(
        {
          id: `md-${it.id || idx}`,
          prompt,
          options: built.options,
          correctIdx: built.correctIdx,
          fullAnswer: cleanText(it.options[cIdx]),
          anchor: cleanText(it.nmtTip || ''),
        },
        isShort
      );
    });
  }

  // 6. visual_sniper -> 3 кнопки
  if (metaType === 'visual_sniper' && Array.isArray(pack.items)) {
    pack.items.forEach((it, idx) => {
      if (!it || !Array.isArray(it.options) || it.options.length < 2) return;
      const cIdx = Number(it.correct);
      if (!Number.isFinite(cIdx) || cIdx < 0 || cIdx >= it.options.length) return;
      const built = buildTriplet(
        it.options[cIdx],
        shuffle(it.options.filter((_, i) => i !== cIdx))
      );
      if (!built) return;
      const prompt = cleanText(`${it.category ? `${it.category}: ` : ''}${it.question || ''}`);
      const isShort = built.options.every((o) => o.length <= 65);
      pushRound(
        {
          id: `vs-${it.id || idx}`,
          prompt,
          options: built.options,
          correctIdx: built.correctIdx,
          fullAnswer: cleanText(it.options[cIdx]),
          anchor: cleanText(it.visualAnchor || it.imageCaption || ''),
        },
        isShort
      );
    });
  }

  // 7. Фолбек на logic_pairs
  if (shortRounds.length + longRounds.length < 2 && metaType === 'logic_pairs' && Array.isArray(pack.rounds)) {
    const allRights = pack.rounds.flatMap((r) => (r.pairs || []).map((p) => p.right));
    pack.rounds.forEach((r, rIdx) => {
      (r.pairs || []).forEach((p, pIdx) => {
        const built = buildTriplet(p.right, shuffle(allRights));
        if (!built) return;
        pushRound(
          {
            id: `lp-${rIdx}-${p.id || pIdx}`,
            prompt: cleanText(`Відповідник для: «${p.left}»`),
            options: built.options,
            correctIdx: built.correctIdx,
            fullAnswer: cleanText(p.right),
            anchor: cleanText(`${p.left} — ${p.right}`),
          },
          true
        );
      });
    });
  }

  return [...shuffle(shortRounds), ...shuffle(longRounds)];
}

/** Завантажує доступні пакети дуелі (опційно відфільтровані за класом) */
export async function fetchDuelPacksForGrade(grade = null) {
  const all = await fetchExpeditionPacks();
  const target =
    grade !== null && grade !== undefined && Number.isFinite(Number(grade))
      ? Number(grade)
      : null;

  return all
    .map((entry) => ({
      ...entry,
      duelRoundCount: buildDuelRounds(entry.pack).length,
    }))
    .filter((entry) => entry.duelRoundCount >= 2 && (target === null || Number(entry.grade) === target));
}

/** Формує реальні підсумки дуелі для <OlympicCeremony /> */
export function buildDuelCeremonyData({
  mode = 'projector',
  packMeta,
  worldId = 'cossack',
  leftName = 'СІЧ · ЗАХІД',
  rightName = 'ОЛІМП · СХІД',
  winner = 'left', // 'left' | 'right'
  leftStats = { hits: 0, shots: 0, maxStreak: 0, hp: 100 },
  rightStats = { hits: 0, shots: 0, maxStreak: 0, hp: 100 },
  misfireRound = null,
  strongestRound = null,
  grade12 = null,
  elevationEarned = 0,
}) {
  const winnerName = winner === 'left' ? leftName : rightName;
  const runnerUpName = winner === 'left' ? rightName : leftName;
  const winnerStats = winner === 'left' ? leftStats : rightStats;
  const runnerUpStats = winner === 'left' ? rightStats : leftStats;

  const totalShots = (leftStats.shots || 0) + (rightStats.shots || 0);
  const totalHits = (leftStats.hits || 0) + (rightStats.hits || 0);
  const classAcc = totalShots > 0 ? Math.round((totalHits / totalShots) * 100) : 0;
  const leftAcc = leftStats.shots > 0 ? Math.round((leftStats.hits / leftStats.shots) * 100) : 0;

  const themeMap = { cossack: 'cossack', archive20: 'archive20', antiquity: 'antiquity' };
  const themeId = themeMap[worldId] || 'cossack';
  const gradeLabel = packMeta?.grade ? `${packMeta.grade} клас` : 'Дуель Бастіонів';
  const subjectLabel = packMeta?.subject || 'Історія України';

  if (mode === 'solo') {
    const won = winner === 'left';
    const medalTitle = won
      ? leftStats.maxStreak >= 3
        ? 'Майстер Супер-Залпу'
        : 'Захисник Бастіону'
      : 'Стійкий дуелянт';
    return {
      title: packMeta?.title || 'Дуель Бастіонів',
      subtitle: `${gradeLabel} · ${subjectLabel}`,
      variant: 'personal',
      themeId,
      classStats: {
        totalElevation: elevationEarned,
        accuracyPercent: leftAcc,
        participantsLabel: won ? 'Перемога над Олімп-Ботом' : 'Тренувальна дуель',
      },
      podium: [
        {
          rank: 1,
          name: won ? leftName : rightName,
          scoreLabel: `${winnerStats.hp} HP`,
          highlight: `Влучань: ${winnerStats.hits} із ${winnerStats.shots}`,
        },
        {
          rank: 2,
          name: won ? rightName : leftName,
          scoreLabel: `${runnerUpStats.hp} HP`,
          highlight: `Влучань: ${runnerUpStats.hits} із ${runnerUpStats.shots}`,
        },
      ],
      nominations: [
        {
          id: 'duel-solo-medal',
          title: medalTitle,
          winnerName: leftName,
          metric: `Точність: ${leftAcc}% (${leftStats.hits}/${leftStats.shots})`,
          icon: 'target',
          accent: won ? 'emerald' : 'amber',
        },
      ],
      pedagogySummary: {
        strongest: {
          label: strongestRound?.prompt || 'Влучна артилерія',
          stat: `${leftStats.hits} точних залпів`,
        },
        hardestBoss: {
          question: misfireRound?.prompt || 'Питання без жодної осічки!',
          answer: misfireRound?.fullAnswer || '—',
          memoryAnchor: misfireRound?.anchor || 'Усі раунди пройдено впевнено!',
        },
      },
      personalSummary: {
        studentName: leftName,
        grade12,
        elevationEarned,
        medalTitle,
        rank: won ? 1 : 2,
      },
    };
  }

  return {
    title: packMeta?.title || 'Дуель Бастіонів',
    subtitle: `${gradeLabel} · ${subjectLabel} · Артилерія та Канат`,
    variant: 'projector',
    themeId,
    classStats: {
      totalElevation: totalHits * 100,
      accuracyPercent: classAcc,
      participantsLabel: `${leftName} vs ${rightName} · ${totalShots} залпів`,
    },
    podium: [
      {
        rank: 1,
        name: winnerName,
        scoreLabel: `${winnerStats.hp} HP`,
        highlight: `Влучань: ${winnerStats.hits} із ${winnerStats.shots}`,
      },
      {
        rank: 2,
        name: runnerUpName,
        scoreLabel: `${runnerUpStats.hp} HP`,
        highlight: `Влучань: ${runnerUpStats.hits} із ${runnerUpStats.shots}`,
      },
    ],
    nominations: [
      {
        id: 'duel-acc',
        title: 'Залізна точність',
        winnerName: winnerName,
        metric: `${winnerStats.shots > 0 ? Math.round((winnerStats.hits / winnerStats.shots) * 100) : 0}% точних залпів`,
        icon: 'target',
        accent: 'emerald',
      },
      {
        id: 'duel-streak',
        title: 'Незламна серія',
        winnerName: (leftStats.maxStreak || 0) >= (rightStats.maxStreak || 0) ? leftName : rightName,
        metric: `Серія до ${Math.max(leftStats.maxStreak || 0, rightStats.maxStreak || 0)} підряд`,
        icon: 'flame',
        accent: 'amber',
      },
      {
        id: 'duel-total',
        title: 'Прорив дня',
        winnerName: 'Обидві фортеці',
        metric: `Загалом ${totalHits} влучань за дуель`,
        icon: 'trending',
        accent: 'sky',
      },
    ],
    pedagogySummary: {
      strongest: {
        label: strongestRound?.prompt || 'Швидкі точні залпи класу',
        stat: `${totalHits} із ${totalShots} успішних пострілів`,
      },
      hardestBoss: {
        question: misfireRound?.prompt || 'Дуель пройшла без осічок!',
        answer: misfireRound?.fullAnswer || '—',
        memoryAnchor:
          misfireRound?.anchor || 'Неймовірна підготовка — жодної осічки за всю дуель!',
      },
    },
  };
}
