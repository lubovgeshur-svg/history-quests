// Конфігурація 6 висотних зон карти сходження 16:9, кольорів класів (5–11) та маршрутів /world/*

export const WORLD_MAP_16X9_SRC = '/clio-world/world-map-16x9.jpg';

export const GRADE_AURA_COLORS: Record<number, string> = {
  5: '#10B981',
  6: '#06B6D4',
  7: '#F59E0B',
  8: '#EA580C',
  9: '#2563EB',
  10: '#9333EA',
  11: '#CA8A04',
};

export function getGradeColor(grade?: number | null): string {
  return GRADE_AURA_COLORS[Number(grade)] || '#0f5c52';
}

export interface WorldZone {
  id: string;
  order: number;
  name: string;
  minM: number;
  maxM: number;
  left: number; // % по горизонталі на 3D-карті 16:9
  top: number; // % по вертикалі на 3D-карті 16:9
  slots: { x: number; y: number }[]; // зміщені слоти у % поруч зі станцією
}

// 6 висотних зон для насиченої 3D-карти /clio-world/world-map-16x9.jpg
export const WORLD_ZONES: WorldZone[] = [
  {
    id: 'camp',
    order: 1,
    name: 'Табір Вогнища',
    minM: 0,
    maxM: 499,
    left: 18,
    top: 83,
    slots: [
      { x: 10, y: 78 }, { x: 17, y: 76 }, { x: 24, y: 78 }, { x: 30, y: 76 },
      { x: 12, y: 73 }, { x: 20, y: 72 }, { x: 28, y: 73 }, { x: 8, y: 75 },
    ],
  },
  {
    id: 'waterfall',
    order: 2,
    name: 'Водоспад Першоджерел',
    minM: 500,
    maxM: 1299,
    left: 25,
    top: 63,
    slots: [
      { x: 16, y: 58 }, { x: 23, y: 56 }, { x: 30, y: 58 }, { x: 35, y: 55 },
      { x: 18, y: 52 }, { x: 26, y: 51 }, { x: 33, y: 52 }, { x: 14, y: 54 },
    ],
  },
  {
    id: 'monoliths',
    order: 3,
    name: 'Долина Монолітів',
    minM: 1300,
    maxM: 2299,
    left: 45,
    top: 56,
    slots: [
      { x: 37, y: 51 }, { x: 44, y: 49 }, { x: 51, y: 51 }, { x: 55, y: 47 },
      { x: 39, y: 45 }, { x: 47, y: 44 }, { x: 53, y: 44 }, { x: 36, y: 47 },
    ],
  },
  {
    id: 'pass',
    order: 4,
    name: 'Скельний Перевал',
    minM: 2300,
    maxM: 3399,
    left: 72,
    top: 62,
    slots: [
      { x: 64, y: 57 }, { x: 71, y: 55 }, { x: 78, y: 57 }, { x: 82, y: 54 },
      { x: 66, y: 51 }, { x: 74, y: 50 }, { x: 80, y: 51 }, { x: 63, y: 53 },
    ],
  },
  {
    id: 'dawn',
    order: 5,
    name: 'Оглядовий майданчик Світанку',
    minM: 3400,
    maxM: 4399,
    left: 61,
    top: 29,
    slots: [
      { x: 52, y: 24 }, { x: 59, y: 22 }, { x: 66, y: 24 }, { x: 71, y: 22 },
      { x: 54, y: 19 }, { x: 62, y: 18 }, { x: 69, y: 19 }, { x: 51, y: 21 },
    ],
  },
  {
    id: 'summit',
    order: 6,
    name: 'Вершина Часу',
    minM: 4400,
    maxM: 5000,
    left: 82,
    top: 15,
    slots: [
      { x: 74, y: 27 }, { x: 81, y: 25 }, { x: 88, y: 27 }, { x: 90, y: 23 },
      { x: 76, y: 31 }, { x: 84, y: 30 }, { x: 72, y: 24 }, { x: 89, y: 31 },
    ],
  },
];

export function getZoneForElevation(elevationM?: number | null): WorldZone {
  const m = Math.max(0, Number(elevationM ?? 0));
  for (let i = WORLD_ZONES.length - 1; i >= 0; i--) {
    if (m >= WORLD_ZONES[i].minM) return WORLD_ZONES[i];
  }
  return WORLD_ZONES[0];
}

export type WorldSpace = 'map' | 'campfire' | 'workshop' | 'tent';

/** Розбирає маршрути /world, /world/campfire, /world/workshop, /world/tent */
export function parseWorldRoute(): WorldSpace | null {
  try {
    const p = window.location.pathname.replace(/\/+$/, '');
    if (p === '/world') return 'map';
    if (p === '/world/campfire') return 'campfire';
    if (p === '/world/workshop') return 'workshop';
    if (p === '/world/tent') return 'tent';
    return null;
  } catch {
    return null;
  }
}
