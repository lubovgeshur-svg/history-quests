import { useEffect, useRef } from 'react';
import { supabase } from './supabase';
import { riskFlag } from './grading';

/** Повертає перемішаний масив { text, origIdx } для варіантів відповідей */
export function shuffleOptions(options = []) {
  const arr = options.map((text, origIdx) => ({ text, origIdx }));
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** Відстежує час проходження та кількість перемикань вкладок */
export function useActivityTracker(active) {
  const startRef = useRef(Date.now());
  const switchesRef = useRef(0);

  useEffect(() => {
    if (!active) return;
    startRef.current = Date.now();
    switchesRef.current = 0;
    const onVis = () => {
      if (document.hidden) switchesRef.current += 1;
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [active]);

  return () => ({
    durationSec: Math.max(1, Math.round((Date.now() - startRef.current) / 1000)),
    tabSwitches: switchesRef.current,
  });
}

/** Викликає RPC reveal_answers і повертає Map<questionId, answerRow> */
export async function revealAnswers(questionIds) {
  const { data, error } = await supabase.rpc('reveal_answers', { p_question_ids: questionIds });
  if (error) throw error;
  return new Map((data || []).map((r) => [r.id, r]));
}

/** Зберігає результат модуля або підсумкової роботи в таблицю attempts */
export async function saveAttempt({ studentId, questId, scoreGr1, scoreGr2, scoreGr3, grade12, durationSec, tabSwitches, details }) {
  const { data, error } = await supabase
    .from('attempts')
    .insert({
      student_id: studentId,
      quest_id: questId,
      score_gr1: scoreGr1 ?? null,
      score_gr2: scoreGr2 ?? null,
      score_gr3: scoreGr3 ?? null,
      grade12,
      duration_sec: durationSec,
      tab_switches: tabSwitches,
      details: { ...details, risk_flag: riskFlag(durationSec, tabSwitches) },
    })
    .select()
    .single();
  if (error) throw error;
  return data;
}

/** Колір бейджа рівня за 12-бальною шкалою */
export function gradeBadgeClass(g) {
  if (g >= 10) return 'bg-emerald-50 text-emerald-800 border-emerald-200';
  if (g >= 7) return 'bg-sky-50 text-sky-800 border-sky-200';
  if (g >= 4) return 'bg-amber-50 text-amber-800 border-amber-200';
  return 'bg-rose-50 text-rose-800 border-rose-200';
}
