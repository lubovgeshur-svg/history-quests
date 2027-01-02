/**
 * @typedef {Object} FlashcardItem
 * @property {string|number} [id]
 * @property {string} [category]
 * @property {string} [front]
 * @property {string} [back]
 * @property {string} [mnemonic]
 * @property {string} [ref]
 * @property {string[]} [distractors]
 */

/**
 * @typedef {Object} DistractorPickerOptions
 * @property {'front'|'back'} [field='front']
 * @property {number|null} [maxLength=null]
 * @property {boolean} [useCustomDistractors=true]
 */

const PEOPLE_CATEGORIES = new Set([
  'постать',
  'постаті',
  'історична постать',
  'історичні постаті',
  'діяч',
  'діячі',
  'історичний діяч',
  'професія',
  'професії',
  'персоналія',
  'персона',
  'особистість',
  'митець',
  'правитель',
  'людина',
]);

const CONCEPTS_CATEGORIES = new Set([
  'термін',
  'терміни',
  'поняття',
  'установа',
  'установи',
  "пам'ятка",
  "пам'ятки",
  'подія',
  'події',
  'документ',
  'документи',
  'дата',
  'дати',
  'явище',
  'джерело',
  'історичне джерело',
  'артефакт',
  "об'єкт",
  'споруда',
  'місце',
  'локація',
  'реформа',
  'закон',
  'договір',
  'організація',
  'орган влади',
  'стиль',
  'твір',
]);

function cleanText(raw) {
  return String(raw ?? '').replace(/\s+/g, ' ').trim();
}

