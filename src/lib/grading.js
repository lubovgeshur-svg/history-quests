// Логіка оцінювання, перенесена з 9klas_vsesvitnya_kvest.html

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

/** Маркер ризику для вчителя */
export function riskFlag(durationSec, tabSwitches) {
  const f = [];
  if (durationSec < 35) f.push(`Дуже швидко (${durationSec}с)`);
  if (tabSwitches >= 3) f.push(`Перемикань вкладок: ${tabSwitches}`);
  return f.length ? f.join('; ') : 'OK';
}
