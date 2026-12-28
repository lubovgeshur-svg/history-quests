// Адаптер коротких цілей для 60 FPS аркади «ХРОНО-ПОЛІТ» (ZERO обрізаного тексту «...» на воротах)
import { fetchExpeditionPacks } from './expeditionAdapter';

export const FLIGHT_TEMPOS = {
  comfort: {
    id: 'comfort',
    label: 'Комфортний (для класу)',
    shortLabel: 'Комфортний',
    speed: 145,
    leadInSec: 2.4,
    desc: '2,4 с на читання · 145 px/s',
  },
  udl: {
    id: 'udl',
    label: 'UDL Повільний',
    shortLabel: 'UDL Повільний',
    speed: 105,
    leadInSec: 3.5,
    desc: '3,5 с на читання · 105 px/s',
  },
  turbo: {
    id: 'turbo',
    label: 'Турбо',
    shortLabel: 'Турбо',
    speed: 210,
    leadInSec: 1.4,
    desc: '1,4 с на читання · 210 px/s',
  },
};

export const FLIGHT_WORLD_OPTIONS = [
  {
    id: 'plane',
    name: 'Крила Відлиги',
    vehicleLabel: 'Літак',
    swatch: 'from-sky-500 to-indigo-600',
    accentText: 'text-sky-300',
  },
  {
    id: 'chaika',
    name: 'Козацька Чайка',
    vehicleLabel: 'Чайка з вітрилом',
    swatch: 'from-amber-500 to-sky-700',
    accentText: 'text-amber-300',
  },
  {
    id: 'shuttle',
    name: 'Олімпійський Шатл',
    vehicleLabel: 'Зореліт',
    swatch: 'from-emerald-500 to-teal-700',
    accentText: 'text-emerald-300',
  },
];

const FACT_LABEL = 'ІСТОРИЧНИЙ ФАКТ';
const MYTH_LABEL = 'МІФ / ФЕЙК';

function cleanText(raw) {
  return String(raw || '').replace(/\s+/g, ' ').trim();
}

