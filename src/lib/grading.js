// Логіка оцінювання Clio.UA (НУШ 1–12, сумісна з Квест-Порталом)

/** ГР1: тест із 10 питань → 1–12 (усі правильні = 12) */
export function gradeSingleChoice(correct, total) {
  return Math.max(1, Math.min(12, Math.round((correct / total) * 11) + (correct === total ? 1 : 0)));
}

/** ГР2: фактчекінг. 1 бал за знайдений фейк + 1 бал за правильне виправлення (макс. 8) */
export function gradeFactCheck(points, max = 8) {
  return points === 0 ? 1 : Math.min(12, Math.round((points / max) * 12));
}

/** ГР3: 4 кейси × (1 бал за вибір + до 2 балів за відкриту відповідь) = 12 */
export function gradeCases(points) {
  return Math.max(1, Math.min(12, points));
}

/** Відкрита відповідь: оцінювання за ключовими словами (0–2 бали) */
export function scoreOpenAnswer(text, keywords = []) {
  const clean = (text || '').trim().toLowerCase();
  if (clean.length < 15) return 0;
  const matched = keywords.filter((k) => clean.includes(k.toLowerCase())).length;
  if (matched >= 2) return 2;
  if (matched === 1 || clean.length >= 40) return 1;
  return 0;
}

/** Підсумкова робота: 24 бали → 1–12 */
export function gradeSummative(total24) {
  return total24 === 0 ? 1 : Math.ceil(total24 / 2);
}

/** Формувальний бонус за 2-гу спробу: +1, якщо результат покращився або ≥ 10 */
export function applyRetryBonus(newGrade, prevGrade) {
  if (newGrade > prevGrade || newGrade >= 10) {
    return { grade: Math.min(12, Math.max(newGrade + 1, prevGrade)), bonus: 1 };
  }
  return { grade: Math.max(newGrade, prevGrade), bonus: 0 };
}

export function levelLabel(g) {
  if (g >= 10) return 'Високий';
  if (g >= 7) return 'Достатній';
  if (g >= 4) return 'Середній';
  return 'Початковий';
}

/** Маркер ризику для вчителя (сумісність зі старими квестами) */
export function riskFlag(durationSec, tabSwitches) {
  const f = [];
  if (durationSec < 35) f.push(`Дуже швидко (${durationSec}с)`);
  if (tabSwitches >= 3) f.push(`Перемикань вкладок: ${tabSwitches}`);
  return f.length ? f.join('; ') : 'OK';
}

/* ===== СПРИНТ Б: ЄДИНА УТИЛІТА 12-БАЛЬНОГО АВТООЦІНЮВАННЯ ===== */

/** Перераховує будь-який рахунок у шкільну оцінку 1–12 (НУШ) */
export function calculateGrade12(score, maxScore) {
  const max = Number(maxScore);
  const val = Number(score);
  if (!Number.isFinite(max) || max <= 0) return null;
  if (!Number.isFinite(val) || val <= 0) return 1;
  if (max === 24) {
    return Math.min(12, Math.max(1, Math.ceil(val / 2)));
  }
  return Math.min(12, Math.max(1, Math.round((val / max) * 12)));
}

/** Повертає валідну оцінку 1–12 із запису (або перераховує зі старих полів) */
export function resolveGrade12(record) {
  if (!record || typeof record !== 'object') return null;

  const gNew = Number(record.grade_12);
  if (record.grade_12 !== null && record.grade_12 !== undefined && Number.isFinite(gNew) && gNew >= 1 && gNew <= 12) {
    return Math.round(gNew);
  }

  const gOld = Number(record.grade12);
  if (record.grade12 !== null && record.grade12 !== undefined && Number.isFinite(gOld) && gOld >= 1 && gOld <= 12) {
    return Math.round(gOld);
  }

  if (record.score !== null && record.score !== undefined && Number(record.max_score) > 0) {
    return calculateGrade12(record.score, record.max_score);
  }

  if (record.quiz_score !== null && record.quiz_score !== undefined && Number.isFinite(Number(record.quiz_score))) {
    return calculateGrade12(record.quiz_score, 100);
  }

  return null;
}

