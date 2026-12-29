// Єдиний прапорець увімкнення сезонного екрана «Зима 2027» (Clio.UA)
export const ENABLE_WINTER_2027 = true;

export const WINTER_HERO_SRC = '/assets/winter/fortress-hero.webp';

export const WINTER_BADGES = [
  { id: 'owl', label: 'Зимова сова', src: '/assets/winter/badge-owl.webp' },
  { id: 'compass', label: 'Компас мандрівника', src: '/assets/winter/badge-compass.webp' },
  { id: 'scroll', label: 'Історичний сувій', src: '/assets/winter/badge-scroll.webp' },
  { id: 'shield', label: 'Козацький щит', src: '/assets/winter/badge-shield.webp' },
];

export function getWinterStorageKeys(studentId) {
  const sid = String(studentId || 'default').trim() || 'default';
  return {
    seenKey: `clio_winter_2027_seen_${sid}`,
    badgeKey: `clio_winter_2027_badge_${sid}`,
  };
}

export function getWinterBadgeById(badgeId) {
  if (!badgeId) return null;
  return WINTER_BADGES.find((b) => b.id === badgeId) || null;
}

export function hasSeenWinterWelcome(studentId) {
  try {
    const { seenKey } = getWinterStorageKeys(studentId);
    return window.localStorage.getItem(seenKey) === '1';
  } catch {
    return false;
  }
}

export function markWinterWelcomeSeen(studentId) {
  try {
    const { seenKey } = getWinterStorageKeys(studentId);
    window.localStorage.setItem(seenKey, '1');
  } catch {
    // Ігноруємо обмеження localStorage
  }
}

export function getWinterBadgeId(studentId) {
  try {
    const { badgeKey } = getWinterStorageKeys(studentId);
    const raw = window.localStorage.getItem(badgeKey);
    return getWinterBadgeById(raw) ? raw : null;
  } catch {
    return null;
  }
}

export function saveWinterBadgeId(studentId, badgeId) {
  const validId = getWinterBadgeById(badgeId) ? badgeId : 'owl';
  try {
    const { seenKey, badgeKey } = getWinterStorageKeys(studentId);
    window.localStorage.setItem(badgeKey, validId);
    window.localStorage.setItem(seenKey, '1');
  } catch {
    // Ігноруємо обмеження localStorage
  }
  return validId;
}
