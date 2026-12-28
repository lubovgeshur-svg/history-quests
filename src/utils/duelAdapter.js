// Адаптер раундів для 60 FPS екшн-гри «ДУЕЛЬ БАСТІОНІВ: Артилерія та Канат»
import { fetchExpeditionPacks } from './expeditionAdapter';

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

function clampLabel(raw, maxLen = 58) {
  const clean = String(raw || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  const slice = clean.slice(0, maxLen - 1);
  const sp = slice.lastIndexOf(' ');
  return `${(sp > maxLen * 0.5 ? slice.slice(0, sp) : slice).trim()}…`;
}

function buildTriplet(correctRaw, distractorsRaw) {
  const correct = clampLabel(correctRaw);
  const seen = new Set([correct.toLowerCase()]);
  const pickedDistractors = [];
  for (let i = 0; i < distractorsRaw.length; i += 1) {
    const clean = clampLabel(distractorsRaw[i]);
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
 */
export function buildDuelRounds(pack) {
  if (!pack || typeof pack !== 'object') return [];
  const metaType = pack.meta?.type || 'lesson';
  const rounds = [];

  // 1. quick_quiz -> 3 кнопки (1 правильна + 2 найближчі дистрактори)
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
      rounds.push({
        id: `qq-${q.id || idx}`,
        prompt: clampLabel(q.question, 130),
        options: built.options,
        correctIdx: built.correctIdx,
        fullAnswer: String(q.options[cIdx] || '').trim(),
        anchor: q.explanation || '',
      });
    });
  }

  // 2. marker_detector -> 3 кнопки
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
      const excerpt = it.excerpt ? `${clampLabel(it.excerpt, 74)} — ` : '';
      rounds.push({
        id: `md-${it.id || idx}`,
        prompt: `${excerpt}${clampLabel(it.question, 62)}`,
        options: built.options,
        correctIdx: built.correctIdx,
        fullAnswer: String(it.options[cIdx] || '').trim(),
        anchor: it.nmtTip || '',
      });
    });
  }

  // 3. visual_sniper -> 3 кнопки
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
      rounds.push({
        id: `vs-${it.id || idx}`,
        prompt: clampLabel(`${it.category ? `${it.category}: ` : ''}${it.question || ''}`, 125),
        options: built.options,
        correctIdx: built.correctIdx,
        fullAnswer: String(it.options[cIdx] || '').trim(),
        anchor: it.visualAnchor || it.imageCaption || '',
      });
    });
  }

  // 4. factcheck -> 2 кнопки ФАКТ / ФЕЙК
  if (Array.isArray(pack.factcheck)) {
    pack.factcheck.forEach((fc, idx) => {
      if (!fc || !fc.statement) return;
      const isFake = Boolean(fc.isFake);
      rounds.push({
        id: `fc-${fc.id || idx}`,
        prompt: clampLabel(fc.statement, 125),
        options: ['ФАКТ', 'ФЕЙК'],
        correctIdx: isFake ? 1 : 0,
        fullAnswer: isFake ? 'ФЕЙК' : 'ФАКТ',
        anchor: [fc.correction, fc.insight].filter(Boolean).join(' '),
      });
    });
  }

  // 5. warmup.three_clues -> 3 кнопки
  if (Array.isArray(pack.warmup?.three_clues)) {
    const answersPool = pack.warmup.three_clues.map((c) => c.answer).filter(Boolean);
    const frontsPool = (pack.flashcards || []).map((c) => c.front).filter(Boolean);
    pack.warmup.three_clues.forEach((tc, idx) => {
      if (!tc || !tc.answer) return;
      const distractors = Array.isArray(tc.options) && tc.options.length >= 2
        ? tc.options.filter((_, i) => i !== Number(tc.correct))
        : shuffle([...answersPool, ...frontsPool]);
      const built = buildTriplet(tc.answer, distractors);
      if (!built) return;
      const clueText = Array.isArray(tc.clues) ? tc.clues.slice(0, 2).join(' · ') : '';
      rounds.push({
        id: `tc-${tc.id || idx}`,
        prompt: clampLabel(clueText || 'Вгадай за підказками', 125),
        options: built.options,
        correctIdx: built.correctIdx,
        fullAnswer: String(tc.answer).trim(),
        anchor: tc.explanation || '',
      });
    });
  }

  // 6. Фолбек на flashcards / logic_pairs
  if (rounds.length < 3 && Array.isArray(pack.flashcards) && pack.flashcards.length >= 3) {
    const allFronts = pack.flashcards.map((c) => c.front).filter(Boolean);
    pack.flashcards.forEach((fc, idx) => {
      if (!fc || !fc.front || !fc.back) return;
      const built = buildTriplet(fc.front, shuffle(allFronts));
      if (!built) return;
      rounds.push({
        id: `fl-${fc.id || idx}`,
        prompt: clampLabel(fc.back, 120),
        options: built.options,
        correctIdx: built.correctIdx,
        fullAnswer: String(fc.front).trim(),
        anchor: fc.mnemonic || '',
      });
    });
  }

  if (rounds.length < 2 && metaType === 'logic_pairs' && Array.isArray(pack.rounds)) {
    const allRights = pack.rounds.flatMap((r) => (r.pairs || []).map((p) => p.right));
    pack.rounds.forEach((r, rIdx) => {
      (r.pairs || []).forEach((p, pIdx) => {
        const built = buildTriplet(p.right, shuffle(allRights));
        if (!built) return;
        rounds.push({
          id: `lp-${rIdx}-${p.id || pIdx}`,
          prompt: clampLabel(`Відповідник для: «${p.left}»`, 120),
          options: built.options,
          correctIdx: built.correctIdx,
          fullAnswer: String(p.right).trim(),
          anchor: `${p.left} — ${p.right}`,
        });
      });
    });
  }

  return shuffle(rounds);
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
