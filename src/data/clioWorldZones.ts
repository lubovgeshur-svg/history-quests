// Конфігурація 6 висотних зон «Живого Сувою», кольорів класів (5–11) та маршрутів /world/*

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
  labelY: number; // % по вертикалі для бейджа галявини
  slots: { x: number; y: number }[]; // 8–10 зміщених слотів у % на галявині
}

// 6 висотних зон строго знизу-догори
export const WORLD_ZONES: WorldZone[] = [
  {
    id: 'camp',
    order: 1,
    name: 'Табір Вогнища',
    minM: 0,
    maxM: 499,
    labelY: 91,
    slots: [
      { x: 24, y: 84 }, { x: 37, y: 86 }, { x: 50, y: 83 }, { x: 63, y: 86 }, { x: 76, y: 84 },
      { x: 18, y: 88 }, { x: 44, y: 88 }, { x: 57, y: 88 }, { x: 70, y: 88 }, { x: 83, y: 87 },
    ],
  },
  {
    id: 'waterfall',
    order: 2,
    name: 'Водоспад Першоджерел',
    minM: 500,
    maxM: 1299,
    labelY: 75,
    slots: [
      { x: 26, y: 69 }, { x: 39, y: 71 }, { x: 52, y: 68 }, { x: 65, y: 71 }, { x: 77, y: 69 },
      { x: 20, y: 72 }, { x: 46, y: 72 }, { x: 59, y: 72 }, { x: 71, y: 73 },
    ],
  },
  {
    id: 'monoliths',
    order: 3,
    name: 'Долина Монолітів',
    minM: 1300,
    maxM: 2299,
    labelY: 61,
    slots: [
      { x: 25, y: 55 }, { x: 38, y: 57 }, { x: 50, y: 54 }, { x: 63, y: 57 }, { x: 75, y: 55 },
      { x: 19, y: 58 }, { x: 44, y: 58 }, { x: 57, y: 58 }, { x: 69, y: 58 },
    ],
  },
  {
    id: 'pass',
    order: 4,
    name: 'Скельний Перевал',
    minM: 2300,
    maxM: 3399,
    labelY: 47,
    slots: [
      { x: 27, y: 41 }, { x: 40, y: 43 }, { x: 52, y: 40 }, { x: 64, y: 43 }, { x: 75, y: 41 },
      { x: 21, y: 44 }, { x: 46, y: 44 }, { x: 58, y: 44 }, { x: 70, y: 44 },
    ],
  },
  {
    id: 'dawn',
    order: 5,
    name: 'Оглядовий майданчик Світанку',
    minM: 3400,
    maxM: 4399,
    labelY: 32,
    slots: [
      { x: 29, y: 26 }, { x: 41, y: 28 }, { x: 53, y: 25 }, { x: 65, y: 28 }, { x: 75, y: 26 },
      { x: 23, y: 29 }, { x: 47, y: 29 }, { x: 59, y: 29 },
    ],
  },
  {
    id: 'summit',
    order: 6,
    name: 'Вершина Часу',
    minM: 4400,
    maxM: 5000,
    labelY: 18,
    slots: [
      { x: 34, y: 12 }, { x: 45, y: 14 }, { x: 55, y: 11 }, { x: 66, y: 14 },
      { x: 28, y: 15 }, { x: 40, y: 16 }, { x: 60, y: 16 }, { x: 72, y: 15 },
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
