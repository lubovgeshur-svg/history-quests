export const STUDENT_SESSION_KEY = 'clio_student_session';

export const GRADE_OPTIONS = [5, 6, 7, 8, 9, 10, 11];
export const CLASS_LABELS = GRADE_OPTIONS.map((n) => `${n} клас`);

/** Витягує номер класу (5..11) із будь-якого формату (6, '6-А', '10 клас', '9-Б') */
export function extractGradeNumber(val) {
  if (val === null || val === undefined) return null;
  const m = String(val).match(/\b(1[01]|[5-9])\b/);
  if (m) return Number(m[1]);
  const fallback = String(val).match(/(1[01]|[5-9])/);
  return fallback ? Number(fallback[1]) : null;
}

/** Нормалізує перевірку відповідності елемента (число, рядок, масив, об'єкт) цільовому класу */
export function matchesGrade(item, targetGrade) {
  const target = extractGradeNumber(targetGrade);
  if (!target) return true;
  if (item === null || item === undefined) return false;
  if (typeof item !== 'object') {
    return extractGradeNumber(item) === target;
  }

  const candidates = [];
  if (Array.isArray(item.grades)) candidates.push(...item.grades);
  if (Array.isArray(item.meta?.grades)) candidates.push(...item.meta.grades);
  candidates.push(
    item.grade,
    item.meta?.grade,
    item.class_grade,
    item.class_name
  );

  return candidates.some((c) => extractGradeNumber(c) === target);
}

/** Повертає чисту назву класу без паралелі А/Б: «6 клас», «10 клас» тощо */
export function formatGradeLabel(val) {
  const n = extractGradeNumber(val);
  return n ? `${n} клас` : '';
}

export const CLIO_SUBJECTS = [
  'Історія України',
  'Всесвітня історія',
  'ДІС',
  'Громадянська освіта',
  'Правознавство',
];

/** Скорочена назва предмета для компактних перемикачів */
export function shortSubjectTag(subject) {
  const s = String(subject || '').trim();
  if (!s) return '';
  if (s === 'Історія України') return 'Іст. Укр.';
  if (s === 'Всесвітня історія') return 'Всесв.';
  if (s === 'Громадянська освіта') return 'Гром. осв.';
  if (s === 'Правознавство') return 'Правозн.';
  return s;
}

/** Хешує 4-значний PIN через Web Crypto API (SHA-256 із сіллю studentId) */
export async function hashPin(studentId, pin) {
  const payload = `${String(studentId)}:${String(pin).trim()}`;
  const data = new TextEncoder().encode(payload);
  const digest = await window.crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/** Безпечне читання сесії учня з localStorage */
export function loadStudentSession() {
  try {
    const raw = window.localStorage.getItem(STUDENT_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.studentId && parsed.classId) return parsed;
    return null;
  } catch {
    return null;
  }
}

/** Безпечне збереження сесії учня в localStorage (з sessionVersion) */
export function saveStudentSession(session) {
  try {
    window.localStorage.setItem(STUDENT_SESSION_KEY, JSON.stringify(session));
  } catch {
    // Ігноруємо помилки приватного режиму / квоти
  }
}

/** Безпечне очищення сесії учня */
export function clearStudentSession() {
  try {
    window.localStorage.removeItem(STUDENT_SESSION_KEY);
  } catch {
    // Ігноруємо помилки доступу до localStorage
  }
}

/** Генерує 4-значний цифровий код класу (напр. 6412 для 6 класу) */
export function generateJoinCode(grade) {
  const g = Number(grade);
  if (g >= 5 && g <= 9) {
    const tail = String(Math.floor(Math.random() * 1000)).padStart(3, '0');
    return `${g}${tail}`;
  }
  return String(Math.floor(1000 + Math.random() * 9000));
}

/** Зчитує код класу з URL (?code=XXXX) */
export function getCodeFromUrl() {
  try {
    const params = new URLSearchParams(window.location.search);
    return (params.get('code') || '').toUpperCase().trim();
  } catch {
    return '';
  }
}