function shuffle(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function uniqueShortStrings(list, maxLen) {
  const seen = new Set();
  const out = [];
  list.forEach((raw) => {
    const t = cleanText(raw);
    if (!t || t.length > maxLen) return;
    const key = t.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push(t);
  });
  return out;
}

function formatPromptText(raw, maxLen = 175) {
  const clean = cleanText(raw);
  if (clean.length <= maxLen) return clean;
  const cut = clean.slice(0, maxLen);
  const lastDot = cut.lastIndexOf('.');
  if (lastDot >= 60) return cut.slice(0, lastDot + 1).trim();
  const lastSpace = cut.lastIndexOf(' ');
  return (lastSpace >= 60 ? cut.slice(0, lastSpace) : cut).trim();
}

/**
 * Перетворює будь-який JSON-пакет уроку або розминки Clio.UA на раунди польоту.
 * ЖОДНОГО обрізання «...» на воротах: усі довгі варіанти пропускаються.
 */
export function buildFlightRounds(pack, maxRounds = 12) {
  if (!pack || typeof pack !== 'object') return [];
  const metaType = pack.meta?.type || 'lesson';
  const rounds = [];
  const seenPrompts = new Set();

  const pushRound = (round) => {
    const key = `${round.sourceType}:${cleanText(round.prompt).toLowerCase()}`;
    if (!round.prompt || !Array.isArray(round.gates) || round.gates.length < 2) return;
    if (seenPrompts.has(key)) return;
    seenPrompts.add(key);
    rounds.push(round);
  };

  // Пріоритет 1: flashcards (термін/дата <= 34 символи на воротах, визначення вгорі)
  if (Array.isArray(pack.flashcards)) {
    const validCards = pack.flashcards.filter((fc) => {
      if (!fc) return false;
      const front = cleanText(fc.front);
      const back = cleanText(fc.back);
      return front.length > 0 && front.length <= 34 && back.length > 0;
    });
    const allShortFronts = uniqueShortStrings(validCards.map((c) => c.front), 34);

    if (allShortFronts.length >= 3) {
      validCards.forEach((fc, idx) => {
        const correctLabel = cleanText(fc.front);
        const distractors = shuffle(
          allShortFronts.filter((f) => f.toLowerCase() !== correctLabel.toLowerCase())
        ).slice(0, 2);
        if (distractors.length < 2) return;
        const gates = shuffle([
          { label: correctLabel, isCorrect: true },
          ...distractors.map((label) => ({ label, isCorrect: false })),
        ]);
        pushRound({
          id: `fl-${fc.id || idx}`,
          sourceType: 'flashcards',
          prompt: formatPromptText(fc.back, 165),
          gates,
          fullAnswer: correctLabel,
          anchor: cleanText(fc.mnemonic || ''),
        });
      });
    }
  }

  // Пріоритет 2: warmup.three_clues (коротка відповідь <= 38 символів, 1–2 підказки)
  if (Array.isArray(pack.warmup?.three_clues)) {
    const clueAnswersPool = uniqueShortStrings(
      [
        ...pack.warmup.three_clues.map((c) => c?.answer),
        ...(Array.isArray(pack.flashcards) ? pack.flashcards.map((c) => c?.front) : []),
      ],
      38
    );

    pack.warmup.three_clues.forEach((tc, idx) => {
      if (!tc) return;
      const correctLabel = cleanText(tc.answer);
      if (!correctLabel || correctLabel.length > 38) return;

      let distractors = [];
      if (Array.isArray(tc.options) && tc.options.length >= 2) {
        const cIdx = Number(tc.correct);
        const optDistractors = uniqueShortStrings(
          tc.options.filter((_, i) => i !== cIdx),
          38
        ).filter((o) => o.toLowerCase() !== correctLabel.toLowerCase());
        distractors = shuffle(optDistractors).slice(0, 2);
      }
      if (distractors.length < 2) {
        const extra = shuffle(
          clueAnswersPool.filter(
            (x) =>
              x.toLowerCase() !== correctLabel.toLowerCase() &&
              !distractors.some((d) => d.toLowerCase() === x.toLowerCase())
          )
        );
        distractors = [...distractors, ...extra].slice(0, 2);
      }
      if (distractors.length < 1) return;

      const clues = Array.isArray(tc.clues)
        ? tc.clues.map(cleanText).filter(Boolean).slice(0, 2)
        : [];
      const prompt = clues.length > 0 ? clues.join(' · ') : 'Визнач поняття за підказкою';
      const gates = shuffle([
        { label: correctLabel, isCorrect: true },
        ...distractors.map((label) => ({ label, isCorrect: false })),
      ]);

      pushRound({
        id: `tc-${tc.id || idx}`,
        sourceType: 'three_clues',
        prompt: formatPromptText(prompt, 165),
        gates,
        fullAnswer: correctLabel,
        anchor: cleanText(tc.explanation || ''),
      });
    });
  }

  // Пріоритет 3: factcheck (2 великі ворота: ІСТОРИЧНИЙ ФАКТ / МІФ / ФЕЙК)
  if (Array.isArray(pack.factcheck)) {
    pack.factcheck.forEach((fc, idx) => {
      if (!fc || !cleanText(fc.statement)) return;
      const isFake = Boolean(fc.isFake);
      const gates = shuffle([
        { label: FACT_LABEL, isCorrect: !isFake },
        { label: MYTH_LABEL, isCorrect: isFake },
      ]);
      pushRound({
        id: `fc-${fc.id || idx}`,
        sourceType: 'factcheck',
        prompt: formatPromptText(fc.statement, 175),
        gates,
        fullAnswer: isFake ? MYTH_LABEL : FACT_LABEL,
        anchor: cleanText([fc.correction, fc.insight].filter(Boolean).join(' ')),
      });
    });
  }

  // Пріоритет 4: quick_quiz / visual_sniper / marker_detector — ТІЛЬКИ де КОЖЕН варіант <= 38 символів
  const addShortQuizItems = (items, sourceType, promptBuilder, anchorBuilder) => {
    if (!Array.isArray(items)) return;
    items.forEach((q, idx) => {
      if (!q || !Array.isArray(q.options) || q.options.length < 2) return;
      const cleanedOptions = q.options.map(cleanText);
      // Якщо хоча б один варіант порожній або > 38 символів — пропускаємо питання
      if (cleanedOptions.some((o) => !o || o.length > 38)) return;

      const cIdx = Number(q.correct);
      if (!Number.isFinite(cIdx) || cIdx < 0 || cIdx >= cleanedOptions.length) return;

      const correctLabel = cleanedOptions[cIdx];
      const distractors = uniqueShortStrings(
        cleanedOptions.filter((_, i) => i !== cIdx),
        38
      )
        .filter((d) => d.toLowerCase() !== correctLabel.toLowerCase())
        .slice(0, 2);

      if (distractors.length < 1) return;
      const gates = shuffle([
        { label: correctLabel, isCorrect: true },
        ...distractors.map((label) => ({ label, isCorrect: false })),
      ]);

      pushRound({
        id: `${sourceType}-${q.id || idx}`,
        sourceType,
        prompt: formatPromptText(promptBuilder(q), 175),
        gates,
        fullAnswer: correctLabel,
        anchor: cleanText(anchorBuilder(q)),
      });
    });
  };

  addShortQuizItems(
    pack.quick_quiz,
    'quick_quiz',
    (q) => q.question,
    (q) => q.explanation || ''
  );

  if (metaType === 'visual_sniper') {
    addShortQuizItems(
      pack.items,
      'visual_sniper',
      (it) => `${it.category ? `${it.category}: ` : ''}${it.question || 'Визнач правильний варіант'}`,
      (it) => it.visualAnchor || it.imageCaption || ''
    );
  }

  if (metaType === 'marker_detector') {
    addShortQuizItems(
      pack.items,
      'marker_detector',
      (it) => {
        const excerpt = cleanText(it.excerpt);
        const question = cleanText(it.question);
        if (excerpt && question) return `${formatPromptText(excerpt, 92)} — ${question}`;
        return question || excerpt;
      },
      (it) => it.nmtTip || ''
    );
  }

  // Авто-фолбек: якщо менше 4 коротких раундів — створюємо 2-воротні раунди ФАКТ / МІФ із пояснень уроку
  if (rounds.length < 4) {
    const explanationSources = [];
    const collect = (text, anchor = '') => {
      const clean = cleanText(text);
      if (clean.length >= 24) {
        explanationSources.push({ text: clean, anchor: cleanText(anchor) });
      }
    };

    if (Array.isArray(pack.quick_quiz)) {
      pack.quick_quiz.forEach((q) => collect(q?.explanation, q?.question));
    }
    if (Array.isArray(pack.items)) {
      pack.items.forEach((it) => {
        collect(it?.explanation || it?.nmtTip || it?.visualAnchor, it?.question || it?.imageCaption);
      });
    }
    if (Array.isArray(pack.flashcards)) {
      pack.flashcards.forEach((fc) => {
        if (fc?.front && fc?.back) collect(`${fc.front} — ${fc.back}`, fc.mnemonic);
      });
    }
    if (Array.isArray(pack.factcheck)) {
      pack.factcheck.forEach((fc) => collect(fc?.correction || fc?.insight));
    }

    explanationSources.forEach((src, idx) => {
      if (rounds.length >= Math.max(4, maxRounds)) return;
      pushRound({
        id: `auto-fact-${idx}`,
        sourceType: 'factcheck',
        prompt: formatPromptText(src.text, 175),
        gates: shuffle([
          { label: FACT_LABEL, isCorrect: true },
          { label: MYTH_LABEL, isCorrect: false },
        ]),
        fullAnswer: FACT_LABEL,
        anchor: src.anchor || 'Це підтверджене твердження з матеріалів уроку.',
      });
    });
  }

  if (rounds.length <= maxRounds) return rounds;
  return shuffle(rounds).slice(0, maxRounds);
}

/** Завантажує пакети для Хроно-Польот (із >= 2 короткими раундами) */
export async function fetchFlightPacksForGrade(grade = null) {
  const all = await fetchExpeditionPacks();
  const target =
    grade !== null && grade !== undefined && Number.isFinite(Number(grade))
      ? Number(grade)
      : null;

  return all
    .map((entry) => {
      const rounds = buildFlightRounds(entry.pack);
      return { ...entry, flightRoundCount: rounds.length };
    })
    .filter((entry) => entry.flightRoundCount >= 2 && (target === null || Number(entry.grade) === target));
}

/** Формує дані для <OlympicCeremony /> (projector / personal) */
export function buildFlightCeremonyData({
  mode = 'projector',
  packMeta,
  worldId = 'plane',
  score = 0,
  correctCount = 0,
  totalRounds = 0,
  maxCombo = 0,
  shieldsLeft = 0,
  grade12 = null,
  elevationEarned = 0,
  studentName = '',
  strongestRound = null,
  hardestRound = null,
}) {
  const accuracy = totalRounds > 0 ? Math.round((correctCount / totalRounds) * 100) : 0;
  const themeMap = { plane: 'summit', chaika: 'cossack', shuttle: 'olympic' };
  const themeId = themeMap[worldId] || 'summit';
  const gradeLabel = packMeta?.grade ? `${packMeta.grade} клас` : 'Аркада 60 FPS';
  const subjectLabel = packMeta?.subject || 'Історія України';

  if (mode === 'solo') {
    const medalTitle =
      shieldsLeft === 3 && accuracy >= 90
        ? 'Бездоганний пілот'
        : maxCombo >= 4
          ? 'Незламна серія'
          : 'Хроно-Штурман';

    return {
      title: packMeta?.title || 'Хроно-Політ',
      subtitle: `${gradeLabel} · ${subjectLabel}`,
      variant: 'personal',
      themeId,
      classStats: {
        totalElevation: elevationEarned,
        accuracyPercent: accuracy,
        participantsLabel: 'Соло-політ',
      },
      podium: [
        {
          rank: 1,
          name: studentName || 'Пілот',
          scoreLabel: `${score.toLocaleString('uk-UA')} очок`,
          highlight: `Макс. серія: ×${Math.max(1, maxCombo)}`,
        },
      ],
      nominations: [
        {
          id: 'fl-solo-medal',
          title: medalTitle,
          winnerName: studentName || 'Пілот',
          metric: `Точність: ${accuracy}% (${correctCount}/${totalRounds})`,
          icon: 'target',
          accent: 'emerald',
        },
      ],
      pedagogySummary: {
        strongest: {
          label: strongestRound?.fullAnswer || 'Точні прольоти через портали',
          stat: `${correctCount} із ${totalRounds} воріт пройдено`,
        },
        hardestBoss: {
          question: hardestRound?.prompt || 'Найскладніший маневр маршруту',
          answer: hardestRound?.fullAnswer || '—',
          memoryAnchor:
            hardestRound?.anchor || 'Спробуй темп «UDL Повільний», щоб потренувати складні терміни.',
        },
      },
      personalSummary: {
        studentName: studentName || 'Пілот',
        grade12,
        elevationEarned,
        medalTitle,
        rank: accuracy >= 80 ? 1 : accuracy >= 55 ? 2 : 3,
      },
    };
  }

  // Режим Проєктора 16:9
  return {
    title: packMeta?.title || 'Хроно-Політ',
    subtitle: `${gradeLabel} · ${subjectLabel} · Проєктор 16:9`,
    variant: 'projector',
    themeId,
    classStats: {
      totalElevation: Math.max(100, Math.round(score / 4)),
      accuracyPercent: accuracy,
      participantsLabel: `Весь клас · ${totalRounds} порталів`,
    },
    podium: [
      {
        rank: 1,
        name: shieldsLeft > 0 ? 'Екіпаж класу — Фініш!' : 'Смілива експедиція',
        scoreLabel: `${score.toLocaleString('uk-UA')} очок`,
        highlight: `Пройдено ${correctCount} із ${totalRounds} воріт`,
      },
    ],
    nominations: [
      {
        id: 'fl-acc',
        title: 'Точний курс',
        winnerName: 'Увесь клас',
        metric: `${accuracy}% влучань у портали`,
        icon: 'target',
        accent: 'emerald',
      },
      {
        id: 'fl-combo',
        title: 'Незламна серія',
        winnerName: 'Екіпаж',
        metric: `Серія до ×${Math.max(1, maxCombo)}`,
        icon: 'flame',
        accent: 'amber',
      },
      {
        id: 'fl-shield',
        title: 'Стійкі щити',
        winnerName: shieldsLeft > 0 ? `Лишилось ${shieldsLeft}/3` : 'Завершено бій',
        metric: `${score.toLocaleString('uk-UA')} очок за політ`,
        icon: 'shield',
        accent: 'sky',
      },
    ],
    pedagogySummary: {
      strongest: {
        label: strongestRound?.fullAnswer || 'Впевнений проліт через портали',
        stat: `${correctCount} із ${totalRounds} правильних виборів`,
      },
      hardestBoss: {
        question: hardestRound?.prompt || 'Секретний бос маршруту',
        answer: hardestRound?.fullAnswer || '—',
        memoryAnchor:
          hardestRound?.anchor || 'Обговоріть це твердження разом із класом перед наступним польотом.',
      },
    },
  };
}
