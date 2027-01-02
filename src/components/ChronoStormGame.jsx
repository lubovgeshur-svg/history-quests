import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Flame,
  Play,
  Shield,
  Snowflake,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { matchesGrade } from '../lib/clioSession';
import { calculateGrade12, resolveGrade12 } from '../lib/grading';
import { awardStudentElevation } from '../lib/elevationEngine';
import OlympicCeremony from './OlympicCeremony';
import {
  buildStormCeremonyData,
  buildStormWaves,
  fetchStormPacksForGrade,
  STORM_RELAY_PRESETS,
  STORM_WORLDS,
} from '../utils/stormAdapter';

const GRADE_FILTERS = ['ALL', 5, 6, 7, 8, 9, 10, 11];
const GLASS_CARD =
  'bg-[#0D1915]/88 backdrop-blur-xl border border-white/10 shadow-[0_20px_50px_-20px_rgba(0,0,0,0.8)]';

// ===== Легкий процедурний синтезатор звуку Web Audio API =====
function createStormAudio() {
  let ctx = null;
  let muted = false;

  const ensureCtx = () => {
    if (muted || typeof window === 'undefined') return null;
    try {
      if (!ctx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return null;
        ctx = new Ctx();
      }
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ctx;
    } catch {
      return null;
    }
  };

  const tone = (c, freq, endFreq, type, dur, peak, offset = 0) => {
    const t = c.currentTime + offset;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(25, endFreq), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  };

  return {
    unlock: () => { ensureCtx(); },
    setMuted: (m) => { muted = Boolean(m); },
    laser: () => {
      const c = ensureCtx();
      if (!c) return;
      try { tone(c, 980, 180, 'sawtooth', 0.14, 0.065); } catch {}
    },
    explosion: (combo = 1) => {
      const c = ensureCtx();
      if (!c) return;
      try {
        const pitchBoost = Math.min(260, (combo - 1) * 42);
        tone(c, 180 + pitchBoost * 0.4, 55, 'triangle', 0.28, 0.12);
        tone(c, 520 + pitchBoost, 840 + pitchBoost, 'sine', 0.22, 0.075, 0.04);
      } catch {}
    },
    shieldHit: () => {
      const c = ensureCtx();
      if (!c) return;
      try {
        tone(c, 150, 48, 'sawtooth', 0.34, 0.11);
        tone(c, 95, 42, 'square', 0.28, 0.05, 0.05);
      } catch {}
    },
    freeze: () => {
      const c = ensureCtx();
      if (!c) return;
      try {
        tone(c, 1480, 520, 'sine', 0.55, 0.085);
        tone(c, 1108, 415, 'triangle', 0.65, 0.06, 0.06);
        tone(c, 740, 290, 'sine', 0.72, 0.055, 0.12);
      } catch {}
    },
  };
}

/** Розбиває слово або рядок без додавання трикрапки */
function splitLongWordNoEllipsis(ctx, word, maxWidth) {
  if (ctx.measureText(word).width <= maxWidth) return [word];
  const parts = [];
  let chunk = '';
  for (const ch of word) {
    const test = chunk + ch;
    if (ctx.measureText(test).width > maxWidth && chunk) {
      parts.push(chunk);
      chunk = ch;
    } else {
      chunk = test;
    }
  }
  if (chunk) parts.push(chunk);
  return parts;
}

/** Переносить текст по словах без обрізання трикрапкою */
function wrapWordsRaw(ctx, text, maxWidth) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [''];
  const tokens = clean.split(' ');
  const lines = [];
  let current = '';

  for (const rawWord of tokens) {
    const subWords = splitLongWordNoEllipsis(ctx, rawWord, maxWidth);
    for (const part of subWords) {
      const test = current ? `${current} ${part}` : part;
      if (ctx.measureText(test).width > maxWidth && current) {
        lines.push(current);
        current = part;
      } else {
        current = test;
      }
    }
  }
  if (current) lines.push(current);
  return lines;
}

/**
 * Автопідбір розміру шрифту (кроком 1px до мінімуму 11.5px) і перенесення до 3–4 рядків
 * БЕЗ жодного обрізання трикрапкою.
 */