function shuffle(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Нормалізує назву категорії флешкартки (з уніфікацією українських апострофів).
 * @param {string} raw
 * @returns {string}
 */
export function normalizeCategory(raw) {
  return String(raw ?? '')
    .replace(/[’ʼ`´]/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/**
 * Повертає семантичний кластер категорії:
 * - 'people': постаті, діячі, професії тощо
 * - 'concepts': терміни, поняття, установи, пам'ятки, події, документи, дати тощо
 * - null: порожня або нестандартна категорія
 * @param {string} category
 * @returns {'people'|'concepts'|null}
 */
export function getCategoryCluster(category) {
  const norm = normalizeCategory(category);
  if (!norm) return null;
  if (PEOPLE_CATEGORIES.has(norm)) return 'people';
  if (CONCEPTS_CATEGORIES.has(norm)) return 'concepts';
  return null;
}

/**
 * Підбирає однорідні дистрактори для флешкартки:
 * 1) Пріоритет 1: опційне поле `targetCard.distractors` (масив непорожніх рядків)
 * 2) Пріоритет 2: картки з точною відповідністю нормалізованої `category`
 * 3) Пріоритет 3: семантичний кластер (Люди / Поняття й об'єкти),
 *    ніколи не змішуючи людей із не-людьми, поки є альтернативи.
 *
 * @param {FlashcardItem} targetCard
 * @param {FlashcardItem[]} allCards
 * @param {number} [count=2]
 * @param {DistractorPickerOptions} [options={}]
 * @returns {string[]}
 */
export function pickFlashcardDistractors(targetCard, allCards, count = 2, options = {}) {
  if (!targetCard || typeof targetCard !== 'object' || !Number.isFinite(count) || count <= 0) {
    return [];
  }

  const { field = 'front', maxLength = null, useCustomDistractors = true } = options || {};
  const targetValue = cleanText(targetCard[field]);
  const targetKey = targetValue.toLowerCase();
  const targetCat = normalizeCategory(targetCard.category);

  const seen = new Set(targetKey ? [targetKey] : []);
  const picked = [];

  const takeValues = (values) => {
    if (!Array.isArray(values) || picked.length >= count) return;
    const randomized = shuffle(values);
    for (let i = 0; i < randomized.length && picked.length < count; i += 1) {
      const val = cleanText(randomized[i]);
      if (!val) continue;
      if (maxLength && val.length > maxLength) continue;
      const key = val.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      picked.push(val);
    }
  };

  // Пріоритет 1: явні дистрактори на самій картці
  if (
    useCustomDistractors &&
    field === 'front' &&
    Array.isArray(targetCard.distractors) &&
    targetCard.distractors.length > 0
  ) {
    takeValues(targetCard.distractors);
  }

  if (picked.length < count && Array.isArray(allCards)) {
    const hasTargetId = targetCard.id != null && targetCard.id !== '';
    const candidates = [];

    for (let i = 0; i < allCards.length; i += 1) {
      const card = allCards[i];
      if (!card || typeof card !== 'object') continue;
      if (card === targetCard) continue;
      if (hasTargetId && card.id === targetCard.id) continue;

      const value = cleanText(card[field]);
      if (!value) continue;
      if (maxLength && value.length > maxLength) continue;

      const cat = normalizeCategory(card.category);
      candidates.push({
        card,
        value,
        cat,
        cluster: getCategoryCluster(cat),
      });
    }

    const takeFromCandidates = (filtered) => {
      takeValues(filtered.map((item) => item.value));
    };

    // Пріоритет 2: точна відповідність нормалізованої категорії
    if (targetCat !== '') {
      takeFromCandidates(candidates.filter((c) => c.cat === targetCat));
    }

    // Пріоритет 3: розумний fallback за семантичним кластером
    if (picked.length < count) {
      const targetCluster = getCategoryCluster(targetCat);
      if (targetCluster === 'people') {
        takeFromCandidates(candidates.filter((c) => c.cluster === 'people'));
        takeFromCandidates(candidates.filter((c) => c.cluster === null));
        takeFromCandidates(candidates);
      } else if (targetCluster === 'concepts') {
        takeFromCandidates(candidates.filter((c) => c.cluster === 'concepts'));
        takeFromCandidates(candidates.filter((c) => c.cluster !== 'people'));
        takeFromCandidates(candidates);
      } else {
        takeFromCandidates(candidates.filter((c) => c.cluster !== 'people'));
        takeFromCandidates(candidates);
      }
    }
  }

  return shuffle(picked);
}

/**
 * Підбирає однорідні дистрактори для завдань `warmup.three_clues` із комбінації
 * відповідей `three_clues` та `flashcards`, успадковуючи категорію збіжної флешкартки.
 *
 * @param {Object} clueItem
 * @param {Object[]} [allClues=[]]
 * @param {FlashcardItem[]} [flashcards=[]]
 * @param {number} [count=2]
 * @param {DistractorPickerOptions} [options={}]
 * @returns {string[]}
 */
export function pickThreeCluesDistractors(
  clueItem,
  allClues = [],
  flashcards = [],
  count = 2,
  options = {}
) {
  if (!clueItem || typeof clueItem !== 'object') return [];

  const safeFlashcards = Array.isArray(flashcards) ? flashcards : [];
  const safeClues = Array.isArray(allClues) ? allClues : [];

  const flashcardByFront = new Map();
  safeFlashcards.forEach((c) => {
    const key = cleanText(c?.front).toLowerCase();
    if (key && !flashcardByFront.has(key)) {
      flashcardByFront.set(key, c);
    }
  });

  const answerKey = cleanText(clueItem.answer).toLowerCase();
  const matched = flashcardByFront.get(answerKey);

  const syntheticTarget = {
    id: clueItem.id,
    front: clueItem.answer,
    category: clueItem.category || matched?.category || '',
    distractors: Array.isArray(clueItem.distractors)
      ? clueItem.distractors
      : matched?.distractors,
  };

  const combinedPool = [
    ...safeFlashcards,
    ...safeClues.map((c) => {
      const k = cleanText(c?.answer).toLowerCase();
      return {
        id: c?.id,
        front: c?.answer,
        category: c?.category || flashcardByFront.get(k)?.category || '',
      };
    }),
  ];

  return pickFlashcardDistractors(syntheticTarget, combinedPool, count, options);
}
