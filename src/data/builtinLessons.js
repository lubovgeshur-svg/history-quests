// Реєстр вбудованих JSON-уроків Clio.UA (з підтримкою 16:9 обкладинок meta.cover)
// Щоб додати p13, p14, p15 — імпортуйте JSON із ./lessons/ і додайте в BUILTIN_LESSON_PACKS.
import grade10HistoryUaP12 from './lessons/grade10-history-ua-p12.json';

export const BUILTIN_LESSON_PACKS = [grade10HistoryUaP12];

export const BUILTIN_LESSON_BY_ID = Object.fromEntries(
  BUILTIN_LESSON_PACKS.filter((p) => p?.meta?.id).map((p) => [p.meta.id, p])
);

/** Повертає вбудований JSON-пакет уроку за topicId (або null) */
export function getBuiltinLessonPack(topicId) {
  if (!topicId) return null;
  return BUILTIN_LESSON_BY_ID[String(topicId)] || null;
}

/** Повертає список вбудованих уроків для обраного класу (5..11) */
export function getBuiltinLessonsForGrade(grade) {
  const g = Number(grade);
  if (!Number.isFinite(g)) return [];
  return BUILTIN_LESSON_PACKS.filter((p) => Number(p?.meta?.grade) === g);
}

/** Повертає { cover, paragraph } із пакета уроку або з реєстру за topicId */
export function getLessonCoverMeta(packOrTopicId) {
  const pack =
    typeof packOrTopicId === 'string'
      ? getBuiltinLessonPack(packOrTopicId)
      : packOrTopicId || null;
  const fallback =
    pack?.meta?.id && BUILTIN_LESSON_BY_ID[pack.meta.id]
      ? BUILTIN_LESSON_BY_ID[pack.meta.id]
      : null;
  const cover = pack?.meta?.cover || fallback?.meta?.cover || null;
  const paragraph = pack?.meta?.paragraph || fallback?.meta?.paragraph || '';
  return { cover, paragraph };
}
