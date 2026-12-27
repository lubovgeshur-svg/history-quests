// Чиста утиліта очищення та парсингу списку учнів (Word / Excel / Мрія)

/**
 * Очищає один рядок імені учня:
 * - замінює табуляції (\t з Excel) на пробіл;
 * - видаляє початкову нумерацію ("1. ", "2) ", "10 - ") або маркери ("• ", "— ");
 * - стискає повторні пробіли до одного й обрізає краї.
 */
export function normalizeStudentName(line) {
  return String(line ?? '')
    .replace(/\t+/g, ' ')
    .replace(/^\s*(?:\d+[\.\)\-\s]+|[•\-–—]\s+)/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Розбирає багаторядковий список учнів, видаляє дублі всередині списку
 * та відокремлює учнів, які вже є в обраному класі (регістронезалежно).
 */
export function parseStudentNamesList(rawText, existingNames = []) {
  const existingSet = new Set(
    (existingNames || [])
      .map((name) => normalizeStudentName(name).toLowerCase())
      .filter(Boolean)
  );

  const seenInInput = new Set();
  const newNames = [];
  const duplicateNames = [];

  const lines = String(rawText ?? '').split(/\r?\n/);
  for (const line of lines) {
    const clean = normalizeStudentName(line);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seenInInput.has(key)) continue;
    seenInInput.add(key);

    if (existingSet.has(key)) {
      duplicateNames.push(clean);
    } else {
      newNames.push(clean);
    }
  }

  return {
    newNames,
    duplicateNames,
    totalParsed: newNames.length + duplicateNames.length,
  };
}