/** Кольоровий рівень оцінки 1–12 (Light-First + Soft Dark) */
export function getGradeTone(grade12) {
  const g = Number(grade12);
  if (grade12 === null || grade12 === undefined || !Number.isFinite(g)) {
    return {
      level: 'none',
      label: 'Не оцінено',
      textCls: 'text-slate-400 dark:text-slate-500',
      badgeCls: 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-600',
      dotCls: 'bg-slate-300 dark:bg-slate-600',
    };
  }
  if (g >= 10) {
    return {
      level: 'high',
      label: 'Високий',
      textCls: 'text-emerald-700 dark:text-emerald-400',
      badgeCls: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/30',
      dotCls: 'bg-emerald-500',
    };
  }
  if (g >= 7) {
    return {
      level: 'sufficient',
      label: 'Достатній',
      textCls: 'text-amber-700 dark:text-amber-400',
      badgeCls: 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-500/30',
      dotCls: 'bg-amber-500',
    };
  }
  if (g >= 4) {
    return {
      level: 'medium',
      label: 'Середній',
      textCls: 'text-orange-700 dark:text-orange-400',
      badgeCls: 'bg-orange-50 dark:bg-orange-500/15 text-orange-700 dark:text-orange-400 border-orange-200 dark:border-orange-500/30',
      dotCls: 'bg-orange-500',
    };
  }
  return {
    level: 'initial',
    label: 'Початковий',
    textCls: 'text-rose-700 dark:text-rose-400',
    badgeCls: 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-200 dark:border-rose-500/30',
    dotCls: 'bg-rose-500',
  };
}

/** Оцінка чесності проходження (Антисписування 2.1) */
export function getHonestyStatus(tabSwitches, durationSec, questionCount = 0, grade12 = null) {
  const hasSwitches = tabSwitches !== null && tabSwitches !== undefined && Number.isFinite(Number(tabSwitches));
  const hasDuration = durationSec !== null && durationSec !== undefined && Number.isFinite(Number(durationSec));
  if (!hasSwitches && !hasDuration) return null;

  const switches = hasSwitches ? Math.max(0, Number(tabSwitches)) : 0;
  const duration = hasDuration ? Math.max(0, Number(durationSec)) : null;
  const minExpectedSec = questionCount > 0 ? questionCount * 3 : 20;
  const isHighGrade = grade12 === null || grade12 === undefined || Number(grade12) >= 9;
  const suspiciouslyFast = duration !== null && duration > 0 && duration < minExpectedSec && isHighGrade;

  if (switches >= 3) {
    return {
      status: 'flagged',
      label: 'Ймовірне списування',
      dotCls: 'bg-rose-500',
      textCls: 'text-rose-600 dark:text-rose-400',
      badgeCls: 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-200 dark:border-rose-500/30',
    };
  }
  if (switches >= 1 || suspiciouslyFast) {
    return {
      status: 'warning',
      label: 'Є зауваження',
      dotCls: 'bg-amber-500',
      textCls: 'text-amber-600 dark:text-amber-400',
      badgeCls: 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-500/30',
    };
  }
  return {
    status: 'clean',
    label: 'Чесно',
    dotCls: 'bg-emerald-500',
    textCls: 'text-emerald-600 dark:text-emerald-400',
    badgeCls: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/30',
  };
}

/** Форматує тривалість проходження у вигляді «X хв Y сек» */
export function formatDurationUk(durationSec) {
  if (durationSec === null || durationSec === undefined || !Number.isFinite(Number(durationSec))) {
    return '—';
  }
  const total = Math.max(0, Math.round(Number(durationSec)));
  const min = Math.floor(total / 60);
  const sec = total % 60;
  if (min <= 0) return `${sec} сек`;
  return `${min} хв ${sec} сек`;
}
