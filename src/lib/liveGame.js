// Утиліти для живих командних ігор Clio.UA (Supabase Realtime)

const LIVE_PLAYER_KEY = 'clio_live_player';

export const TEAM_META = {
  red: { id: 'red', label: 'Червоні', emoji: '🔴', bg: 'bg-rose-500', soft: 'bg-rose-50 border-rose-300 text-rose-900', bar: 'from-rose-600 to-rose-400' },
  blue: { id: 'blue', label: 'Сині', emoji: '🔵', bg: 'bg-sky-500', soft: 'bg-sky-50 border-sky-300 text-sky-900', bar: 'from-sky-600 to-sky-400' },
  green: { id: 'green', label: 'Зелені', emoji: '🟢', bg: 'bg-emerald-500', soft: 'bg-emerald-50 border-emerald-300 text-emerald-900', bar: 'from-emerald-600 to-emerald-400' },
};

export const TEAM_IDS = ['red', 'blue', 'green'];

/** Генерує 4-значний PIN живої гри (1000..9999) */
export function generateLivePin() {
  return String(Math.floor(1000 + Math.random() * 9000));
}

/** Розбирає маршрути /live/host/:id, /live/join?pin=XXXX, /live/play/:id */
export function parseLiveRoute() {
  try {
    const path = window.location.pathname;
    const hostMatch = path.match(/^\/live\/host\/([^/]+)\/?$/);
    if (hostMatch) return { view: 'host', sessionId: decodeURIComponent(hostMatch[1]) };

    const playMatch = path.match(/^\/live\/play\/([^/]+)\/?$/);
    if (playMatch) return { view: 'play', sessionId: decodeURIComponent(playMatch[1]) };

    if (path === '/live/join' || path === '/live/join/') {
      const params = new URLSearchParams(window.location.search);
      return { view: 'join', pin: (params.get('pin') || '').replace(/\D/g, '').slice(0, 4) };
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

export function saveLivePlayer(data) {
  try {
    window.localStorage.setItem(LIVE_PLAYER_KEY, JSON.stringify(data));
  } catch {
    // Ігноруємо помилки приватного режиму
  }
}

export function loadLivePlayer(sessionId) {
  try {
    const raw = window.localStorage.getItem(LIVE_PLAYER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.sessionId === sessionId && parsed.playerId) return parsed;
    return null;
  } catch {
    return null;
  }
}
