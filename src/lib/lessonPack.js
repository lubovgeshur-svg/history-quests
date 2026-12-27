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
