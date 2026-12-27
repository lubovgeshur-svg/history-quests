// Двигун висоти Clio.UA (0–5000 м, 6 станцій, антифармінг delta-only, streak_days)
import { supabase } from './supabase';
import { getZoneForElevation } from '../data/clioWorldZones';

const MAX_ELEVATION = 5000;

const BASE_METERS = {
  lesson: 220,
  game: 100,
  warmup: 70,
};

function resolveQualityFactor(grade12) {
  if (grade12 === null || grade12 === undefined || !Number.isFinite(Number(grade12))) {
    return 1.0;
  }
  const g = Number(grade12);
  if (g >= 10) return 1.2;
  if (g >= 7) return 1.0;
  if (g >= 4) return 0.7;
  return 0.4;
}

function resolveHonestyFactor(honestyStatus) {
  const status = typeof honestyStatus === 'object' && honestyStatus !== null
    ? honestyStatus.status
    : honestyStatus;
  if (status === 'flagged') return 0.35;
  if (status === 'warning') return 0.75;
  return 1.0;
}

function resolveStreakBonus(streakDays) {
  const s = Number(streakDays || 0);
  if (s >= 5) return 30;
  if (s >= 2) return 15;
  return 0;
}

/**
 * Чистий розрахунок метрів сходження за виконану активність.
 */
export function calculateActivityElevation({
  activityType = 'lesson',
  grade12 = null,
  honestyStatus = 'clean',
  streakDays = 0,
}) {
  const base = BASE_METERS[activityType] ?? BASE_METERS.lesson;
  const kQuality = resolveQualityFactor(grade12);
  const streakBonus = resolveStreakBonus(streakDays);
  const kHonesty = resolveHonestyFactor(honestyStatus);
  const rawMeters = Math.max(0, Math.round((base * kQuality + streakBonus) * kHonesty));

  return {
    rawMeters,
    breakdown: { base, kQuality, streakBonus, kHonesty },
  };
}

/** Локальний формат дати YYYY-MM-DD */
function toDateKey(dateLike) {
  try {
    const d = dateLike instanceof Date ? dateLike : new Date(dateLike);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  } catch {
    return '';
  }
}

function computeNextStreak(recentLogs, currentStreak) {
  const safeStreak = Math.max(0, Number(currentStreak) || 0);
  const todayKey = toDateKey(new Date());
  const yDate = new Date();
  yDate.setDate(yDate.getDate() - 1);
  const yesterdayKey = toDateKey(yDate);

  const dateKeys = new Set((recentLogs || []).map((r) => toDateKey(r.created_at)));
  if (dateKeys.has(todayKey)) return Math.max(1, safeStreak);
  if (dateKeys.has(yesterdayKey)) return safeStreak + 1;
  return 1;
}

/**
 * Нараховує висоту учню з антифармінгом (delta-only) та оновленням серії днів.
 * Повністю обгорнуто в try/catch — ніколи не кидає помилку й не ламає оцінювання.
 */
