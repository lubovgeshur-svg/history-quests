import { useEffect, useState } from 'react';

export const CLIO_THEME_KEY = 'clio_theme';
const THEME_EVENT = 'clio-theme-change';

/** Зчитує тему з localStorage (за замовчуванням світла 'light') */
export function getStoredTheme() {
  try {
    return window.localStorage.getItem(CLIO_THEME_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

/** Застосовує тему на <html> та зберігає вибір у localStorage */
export function applyTheme(theme) {
  const next = theme === 'dark' ? 'dark' : 'light';
  try {
    document.documentElement.classList.toggle('dark', next === 'dark');
  } catch {
    // Ігноруємо обмеження середовища
  }
  try {
    window.localStorage.setItem(CLIO_THEME_KEY, next);
  } catch {
    // Ігноруємо приватний режим / переповнення сховища
  }
  try {
    window.dispatchEvent(new CustomEvent(THEME_EVENT, { detail: next }));
  } catch {
    // Ігноруємо старі браузери
  }
  return next;
}

/** Хук перемикання світлої / м'якої темної теми Clio.UA */
export function useClioTheme() {
  const [theme, setTheme] = useState(() => getStoredTheme());

  useEffect(() => {
    try {
      document.documentElement.classList.toggle('dark', theme === 'dark');
    } catch {
      // Ігноруємо
    }
    const onChange = (e) => {
      if (e?.detail === 'dark' || e?.detail === 'light') {
        setTheme(e.detail);
      }
    };
    window.addEventListener(THEME_EVENT, onChange);
    return () => window.removeEventListener(THEME_EVENT, onChange);
  }, [theme]);

  const toggleTheme = () => {
    const next = applyTheme(theme === 'dark' ? 'light' : 'dark');
    setTheme(next);
  };

  return { theme, isDark: theme === 'dark', toggleTheme };
}
