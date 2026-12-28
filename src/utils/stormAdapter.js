// Адаптер хвиль для аркадної екшн-гри «ХРОНО-ШТОРМ» (60 FPS Canvas)
import { fetchExpeditionPacks } from './expeditionAdapter';

export const STORM_WORLDS = [
  {
    id: 'archive20',
    label: 'Архів XX ст.',
    shortLabel: 'Архів XX',
    bgTop: '#161412',
    bgBottom: '#0B0C0E',
    gridColor: 'rgba(245, 158, 11, 0.08)',
    laserColor: '#F59E0B',
    laserGlow: 'rgba(245, 158, 11, 0.45)',
    sparkA: '#FDE68A',
    sparkB: '#F59E0B',
    shieldColor: '#F59E0B',
    capsuleBg: 'rgba(24, 22, 20, 0.92)',
    capsuleBorder: 'rgba(245, 158, 11, 0.55)',
    swatch: 'from-stone-500 to-amber-400',
    filmEdges: true,
  },
  {
    id: 'cossack',
    label: 'Козацький Бастіон',
    shortLabel: 'Бастіон',
    bgTop: '#131D3B',
    bgBottom: '#060B18',
    gridColor: 'rgba(251, 146, 60, 0.09)',
    laserColor: '#FB923C',
    laserGlow: 'rgba(251, 146, 60, 0.48)',
    sparkA: '#FDBA74',
    sparkB: '#F97316',
    shieldColor: '#38BDF8',
    capsuleBg: 'rgba(13, 21, 46, 0.92)',
    capsuleBorder: 'rgba(251, 146, 60, 0.55)',
    swatch: 'from-indigo-500 to-orange-400',
    filmEdges: false,
  },
  {
    id: 'olympic',
    label: 'Олімпійський Щит',
    shortLabel: 'Олімп',
    bgTop: '#0D231B',
    bgBottom: '#050B09',
    gridColor: 'rgba(16, 185, 129, 0.1)',
    laserColor: '#10B981',
    laserGlow: 'rgba(16, 185, 129, 0.5)',
    sparkA: '#FCD34D',
    sparkB: '#34D399',
    shieldColor: '#10B981',
    capsuleBg: 'rgba(13, 25, 21, 0.92)',
    capsuleBorder: 'rgba(52, 211, 153, 0.55)',
    swatch: 'from-emerald-500 to-amber-400',
    filmEdges: false,
  },
];

export const STORM_RELAY_PRESETS = ['Авангард', 'Вектор', 'Хроно-Щит', 'Олімп'];

