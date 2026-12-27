import { supabase } from './supabase';

/** Повертає множник чесності та охайний бейдж за кількістю перемикань вкладок */
export function getHonestyInfo(tabSwitches = 0) {
  const n = Math.max(0, Number(tabSwitches) || 0);
  if (n === 0) {
    return {
      multiplier: 1.2,
      shortLabel: '×1.2',
      label: 'Чесне сходження ×1.2',
      badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      darkBadgeClass: 'bg-emerald-400/10 text-emerald-400 border-emerald-400/25',
      icon: '🛡️',
      iconKey: 'shield',
    };
  }
  if (n <= 2) {
    return {
      multiplier: 1.0,
      shortLabel: '×1.0',
      label: 'Стандартний темп ×1.0',
      badgeClass: 'bg-amber-50 text-amber-900 border-amber-200',
      darkBadgeClass: 'bg-amber-400/10 text-amber-300 border-amber-400/25',
      icon: '⏱️',
      iconKey: 'clock',
    };
  }
  return {
    multiplier: 0.5,
    shortLabel: '×0.5',
    label: 'Підказка знизила темп ×0.5',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
    darkBadgeClass: 'bg-rose-500/10 text-rose-300 border-rose-500/25',
    icon: '👀',
    iconKey: 'eye',
  };
}

/** Мапить збережений множник honesty_multiplier із БД у бейдж */
export function getHonestyInfoByMultiplier(multiplier) {
  const m = Number(multiplier);
  if (m >= 1.15) return getHonestyInfo(0);
  if (m >= 0.8 || Number.isNaN(m)) return getHonestyInfo(1);
  return getHonestyInfo(3);
}

/** Базові метри: 20 м гарантовано + до 80 м за точність */
export function computeBaseMeters(correct, total) {
  const safeTotal = Math.max(1, Number(total) || 1);
  const safeCorrect = Math.max(0, Math.min(safeTotal, Number(correct) || 0));
  return 20 + Math.round((safeCorrect / safeTotal) * 80);
}

/** Локальний розрахунок висоти (для попереднього перегляду, коли немає clio_students) */
export function computeExpectedMeters(baseMeters, multiplier) {
  return Math.max(0, Math.round((Number(baseMeters) || 0) * (Number(multiplier) || 1)));
}

/**
 * Безпечний виклик RPC award_clio_elevation.
 * Якщо studentId немає (напр. гість або Google-акаунт без clio_students), повертає локальний розрахунок.
 */
export async function awardClioElevation({
  studentId,
  questId,
  baseMeters,
  honestyMultiplier,
  tabSwitches,
  isRematch = false,
}) {
  const fallbackMeters = computeExpectedMeters(baseMeters, honestyMultiplier);
  if (!studentId || !questId) {
    return { awarded: fallbackMeters, persisted: false, error: null };
  }
  try {
    const { data, error } = await supabase.rpc('award_clio_elevation', {
      p_student_id: studentId,
      p_quest_id: String(questId),
      p_base_meters: Math.round(Number(baseMeters) || 0),
      p_honesty_multiplier: Number(honestyMultiplier),
      p_tab_switches: Math.max(0, Number(tabSwitches) || 0),
      p_is_rematch: Boolean(isRematch),
    });

    if (error) {
      return { awarded: fallbackMeters, persisted: false, error: error.message || 'RPC error' };
    }
    return { awarded: Math.max(0, Number(data ?? 0)), persisted: true, error: null };
  } catch (e) {
    return { awarded: fallbackMeters, persisted: false, error: e?.message || 'Network error' };
  }
}

/**
 * Перевіряє, чи доступне 24-годинне «Право на реванш» для завдання.
 * Якщо за останні 24 год уже був запис з is_rematch = true — повертає false.
 */
export async function checkRematchAvailable(studentId, questId) {
  if (!studentId || !questId) return true;
  try {
    const sinceIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { data, error } = await supabase
      .from('clio_elevation_log')
      .select('id, is_rematch')
      .eq('student_id', studentId)
      .eq('quest_id', String(questId))
      .gte('created_at', sinceIso);

    if (error) return true;
    return !(data || []).some((row) => row.is_rematch === true);
  } catch {
    return true;
  }
}
