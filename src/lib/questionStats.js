import { supabase } from './supabase';

/**
 * Тиха фіксація статистики відповіді учня у clio_question_stats (+1 attempts, +1 mistakes при помилці).
 * Ніколи не блокує інтерфейс учня.
 */
export async function recordQuestionStat({ classId, topicId, station, questionId, questionText, isMistake }) {
  if (!classId || !topicId || !questionId) return;
  try {
    const { data: existing } = await supabase
      .from('clio_question_stats')
      .select('id, attempts, mistakes')
      .eq('class_id', classId)
      .eq('topic_id', topicId)
      .eq('question_id', String(questionId))
      .maybeSingle();

    if (existing) {
      await supabase
        .from('clio_question_stats')
        .update({
          attempts: (existing.attempts || 0) + 1,
          mistakes: (existing.mistakes || 0) + (isMistake ? 1 : 0),
          question_text: String(questionText || '').slice(0, 300),
          station,
        })
        .eq('id', existing.id);
    } else {
      await supabase.from('clio_question_stats').insert({
        class_id: classId,
        topic_id: topicId,
        station,
        question_id: String(questionId),
        question_text: String(questionText || '').slice(0, 300),
        attempts: 1,
        mistakes: isMistake ? 1 : 0,
      });
    }
  } catch {
    // Тихо ігноруємо помилки мережі/доступу
  }
}
