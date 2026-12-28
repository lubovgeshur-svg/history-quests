// Масштабований реєстр інтерактивних актуалізацій та НМТ-розминок до уроків (Clio.UA)
// Щоб додати HTML-актуалізацію, покладіть файл у public/warmups/ і додайте запис у масив нижче.
import { markerPackToWarmupEntry, VIDLYHA_MARKER_PACK } from './markerDetectorPacks';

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
  markerPackToWarmupEntry(VIDLYHA_MARKER_PACK),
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

/** Розбирає режим перегляду розминки з query-параметра (?mode=projector) */
export function parseWarmupMode() {
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get('mode') === 'projector' ? 'projector' : 'student';
  } catch {
    return 'student';
  }
}
