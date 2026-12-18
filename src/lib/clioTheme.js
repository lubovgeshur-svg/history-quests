// Управління скінами Clio.UA (зберігається в localStorage clio_theme_skin)

export const SKIN_KEY = 'clio_theme_skin';

export const SKINS = [
  { id: 'craft', label: 'Козацький Крафт', emoji: '📜' },
  { id: 'winter', label: 'Зимова Казка', emoji: '❄️' },
  { id: 'cyber', label: 'Кібер-Хронос', emoji: '🚀' },
  { id: 'storybook', label: 'Сонячний Сторібук', emoji: '☀️' },
];

export const STATION_META = [
  { id: 1, key: 'warmup', name: 'Іскра Мозку', mascot: 'firefly', mascotName: 'Світлячок Іскорка', icon: '✨' },
  { id: 2, key: 'flashcards', name: 'Скарбниця Пам’яті', mascot: 'owl', mascotName: 'Совеня Кліо', icon: '🦉' },
  { id: 3, key: 'pairs', name: 'Портал Часу', mascot: 'fox', mascotName: 'Лис-Хрононавт Лекс', icon: '🧭' },
  { id: 4, key: 'check', name: 'Детектор Правди', mascot: 'raccoon', mascotName: 'Єнот-Детектив Шерлок', icon: '🔍' },
];

export function loadSkin() {
  try {
    const val = window.localStorage.getItem(SKIN_KEY);
    if (SKINS.some((s) => s.id === val)) return val;
    return 'craft';
  } catch {
    return 'craft';
  }
}

export function saveSkin(skinId) {
  try {
    window.localStorage.setItem(SKIN_KEY, skinId);
  } catch {
    // Ігноруємо помилки приватного режиму
  }
}
