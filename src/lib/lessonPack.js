/**
 * @typedef {Object} LessonPackMeta
 * @property {string} id
 * @property {string} title
 * @property {string} [subject]
 * @property {number} [grade]
 * @property {string} [paragraph]
 * @property {string} [cover] - Опціональний шлях до 16:9 обкладинки (напр. '/covers/p12.jpg')
 * @property {string[]} [gr_focus]
 * @property {number} [estimated_minutes]
 * @property {string} [type]
 */

/** Валідує JSON-пакет уроку Clio.UA 2.0 */
export function parseAndValidateLessonPack(rawText) {
  let obj;
  try {
    obj = typeof rawText === 'string' ? JSON.parse(rawText) : rawText;
  } catch (e) {
    return { ok: false, error: 'Некоректний JSON: ' + e.message };
  }
  if (!obj || typeof obj !== 'object') {
    return { ok: false, error: 'JSON має бути об’єктом.' };
  }
  if (!obj.meta || !obj.meta.id || !obj.meta.title) {
    return { ok: false, error: 'У секції meta обов’язкові поля id та title.' };
  }

  // Підтримка нового типу розминки «Детектор маркерних слів» (type: "marker_detector")
  if (obj.meta.type === 'marker_detector') {
    if (!Array.isArray(obj.items) || obj.items.length === 0) {
      return { ok: false, error: 'Пакет marker_detector має містити непорожній масив items.' };
    }
    for (let i = 0; i < obj.items.length; i += 1) {
      const it = obj.items[i];
      if (!it || typeof it !== 'object') {
        return { ok: false, error: `Елемент items[${i}] має бути об’єктом.` };
      }
      if (!String(it.excerpt || '').trim()) {
        return { ok: false, error: `В items[${i}] відсутній текст джерела (excerpt).` };
      }
      if (!Array.isArray(it.options) || it.options.length < 2) {
        return { ok: false, error: `В items[${i}] потрібно щонайменше 2 варіанти відповіді (options).` };
      }
      if (typeof it.correct !== 'number' || it.correct < 0 || it.correct >= it.options.length) {
        return { ok: false, error: `В items[${i}] поле correct має бути індексом від 0 до ${it.options.length - 1}.` };
      }
    }
    return { ok: true, pack: obj };
  }

  // Підтримка нового типу розминки «НМТ-Снайпер: Візуал за 10 секунд» (type: "visual_sniper")
  if (obj.meta.type === 'visual_sniper') {
    if (!Array.isArray(obj.items) || obj.items.length === 0) {
      return { ok: false, error: 'Пакет visual_sniper має містити непорожній масив items.' };
    }
    for (let i = 0; i < obj.items.length; i += 1) {
      const it = obj.items[i];
      if (!it || typeof it !== 'object') {
        return { ok: false, error: `Елемент items[${i}] має бути об’єктом.` };
      }
      if (!String(it.image || it.image_url || '').trim()) {
        return { ok: false, error: `В items[${i}] відсутнє зображення (image).` };
      }
      if (!Array.isArray(it.options) || it.options.length < 2) {
        return { ok: false, error: `В items[${i}] потрібно щонайменше 2 варіанти відповіді (options).` };
      }
      if (typeof it.correct !== 'number' || it.correct < 0 || it.correct >= it.options.length) {
        return { ok: false, error: `В items[${i}] поле correct має бути індексом від 0 до ${it.options.length - 1}.` };
      }
    }
    return { ok: true, pack: obj };
  }

  // Підтримка нового типу розминки «Логічні пари 4×4» (type: "logic_pairs")
  if (obj.meta.type === 'logic_pairs') {
    if (!Array.isArray(obj.rounds) || obj.rounds.length === 0) {
      return { ok: false, error: 'Пакет logic_pairs має містити непорожній масив rounds.' };
    }
    for (let i = 0; i < obj.rounds.length; i += 1) {
      const r = obj.rounds[i];
      if (!r || !Array.isArray(r.pairs) || r.pairs.length < 2) {
        return { ok: false, error: `У rounds[${i}] потрібно щонайменше 2 пари (pairs).` };
      }
      for (let j = 0; j < r.pairs.length; j += 1) {
        const p = r.pairs[j];
        if (!p || !String(p.left || '').trim() || !String(p.right || '').trim()) {
          return { ok: false, error: `У rounds[${i}].pairs[${j}] потрібні непорожні left та right.` };
        }
      }
    }
    return { ok: true, pack: obj };
  }

  const hasAnyStation =
    obj.warmup ||
    (Array.isArray(obj.flashcards) && obj.flashcards.length > 0) ||
    (obj.sequence_pairs && Array.isArray(obj.sequence_pairs.items)) ||
    (Array.isArray(obj.factcheck) && obj.factcheck.length > 0) ||
    (Array.isArray(obj.quick_quiz) && obj.quick_quiz.length > 0);

  if (!hasAnyStation) {
    return { ok: false, error: 'Пакет не містить жодної станції (warmup, flashcards, sequence_pairs, factcheck або quick_quiz).' };
  }
  return { ok: true, pack: obj };
}

/** Розбирає URL /lesson/:topicId?mode=projector&track=basic */
export function parseLessonRoute() {
  try {
    const m = window.location.pathname.match(/^\/lesson\/([^/]+)\/?$/);
    if (!m) return null;
    const params = new URLSearchParams(window.location.search);
    const track = params.get('track');
    return {
      topicId: decodeURIComponent(m[1]),
      mode: params.get('mode') === 'projector' ? 'projector' : 'student',
      trackLevel: ['basic', 'standard', 'pro'].includes(track) ? track : 'standard',
      isRematch: params.get('rematch') === '1',
    };
  } catch {
    return null;
  }
}

/** Підбирає мікробейдж за зусилля */
export function pickEffortBadge({ factPerfect, pairsPerfect, flashcardsRetries, quizPct }) {
  if (factPerfect && quizPct >= 80) return '🕵️ Детектор фейків';
  if (pairsPerfect) return '🎯 Снайпер дат';
  if (flashcardsRetries >= 2) return '💪 Не здався — пройшов усі картки';
  if (quizPct >= 85) return '🌟 Майстер теми';
  return '🧭 Дослідник історії';
}