function shuffle(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** Скорочує підпис капсули до 36 символів без розриву слова по можливості */
export function clampCapsuleLabel(raw, maxLen = 36) {
  const clean = String(raw || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  const slice = clean.slice(0, maxLen - 1);
  const lastSpace = slice.lastIndexOf(' ');
  if (lastSpace >= Math.floor(maxLen * 0.55)) {
    return `${slice.slice(0, lastSpace).trim()}…`;
  }
  return `${slice.trim()}…`;
}

function uniqueLabels(list) {
  const seen = new Set();
  const out = [];
  list.forEach((raw) => {
    const clean = clampCapsuleLabel(raw, 36);
    if (!clean) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push(clean);
  });
  return out;
}

function truncatePrompt(raw, maxLen = 135) {
  const clean = String(raw || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  const slice = clean.slice(0, maxLen - 1);
  const sp = slice.lastIndexOf(' ');
  return `${(sp > 50 ? slice.slice(0, sp) : slice).trim()}…`;
}

/**
 * Перетворює будь-який JSON-пакет Clio.UA у масив хвиль { prompt, correct, decoys[] }.
 * Останні 3 хвилі автоматично позначаються isBossWave: true (Хроно-Бос із 3 одиницями броні).
 */
export function buildStormWaves(pack, maxWaves = 12) {
  if (!pack || typeof pack !== 'object') return [];
  const metaType = pack.meta?.type || 'lesson';
  const waves = [];

  // 1. quick_quiz
  if (Array.isArray(pack.quick_quiz)) {
    pack.quick_quiz.forEach((q, idx) => {
      if (!q || !Array.isArray(q.options) || q.options.length < 2) return;
      const cIdx = Number(q.correct);
      if (!Number.isFinite(cIdx) || cIdx < 0 || cIdx >= q.options.length) return;
      const correctRaw = q.options[cIdx];
      const decoysRaw = q.options.filter((_, i) => i !== cIdx);
      const correct = clampCapsuleLabel(correctRaw, 36);
      const decoys = uniqueLabels(decoysRaw)
        .filter((d) => d.toLowerCase() !== correct.toLowerCase())
        .slice(0, 3);
      if (correct && decoys.length >= 1) {
        waves.push({
          id: `qq-${q.id || idx}`,
          prompt: truncatePrompt(q.question),
          correct,
          decoys,
          fullAnswer: String(correctRaw || '').trim(),
          anchor: q.explanation || '',
        });
      }
    });
  }

  // 2. marker_detector
  if (metaType === 'marker_detector' && Array.isArray(pack.items)) {
    pack.items.forEach((it, idx) => {
      if (!it || !Array.isArray(it.options) || it.options.length < 2) return;
      const cIdx = Number(it.correct);
      if (!Number.isFinite(cIdx) || cIdx < 0 || cIdx >= it.options.length) return;
      const correctRaw = it.options[cIdx];
      const correct = clampCapsuleLabel(correctRaw, 36);
      const decoys = uniqueLabels(it.options.filter((_, i) => i !== cIdx))
        .filter((d) => d.toLowerCase() !== correct.toLowerCase())
        .slice(0, 3);
      if (correct && decoys.length >= 1) {
        const shortExcerpt = it.excerpt ? truncatePrompt(it.excerpt, 74) : '';
        waves.push({
          id: `md-${it.id || idx}`,
          prompt: shortExcerpt
            ? `${shortExcerpt} — ${truncatePrompt(it.question, 60)}`
            : truncatePrompt(it.question),
          correct,
          decoys,
          fullAnswer: String(correctRaw || '').trim(),
          anchor: it.nmtTip || '',
        });
      }
    });
  }

  // 3. visual_sniper
  if (metaType === 'visual_sniper' && Array.isArray(pack.items)) {
    pack.items.forEach((it, idx) => {
      if (!it || !Array.isArray(it.options) || it.options.length < 2) return;
      const cIdx = Number(it.correct);
      if (!Number.isFinite(cIdx) || cIdx < 0 || cIdx >= it.options.length) return;
      const correctRaw = it.options[cIdx];
      const correct = clampCapsuleLabel(correctRaw, 36);
      const decoys = uniqueLabels(it.options.filter((_, i) => i !== cIdx))
        .filter((d) => d.toLowerCase() !== correct.toLowerCase())
        .slice(0, 3);
      if (correct && decoys.length >= 1) {
        waves.push({
          id: `vs-${it.id || idx}`,
          prompt: truncatePrompt(
            `${it.category ? `${it.category}: ` : ''}${it.question || 'Визнач правильний варіант'}`
          ),
          correct,
          decoys,
          fullAnswer: String(correctRaw || '').trim(),
          anchor: it.visualAnchor || it.imageCaption || '',
        });
      }
    });
  }

  // 4. factcheck -> 2 капсули: ФАКТ / ФЕЙК
  if (Array.isArray(pack.factcheck)) {
    pack.factcheck.forEach((fc, idx) => {
      if (!fc || !fc.statement) return;
      const isFake = Boolean(fc.isFake);
      waves.push({
        id: `fc-${fc.id || idx}`,
        prompt: truncatePrompt(fc.statement, 120),
        correct: isFake ? 'ФЕЙК' : 'ФАКТ',
        decoys: [isFake ? 'ФАКТ' : 'ФЕЙК'],
        fullAnswer: isFake ? 'ФЕЙК' : 'ФАКТ',
        anchor: [fc.correction, fc.insight].filter(Boolean).join(' '),
      });
    });
  }

  // 5. warmup.three_clues
  if (Array.isArray(pack.warmup?.three_clues)) {
    const clueAnswers = pack.warmup.three_clues.map((c) => c.answer).filter(Boolean);
    const flashFronts = (pack.flashcards || []).map((c) => c.front).filter(Boolean);
    pack.warmup.three_clues.forEach((tc, idx) => {
      if (!tc || !tc.answer) return;
      const correct = clampCapsuleLabel(tc.answer, 36);
      let decoys = [];
      if (Array.isArray(tc.options) && tc.options.length >= 2) {
        decoys = uniqueLabels(tc.options.filter((_, i) => i !== Number(tc.correct)));
      } else {
        decoys = uniqueLabels(shuffle([...clueAnswers, ...flashFronts]));
      }
      decoys = decoys
        .filter((d) => d.toLowerCase() !== correct.toLowerCase())
        .slice(0, 3);
      if (correct && decoys.length >= 1) {
        const hint = Array.isArray(tc.clues) ? tc.clues.slice(0, 2).join(' · ') : '';
        waves.push({
          id: `tc-${tc.id || idx}`,
          prompt: truncatePrompt(hint || 'Вгадай поняття за підказками'),
          correct,
          decoys,
          fullAnswer: String(tc.answer).trim(),
          anchor: tc.explanation || '',
        });
      }
    });
  }

  // 6. Фолбек на flashcards, якщо хвиль замало
  if (waves.length < 4 && Array.isArray(pack.flashcards) && pack.flashcards.length >= 4) {
    const allFronts = pack.flashcards.map((c) => c.front).filter(Boolean);
    pack.flashcards.forEach((fc, idx) => {
      if (!fc || !fc.front || !fc.back) return;
      const correct = clampCapsuleLabel(fc.front, 36);
      const decoys = uniqueLabels(shuffle(allFronts))
        .filter((d) => d.toLowerCase() !== correct.toLowerCase())
        .slice(0, 3);
      if (correct && decoys.length >= 1) {
        waves.push({
          id: `fl-${fc.id || idx}`,
          prompt: truncatePrompt(fc.back, 115),
          correct,
          decoys,
          fullAnswer: String(fc.front).trim(),
          anchor: fc.mnemonic || '',
        });
      }
    });
  }

  // Відбираємо до maxWaves (зберігаючи останні 3 як фінальну фазу Хроно-Боса)
  const limited = waves.length > maxWaves ? shuffle(waves).slice(0, maxWaves) : waves;
  const bossCount = Math.min(3, limited.length);
  return limited.map((w, idx) => ({
    ...w,
    isBossWave: idx >= limited.length - bossCount,
  }));
}

/** Завантажує доступні пакети для гри (опційно відфільтровані за класом) */
export async function fetchStormPacksForGrade(grade = null) {
  const all = await fetchExpeditionPacks();
  const target =
    grade !== null && grade !== undefined && Number.isFinite(Number(grade))
      ? Number(grade)
      : null;

  return all
    .map((entry) => {
      const waves = buildStormWaves(entry.pack);
      return { ...entry, stormWaveCount: waves.length };
    })
    .filter((entry) => entry.stormWaveCount >= 2 && (target === null || Number(entry.grade) === target));
}

/** Формує реальний об'єкт ceremonyData для <OlympicCeremony /> */
export function buildStormCeremonyData({
  mode = 'projector',
  packMeta,
  worldId = 'olympic',
  score = 0,
  correctCount = 0,
  totalWaves = 0,
  maxCombo = 0,
  bossDefeated = false,
  grade12 = null,
  elevationEarned = 0,
  studentName = '',
  relayTeams = null,
  strongestWave = null,
  hardestWave = null,
}) {
  const accuracy = totalWaves > 0 ? Math.round((correctCount / totalWaves) * 100) : 0;
  const themeMap = { archive20: 'archive20', cossack: 'cossack', olympic: 'olympic' };
  const themeId = themeMap[worldId] || 'olympic';
  const gradeLabel = packMeta?.grade ? `${packMeta.grade} клас` : 'Аркада 60 FPS';
  const subjectLabel = packMeta?.subject || 'Історія України';

  if (mode === 'solo') {
    const medalTitle =
      bossDefeated && accuracy >= 85
        ? 'Винищувач Хроно-Боса'
        : maxCombo >= 4
          ? 'Незламна серія'
          : 'Око Снайпера';
    return {
      title: packMeta?.title || 'Хроно-Шторм',
      subtitle: `${gradeLabel} · ${subjectLabel}`,
      variant: 'personal',
      themeId,
      classStats: {
        totalElevation: elevationEarned,
        accuracyPercent: accuracy,
        participantsLabel: 'Соло-режим',
      },
      podium: [
        {
          rank: 1,
          name: studentName || 'Гравець',
          scoreLabel: `${score.toLocaleString('uk-UA')} очок`,
          highlight: `Макс. серія: ×${Math.max(1, maxCombo)}`,
        },
      ],
      nominations: [
        {
          id: 'solo-medal',
          title: medalTitle,
          winnerName: studentName || 'Гравець',
          metric: `Точність: ${accuracy}% (${correctCount}/${totalWaves})`,
          icon: 'target',
          accent: 'emerald',
        },
      ],
      pedagogySummary: {
        strongest: {
          label: strongestWave?.prompt || 'Швидкі влучання',
          stat: `${correctCount} із ${totalWaves} хвиль пройдено`,
        },
        hardestBoss: {
          question: hardestWave?.prompt || 'Фінальна хвиля Хроно-Боса',
          answer: hardestWave?.fullAnswer || '—',
          memoryAnchor: hardestWave?.anchor || 'Спробуй ще раз у темпі «Стандарт», щоб покращити рекорд!',
        },
      },
      personalSummary: {
        studentName: studentName || 'Чемпіон',
        grade12,
        elevationEarned,
        medalTitle,
        rank: accuracy >= 80 ? 1 : accuracy >= 55 ? 2 : 3,
      },
    };
  }

  // Режим Проєктора (Весь клас або Естафета 2–4 команд)
  const isRelay = Array.isArray(relayTeams) && relayTeams.length >= 2;
  const sortedTeams = isRelay
    ? [...relayTeams].sort((a, b) => b.score - a.score || b.hits - a.hits)
    : [];

  const podium = isRelay
    ? sortedTeams.slice(0, 3).map((t, i) => ({
        rank: i + 1,
        name: t.name,
        scoreLabel: `${t.score.toLocaleString('uk-UA')} очок`,
        highlight: `Влучань: ${t.hits}`,
      }))
    : [
        {
          rank: 1,
          name: bossDefeated ? 'Весь клас — Переможці' : 'Штурмовий загін класу',
          scoreLabel: `${score.toLocaleString('uk-UA')} очок`,
          highlight: `Знищено ${correctCount} із ${totalWaves} капсул`,
        },
      ];

  const nominations = isRelay
    ? [
        {
          id: 'st-acc',
          title: 'Залізна точність',
          winnerName: sortedTeams[0]?.name || 'Клас',
          metric: `${accuracy}% спільна точність`,
          icon: 'target',
          accent: 'emerald',
        },
        {
          id: 'st-combo',
          title: 'Незламна серія',
          winnerName: sortedTeams[0]?.name || 'Клас',
          metric: `Комбо до ×${Math.max(1, maxCombo)}`,
          icon: 'flame',
          accent: 'amber',
        },
        {
          id: 'st-boss',
          title: 'Прорив дня',
          winnerName: bossDefeated ? 'Клас здолав Боса!' : sortedTeams[1]?.name || 'Клас',
          metric: bossDefeated ? 'Зруйновано всі 3 бронеплити' : 'Стійкий захист щита',
          icon: 'shield',
          accent: 'sky',
        },
      ]
    : [
        {
          id: 'st-combo',
          title: 'Незламна серія',
          winnerName: 'Увесь клас',
          metric: `Піковий множник ×${Math.max(1, maxCombo)}`,
          icon: 'flame',
          accent: 'amber',
        },
        {
          id: 'st-acc',
          title: 'Залізна точність',
          winnerName: 'Екіпаж турелі',
          metric: `${accuracy}% влучних пострілів`,
          icon: 'target',
          accent: 'emerald',
        },
        {
          id: 'st-shield',
          title: 'Око Снайпера',
          winnerName: bossDefeated ? 'Перемога над Босом' : 'Гідний бій',
          metric: `${score.toLocaleString('uk-UA')} очок на арені`,
          icon: 'eye',
          accent: 'violet',
        },
      ];

  return {
    title: packMeta?.title || 'Хроно-Шторм',
    subtitle: `${gradeLabel} · ${subjectLabel} · ${isRelay ? 'Естафета' : 'Проти Боса'}`,
    variant: 'projector',
    themeId,
    classStats: {
      totalElevation: Math.max(100, Math.round(score / 4)),
      accuracyPercent: accuracy,
      participantsLabel: isRelay
        ? `${relayTeams.length} команд · ${totalWaves} хвиль`
        : `Весь клас · ${totalWaves} хвиль`,
    },
    podium,
    nominations,
    pedagogySummary: {
      strongest: {
        label: strongestWave?.prompt || 'Швидка реакція на хвилі теми',
        stat: `${correctCount} із ${totalWaves} правильних влучань`,
      },
      hardestBoss: {
        question: hardestWave?.prompt || 'Фінальна хвиля Хроно-Боса',
        answer: hardestWave?.fullAnswer || '—',
        memoryAnchor:
          hardestWave?.anchor || 'Розберіть це питання разом із класом для закріплення.',
      },
    },
  };
}
