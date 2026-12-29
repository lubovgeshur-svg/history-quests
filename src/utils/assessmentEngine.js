// Рушій детермінованої генерації варіантів, автооцінювання та локального кешу
// для модуля «Контрольні точки» (Clio.UA, Спринт 2).
import { BUILTIN_LESSON_BY_ID } from '../data/builtinLessons';
import { calculateGrade12 } from '../lib/grading';

/* ===== 1. Детермінований PRNG ===== */

/** FNV-1a 32-bit hash рядка в беззнакове ціле */
export function hashSeed(str) {
  const input = String(str ?? 'clio');
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

/** Швидкий детермінований генератор mulberry32 у [0, 1) */
export function mulberry32(seedInt) {
  let a = seedInt >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Детерміноване перемішування Фішера–Єйтса (без мутації вхідного масиву) */
export function seededShuffle(arr, rng) {
  const out = Array.isArray(arr) ? arr.slice() : [];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

/* ===== 2. Завантаження JSON-пакетів (Supabase + вбудовані уроки) ===== */

export async function fetchPacksByIds(supabase, packIds) {
  const ids = Array.isArray(packIds) ? packIds.filter(Boolean) : [];
  if (ids.length === 0) return [];

  const fetchedMap = {};
  try {
    const { data, error } = await supabase
      .from('clio_lesson_packs')
      .select('topic_id, pack_json')
      .in('topic_id', ids);
    if (!error && Array.isArray(data)) {
      data.forEach((row) => {
        if (row?.topic_id && row?.pack_json) {
          fetchedMap[row.topic_id] = row.pack_json;
        }
      });
    }
  } catch {
    // Безпечний фолбек на вбудовані уроки нижче
  }

  return ids
    .map((id) => {
      const pack = fetchedMap[id] || BUILTIN_LESSON_BY_ID[id] || null;
      return pack ? { topicId: id, pack } : null;
    })
    .filter(Boolean);
}

/* ===== 3. Допоміжні функції для відбору та хронології ===== */

const UA_MONTHS = [
  ['січ', 1],
  ['лют', 2],
  ['берез', 3],
  ['квіт', 4],
  ['трав', 5],
  ['черв', 6],
  ['лип', 7],
  ['серп', 8],
  ['верес', 9],
  ['жовт', 10],
  ['листоп', 11],
  ['груд', 12],
];

function normalizeText(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function firstNonEmptyString(...values) {
  for (let i = 0; i < values.length; i += 1) {
    const val = values[i];
    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (trimmed) return trimmed;
    }
  }
  return '';
}

/** Витягує всі відомі медіа-поля та текст джерела з елемента JSON-пакета (без викликів PRNG) */
function extractMediaFields(item) {
  if (!item || typeof item !== 'object') {
    return {
      image: null,
      image_url: null,
      images: [],
      imageCaption: null,
      sourceText: null,
    };
  }

  const mediaObj = item.media && typeof item.media === 'object' ? item.media : null;
  const mediaStr = typeof item.media === 'string' ? item.media : '';

  const primaryImage = firstNonEmptyString(
    item.image,
    item.image_url,
    item.imageUrl,
    mediaStr,
    mediaObj?.src,
    mediaObj?.url,
    mediaObj?.image
  );

  const imageCaption = firstNonEmptyString(
    item.imageCaption,
    item.image_caption,
    item.caption,
    mediaObj?.caption,
    mediaObj?.imageCaption
  );

  const sourceText = firstNonEmptyString(
    item.sourceText,
    item.source_text,
    item.document,
    item.excerpt,
    item.quote,
    item.passage,
    item.source,
    item.context
  );

  const images = [];
  const seenSrc = new Set();
  if (primaryImage) {
    seenSrc.add(primaryImage);
  }

  if (Array.isArray(item.images)) {
    item.images.forEach((entry) => {
      if (typeof entry === 'string') {
        const src = entry.trim();
        if (src && !seenSrc.has(src)) {
          seenSrc.add(src);
          images.push({ src, caption: null });
        }
      } else if (entry && typeof entry === 'object') {
        const src = firstNonEmptyString(entry.src, entry.url, entry.image, entry.image_url, entry.imageUrl);
        if (src && !seenSrc.has(src)) {
          seenSrc.add(src);
          const cap = firstNonEmptyString(entry.caption, entry.imageCaption, entry.image_caption);
          images.push({ src, caption: cap || null });
        }
      }
    });
  }

  return {
    image: primaryImage || null,
    image_url: primaryImage || null,
    images,
    imageCaption: imageCaption || null,
    sourceText: sourceText || null,
  };
}

/** М'яко прибирає дати в дужках на кшталт (1954 р.) або (1954–1964 рр.) з тексту події хронології */
function stripParentheticalDates(text) {
  const raw = String(text ?? '').trim();
  if (!raw) return '';
  const cleaned = raw
    .replace(/\s*\([^()]*\b\d{3,4}(?:\s*[–—-]\s*\d{2,4})?\s*(?:рр?\.?|рік|року|років|до\s*н\.?\s*е\.?)?[^()]*\)/gi, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .trim();
  return cleaned || raw;
}

function parseChronoKey(dateStr) {
  const raw = String(dateStr ?? '').toLowerCase();
  if (!raw) return null;

  const isBCE = /до\s*н\.?\s*е\.?/.test(raw);
  const yearMatch = raw.match(/(\d{1,4})\s*(?:р\.?|рік|року)?/);
  if (!yearMatch) return null;

  const yearNum = Number(yearMatch[1]);
  if (!Number.isFinite(yearNum) || yearNum <= 0) return null;

  const signedYear = isBCE ? -yearNum : yearNum;

  let month = 0;
  for (let i = 0; i < UA_MONTHS.length; i += 1) {
    if (raw.includes(UA_MONTHS[i][0])) {
      month = UA_MONTHS[i][1];
      break;
    }
  }
  if (month === 0) {
    const dmMatch = raw.match(/\b(\d{1,2})[./](\d{1,2})[./](\d{2,4})\b/);
    if (dmMatch) {
      month = Number(dmMatch[2]) || 0;
    }
  }

  let day = 0;
  const dayBeforeMonth = raw.match(/\b(\d{1,2})\s+(?:січ|лют|берез|квіт|трав|черв|лип|серп|верес|жовт|листоп|груд)/);
  if (dayBeforeMonth) {
    day = Number(dayBeforeMonth[1]) || 0;
  }

  return {
    year: signedYear,
    month,
    day,
    sortValue: signedYear * 10000 + month * 100 + day,
  };
}

function normalizePacksList(packs) {
  if (!Array.isArray(packs)) return [];
  return packs
    .map((entry, idx) => {
      if (!entry || typeof entry !== 'object') return null;
      if (entry.pack && typeof entry.pack === 'object') {
        return {
          topicId: String(entry.topicId || entry.pack?.meta?.id || `pack_${idx}`),
          pack: entry.pack,
        };
      }
      return {
        topicId: String(entry?.meta?.id || `pack_${idx}`),
        pack: entry,
      };
    })
    .filter(Boolean);
}

/** Вибирає до count унікальних елементів по колу між пакетами (round-robin) */
function pickRoundRobin(buckets, count, rng, dedupeFn) {
  const shuffledBuckets = buckets.map((list) => seededShuffle(list, rng));
  const picked = [];
  const seen = new Set();
  let addedInPass = true;

  while (picked.length < count && addedInPass) {
    addedInPass = false;
    for (let b = 0; b < shuffledBuckets.length && picked.length < count; b += 1) {
      const bucket = shuffledBuckets[b];
      while (bucket.length > 0) {
        const candidate = bucket.pop();
        const key = dedupeFn(candidate);
        if (key && seen.has(key)) continue;
        if (key) seen.add(key);
        picked.push(candidate);
        addedInPass = true;
        break;
      }
    }
  }
  return picked;
}

function ensureNotAlreadySorted(shuffledItems, correctOrder, rng) {
  if (shuffledItems.length < 2) return shuffledItems;
  const sameOrder = shuffledItems.every((it, idx) => it.id === correctOrder[idx]);
  if (!sameOrder) return shuffledItems;
  const out = shuffledItems.slice();
  const swapIdx = 1 + Math.floor(rng() * (out.length - 1));
  const tmp = out[0];
  out[0] = out[swapIdx];
  out[swapIdx] = tmp;
  return out;
}

/* ===== 4. Побудова персонального варіанта ===== */

export function buildAssessmentVariant(packsInput, config = {}, seed = 'clio') {
  const rng = mulberry32(hashSeed(String(seed || 'clio')));
  const packs = normalizePacksList(packsInput);
  const countsCfg = config?.counts || {};

  const reqChron = Math.max(0, Number(countsCfg.chronology ?? 0));
  const reqMatch = Math.max(0, Number(countsCfg.matching ?? 0));
  const reqFact = Math.max(0, Number(countsCfg.factcheck ?? 0));
  const reqQuiz = Math.max(0, Number(countsCfg.quiz ?? 0));

  const questions = [];

  /* --- Блок 1: Хронологія (ГР1, 4 бали за завдання) --- */
  const chronoBuckets = packs
    .map(({ topicId, pack }) => {
      const seq = pack?.sequence_pairs;
      const mode = seq?.mode || 'chronology';
      const items = Array.isArray(seq?.items) ? seq.items : [];
      return items
        .map((it, idx) => {
          const left = String(it?.left ?? '').trim();
          const right = String(it?.right ?? '').trim();
          if (!left && !right) return null;
          const rawDisplayText = mode === 'chronology' ? (right || left) : (right || left);
          const displayText = stripParentheticalDates(rawDisplayText);
          const dateLabel = left;
          const parsedDate = parseChronoKey(left);
          return {
            rawKey: normalizeText(displayText || dateLabel),
            topicId,
            packOrder: Number.isFinite(Number(it?.order)) ? Number(it.order) : idx,
            parsedDate,
            text: displayText,
            dateLabel,
            explanation: String(it?.explanation ?? '').trim(),
          };
        })
        .filter(Boolean);
    })
    .filter((b) => b.length > 0);

  const usedChronoKeys = new Set();
  const usedChronoYears = new Set();
  let chronoBuilt = 0;

  // Перевіряємо, чи достатньо дат із роками для міжпакетної хронології
  const allChronoWithYears = chronoBuckets.flat().filter((it) => it.parsedDate !== null);
  const distinctYearsTotal = new Set(allChronoWithYears.map((it) => it.parsedDate.sortValue)).size;

  for (let t = 0; t < reqChron; t += 1) {
    let selected = [];

    if (distinctYearsTotal >= 4) {
      // Міжпакетний round-robin з різними роками (без дублікатів)
      const roundBuckets = chronoBuckets.map((b) =>
        seededShuffle(
          b.filter((it) => it.parsedDate !== null && !usedChronoKeys.has(it.rawKey)),
          rng
        )
      );
      const localYears = new Set();
      let added = true;
      while (selected.length < 4 && added) {
        added = false;
        for (let b = 0; b < roundBuckets.length && selected.length < 4; b += 1) {
          const bucket = roundBuckets[b];
          while (bucket.length > 0) {
            const cand = bucket.pop();
            if (usedChronoKeys.has(cand.rawKey)) continue;
            if (localYears.has(cand.parsedDate.sortValue)) continue;
            // Уникаємо однакових років між завданнями, якщо можливо
            if (selected.length < 4 && usedChronoYears.has(cand.parsedDate.sortValue) && distinctYearsTotal >= (t + 1) * 4) {
              continue;
            }
            usedChronoKeys.add(cand.rawKey);
            localYears.add(cand.parsedDate.sortValue);
            selected.push(cand);
            added = true;
            break;
          }
        }
      }
      selected.forEach((s) => usedChronoYears.add(s.parsedDate.sortValue));
      selected.sort((a, b) => a.parsedDate.sortValue - b.parsedDate.sortValue);
    }

    // Фолбек: беремо 4 події з одного пакета за полем order
    if (selected.length < 4) {
      const candidatePacks = seededShuffle(
        chronoBuckets.filter((b) => b.filter((it) => !usedChronoKeys.has(it.rawKey)).length >= 4),
        rng
      );
      if (candidatePacks.length > 0) {
        const available = candidatePacks[0].filter((it) => !usedChronoKeys.has(it.rawKey));
        const pick = seededShuffle(available, rng).slice(0, 4);
        pick.forEach((s) => usedChronoKeys.add(s.rawKey));
        pick.sort((a, b) => a.packOrder - b.packOrder);
        selected = pick;
      }
    }

    if (selected.length === 4) {
      const withIds = selected.map((it, idx) => ({
        id: `chr_${chronoBuilt}_${idx}`,
        text: it.text,
        dateLabel: it.dateLabel,
        explanation: it.explanation,
      }));
      const correctOrder = withIds.map((it) => it.id);
      const displayItems = ensureNotAlreadySorted(seededShuffle(withIds, rng), correctOrder, rng);
      questions.push({
        id: `chr_${chronoBuilt}`,
        block: 'chronology',
        gr: 'ГР1',
        maxPoints: 4,
        prompt: 'Розташуйте події в хронологічній послідовності (від найдавнішої до найпізнішої)',
        items: displayItems,
        correctOrder,
      });
      chronoBuilt += 1;
    }
  }

  /* --- Блок 2: Відповідності (ГР2, 4 бали за завдання) --- */
  const flashcardBuckets = packs
    .map(({ pack }) =>
      (Array.isArray(pack?.flashcards) ? pack.flashcards : [])
        .map((fc) => {
          const left = String(fc?.front ?? '').trim();
          const right = String(fc?.back ?? '').trim();
          if (!left || !right) return null;
          return {
            key: `${normalizeText(left)}::${normalizeText(right)}`,
            left,
            right,
            explanation: String(fc?.mnemonic ?? '').trim(),
          };
        })
        .filter(Boolean)
    )
    .filter((b) => b.length > 0);

  const seqPairBuckets = packs
    .map(({ pack }) =>
      (Array.isArray(pack?.sequence_pairs?.items) ? pack.sequence_pairs.items : [])
        .map((it) => {
          const left = String(it?.left ?? '').trim();
          const right = String(it?.right ?? '').trim();
          if (!left || !right) return null;
          return {
            key: `${normalizeText(left)}::${normalizeText(right)}`,
            left,
            right,
            explanation: String(it?.explanation ?? '').trim(),
          };
        })
        .filter(Boolean)
    )
    .filter((b) => b.length > 0);

  const usedMatchLeft = new Set();
  const usedMatchRight = new Set();
  let matchBuilt = 0;

  for (let m = 0; m < reqMatch; m += 1) {
    const pickedPairs = [];
    const pickFromBuckets = (buckets) => {
      const round = buckets.map((b) => seededShuffle(b, rng));
      let added = true;
      while (pickedPairs.length < 4 && added) {
        added = false;
        for (let i = 0; i < round.length && pickedPairs.length < 4; i += 1) {
          const bucket = round[i];
          while (bucket.length > 0) {
            const cand = bucket.pop();
            const lk = normalizeText(cand.left);
            const rk = normalizeText(cand.right);
            if (usedMatchLeft.has(lk) || usedMatchRight.has(rk)) continue;
            usedMatchLeft.add(lk);
            usedMatchRight.add(rk);
            pickedPairs.push(cand);
            added = true;
            break;
          }
        }
      }
    };

    pickFromBuckets(flashcardBuckets);
    if (pickedPairs.length < 4) pickFromBuckets(seqPairBuckets);

    if (pickedPairs.length === 4) {
      const leftRaw = pickedPairs.map((p, idx) => ({
        id: `mat_${matchBuilt}_l_${idx}`,
        text: p.left,
      }));
      const rightRaw = pickedPairs.map((p, idx) => ({
        id: `mat_${matchBuilt}_r_${idx}`,
        text: p.right,
        explanation: p.explanation,
      }));
      const correctMap = {};
      pickedPairs.forEach((_, idx) => {
        correctMap[`mat_${matchBuilt}_l_${idx}`] = `mat_${matchBuilt}_r_${idx}`;
      });
      questions.push({
        id: `mat_${matchBuilt}`,
        block: 'matching',
        gr: 'ГР2',
        maxPoints: 4,
        prompt: 'Установіть відповідність між поняттями (датами) та їх визначеннями',
        leftItems: seededShuffle(leftRaw, rng),
        rightItems: seededShuffle(rightRaw, rng),
        correctMap,
      });
      matchBuilt += 1;
    }
  }

  /* --- Блок 3: Детектор фактів (ГР2, 1 бал за твердження) --- */
  const factBuckets = packs
    .map(({ pack }) =>
      (Array.isArray(pack?.factcheck) ? pack.factcheck : [])
        .map((fc) => {
          const statement = String(fc?.statement ?? '').trim();
          if (!statement) return null;
          const isFake = Boolean(fc?.isFake ?? fc?.is_fake ?? fc?.answer === false);
          return {
            statement,
            isFake,
            correctAnswer: !isFake,
            correction: String(fc?.correction ?? '').trim(),
            insight: String(fc?.insight ?? '').trim(),
            ...extractMediaFields(fc),
          };
        })
        .filter(Boolean)
    )
    .filter((b) => b.length > 0);

  const pickedFacts = pickRoundRobin(factBuckets, reqFact, rng, (it) => normalizeText(it.statement));
  pickedFacts.forEach((fc, idx) => {
    questions.push({
      id: `fc_${idx}`,
      block: 'factcheck',
      gr: 'ГР2',
      maxPoints: 1,
      statement: fc.statement,
      isFake: fc.isFake,
      correctAnswer: fc.correctAnswer,
      correction: fc.correction,
      insight: fc.insight,
      image: fc.image,
      image_url: fc.image_url,
      images: fc.images,
      imageCaption: fc.imageCaption,
      sourceText: fc.sourceText,
    });
  });

  /* --- Блок 4: Аналітичні тести (ГР3, 2 бали за питання) --- */
  const quizBuckets = packs
    .map(({ pack }) =>
      (Array.isArray(pack?.quick_quiz) ? pack.quick_quiz : [])
        .map((qz) => {
          const question = String(qz?.question ?? '').trim();
          const rawOptions = Array.isArray(qz?.options) ? qz.options.map((o) => String(o ?? '').trim()) : [];
          const origCorrect = Number(qz?.correct ?? qz?.correctIndex ?? -1);
          if (!question || rawOptions.length < 2 || origCorrect < 0 || origCorrect >= rawOptions.length) {
            return null;
          }
          return {
            question,
            rawOptions,
            origCorrect,
            explanation: String(qz?.explanation ?? '').trim(),
            ...extractMediaFields(qz),
          };
        })
        .filter(Boolean)
    )
    .filter((b) => b.length > 0);

  const pickedQuiz = pickRoundRobin(quizBuckets, reqQuiz, rng, (it) => normalizeText(it.question));
  pickedQuiz.forEach((qz, idx) => {
    const tagged = qz.rawOptions.map((text, optIdx) => ({
      text,
      isCorrect: optIdx === qz.origCorrect,
    }));
    const shuffled = seededShuffle(tagged, rng);
    const correctIndex = shuffled.findIndex((o) => o.isCorrect);
    questions.push({
      id: `qz_${idx}`,
      block: 'quiz',
      gr: 'ГР3',
      maxPoints: 2,
      question: qz.question,
      options: shuffled.map((o) => o.text),
      correctIndex,
      explanation: qz.explanation,
      image: qz.image,
      image_url: qz.image_url,
      images: qz.images,
      imageCaption: qz.imageCaption,
      sourceText: qz.sourceText,
    });
  });

  const maxPoints = questions.reduce((sum, q) => sum + (q.maxPoints || 0), 0);

  return {
    seed: String(seed || 'clio'),
    questions,
    counts: {
      chronology: chronoBuilt,
      matching: matchBuilt,
      factcheck: pickedFacts.length,
      quiz: pickedQuiz.length,
    },
    maxPoints,
  };
}

/* ===== 5. Автооцінювання (1–12 та ГР1–ГР3) ===== */

export function gradeAssessment(variant, answers = {}) {
  const qs = Array.isArray(variant?.questions) ? variant.questions : [];
  const safeAnswers = answers && typeof answers === 'object' ? answers : {};

  let scoreRaw = 0;
  let scoreMax = 0;
  const grTotals = {
    ГР1: { raw: 0, max: 0 },
    ГР2: { raw: 0, max: 0 },
    ГР3: { raw: 0, max: 0 },
  };
  const breakdown = [];

  qs.forEach((q) => {
    const maxPts = Number(q.maxPoints || 0);
    let earned = 0;
    const ans = safeAnswers[q.id];

    if (q.block === 'chronology') {
      const arr = Array.isArray(ans) ? ans : [];
      q.correctOrder.forEach((id, idx) => {
        if (arr[idx] === id) earned += 1;
      });
    } else if (q.block === 'matching') {
      const map = ans && typeof ans === 'object' ? ans : {};
      Object.entries(q.correctMap || {}).forEach(([leftId, rightId]) => {
        if (map[leftId] === rightId) earned += 1;
      });
    } else if (q.block === 'factcheck') {
      if (typeof ans === 'boolean' && ans === q.correctAnswer) {
        earned = 1;
      }
    } else if (q.block === 'quiz') {
      if (typeof ans === 'number' && ans === q.correctIndex) {
        earned = 2;
      }
    }

    earned = Math.max(0, Math.min(maxPts, earned));
    scoreRaw += earned;
    scoreMax += maxPts;

    if (grTotals[q.gr]) {
      grTotals[q.gr].raw += earned;
      grTotals[q.gr].max += maxPts;
    }

    breakdown.push({
      questionId: q.id,
      block: q.block,
      gr: q.gr,
      earned,
      maxPoints: maxPts,
      isFull: earned === maxPts,
    });
  });

  const gr1Pct = grTotals['ГР1'].max > 0 ? Math.round((grTotals['ГР1'].raw / grTotals['ГР1'].max) * 100) : null;
  const gr2Pct = grTotals['ГР2'].max > 0 ? Math.round((grTotals['ГР2'].raw / grTotals['ГР2'].max) * 100) : null;
  const gr3Pct = grTotals['ГР3'].max > 0 ? Math.round((grTotals['ГР3'].raw / grTotals['ГР3'].max) * 100) : null;
  const score12 = scoreMax > 0 ? calculateGrade12(scoreRaw, scoreMax) : 0;

  return {
    scoreRaw,
    scoreMax,
    score12,
    gr1Pct,
    gr2Pct,
    gr3Pct,
    breakdown,
  };
}

/** Перевіряє, чи надав учень відповідь на конкретне питання */
export function isQuestionAnswered(question, answer) {
  if (!question) return false;
  if (question.block === 'chronology') {
    return Array.isArray(answer) && answer.length === question.correctOrder.length;
  }
  if (question.block === 'matching') {
    if (!answer || typeof answer !== 'object') return false;
    return Object.keys(question.correctMap || {}).every((leftId) => Boolean(answer[leftId]));
  }
  if (question.block === 'factcheck') {
    return typeof answer === 'boolean';
  }
  if (question.block === 'quiz') {
    return typeof answer === 'number';
  }
  return false;
}

/* ===== 6. Безпечний локальний кеш спроби (try/catch) ===== */

export function getAttemptCacheKey(assessmentId, studentId) {
  return `clio_attempt_${assessmentId}_${studentId}`;
}

export function loadLocalAttemptCache(assessmentId, studentId) {
  try {
    const raw = window.localStorage.getItem(getAttemptCacheKey(assessmentId, studentId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      answers: parsed.answers && typeof parsed.answers === 'object' ? parsed.answers : {},
      currentIndex: Number.isFinite(Number(parsed.currentIndex)) ? Number(parsed.currentIndex) : 0,
      pausedMs: Number.isFinite(Number(parsed.pausedMs)) ? Number(parsed.pausedMs) : 0,
      updatedAt: Number.isFinite(Number(parsed.updatedAt)) ? Number(parsed.updatedAt) : 0,
    };
  } catch {
    return null;
  }
}

export function saveLocalAttemptCache(assessmentId, studentId, payload) {
  try {
    const data = {
      answers: payload?.answers && typeof payload.answers === 'object' ? payload.answers : {},
      currentIndex: Number.isFinite(Number(payload?.currentIndex)) ? Number(payload.currentIndex) : 0,
      pausedMs: Number.isFinite(Number(payload?.pausedMs)) ? Number(payload.pausedMs) : 0,
      updatedAt: Date.now(),
    };
    window.localStorage.setItem(getAttemptCacheKey(assessmentId, studentId), JSON.stringify(data));
  } catch {
    // Ігноруємо помилки quota / private mode
  }
}

export function clearLocalAttemptCache(assessmentId, studentId) {
  try {
    window.localStorage.removeItem(getAttemptCacheKey(assessmentId, studentId));
  } catch {
    // Ігноруємо
  }
}
