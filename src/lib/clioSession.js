export const STUDENT_SESSION_KEY = 'clio_student_session';

export const EMOJI_GRID = [
  '🦊', '🦉', '🦁', '🐼',
  '⚡', '🔥', '🌟', '🚀',
  '🛡️', '🧭', '🎨', '🏆',
];

export const CLIO_SUBJECTS = [
  'Історія України',
  'Всесвітня історія',
  'ДІС',
  'Громадянська освіта',
];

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

/** Безпечне збереження сесії учня в localStorage */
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
