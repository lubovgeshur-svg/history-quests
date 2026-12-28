// Реєстр босів для режиму «Жива гра — Спільний Бос теми» (Clio.UA)

export const DEFAULT_BOSS_ID = 'chaos-dates';

export const BOSS_ROSTER = {
  'chaos-dates': {
    id: 'chaos-dates',
    name: 'Хаос Дат',
    title: 'Володар Загубленого Часу',
    image: '/assets/bosses/chaos-dates.jpg',
    fallbackImage: '/assets/bosses/chaos-dates.jpeg',
    defeatedImage: '/assets/bosses/chaos-dates-defeated.jpg',
    defeatedFallbackImage: '/assets/bosses/chaos-dates-defeated.jpeg',
    accentColor: '#A855F7',
    secondaryAccent: '#F59E0B',
  },
};

/**
 * Повертає конфіг боса за bossId (дефолт — 'chaos-dates').
 * Опційне overrideName дозволяє підставити назву з поточної сесії Supabase.
 */
export function getBossConfig(bossId, overrideName) {
  const key = bossId && BOSS_ROSTER[bossId] ? bossId : DEFAULT_BOSS_ID;
  const base = BOSS_ROSTER[key];
  const cleanName = typeof overrideName === 'string' ? overrideName.trim() : '';
  return cleanName ? { ...base, name: cleanName } : base;
}
