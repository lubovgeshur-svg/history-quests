// Масштабований реєстр інтерактивних актуалізацій до уроків (Clio.UA)
// Щоб додати нову актуалізацію, покладіть HTML у public/warmups/ і додайте один об'єкт у масив нижче.

export const WARMUPS_REGISTRY = [
  {
    id: '10-klas-p8-unr-1918',
    subject: 'Історія України',
    grade: 10,
    paragraph: '§ 8',
    title: 'Зима 1918: Війна та Незалежність',
    subtitle: 'Перша війна більшовицької Росії з УНР та проголошення незалежності',
    duration: '5–8 хв',
    exercisesCount: 5,
    filePath: '/warmups/10-klas-p8-unr-1918.html',
  },
];

export function findWarmupById(id) {
  return WARMUPS_REGISTRY.find((w) => w.id === id) || null;
}

/** Розбирає публічний маршрут /warmup/:id */
export function parseWarmupRoute() {
  try {
    const m = window.location.pathname.match(/^\/warmup\/([^/]+)\/?$/);
    if (!m) return null;
    return decodeURIComponent(m[1]);
  } catch {
    return null;
  }
}
