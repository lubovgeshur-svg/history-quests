import { BookOpen, Compass, Globe, Landmark, Scale } from 'lucide-react';
import { shortSubjectTag } from '../lib/clioSession';

// Усі класи Tailwind прописані статичними рядками (без динамічної інтерполяції),
// щоб Tailwind CSS гарантовано включав їх у фінальний бандл.
const SUBJECT_THEMES = {
  history_ua: {
    key: 'history_ua',
    label: 'Іст. Укр.',
    order: 0,
    Icon: Landmark,
    borderLeftCls: 'border-l-amber-500',
    badgeCls:
      'bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
    gradeAnchorCls:
      'bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
    dotCls: 'bg-amber-500',
    pillActiveCls:
      'bg-amber-50 text-amber-900 border-amber-300 dark:bg-amber-500/20 dark:text-amber-200 dark:border-amber-500/40',
  },
  world_history: {
    key: 'world_history',
    label: 'Всесв.',
    order: 1,
    Icon: Globe,
    borderLeftCls: 'border-l-indigo-500',
    badgeCls:
      'bg-indigo-50 text-indigo-800 border-indigo-200/80 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30',
    gradeAnchorCls:
      'bg-indigo-50 text-indigo-800 border-indigo-200/80 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30',
    dotCls: 'bg-indigo-500',
    pillActiveCls:
      'bg-indigo-50 text-indigo-900 border-indigo-300 dark:bg-indigo-500/20 dark:text-indigo-200 dark:border-indigo-500/40',
  },
  civic: {
    key: 'civic',
    label: 'Гром. осв.',
    order: 2,
    Icon: Scale,
    borderLeftCls: 'border-l-sky-500',
    badgeCls:
      'bg-sky-50 text-sky-800 border-sky-200/80 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30',
    gradeAnchorCls:
      'bg-sky-50 text-sky-800 border-sky-200/80 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30',
    dotCls: 'bg-sky-500',
    pillActiveCls:
      'bg-sky-50 text-sky-900 border-sky-300 dark:bg-sky-500/20 dark:text-sky-200 dark:border-sky-500/40',
  },
  dis: {
    key: 'dis',
    label: 'ДІС',
    order: 3,
    Icon: Compass,
    borderLeftCls: 'border-l-violet-500',
    badgeCls:
      'bg-violet-50 text-violet-800 border-violet-200/80 dark:bg-violet-500/15 dark:text-violet-300 dark:border-violet-500/30',
    gradeAnchorCls:
      'bg-violet-50 text-violet-800 border-violet-200/80 dark:bg-violet-500/15 dark:text-violet-300 dark:border-violet-500/30',
    dotCls: 'bg-violet-500',
    pillActiveCls:
      'bg-violet-50 text-violet-900 border-violet-300 dark:bg-violet-500/20 dark:text-violet-200 dark:border-violet-500/40',
  },
  other: {
    key: 'other',
    label: 'Предмет',
    order: 4,
    Icon: BookOpen,
    borderLeftCls: 'border-l-rose-500',
    badgeCls:
      'bg-rose-50 text-rose-800 border-rose-200/80 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
    gradeAnchorCls:
      'bg-rose-50 text-rose-800 border-rose-200/80 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
    dotCls: 'bg-rose-500',
    pillActiveCls:
      'bg-rose-50 text-rose-900 border-rose-300 dark:bg-rose-500/20 dark:text-rose-200 dark:border-rose-500/40',
  },
};

function matchSubjectKey(text) {
  const normalized = String(text || '').toLowerCase();
  if (!normalized) return null;
  if (/іст\.?\s*укр|історія\s+україни/.test(normalized)) return 'history_ua';
  if (/всесв/.test(normalized)) return 'world_history';
  if (/гром\.?\s*осв|громадянськ/.test(normalized)) return 'civic';
  if (/(^|[\s·,;(\-/])діс($|[\s·,;)\-/])|досліджуємо/.test(normalized)) return 'dis';
  return null;
}

/**
 * Повертає спокійну тему оформлення предмета для класу або назви.
 * Ніколи не використовує emerald (зарезервований для статусів Активний / Live).
 */
export function getSubjectTheme(classObjOrTitle) {
  const rawSubject =
    typeof classObjOrTitle === 'string'
      ? classObjOrTitle
      : String(classObjOrTitle?.subject || '');
  const rawTitle =
    typeof classObjOrTitle === 'string'
      ? classObjOrTitle
      : String(classObjOrTitle?.name || classObjOrTitle?.title || '');

  const matchedKey = matchSubjectKey(rawSubject) || matchSubjectKey(rawTitle);
  if (matchedKey && SUBJECT_THEMES[matchedKey]) {
    return SUBJECT_THEMES[matchedKey];
  }

  return {
    ...SUBJECT_THEMES.other,
    label: shortSubjectTag(rawSubject) || 'Інше',
  };
}
