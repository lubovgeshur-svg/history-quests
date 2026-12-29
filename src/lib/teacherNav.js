// Єдина система URL-навігації Кабінету учителя Clio.UA

export const TEACHER_NAV_STORAGE_KEY = 'clio_teacher_nav_v1';

export const TEACHER_TAB_KEYS = ['lessons', 'journal', 'projector'];

export const SUB_TABS_BY_TAB = {
  lessons: ['topics', 'assessments', 'quests', 'warmups', 'games'],
  journal: [],
  projector: ['map', 'wheel', 'presentations'],
};

export const ARCADE_GAME_KEYS = ['flight', 'duel', 'storm', 'expedition'];

export const DEFAULT_TEACHER_NAV = {
  tab: 'lessons',
  sub: 'topics',
  classId: '',
  game: '',
};

/** Повертає валідний стан навігації вчителя */
export function normalizeTeacherNav(raw = {}) {
  const tab = TEACHER_TAB_KEYS.includes(raw?.tab) ? raw.tab : 'lessons';
  const allowedSubs = SUB_TABS_BY_TAB[tab] || [];
  let sub = '';
  if (allowedSubs.length > 0) {
    sub = allowedSubs.includes(raw?.sub) ? raw.sub : allowedSubs[0];
  }
  const classId = typeof raw?.classId === 'string' ? raw.classId.trim() : '';
  const game = ARCADE_GAME_KEYS.includes(raw?.game) ? raw.game : '';
  return { tab, sub, classId, game };
}

export function loadSavedTeacherNav() {
  try {
    const raw = window.localStorage.getItem(TEACHER_NAV_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_TEACHER_NAV };
    const parsed = JSON.parse(raw);
    return normalizeTeacherNav({
      tab: parsed?.tab,
      sub: parsed?.sub,
      classId: parsed?.classId,
      game: '',
    });
  } catch {
    return { ...DEFAULT_TEACHER_NAV };
  }
}

export function saveTeacherNav({ tab, sub, classId }) {
  try {
    const clean = normalizeTeacherNav({ tab, sub, classId, game: '' });
    window.localStorage.setItem(
      TEACHER_NAV_STORAGE_KEY,
      JSON.stringify({ tab: clean.tab, sub: clean.sub, classId: clean.classId })
    );
  } catch {
    // Ігноруємо обмеження localStorage
  }
}

/** Читає стан з URL query-параметрів (fallback — localStorage, якщо параметрів немає) */
export function readTeacherNavFromUrl() {
  try {
    const params = new URLSearchParams(window.location.search);
    const hasAnyParam =
      params.has('tab') || params.has('sub') || params.has('classId') || params.has('game');
    if (!hasAnyParam) {
      return loadSavedTeacherNav();
    }
    const saved = loadSavedTeacherNav();
    return normalizeTeacherNav({
      tab: params.get('tab') || saved.tab,
      sub: params.get('sub') || '',
      classId: params.has('classId') ? params.get('classId') || '' : saved.classId,
      game: params.get('game') || '',
    });
  } catch {
    return loadSavedTeacherNav();
  }
}

/** Формує чистий URL кабінету учителя */
export function buildTeacherUrl(rawState = {}) {
  const clean = normalizeTeacherNav(rawState);
  const params = new URLSearchParams();
  params.set('tab', clean.tab);
  if (clean.sub) params.set('sub', clean.sub);
  if (clean.classId) params.set('classId', clean.classId);
  if (clean.game) params.set('game', clean.game);
  const qs = params.toString();
  return qs ? `/?${qs}` : '/';
}

/** Синхронізує навігацію в URL та localStorage без зайвих дублів в history */
export function pushTeacherNavToUrl(rawState, { replace = false } = {}) {
  const clean = normalizeTeacherNav(rawState);
  saveTeacherNav(clean);
  const targetUrl = buildTeacherUrl(clean);
  try {
    const currentUrl = `${window.location.pathname}${window.location.search}`;
    if (currentUrl === targetUrl) return clean;
    if (replace) {
      window.history.replaceState({}, '', targetUrl);
    } else {
      window.history.pushState({}, '', targetUrl);
    }
  } catch {
    // Ігноруємо обмеження history API
  }
  return clean;
}