function fitWrappedTileText(ctx, text, maxWidth, baseFontSize = 15, minFontSize = 11.5) {
  let fontSize = baseFontSize;
  let lines = [];

  ctx.font = `700 ${fontSize}px Inter, Montserrat, system-ui, sans-serif`;
  lines = wrapWordsRaw(ctx, text, maxWidth);

  while (lines.length > 2 && fontSize > minFontSize) {
    fontSize = Math.max(minFontSize, fontSize - 1);
    ctx.font = `700 ${fontSize}px Inter, Montserrat, system-ui, sans-serif`;
    lines = wrapWordsRaw(ctx, text, maxWidth);
    if (fontSize === minFontSize) break;
  }

  return { fontSize, lines, lineHeight: Math.round(fontSize + 4) };
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export default function ChronoStormGame({
  mode = 'projector',
  activeClassId = '',
  activeClass = null,
  initialPack = null,
  studentSession = null,
  onElevationAwarded,
  onClose,
}) {
  const isSolo = mode === 'solo';

  const [phase, setPhase] = useState('lobby'); // 'lobby' | 'playing' | 'ceremony'
  const [packs, setPacks] = useState([]);
  const [loadingPacks, setLoadingPacks] = useState(!isSolo && !initialPack);
  const [gradeFilter, setGradeFilter] = useState(() =>
    activeClass?.grade ? Number(activeClass.grade) : 'ALL'
  );
  const [selectedTopicId, setSelectedTopicId] = useState(
    () => initialPack?.meta?.id || ''
  );
  const [worldId, setWorldId] = useState('olympic');
  const [udlCalm, setUdlCalm] = useState(false); // 1.6x повільніше
  const [projectorMode, setProjectorMode] = useState('boss'); // 'boss' | 'relay'
  const [relayCount, setRelayCount] = useState(3);
  const [muted, setMuted] = useState(false);

  // Реактивний HUD
  const [hud, setHud] = useState({
    waveIdx: 0,
    totalWaves: 0,
    prompt: '',
    isBossWave: false,
    bossArmor: 3,
    shields: 3,
    score: 0,
    combo: 0,
    ultCharge: 0,
    freezeActive: false,
    activeTeamName: '',
    feedbackAnswer: '',
    feedbackKind: '', // '' | 'miss' | 'hit'
  });

  const [ceremonyData, setCeremonyData] = useState(null);

  const canvasRef = useRef(null);
  const audioRef = useRef(null);
  const rafRef = useRef(null);
  const timersRef = useRef([]);
  const savedRef = useRef(false);

  // Внутрішній мутабельний стан гри для стабільних 60 FPS без зайвих re-render
  const gameRef = useRef({
    running: false,
    width: 800,
    height: 600,
    dpr: 1,
    world: STORM_WORLDS[2],
    waves: [],
    waveIdx: 0,
    capsules: [],
    particles: [],
    lasers: [],
    rings: [],
    floats: [],
    turretAngle: -Math.PI / 2,
    targetAngle: -Math.PI / 2,
    recoil: 0,
    shake: 0,
    redFlash: 0,
    freezeTimer: 0,
    ultCharge: 0,
    shields: 3,
    score: 0,
    combo: 0,
    maxCombo: 0,
    correctCount: 0,
    bossArmor: 3,
    udlCalm: false,
    pausedBetweenWaves: false,
    waveTransitionTimer: 0,
    relayTeams: null,
    activeTeamIdx: 0,
    strongestWave: null,
    hardestWave: null,
    packMeta: null,
  });

  if (!audioRef.current) {
    audioRef.current = createStormAudio();
  }

  const clearAllTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  const schedule = useCallback((fn, ms) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      fn();
    }, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  // Очищення RAF і таймерів при розмонтуванні
  useEffect(() => {
    return () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
      clearAllTimers();
    };
  }, [clearAllTimers]);

  // Завантаження пакетів для Лобі проєктора
  useEffect(() => {
    if (isSolo || initialPack) return undefined;
    let active = true;
    setLoadingPacks(true);
    fetchStormPacksForGrade(null).then((list) => {
      if (!active) return;
      setPacks(list);
      if (list.length > 0) {
        const preferred =
          gradeFilter !== 'ALL'
            ? list.find((p) => matchesGrade(p, gradeFilter)) || list[0]
            : list[0];
        setSelectedTopicId((prev) => prev || preferred.topicId);
      }
      setLoadingPacks(false);
    });
    return () => {
      active = false;
    };
  }, [isSolo, initialPack]);

  const filteredPacks = useMemo(() => {
    if (gradeFilter === 'ALL') return packs;
    return packs.filter((p) => matchesGrade(p, gradeFilter));
  }, [packs, gradeFilter]);

  const activePack = useMemo(() => {
    if (initialPack) return initialPack;
    const found = packs.find((p) => p.topicId === selectedTopicId) || filteredPacks[0] || packs[0];
    return found?.pack || null;
  }, [initialPack, packs, selectedTopicId, filteredPacks]);

  const activeWorld = useMemo(
    () => STORM_WORLDS.find((w) => w.id === worldId) || STORM_WORLDS[2],
    [worldId]
  );

  useEffect(() => {
    gameRef.current.world = activeWorld;
  }, [activeWorld]);

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      audioRef.current?.setMuted(next);
      return next;
    });
  }, []);

  // Спавн капсул для поточної хвилі з адаптивним розміром без обрізання на < 420px
  const spawnWave = useCallback((idx) => {
    const g = gameRef.current;
    const wave = g.waves[idx];
    if (!wave) return;

    const w = g.width;
    const h = g.height;
    const isNarrow = w < 560;
    const labels = [
      { text: wave.correct, isCorrect: true },
      ...wave.decoys.map((d) => ({ text: d, isCorrect: false })),
    ];
    // Перемішуємо порядок капсул
    for (let i = labels.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [labels[i], labels[j]] = [labels[j], labels[i]];
    }

    const count = labels.length;
    const sidePad = isNarrow ? 10 : 28;
    const gap = isNarrow ? 10 : 18;
    const startYBase = wave.isBossWave ? (isNarrow ? 185 : 196) : (isNarrow ? 132 : 148);
    const speedBase = (isNarrow ? 34 : 38) * (wave.isBossWave ? 1.15 : 1) + idx * 1.4;
    const speed = g.udlCalm ? speedBase / 1.6 : speedBase;

    const capsules = labels.map((lb, i) => {
      let cx;
      let cy;
      let capW;
      const capH = isNarrow ? 62 : 70;

      if (isNarrow && count >= 3) {
        // 2 широкі шахові доріжки на смартфоні (< 560px) — достатня ширина навіть на 360px
        const col = i % 2;
        const row = Math.floor(i / 2);
        capW = Math.max(148, Math.floor((w - sidePad * 2 - gap) / 2));
        cx = sidePad + col * (capW + gap) + capW / 2;
        cy = startYBase - row * (capH + 54) - (col === 1 ? 22 : 0);
      } else {
        const usableW = w - sidePad * 2 - gap * (count - 1);
        capW = Math.max(148, Math.min(280, Math.floor(usableW / count)));
        const totalRowW = capW * count + gap * (count - 1);
        const leftEdge = (w - totalRowW) / 2;
        cx = leftEdge + i * (capW + gap) + capW / 2;
        cy = startYBase - (i % 2) * 32 - Math.random() * 14;
      }

      return {
        id: `cap-${idx}-${i}`,
        text: lb.text,
        isCorrect: lb.isCorrect,
        x: cx,
        y: cy,
        w: capW,
        h: capH,
        baseH: capH,
        vy: speed + (i % 2) * 2.5,
        alive: true,
        hitFlash: 0,
      };
    });

    g.capsules = capsules;
    g.waveIdx = idx;
    g.pausedBetweenWaves = false;

    setHud((prev) => ({
      ...prev,
      waveIdx: idx,
      totalWaves: g.waves.length,
      prompt: wave.prompt,
      isBossWave: Boolean(wave.isBossWave),
      bossArmor: g.bossArmor,
      shields: g.shields,
      score: g.score,
      combo: g.combo,
      ultCharge: g.ultCharge,
      freezeActive: g.freezeTimer > 0,
      activeTeamName: g.relayTeams ? g.relayTeams[g.activeTeamIdx]?.name || '' : '',
      feedbackAnswer: '',
      feedbackKind: '',
    }));
  }, []);

  // Завершення гри та збереження (solo -> grading.js + elevationEngine.js + OlympicCeremony personal)
  const finishGame = useCallback(
    async (bossDefeated) => {
      const g = gameRef.current;
      if (!g.running) return;
      g.running = false;
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      clearAllTimers();

      const totalWaves = Math.max(1, g.waves.length);
      const grade12 = calculateGrade12(g.correctCount, totalWaves);
      let elevationEarned = Math.round(g.correctCount * 22 + (bossDefeated ? 60 : 0));

      if (isSolo && studentSession?.studentId && !savedRef.current) {
        savedRef.current = true;
        const rawPackId = String(g.packMeta?.id || 'chronostorm');
        const topicKey = `warmup:storm-${rawPackId}`;
        const pct = Math.round((g.correctCount / totalWaves) * 100);

        try {
          const { data: existing } = await supabase
            .from('clio_lesson_progress')
            .select('*')
            .eq('student_id', studentSession.studentId)
            .eq('topic_id', topicKey)
            .maybeSingle();

          const bestScore = existing?.quiz_score != null ? Math.max(Number(existing.quiz_score), pct) : pct;
          const prevG12 = resolveGrade12(existing);
          const bestG12 = prevG12 != null ? Math.max(Number(prevG12), grade12) : grade12;

          const basePayload = {
            class_id: studentSession.classId,
            student_id: studentSession.studentId,
            topic_id: topicKey,
            completed_stations: [1],
            quiz_score: bestScore,
            badge: 'Хроно-Шторм',
          };
          const extPayload = { ...basePayload, grade_12: bestG12 };
          const { error: uErr } = await supabase
            .from('clio_lesson_progress')
            .upsert(extPayload, { onConflict: 'student_id,topic_id' });
          if (uErr) {
            await supabase
              .from('clio_lesson_progress')
              .upsert(basePayload, { onConflict: 'student_id,topic_id' });
          }
        } catch {
          // Не блокуємо показ результатів
        }

        try {
          const res = await awardStudentElevation({
            studentId: studentSession.studentId,
            activityType: 'game',
            sourceId: `storm:${rawPackId}`,
            sourceTitle: `Хроно-Шторм: ${g.packMeta?.title || rawPackId}`,
            grade12,
            honestyStatus: 'clean',
          });
          if (res?.awardedDelta > 0) elevationEarned = res.awardedDelta;
          if (res?.persisted && (res.awardedDelta > 0 || res.newElevation > 0)) {
            onElevationAwarded?.({
              delta: res.awardedDelta,
              newElevation: res.newElevation,
              newStreak: res.newStreak,
            });
          }
        } catch {
          // Ігноруємо помилку висоти
        }
      }

      const data = buildStormCeremonyData({
        mode: isSolo ? 'solo' : 'projector',
        packMeta: g.packMeta,
        worldId,
        score: g.score,
        correctCount: g.correctCount,
        totalWaves: g.waves.length,
        maxCombo: g.maxCombo,
        bossDefeated,
        grade12,
        elevationEarned,
        studentName: studentSession?.displayName || 'Чемпіон',
        relayTeams: g.relayTeams,
        strongestWave: g.strongestWave,
        hardestWave: g.hardestWave,
      });
      setCeremonyData(data);
      setPhase('ceremony');
    },
    [clearAllTimers, isSolo, studentSession, worldId, onElevationAwarded]
  );

  // Активація Slow-Mo ульти «Заморозка часу» (0.28x на 5 секунд)
  const triggerFreeze = useCallback(() => {
    const g = gameRef.current;
    if (!g.running || g.ultCharge < 100 || g.freezeTimer > 0) return;
    audioRef.current?.unlock();
    audioRef.current?.freeze();
    g.ultCharge = 0;
    g.freezeTimer = 5.0;
    g.rings.push({ x: g.width / 2, y: g.height - 64, r: 24, maxR: Math.max(g.width, g.height), alpha: 0.9, color: '#38BDF8' });
    setHud((prev) => ({ ...prev, ultCharge: 0, freezeActive: true }));
  }, []);

  // Ефект вибуху капсули (35+ іскор)
  const spawnExplosion = useCallback((x, y, isGold) => {
    const g = gameRef.current;
    const count = isGold ? 42 : 24;
    for (let i = 0; i < count; i += 1) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.25;
      const spd = 90 + Math.random() * 260;
      g.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 40,
        life: 0.55 + Math.random() * 0.45,
        maxLife: 1,
        size: isGold ? 2.5 + Math.random() * 4.5 : 2 + Math.random() * 3.5,
        color: isGold ? (i % 2 === 0 ? g.world.sparkA : g.world.sparkB) : '#FB7185',
      });
    }
  }, []);

  // Постріл по капсулі
  const handleShotAt = useCallback(
    (clientX, clientY) => {
      const canvas = canvasRef.current;
      const g = gameRef.current;
      if (!canvas || !g.running || g.pausedBetweenWaves) return;

      audioRef.current?.unlock();
      const rect = canvas.getBoundingClientRect();
      const px = clientX - rect.left;
      const py = clientY - rect.top;

      const turretX = g.width / 2;
      const turretY = g.height - 46;
      const ang = Math.atan2(py - turretY, px - turretX);
      g.targetAngle = Math.max(-Math.PI + 0.16, Math.min(-0.16, ang));
      g.turretAngle = g.targetAngle;
      g.recoil = 12;
      audioRef.current?.laser();

      // Перевіряємо попадання в капсулу
      const hitCap = g.capsules.find(
        (c) =>
          c.alive &&
          px >= c.x - c.w / 2 - 8 &&
          px <= c.x + c.w / 2 + 8 &&
          py >= c.y - c.h / 2 - 8 &&
          py <= c.y + c.h / 2 + 8
      );

      // Лазерний промінь
      g.lasers.push({
        x1: turretX,
        y1: turretY,
        x2: hitCap ? hitCap.x : px,
        y2: hitCap ? hitCap.y : py,
        life: 0.18,
        color: g.world.laserColor,
      });

      if (!hitCap) return;

      const wave = g.waves[g.waveIdx];
      hitCap.alive = false;

      if (hitCap.isCorrect) {
        g.combo += 1;
        g.maxCombo = Math.max(g.maxCombo, g.combo);
        g.correctCount += 1;
        const pts = 100 + Math.min(4, g.combo - 1) * 50;
        g.score += pts;
        g.ultCharge = Math.min(100, g.ultCharge + 35);
        g.shake = Math.max(g.shake, 10);
        g.strongestWave = g.strongestWave || wave;

        if (g.relayTeams) {
          g.relayTeams[g.activeTeamIdx].score += pts;
          g.relayTeams[g.activeTeamIdx].hits += 1;
        }

        if (wave?.isBossWave) {
          g.bossArmor = Math.max(0, g.bossArmor - 1);
        }

        audioRef.current?.explosion(g.combo);
        spawnExplosion(hitCap.x, hitCap.y, true);

        // Ударна хвиля знищує хибні капсули
        g.rings.push({ x: hitCap.x, y: hitCap.y, r: 20, maxR: Math.max(g.width, g.height) * 0.75, alpha: 0.85, color: g.world.sparkA });
        g.capsules.forEach((other) => {
          if (other.alive) {
            other.alive = false;
            spawnExplosion(other.x, other.y, false);
          }
        });

        g.floats.push({
          x: hitCap.x,
          y: hitCap.y - 12,
          text: g.combo >= 2 ? `+${pts} КОМБО ×${g.combo}!` : `+${pts}`,
          life: 1.0,
          color: '#FDE68A',
        });

        g.pausedBetweenWaves = true;
        setHud((prev) => ({
          ...prev,
          score: g.score,
          combo: g.combo,
          ultCharge: g.ultCharge,
          bossArmor: g.bossArmor,
          feedbackAnswer: wave?.fullAnswer || '',
          feedbackKind: 'hit',
        }));

        schedule(() => {
          if (!g.running) return;
          if (g.waveIdx >= g.waves.length - 1 || (wave?.isBossWave && g.bossArmor <= 0)) {
            finishGame(g.bossArmor <= 0);
          } else {
            if (g.relayTeams) {
              g.activeTeamIdx = (g.activeTeamIdx + 1) % g.relayTeams.length;
            }
            spawnWave(g.waveIdx + 1);
          }
        }, 720);
      } else {
        // Хибна капсула — втрата 1 щита + короткий показ правильної відповіді
        g.combo = 0;
        g.shields = Math.max(0, g.shields - 1);
        g.shake = 18;
        g.redFlash = 0.7;
        g.hardestWave = wave;
        audioRef.current?.shieldHit();
        spawnExplosion(hitCap.x, hitCap.y, false);

        g.floats.push({
          x: hitCap.x,
          y: hitCap.y - 10,
          text: 'ПОМИЛКА! -1 ЩИТ',
          life: 1.1,
          color: '#FDA4AF',
        });

        g.pausedBetweenWaves = true;
        setHud((prev) => ({
          ...prev,
          combo: 0,
          shields: g.shields,
          feedbackAnswer: wave?.fullAnswer || wave?.correct || '',
          feedbackKind: 'miss',
        }));

        schedule(() => {
          if (!g.running) return;
          if (g.shields <= 0) {
            finishGame(false);
          } else if (g.waveIdx >= g.waves.length - 1) {
            finishGame(g.bossArmor <= 0);
          } else {
            if (g.relayTeams) {
              g.activeTeamIdx = (g.activeTeamIdx + 1) % g.relayTeams.length;
            }
            spawnWave(g.waveIdx + 1);
          }
        }, 1600);
      }
    },
    [spawnExplosion, schedule, spawnWave, finishGame]
  );

  // Старт ігрового циклу 60 FPS
  const startGame = useCallback(() => {
    if (!activePack) return;
    const waves = buildStormWaves(activePack);
    if (waves.length === 0) return;

    audioRef.current?.unlock();
    clearAllTimers();
    savedRef.current = false;

    const g = gameRef.current;
    g.waves = waves;
    g.waveIdx = 0;
    g.world = activeWorld;
    g.udlCalm = udlCalm;
    g.shields = 3;
    g.score = 0;
    g.combo = 0;
    g.maxCombo = 0;
    g.correctCount = 0;
    g.ultCharge = 0;
    g.freezeTimer = 0;
    g.bossArmor = Math.min(3, waves.filter((w) => w.isBossWave).length || 3);
    g.particles = [];
    g.lasers = [];
    g.rings = [];
    g.floats = [];
    g.strongestWave = null;
    g.hardestWave = null;
    g.packMeta = activePack.meta || {};
    g.relayTeams =
      !isSolo && projectorMode === 'relay'
        ? Array.from({ length: relayCount }, (_, i) => ({
            name: STORM_RELAY_PRESETS[i] || `Команда ${i + 1}`,
            score: 0,
            hits: 0,
          }))
        : null;
    g.activeTeamIdx = 0;
    g.running = true;

    setPhase('playing');
  }, [activePack, activeWorld, udlCalm, isSolo, projectorMode, relayCount, clearAllTimers]);

  // Ініціалізація Canvas і головний цикл 60 FPS при вході у phase === 'playing'
  useEffect(() => {
    if (phase !== 'playing') return undefined;
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const g = gameRef.current;

    const resize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      g.width = w;
      g.height = h;
      g.dpr = dpr;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);
    spawnWave(0);

    let lastTime = performance.now();
    const tick = (now) => {
      const rawDt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      const timeScale = g.freezeTimer > 0 ? 0.28 : 1.0;
      const dt = rawDt * timeScale;

      if (g.freezeTimer > 0) {
        g.freezeTimer = Math.max(0, g.freezeTimer - rawDt);
        if (g.freezeTimer === 0) {
          setHud((prev) => ({ ...prev, freezeActive: false }));
        }
      }

      g.recoil = Math.max(0, g.recoil - rawDt * 60);
      g.shake = Math.max(0, g.shake - rawDt * 42);
      g.redFlash = Math.max(0, g.redFlash - rawDt * 2.1);
      g.turretAngle += (g.targetAngle - g.turretAngle) * Math.min(1, rawDt * 18);

      const w = g.width;
      const h = g.height;
      const shieldY = h - 78;

      // Рух капсул + перевірка зіткнення зі щитом
      if (!g.pausedBetweenWaves) {
        let missedCorrect = false;
        g.capsules.forEach((cap) => {
          if (!cap.alive) return;
          cap.y += cap.vy * dt;
          if (cap.y + cap.h / 2 >= shieldY) {
            cap.alive = false;
            spawnExplosion(cap.x, shieldY, false);
            if (cap.isCorrect) missedCorrect = true;
          }
        });

        if (missedCorrect) {
          const wave = g.waves[g.waveIdx];
          g.combo = 0;
          g.shields = Math.max(0, g.shields - 1);
          g.shake = 20;
          g.redFlash = 0.78;
          g.hardestWave = wave;
          g.pausedBetweenWaves = true;
          audioRef.current?.shieldHit();
          setHud((prev) => ({
            ...prev,
            combo: 0,
            shields: g.shields,
            feedbackAnswer: wave?.fullAnswer || wave?.correct || '',
            feedbackKind: 'miss',
          }));
          schedule(() => {
            if (!g.running) return;
            if (g.shields <= 0) finishGame(false);
            else if (g.waveIdx >= g.waves.length - 1) finishGame(g.bossArmor <= 0);
            else {
              if (g.relayTeams) g.activeTeamIdx = (g.activeTeamIdx + 1) % g.relayTeams.length;
              spawnWave(g.waveIdx + 1);
            }
          }, 1600);
        }
      }

      // ===== МАЛЮВАННЯ =====
      ctx.save();
      if (g.shake > 0.4) {
        const sx = (Math.random() - 0.5) * g.shake;
        const sy = (Math.random() - 0.5) * g.shake;
        ctx.translate(sx, sy);
      }

      // Фон світу
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, g.world.bgTop);
      bg.addColorStop(1, g.world.bgBottom);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Сітка арени
      ctx.strokeStyle = g.world.gridColor;
      ctx.lineWidth = 1;
      const step = w < 560 ? 38 : 56;
      for (let gx = 0; gx < w; gx += step) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, h);
        ctx.stroke();
      }
      for (let gy = 0; gy < h; gy += step) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(w, gy);
        ctx.stroke();
      }

      // Перфорація кіноплівки для світу «Архів XX ст.»
      if (g.world.filmEdges && w >= 600) {
        ctx.fillStyle = 'rgba(0,0,0,0.4)';
        ctx.fillRect(0, 0, 26, h);
        ctx.fillRect(w - 26, 0, 26, h);
        ctx.fillStyle = 'rgba(245,158,11,0.18)';
        for (let py = 14; py < h; py += 42) {
          ctx.fillRect(6, py, 14, 22);
          ctx.fillRect(w - 20, py, 14, 22);
        }
      }

      // Фінальний Хроно-Бос (3 одиниці броні)
      const activeWave = g.waves[g.waveIdx];
      if (activeWave?.isBossWave) {
        const bx = w / 2;
        const by = w < 560 ? 152 : 162;
        const bw = Math.min(220, w * 0.56);
        drawRoundedRect(ctx, bx - bw / 2, by - 16, bw, 32, 12);
        ctx.fillStyle = 'rgba(127, 29, 29, 0.72)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.75)';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.font = '800 11px Montserrat, Inter, sans-serif';
        ctx.fillStyle = '#FDE68A';
        ctx.textAlign = 'center';
        ctx.fillText('ХРОНО-БОС • БРОНЯ', bx, by - 4);

        const segW = (bw - 40) / 3;
        for (let s = 0; s < 3; s += 1) {
          const sx = bx - bw / 2 + 12 + s * (segW + 8);
          ctx.fillStyle = s < g.bossArmor ? '#F59E0B' : 'rgba(255,255,255,0.14)';
          ctx.fillRect(sx, by + 3, segW, 7);
        }
      }

      // Капсули з автопідбором шрифту (15px -> 11.5px) і адаптивною висотою без трикрапки
      const baseFontSize = w < 560 ? 15 : 17;
      const paddingX = w < 420 ? 10 : 12;
      const paddingY = 10;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      g.capsules.forEach((cap) => {
        if (!cap.alive) return;
        const fitted = fitWrappedTileText(
          ctx,
          cap.text,
          Math.max(96, cap.w - paddingX * 2),
          baseFontSize,
          11.5
        );
        const baseHeight = cap.baseH || 62;
        const tileHeight = Math.max(
          baseHeight,
          fitted.lines.length * fitted.lineHeight + paddingY * 2
        );
        cap.h = tileHeight;

        const x = cap.x - cap.w / 2;
        const y = cap.y - cap.h / 2;

        drawRoundedRect(ctx, x, y, cap.w, cap.h, 16);
        ctx.fillStyle = g.world.capsuleBg;
        ctx.fill();
        ctx.strokeStyle = g.freezeTimer > 0 ? 'rgba(56,189,248,0.85)' : g.world.capsuleBorder;
        ctx.lineWidth = 2.2;
        ctx.stroke();

        // Верхній акцентний блік капсули
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        drawRoundedRect(ctx, x + 6, y + 4, cap.w - 12, 8, 4);
        ctx.fill();

        ctx.font = `700 ${fitted.fontSize}px Inter, Montserrat, system-ui, sans-serif`;
        ctx.fillStyle = '#F8FAFC';
        const startY = cap.y - ((fitted.lines.length - 1) * fitted.lineHeight) / 2;
        fitted.lines.forEach((ln, lineIdx) => {
          ctx.fillText(ln, cap.x, startY + lineIdx * fitted.lineHeight);
        });
      });

      // Ударні хвилі
      for (let i = g.rings.length - 1; i >= 0; i -= 1) {
        const ring = g.rings[i];
        ring.r += (ring.maxR - ring.r) * 0.14 + 8;
        ring.alpha *= 0.91;
        if (ring.alpha < 0.02) {
          g.rings.splice(i, 1);
          continue;
        }
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
        ctx.strokeStyle = ring.color;
        ctx.globalAlpha = ring.alpha;
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // Лазерні промені
      for (let i = g.lasers.length - 1; i >= 0; i -= 1) {
        const l = g.lasers[i];
        l.life -= rawDt;
        if (l.life <= 0) {
          g.lasers.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = Math.min(1, l.life * 6);
        ctx.strokeStyle = l.color;
        ctx.lineWidth = 7;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(l.x1, l.y1);
        ctx.lineTo(l.x2, l.y2);
        ctx.stroke();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2.4;
        ctx.stroke();
        ctx.restore();
      }

      // Іскри вибухів
      for (let i = g.particles.length - 1; i >= 0; i -= 1) {
        const p = g.particles[i];
        p.x += p.vx * rawDt;
        p.y += p.vy * rawDt;
        p.vy += 260 * rawDt;
        p.life -= rawDt;
        if (p.life <= 0) {
          g.particles.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Лінія енергощита
      ctx.strokeStyle = g.world.shieldColor;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, shieldY);
      ctx.lineTo(w, shieldY);
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Лазерна турель із віддачею ствола
      const tx = w / 2;
      const ty = h - 46;
      ctx.save();
      ctx.translate(tx, ty);
      ctx.rotate(g.turretAngle);
      ctx.fillStyle = '#E2E8F0';
      drawRoundedRect(ctx, -g.recoil + 4, -7, 36, 14, 5);
      ctx.fill();
      ctx.fillStyle = g.world.laserColor;
      ctx.fillRect(28 - g.recoil, -4, 12, 8);
      ctx.restore();

      ctx.beginPath();
      ctx.arc(tx, ty, 24, 0, Math.PI * 2);
      ctx.fillStyle = '#0D1915';
      ctx.fill();
      ctx.strokeStyle = g.world.laserColor;
      ctx.lineWidth = 3;
      ctx.stroke();

      // Спливаючий текст (+200 КОМБО ×3!)
      ctx.font = '900 19px Montserrat, Inter, sans-serif';
      ctx.textAlign = 'center';
      for (let i = g.floats.length - 1; i >= 0; i -= 1) {
        const f = g.floats[i];
        f.y -= 52 * rawDt;
        f.life -= rawDt;
        if (f.life <= 0) {
          g.floats.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = Math.max(0, Math.min(1, f.life));
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, f.x, f.y);
      }
      ctx.globalAlpha = 1;

      // Крижаний відтінок ульти «Заморозка часу»
      if (g.freezeTimer > 0) {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
        ctx.fillRect(0, 0, w, h);
      }

      // Червоний спалах при промаху / ударі по щиту
      if (g.redFlash > 0.01) {
        ctx.fillStyle = `rgba(225, 29, 72, ${g.redFlash * 0.36})`;
        ctx.fillRect(0, 0, w, h);
      }

      ctx.restore();

      if (g.running) {
        rafRef.current = window.requestAnimationFrame(tick);
      }
    };

    rafRef.current = window.requestAnimationFrame(tick);

    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      window.removeEventListener('resize', resize);
    };
  }, [phase, spawnWave, spawnExplosion, schedule, finishGame]);

  // Клавіатурні скорочення (Space — Заморозка часу, M — Mute, Esc — вихід)
  useEffect(() => {
    if (phase !== 'playing') return undefined;
    const onKey = (e) => {
      if (e.defaultPrevented) return;
      if (e.key === 'Escape') {
        onClose?.();
      } else if (e.code === 'Space') {
        e.preventDefault();
        triggerFreeze();
      } else if (e.code === 'KeyM' || String(e.key || '').toLowerCase() === 'm') {
        e.preventDefault();
        toggleMute();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, onClose, triggerFreeze, toggleMute]);

  // ===== ФАЗА 3: Олімпійський Фінал =====
  if (phase === 'ceremony' && ceremonyData) {
    return <OlympicCeremony {...ceremonyData} onClose={onClose} />;
  }

  // ===== ФАЗА 1: ЛОБІ =====
  if (phase === 'lobby') {
    return (
      <div
        className="fixed inset-0 z-[100] h-[100dvh] w-full overflow-hidden bg-[#112A24] text-slate-50 flex flex-col font-sans"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
        role="dialog"
        aria-modal="true"
        aria-label="Хроно-Шторм"
      >
        <div
          className="pointer-events-none absolute inset-0"
          style={{ background: `radial-gradient(circle at 50% 25%, ${activeWorld.bgTop}, ${activeWorld.bgBottom})` }}
        />

        <header className="relative z-10 shrink-0 h-14 px-4 sm:px-6 border-b border-white/10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-300 flex items-center justify-center shrink-0">
              <Zap size={17} strokeWidth={1.75} />
            </div>
            <span className="font-display text-sm sm:text-base font-black uppercase tracking-wider text-amber-300 truncate">
              Хроно-Шторм
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрити"
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center transition"
          >
            <X size={16} strokeWidth={1.75} />
          </button>
        </header>

        <main className="relative z-10 flex-1 min-h-0 overflow-y-auto px-4 py-5 flex flex-col items-center">
          <div className={`my-auto w-full ${isSolo ? 'max-w-md' : 'max-w-4xl'} rounded-3xl p-5 sm:p-6 space-y-5 ${GLASS_CARD}`}>
            <div className="space-y-1 text-center">
              <h1 className="font-display text-2xl sm:text-3xl font-black text-white">
                {activePack?.meta?.title || 'Аркадна арена 60 FPS'}
              </h1>
              <p className="text-xs sm:text-sm text-slate-300">
                Збивай правильні капсули, заряджай «Заморозку часу» й здолай Хроно-Боса
              </p>
            </div>

            {!isSolo && !initialPack && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-display text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                    Тема гри
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {GRADE_FILTERS.map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setGradeFilter(g)}
                        className={`px-2 py-0.5 rounded-lg text-[11px] font-bold transition ${
                          gradeFilter === g
                            ? 'bg-emerald-500 text-slate-950'
                            : 'bg-white/10 text-slate-300 hover:bg-white/20'
                        }`}
                      >
                        {g === 'ALL' ? 'Усі' : g}
                      </button>
                    ))}
                  </div>
                </div>

                {loadingPacks ? (
                  <div className="py-6 text-center text-xs text-slate-300">Завантажуємо теми…</div>
                ) : (
                  <div className="max-h-44 overflow-y-auto space-y-1.5 pr-1">
                    {filteredPacks.map((entry) => {
                      const selected = activePack?.meta?.id === entry.topicId;
                      return (
                        <button
                          key={entry.topicId}
                          type="button"
                          onClick={() => setSelectedTopicId(entry.topicId)}
                          className={`w-full text-left px-3.5 py-2.5 rounded-xl border transition flex items-center justify-between gap-2 ${
                            selected
                              ? 'border-amber-400 bg-amber-500/15'
                              : 'border-white/10 bg-white/[0.03] hover:border-white/25'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-xs sm:text-sm font-bold text-white truncate">{entry.title}</div>
                            <div className="text-[11px] text-slate-400">{entry.grade} клас · {entry.kindLabel}</div>
                          </div>
                          <span className="shrink-0 text-xs font-mono font-bold text-emerald-300">
                            {entry.stormWaveCount} хв.
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* 3 світи */}
            <div className="space-y-2">
              <div className="font-display text-xs font-extrabold uppercase tracking-wider text-slate-300">
                Світ арени
              </div>
              <div className="grid grid-cols-3 gap-2">
                {STORM_WORLDS.map((wItem) => (
                  <button
                    key={wItem.id}
                    type="button"
                    onClick={() => setWorldId(wItem.id)}
                    className={`p-2.5 rounded-xl border transition text-center space-y-1.5 ${
                      worldId === wItem.id
                        ? 'border-amber-400 bg-white/15 text-white'
                        : 'border-white/10 bg-white/[0.04] text-slate-300 hover:border-white/25'
                    }`}
                  >
                    <div className={`h-2.5 rounded-full bg-gradient-to-r ${wItem.swatch}`} />
                    <div className="text-[11px] font-bold truncate">{wItem.shortLabel}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Швидкість: Стандарт / UDL Спокійний темп */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setUdlCalm(false)}
                className={`py-2.5 px-3 rounded-xl border text-xs font-bold transition ${
                  !udlCalm
                    ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                    : 'border-white/10 bg-white/[0.04] text-slate-300'
                }`}
              >
                Стандарт
              </button>
              <button
                type="button"
                onClick={() => setUdlCalm(true)}
                className={`py-2.5 px-3 rounded-xl border text-xs font-bold transition ${
                  udlCalm
                    ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                    : 'border-white/10 bg-white/[0.04] text-slate-300'
                }`}
              >
                UDL Спокійний темп
              </button>
            </div>

            {/* Режим на Проєкторі: Весь клас проти Боса / Естафета 2–4 команд */}
            {!isSolo && (
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setProjectorMode('boss')}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition ${
                      projectorMode === 'boss'
                        ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                        : 'border-white/10 bg-white/[0.04] text-slate-300'
                    }`}
                  >
                    <Shield size={14} strokeWidth={1.75} />
                    <span>Весь клас проти Боса</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setProjectorMode('relay')}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition ${
                      projectorMode === 'relay'
                        ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                        : 'border-white/10 bg-white/[0.04] text-slate-300'
                    }`}
                  >
                    <Users size={14} strokeWidth={1.75} />
                    <span>Естафета команд</span>
                  </button>
                </div>

                {projectorMode === 'relay' && (
                  <div className="flex items-center justify-center gap-2 pt-1">
                    <span className="text-xs text-slate-300">Кількість команд:</span>
                    {[2, 3, 4].map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setRelayCount(c)}
                        className={`w-8 h-8 rounded-lg font-display text-xs font-black transition ${
                          relayCount === c
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-white/10 text-slate-300'
                        }`}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              disabled={!activePack}
              onClick={startGame}
              className="w-full min-h-[50px] rounded-2xl bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-slate-950 font-display text-base font-black uppercase tracking-wider inline-flex items-center justify-center gap-2 transition"
            >
              <Play size={18} strokeWidth={2.2} />
              <span>Почати бій</span>
            </button>
          </div>
        </main>
      </div>
    );
  }

  // ===== ФАЗА 2: 60 FPS CANVAS =====
  const ultReady = hud.ultCharge >= 100 && !hud.freezeActive;

  return (
    <div
      className="fixed inset-0 z-[100] h-[100dvh] w-full overflow-hidden bg-[#112A24] text-slate-50 select-none font-sans"
      role="dialog"
      aria-modal="true"
      aria-label="Хроно-Шторм — Ігрова арена"
    >
      <canvas
        ref={canvasRef}
        onPointerMove={(e) => {
          const g = gameRef.current;
          const rect = e.currentTarget.getBoundingClientRect();
          const ang = Math.atan2(e.clientY - rect.top - (g.height - 46), e.clientX - rect.left - g.width / 2);
          g.targetAngle = Math.max(-Math.PI + 0.16, Math.min(-0.16, ang));
        }}
        onPointerDown={(e) => handleShotAt(e.clientX, e.clientY)}
        className="absolute inset-0 w-full h-full touch-none cursor-crosshair"
      />

      {/* Компактний верхній HUD */}
      <div
        className="pointer-events-none fixed top-0 inset-x-0 z-10 p-2.5 sm:p-4 space-y-2"
        style={{ paddingTop: 'max(0.625rem, env(safe-area-inset-top))' }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="pointer-events-auto flex items-center gap-2">
            <div className="flex items-center gap-1 px-2.5 py-1 rounded-xl bg-black/55 backdrop-blur-md border border-white/10">
              {[0, 1, 2].map((i) => (
                <Shield
                  key={i}
                  size={15}
                  strokeWidth={2}
                  className={i < hud.shields ? 'text-emerald-400 fill-emerald-400/30' : 'text-slate-600'}
                />
              ))}
            </div>

            <div className="px-2.5 py-1 rounded-xl bg-black/55 backdrop-blur-md border border-white/10 font-display text-xs sm:text-sm font-black tabular-nums text-amber-300">
              {hud.score.toLocaleString('uk-UA')}
            </div>

            {hud.combo >= 2 && (
              <div className="inline-flex items-center gap-1 px-2 py-1 rounded-xl bg-amber-500/25 border border-amber-400/50 font-display text-xs font-black text-amber-200">
                <Flame size={13} strokeWidth={2} />
                <span>×{hud.combo}</span>
              </div>
            )}
          </div>

          <div className="pointer-events-auto flex items-center gap-1.5">
            {hud.activeTeamName && (
              <span className="hidden sm:inline px-2.5 py-1 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-xs font-bold">
                {hud.activeTeamName}
              </span>
            )}
            <span className="px-2 py-1 rounded-xl bg-black/55 border border-white/10 font-mono text-[11px] font-bold text-slate-200">
              {hud.waveIdx + 1}/{hud.totalWaves}
            </span>
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'Увімкнути звук' : 'Вимкнути звук'}
              className="w-8 h-8 rounded-xl bg-black/55 hover:bg-white/15 border border-white/10 flex items-center justify-center"
            >
              {muted ? <VolumeX size={14} className="text-rose-300" /> : <Volume2 size={14} className="text-emerald-300" />}
            </button>
            <button
              type="button"
              onClick={() => finishGame(gameRef.current.bossArmor <= 0)}
              title="До Олімпійського Фіналу"
              className="w-8 h-8 rounded-xl bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/40 flex items-center justify-center text-amber-200"
            >
              <Trophy size={14} strokeWidth={1.75} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Вийти"
              className="w-8 h-8 rounded-xl bg-black/55 hover:bg-rose-500/30 border border-white/10 flex items-center justify-center"
            >
              <X size={14} strokeWidth={1.75} />
            </button>
          </div>
        </div>

        {/* Текст питання хвилі — повністю без обрізання */}
        <div className="max-w-3xl mx-auto px-3.5 py-2.5 rounded-2xl bg-[#112A24]/92 backdrop-blur-md border border-white/15 text-center max-h-[22vh] overflow-y-auto pointer-events-auto">
          <div className="font-display text-sm sm:text-base font-extrabold text-white leading-snug whitespace-normal break-words">
            {hud.prompt}
          </div>
        </div>
      </div>

      {/* Показ правильної відповіді при промаху */}
      {hud.feedbackKind === 'miss' && hud.feedbackAnswer && (
        <div className="pointer-events-none fixed inset-x-4 bottom-24 z-20 flex justify-center">
          <div className="px-4 py-2.5 rounded-2xl bg-rose-950/92 border border-rose-400/60 text-center max-w-lg shadow-xl">
            <div className="text-[10px] font-bold uppercase tracking-wider text-rose-300">
              Правильна відповідь
            </div>
            <div className="font-display text-sm sm:text-base font-extrabold text-white">
              {hud.feedbackAnswer}
            </div>
          </div>
        </div>
      )}

      {/* Нижній HUD ульти «Заморозка часу (Space)» */}
      <div className="pointer-events-none fixed bottom-3 inset-x-0 z-10 px-3 flex items-end justify-between">
        <button
          type="button"
          disabled={!ultReady}
          onClick={triggerFreeze}
          className={`pointer-events-auto inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-display font-extrabold transition ${
            ultReady
              ? 'bg-sky-400 text-slate-950 border-sky-200 animate-pulse shadow-[0_0_24px_rgba(56,189,248,0.8)]'
              : hud.freezeActive
                ? 'bg-sky-500/30 text-sky-100 border-sky-300'
                : 'bg-black/55 text-slate-300 border-white/15'
          }`}
        >
          <Snowflake size={15} strokeWidth={1.85} />
          <span className="hidden sm:inline">
            {hud.freezeActive ? 'Заморозка 0.28×' : ultReady ? 'Заморозка (Space)' : `Ульта ${hud.ultCharge}%`}
          </span>
          <span className="sm:hidden">{hud.freezeActive ? '0.28×' : `${hud.ultCharge}%`}</span>
        </button>

        <div className="text-[10px] font-mono text-white/45 hidden sm:block">
          Клік / Тап — постріл · Space — заморозка
        </div>
      </div>
    </div>
  );
}
