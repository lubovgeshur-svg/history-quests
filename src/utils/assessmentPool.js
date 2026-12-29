// Утиліти підрахунку пулу завдань та константи для модуля «Контрольні точки» (Clio.UA)

export const TIME_LIMIT_OPTIONS = [10, 15, 20, 25, 30];

export const BLOCK_LIMITS = {
  chronology: 3,
  matching: 3,
  factcheck: 10,
  quiz: 15,
};

export const DEFAULT_ASSESSMENT_CONFIG = {
  time_limit_min: 15,
  allow_back: false,
  counts: {
    chronology: 1,
    matching: 1,
    factcheck: 4,
    quiz: 6,
  },
};

export const ASSESSMENT_STATUS_META = {
  draft: {
    label: 'Чернетка',
    badgeCls:
      'bg-slate-100 dark:bg-slate-700/70 border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200',
    projectorBadgeCls: 'bg-slate-600/40 border-slate-400/50 text-slate-100',
  },
  open: {
    label: 'Відкрито',
    badgeCls:
      'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300',
    projectorBadgeCls: 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200',
  },
  paused: {
    label: 'Пауза: Тривога',
    badgeCls:
      'bg-amber-50 dark:bg-amber-500/15 border-amber-300 dark:border-amber-500/40 text-amber-800 dark:text-amber-300',
    projectorBadgeCls: 'bg-amber-500/25 border-amber-400/70 text-amber-200',
  },
  closed: {
    label: 'Завершено',
    badgeCls:
      'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400',
    projectorBadgeCls: 'bg-slate-700/50 border-slate-500/60 text-slate-300',
  },
};

/** Генерує 4-значний цифровий код допуску (1000..9999) */
export function generateAccessCode() {
  return String(Math.floor(1000 + Math.random() * 9000));
}

/** Перевіряє, чи є JSON-пакет повноцінним уроком (а не спеціалізованою розминкою) */
export function isStandardLessonPack(pack) {
  if (!pack || typeof pack !== 'object') return false;
  const t = pack?.meta?.type;
  if (t === 'marker_detector' || t === 'visual_sniper' || t === 'logic_pairs') return false;
  return Boolean(
    (pack.sequence_pairs && Array.isArray(pack.sequence_pairs.items) && pack.sequence_pairs.items.length > 0) ||
      (Array.isArray(pack.flashcards) && pack.flashcards.length > 0) ||
      (Array.isArray(pack.factcheck) && pack.factcheck.length > 0) ||
      (Array.isArray(pack.quick_quiz) && pack.quick_quiz.length > 0)
  );
}

/** Підраховує кількість елементів у кожному блоці одного JSON-уроку */
export function countPackPool(pack) {
  const chronologyItems = Array.isArray(pack?.sequence_pairs?.items)
    ? pack.sequence_pairs.items.length
    : 0;
  const flashcardsCount = Array.isArray(pack?.flashcards) ? pack.flashcards.length : 0;
  const factcheckCount = Array.isArray(pack?.factcheck) ? pack.factcheck.length : 0;
  const quizCount = Array.isArray(pack?.quick_quiz) ? pack.quick_quiz.length : 0;
  return { chronologyItems, flashcardsCount, factcheckCount, quizCount };
}

/**
 * Рахує сумарний пул обраних уроків, максимально можливі кількості завдань
 * та формує попередження, якщо в якомусь блоці бракує даних.
 */
export function summarizeSelectedPacksPool(selectedPacks = [], requestedCounts = {}) {
  let totalChronologyItems = 0;
  let totalFlashcards = 0;
  let totalFactcheck = 0;
  let totalQuiz = 0;

  selectedPacks.forEach((entry) => {
    const p = countPackPool(entry?.pack || entry);
    totalChronologyItems += p.chronologyItems;
    totalFlashcards += p.flashcardsCount;
    totalFactcheck += p.factcheckCount;
    totalQuiz += p.quizCount;
  });

  const totalMatchingPairs = totalFlashcards + totalChronologyItems;
  const maxChronology = Math.min(BLOCK_LIMITS.chronology, Math.floor(totalChronologyItems / 4));
  const maxMatching = Math.min(BLOCK_LIMITS.matching, Math.floor(totalMatchingPairs / 4));
  const maxFactcheck = Math.min(BLOCK_LIMITS.factcheck, totalFactcheck);
  const maxQuiz = Math.min(BLOCK_LIMITS.quiz, totalQuiz);

  const reqChron = Number(requestedCounts?.chronology ?? 0);
  const reqMatch = Number(requestedCounts?.matching ?? 0);
  const reqFact = Number(requestedCounts?.factcheck ?? 0);
  const reqQuiz = Number(requestedCounts?.quiz ?? 0);

  const warnings = [];
  if (selectedPacks.length === 0) {
    warnings.push('Оберіть щонайменше один урок як джерело завдань.');
  } else {
    if (reqChron > maxChronology) {
      warnings.push(
        `Хронологія: потрібно ${reqChron * 4} подій у sequence_pairs (доступно ${totalChronologyItems}).`
      );
    }
    if (reqMatch > maxMatching) {
      warnings.push(
        `Відповідності: потрібно ${reqMatch * 4} пар у flashcards або sequence_pairs (доступно ${totalMatchingPairs}).`
      );
    }
    if (reqFact > maxFactcheck) {
      warnings.push(
        `Детектор фактів: обрано ${reqFact}, але в пулі лише ${totalFactcheck}.`
      );
    }
    if (reqQuiz > maxQuiz) {
      warnings.push(
        `Аналітичні тести: обрано ${reqQuiz}, але в пулі лише ${totalQuiz}.`
      );
    }
    if (reqChron + reqMatch + reqFact + reqQuiz === 0) {
      warnings.push('Додайте щонайменше 1 завдання в будь-який блок.');
    }
  }

  return {
    totalChronologyItems,
    totalFlashcards,
    totalMatchingPairs,
    totalFactcheck,
    totalQuiz,
    maxChronology,
    maxMatching,
    maxFactcheck,
    maxQuiz,
    warnings,
    totalSelectedQuestions: reqChron + reqMatch + reqFact + reqQuiz,
  };
}

/** Автоназва контрольної за обраними уроками */
export function buildDefaultAssessmentTitle(selectedPacks = []) {
  if (!Array.isArray(selectedPacks) || selectedPacks.length === 0) {
    return 'Підсумкова робота';
  }
  const paragraphs = selectedPacks
    .map((p) => String(p?.paragraph || p?.pack?.meta?.paragraph || '').trim())
    .filter(Boolean);
  if (paragraphs.length === selectedPacks.length && paragraphs.length <= 4) {
    return `Підсумкова робота (${paragraphs.join(', ')})`;
  }
  const n = selectedPacks.length;
  const word = n === 1 ? 'урок' : n >= 2 && n <= 4 ? 'уроки' : 'уроків';
  return `Підсумкова робота (${n} ${word})`;
}
