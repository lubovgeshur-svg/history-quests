// Утиліти для живих командних ігор Clio.UA (Supabase Realtime)

const LIVE_PLAYER_KEY = 'clio_live_player';

export const TEAM_META = {
  red: { id: 'red', label: 'Червоні', emoji: '🔴', bg: 'bg-rose-500', soft: 'bg-rose-50 border-rose-300 text-rose-900', bar: 'from-rose-600 to-rose-400' },
  blue: { id: 'blue', label: 'Сині', emoji: '🔵', bg: 'bg-sky-500', soft: 'bg-sky-50 border-sky-300 text-sky-900', bar: 'from-sky-600 to-sky-400' },
  green: { id: 'green', label: 'Зелені', emoji: '🟢', bg: 'bg-emerald-500', soft: 'bg-emerald-50 border-emerald-300 text-emerald-900', bar: 'from-emerald-600 to-emerald-400' },
};

export const TEAM_IDS = ['red', 'blue', 'green'];

/** Генерує чистий 4-значний PIN живої гри (1000..9999) без пробілів */
export function generateLivePin() {
  return String(Math.floor(1000 + Math.random() * 9000)).replace(/\D/g, '').trim();
}

/** Читає ?pin= або ?code= з window.location.search та резервно з window.location.hash */
export function getLivePinFromUrl() {
  try {
    const searchParams = new URLSearchParams(window.location.search);
    let raw = searchParams.get('pin') || searchParams.get('code') || '';
    if (!raw && window.location.hash && window.location.hash.includes('?')) {
      const hashQuery = window.location.hash.slice(window.location.hash.indexOf('?') + 1);
      const hashParams = new URLSearchParams(hashQuery);
      raw = hashParams.get('pin') || hashParams.get('code') || '';
    }
    return String(raw).replace(/\D/g, '').trim().slice(0, 4);
  } catch {
    return '';
  }
}

/** Розбирає маршрути /live/host/:id, /live/join?pin=XXXX (або ?code=XXXX), /live/play/:id */
export function parseLiveRoute() {
  try {
    const rawPath = window.location.pathname;
    const hashPath = window.location.hash ? window.location.hash.replace(/^#/, '').split('?')[0] : '';
    const path = rawPath.startsWith('/live/') ? rawPath : hashPath.startsWith('/live/') ? hashPath : rawPath;

    const hostMatch = path.match(/^\/live\/host\/([^/]+)\/?$/);
    if (hostMatch) return { view: 'host', sessionId: decodeURIComponent(hostMatch[1]) };

    const playMatch = path.match(/^\/live\/play\/([^/]+)\/?$/);
    if (playMatch) return { view: 'play', sessionId: decodeURIComponent(playMatch[1]) };

    if (path === '/live/join' || path === '/live/join/') {
      return { view: 'join', pin: getLivePinFromUrl() };
    }
    return null;
  } catch {
    return null;
  }
}

/** Збирає запитання для живої гри з factcheck та quick_quiz JSON-пакета */
export function extractLiveQuestions(pack) {
  if (!pack || typeof pack !== 'object') return [];
  const facts = (pack.factcheck || []).map((f, i) => ({
    kind: 'fact',
    id: f.id || `fact-${i}`,
    text: f.statement,
    isFake: Boolean(f.isFake),
    explanation: [f.correction, f.insight].filter(Boolean).join(' '),
    image_url: f.image_url || null,
  }));
  const quizzes = (pack.quick_quiz || []).map((q, i) => ({
    kind: 'quiz',
    id: q.id || `quiz-${i}`,
    text: q.question,
    options: q.options || [],
    correct: q.correct,
    explanation: q.explanation || '',
    image_url: q.image_url || null,
  }));
  return [...facts, ...quizzes];
}

/** Обирає команду з найменшою кількістю гравців */
export function pickBalancedTeam(players = []) {
  const counts = { red: 0, blue: 0, green: 0 };
  players.forEach((p) => {
    if (counts[p.team] !== undefined) counts[p.team] += 1;
  });
  return TEAM_IDS.reduce((best, t) => (counts[t] < counts[best] ? t : best), 'red');
}

/** Безпечні хелпери сховища й ID для Android WebView та вбудованих QR-сканерів */
export function safeStorageGet(key) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function safeStorageSet(key, value) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function safeSessionGet(key) {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return null;
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

export function safeSessionSet(key, value) {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return false;
    window.sessionStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function safeGenerateId() {
  try {
    if (typeof window !== 'undefined' && window.crypto && typeof window.crypto.randomUUID === 'function') {
      return window.crypto.randomUUID();
    }
  } catch {
    // Фолбек для старіших Android WebView / http-контекстів
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function saveLivePlayer(data) {
  try {
    safeStorageSet(LIVE_PLAYER_KEY, JSON.stringify(data));
  } catch {
    // Ігноруємо помилки приватного режиму / Android WebView
  }
}

export function loadLivePlayer(sessionId) {
  try {
    if (typeof window === 'undefined') return null;
    const raw = safeStorageGet(LIVE_PLAYER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.sessionId === sessionId && parsed.playerId) return parsed;
    return null;
  } catch {
    return null;
  }
}