export async function awardStudentElevation({
  studentId,
  activityType = 'lesson',
  sourceId,
  sourceTitle = '',
  grade12 = null,
  honestyStatus = 'clean',
  tabSwitches = 0,
  isRematch = false,
}) {
  const fallbackCalc = calculateActivityElevation({
    activityType,
    grade12,
    honestyStatus,
    streakDays: 0,
  });

  const buildResult = ({
    awardedDelta,
    rawMeters,
    prevElevation,
    newElevation,
    newStreak,
    breakdown,
    persisted,
  }) => {
    const safePrev = Math.max(0, Math.min(MAX_ELEVATION, Number(prevElevation) || 0));
    const safeNew = Math.max(safePrev, Math.min(MAX_ELEVATION, Number(newElevation) || 0));
    const prevStation = getZoneForElevation(safePrev);
    const newStation = getZoneForElevation(safeNew);
    return {
      awardedDelta: Math.max(0, Number(awardedDelta) || 0),
      rawMeters,
      prevElevation: safePrev,
      newElevation: safeNew,
      newStreak: Math.max(0, Number(newStreak) || 0),
      prevStation,
      newStation,
      leveledUp: newStation.id !== prevStation.id,
      isRepeatNoGain: Math.max(0, Number(awardedDelta) || 0) === 0,
      breakdown,
      persisted: Boolean(persisted),
    };
  };

  if (!studentId || !sourceId) {
    return buildResult({
      awardedDelta: fallbackCalc.rawMeters,
      rawMeters: fallbackCalc.rawMeters,
      prevElevation: 0,
      newElevation: fallbackCalc.rawMeters,
      newStreak: 0,
      breakdown: fallbackCalc.breakdown,
      persisted: false,
    });
  }

  try {
    // 1. Читаємо поточний стан учня (НІКОЛИ не чіпаємо pin_hash)
    const { data: studentRow } = await supabase
      .from('clio_students')
      .select('elevation_m, streak_days')
      .eq('id', studentId)
      .maybeSingle();

    const prevElevation = Math.max(0, Number(studentRow?.elevation_m ?? 0));
    const prevStreak = Math.max(0, Number(studentRow?.streak_days ?? 0));

    const { rawMeters, breakdown } = calculateActivityElevation({
      activityType,
      grade12,
      honestyStatus,
      streakDays: prevStreak,
    });

    // 2. Основний шлях — атомарна RPC award_student_elevation_v2
    const { data: rpcData, error: rpcErr } = await supabase.rpc('award_student_elevation_v2', {
      p_student_id: studentId,
      p_source_id: String(sourceId),
      p_activity_type: String(activityType),
      p_source_title: sourceTitle ? String(sourceTitle) : null,
      p_raw_meters: rawMeters,
      p_base_meters: breakdown.base,
      p_honesty_multiplier: breakdown.kHonesty,
      p_tab_switches: Math.max(0, Number(tabSwitches) || 0),
      p_is_rematch: Boolean(isRematch),
    });

    if (!rpcErr && rpcData && typeof rpcData === 'object') {
      return buildResult({
        awardedDelta: rpcData.awarded_delta,
        rawMeters,
        prevElevation: rpcData.prev_elevation ?? prevElevation,
        newElevation: rpcData.new_elevation ?? prevElevation,
        newStreak: rpcData.new_streak ?? prevStreak,
        breakdown,
        persisted: true,
      });
    }

    // 3. Graceful fallback, якщо SQL-міграція ще не запущена
    const [sourceLogRes, recentLogRes] = await Promise.all([
      supabase
        .from('clio_elevation_log')
        .select('meters_awarded')
        .eq('student_id', studentId)
        .eq('quest_id', String(sourceId)),
      supabase
        .from('clio_elevation_log')
        .select('created_at')
        .eq('student_id', studentId)
        .order('created_at', { ascending: false })
        .limit(15),
    ]);

    const alreadyAwarded = (sourceLogRes.data || []).reduce(
      (sum, row) => sum + Math.max(0, Number(row.meters_awarded ?? 0)),
      0
    );
    const awardedDelta = Math.max(
      0,
      Math.min(MAX_ELEVATION - prevElevation, rawMeters - alreadyAwarded)
    );
    const newElevation = Math.min(MAX_ELEVATION, prevElevation + awardedDelta);
    const newStreak =
      awardedDelta > 0
        ? computeNextStreak(recentLogRes.data || [], prevStreak)
        : prevStreak;

    if (awardedDelta > 0) {
      const baseLogPayload = {
        student_id: studentId,
        quest_id: String(sourceId),
        meters_awarded: awardedDelta,
        base_meters: breakdown.base,
        honesty_multiplier: breakdown.kHonesty,
        tab_switches: Math.max(0, Number(tabSwitches) || 0),
        is_rematch: Boolean(isRematch),
      };

      const { error: logErr } = await supabase
        .from('clio_elevation_log')
        .insert({
          ...baseLogPayload,
          activity_type: String(activityType),
          source_title: sourceTitle ? String(sourceTitle) : null,
        });

      if (logErr) {
        await supabase.from('clio_elevation_log').insert(baseLogPayload);
      }

      await supabase
        .from('clio_students')
        .update({ elevation_m: newElevation, streak_days: newStreak })
        .eq('id', studentId);
    }

    return buildResult({
      awardedDelta,
      rawMeters,
      prevElevation,
      newElevation,
      newStreak,
      breakdown,
      persisted: true,
    });
  } catch {
    return buildResult({
      awardedDelta: 0,
      rawMeters: fallbackCalc.rawMeters,
      prevElevation: 0,
      newElevation: 0,
      newStreak: 0,
      breakdown: fallbackCalc.breakdown,
      persisted: false,
    });
  }
}
