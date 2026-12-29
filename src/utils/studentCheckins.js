// Утиліти для щоденного емоційного пульсу та формувального «Світлофора розуміння»
// (таблиця clio_student_checkins, Clio.UA)

export const DAILY_INSIGHTS = [
  'Регулярні 10 хвилин дають більше, ніж ніч перед контрольною.',
  'Помилка на тренуванні — це економія балів на контрольній.',
  'Розуміти зв’язки завжди легше, ніж зазубрювати дати.',
  'Твій темп — це теж стратегія.',
  'Чітке питання про незрозуміле скорочує підготовку вдвічі.',
  'Сильне мислення починається з перевірки джерела, а не першого враження.',
  'Один уважно розібраний факт важить більше за десять переглянутих мигцем.',
  'Повертатися до складної теми — нормально, так закріплюється пам’ять.',
  'Контекст пояснює подію краще за найдовший список термінів.',
  'Невеликий крок сьогодні знімає зайвий поспіх завтра.',
  'Справжня впевненість приходить після практики, а не до неї.',
  'Якщо можеш пояснити тему простими словами — ти її вже знаєш.',
  'Пауза для перепочинку допомагає бачити картину цілісно.',
  'Порівняння двох епох завжди відкриває головний зміст теми.',
];

export const MOOD_META = {
  high: {
    label: 'У тонусі',
    rank: 3,
    barCls: 'bg-emerald-500',
    pillCls: 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300',
  },
  mid: {
    label: 'Спокійно',
    rank: 2,
    barCls: 'bg-sky-500',
    pillCls: 'bg-sky-50 dark:bg-sky-500/15 border-sky-200 dark:border-sky-500/35 text-sky-700 dark:text-sky-300',
  },
  low: {
    label: 'Без сил',
    rank: 1,
    barCls: 'bg-amber-500',
    pillCls: 'bg-amber-50 dark:bg-amber-500/15 border-amber-200 dark:border-amber-500/35 text-amber-800 dark:text-amber-300',
  },
};

export const UNDERSTANDING_META = {
  green: {
    label: 'Впевнено',
    pillCls: 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300',
    dotCls: 'bg-emerald-500',
  },
  yellow: {
    label: 'Є питання',
    pillCls: 'bg-amber-50 dark:bg-amber-500/15 border-amber-200 dark:border-amber-500/35 text-amber-800 dark:text-amber-300',
    dotCls: 'bg-amber-500',
  },
  red: {
    label: 'Потрібна допомога',
    pillCls: 'bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/35 text-rose-700 dark:text-rose-300',
    dotCls: 'bg-rose-500',
  },
};

/** Локальна дата у форматі YYYY-MM-DD */
export function getTodayDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Спокійне привітання залежно від часу доби */
export function getTimeGreeting(date = new Date()) {
  const h = date.getHours();
  if (h >= 5 && h < 12) return 'Доброго ранку';
  if (h >= 12 && h < 18) return 'Доброго дня';
  return 'Доброго вечора';
}

/** Детермінований рядок дня за датою YYYY-MM-DD */
export function getDailyInsight(dateKey = getTodayDateKey()) {
  let hash = 0;
  const s = String(dateKey);
  for (let i = 0; i < s.length; i += 1) {
    hash = (hash * 31 + s.charCodeAt(i)) >>> 0;
  }
  return DAILY_INSIGHTS[hash % DAILY_INSIGHTS.length];
}

/** Надійне збереження чек-іну в clio_student_checkins (upsert із безпечним fallback) */
export async function saveStudentCheckin(
  supabase,
  { classId, studentId, checkinDate, kind, level, note = null, existingId = null }
) {
  const cleanNote = typeof note === 'string' && note.trim() ? note.trim().slice(0, 140) : null;
  const payload = {
    class_id: classId,
    student_id: studentId,
    checkin_date: checkinDate,
    kind,
    level,
    note: cleanNote,
  };

  const upsertRes = await supabase
    .from('clio_student_checkins')
    .upsert(payload, { onConflict: 'student_id,checkin_date,kind' })
    .select('*')
    .single();

  if (!upsertRes.error && upsertRes.data) {
    return upsertRes.data;
  }

  if (existingId) {
    const updRes = await supabase
      .from('clio_student_checkins')
      .update({ level, note: cleanNote })
      .eq('id', existingId)
      .select('*')
      .single();
    if (!updRes.error && updRes.data) return updRes.data;
    if (updRes.error) throw updRes.error;
  }

  const insRes = await supabase
    .from('clio_student_checkins')
    .insert(payload)
    .select('*')
    .single();
  if (insRes.error) throw insRes.error;
  return insRes.data;
}
