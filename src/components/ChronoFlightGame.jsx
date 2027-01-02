import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Flame,
  Gauge,
  Plane,
  Play,
  Shield,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { matchesGrade } from '../lib/clioSession';
import { calculateGrade12, resolveGrade12 } from '../lib/grading';
import { awardStudentElevation } from '../lib/elevationEngine';
import OlympicCeremony from './OlympicCeremony';
import {
  buildFlightCeremonyData,
  buildFlightRounds,
  fetchFlightPacksForGrade,
  FLIGHT_TEMPOS,
  FLIGHT_WORLD_OPTIONS,
} from '../utils/flightAdapter';

const GRADE_FILTERS = ['ALL', 5, 6, 7, 8, 9, 10, 11];
const GLASS_CARD =
  'bg-[#07111E]/90 backdrop-blur-xl border border-white/10 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.85)]';

// ===== Еталонні світи та функції малювання на <canvas> (1-в-1) =====
const FLIGHT_WORLDS = {
  plane: {
    name: 'Крила Відлиги', skyTop: '#061529', skyMid: '#0D2947', skyBot: '#153B5E',
    accent: '#38BDF8', trail: 'rgba(186, 230, 253, 0.78)', gateBorder: '#38BDF8', ambient: 'clouds'
  },
  chaika: {
    name: 'Козацька Чайка', skyTop: '#040C1A', skyMid: '#0A1E36', skyBot: '#092A3D',
    accent: '#FBBF24', trail: 'rgba(125, 211, 252, 0.68)', gateBorder: '#F59E0B', ambient: 'waves'
  },
  shuttle: {
    name: 'Олімпійський Шатл', skyTop: '#030B08', skyMid: '#071B15', skyBot: '#0B2920',
    accent: '#34D399', trail: 'rgba(52, 211, 153, 0.82)', gateBorder: '#10B981', ambient: 'stars'
  }
};

function drawVehicle(ctx, x, y, tilt, worldId, accent, boosted) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);

  // Вогонь / сяйво двигуна
  ctx.fillStyle = boosted ? '#FDE047' : accent;
  ctx.shadowColor = ctx.fillStyle;
  ctx.shadowBlur = boosted ? 30 : 16;
  ctx.beginPath();
  ctx.ellipse(-28, 0, boosted ? 20 : 11, boosted ? 7.5 : 4.5, 0, 0, Math.PI * 2);
  ctx.fill();

  if (worldId === 'chaika') {
    ctx.fillStyle = '#B45309';
    ctx.strokeStyle = '#FDE68A';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-28, 4); ctx.quadraticCurveTo(0, 19, 32, 2);
    ctx.lineTo(23, 13); ctx.lineTo(-23, 13); ctx.closePath();
    ctx.fill(); ctx.stroke();
    // Вітрило
    ctx.fillStyle = '#FEF3C7';
    ctx.beginPath();
    ctx.moveTo(-4, 4); ctx.quadraticCurveTo(15, -14, -2, -28);
    ctx.lineTo(-10, -25); ctx.quadraticCurveTo(2, -12, -10, 4); ctx.closePath();
    ctx.fill();
  } else if (worldId === 'shuttle') {
    ctx.fillStyle = '#0F172A';
    ctx.strokeStyle = '#34D399';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(34, 0); ctx.lineTo(-16, -19); ctx.lineTo(-8, 0); ctx.lineTo(-16, 19); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#FBBF24';
    ctx.beginPath(); ctx.ellipse(7, 0, 9, 4.2, 0, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.fillStyle = '#E2E8F0';
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(5, -2); ctx.lineTo(-12, -25); ctx.lineTo(-21, -25); ctx.lineTo(-10, -2);
    ctx.lineTo(-10, 2); ctx.lineTo(-21, 25); ctx.lineTo(-12, 25); ctx.lineTo(5, 2); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath(); ctx.ellipse(2, 0, 29, 8, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#0284C7';
    ctx.beginPath(); ctx.ellipse(17, -1.5, 7.5, 3.4, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawPortalGate(ctx, g, world, isProjector) {
  ctx.save();
  ctx.globalAlpha = g.resolved ? 0.22 : 1;

  // Автопідбір шрифту (15/17px -> 11.5px) і адаптивна висота БЕЗ обрізання трикрапкою
  const maxTextW = Math.max(88, g.w - 30);
  const minFontSize = 11.5;
  let fontSize = isProjector ? 17 : 15;
  const wrapWords = (text, sz) => {
    ctx.font = `800 ${sz}px Inter, sans-serif`;
    const words = String(text || '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
    const out = [];
    let current = '';
    for (const rawWord of words) {
      if (ctx.measureText(rawWord).width > maxTextW) {
        if (current) {
          out.push(current);
          current = '';
        }
        let chunk = '';
        for (const ch of rawWord) {
          const test = chunk + ch;
          if (ctx.measureText(test).width > maxTextW && chunk) {
            out.push(chunk);
            chunk = ch;
          } else {
            chunk = test;
          }
        }
        current = chunk;
      } else {
        const test = current ? `${current} ${rawWord}` : rawWord;
        if (ctx.measureText(test).width > maxTextW && current) {
          out.push(current);
          current = rawWord;
        } else {
          current = test;
        }
      }
    }
    if (current) out.push(current);
    return out.length > 0 ? out : [''];
  };

  let lines = wrapWords(g.label, fontSize);
  while (lines.length > 2 && fontSize > minFontSize) {
    fontSize = Math.max(minFontSize, fontSize - 1);
    lines = wrapWords(g.label, fontSize);
    if (fontSize === minFontSize) break;
  }

  const lineH = Math.round(fontSize + 4);
  const paddingY = 12;
  const baseH = g.baseH || g.h;
  g.baseH = baseH;
  const tileHeight = Math.max(baseH, lines.length * lineH + paddingY * 2);
  g.h = tileHeight;

  ctx.fillStyle = 'rgba(7, 17, 30, 0.90)';
  ctx.strokeStyle = world.gateBorder;
  ctx.lineWidth = 2.5;
  ctx.shadowColor = world.gateBorder;
  ctx.shadowBlur = 16;
  ctx.beginPath();
  ctx.roundRect(g.x - g.w / 2, g.y - g.h / 2, g.w, g.h, 16);
  ctx.fill(); ctx.stroke();

  // Світлова планка входу порталу
  ctx.fillStyle = world.accent;
  ctx.fillRect(g.x - g.w / 2 + 7, g.y - g.h / 2 + 12, 4.5, g.h - 24);

  // Чіткий багаторядковий текст БЕЗ обрізання
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#F8FAFC';
  ctx.font = `800 ${fontSize}px Inter, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const startY = g.y - ((lines.length - 1) * lineH) / 2;
  lines.forEach((ln, idx) => ctx.fillText(ln, g.x + 5, startY + idx * lineH));
  ctx.restore();
}

// ===== Процедурний Web Audio API синтезатор =====
function createFlightAudio() {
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
    gatePass: (combo = 1) => {
      const c = ensureCtx();
      if (!c) return;
      try {
        const boost = Math.min(280, Math.max(0, combo - 1) * 45);
        tone(c, 523 + boost, 659 + boost, 'triangle', 0.16, 0.085, 0);
        tone(c, 784 + boost, 1046 + boost, 'sine', 0.22, 0.075, 0.055);
      } catch {}
    },
    gateCrash: () => {
      const c = ensureCtx();
      if (!c) return;
      try {
        tone(c, 165, 52, 'sawtooth', 0.32, 0.11, 0);
        tone(c, 110, 44, 'square', 0.28, 0.05, 0.05);
      } catch {}
    },
    victory: () => {
      const c = ensureCtx();
      if (!c) return;
      try {
        tone(c, 523.25, 523.25, 'triangle', 0.18, 0.08, 0);
        tone(c, 659.25, 659.25, 'triangle', 0.18, 0.08, 0.12);
        tone(c, 783.99, 783.99, 'triangle', 0.22, 0.085, 0.24);
        tone(c, 1046.5, 1046.5, 'sine', 0.55, 0.095, 0.38);
      } catch {}
    },
  };
}

function buildAmbientSeeds(w, h) {
  const clouds = Array.from({ length: 12 }, (_, i) => ({
    x: (Math.random() * w * 1.4),
    y: h * 0.12 + Math.random() * h * 0.78,
    rx: 65 + Math.random() * 110,
    ry: 16 + Math.random() * 24,
    speed: 22 + (i % 4) * 14,
    alpha: 0.05 + Math.random() * 0.06,
  }));
  const stars = Array.from({ length: 65 }, () => ({
    x: Math.random() * w,
    y: Math.random() * h,
    r: 0.8 + Math.random() * 1.9,
    speed: 18 + Math.random() * 64,
    phase: Math.random() * Math.PI * 2,
  }));
  return { clouds, stars };
}

function drawAmbientBackground(ctx, g, tSec) {
  const { width: w, height: h, world } = g;
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, world.skyTop);
  grad.addColorStop(0.55, world.skyMid);
  grad.addColorStop(1, world.skyBot);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // М'який промінь горизонту
  const rad = ctx.createRadialGradient(w * 0.78, h * 0.55, 20, w * 0.78, h * 0.55, Math.max(w, h) * 0.65);
  rad.addColorStop(0, `${world.accent}22`);
  rad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, w, h);

  if (world.ambient === 'clouds') {
    g.ambientSeeds.clouds.forEach((c) => {
      ctx.save();
      ctx.fillStyle = `rgba(186, 230, 253, ${c.alpha})`;
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, c.rx, c.ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
  } else if (world.ambient === 'waves') {
    for (let layer = 0; layer < 3; layer += 1) {
      const baseY = h * (0.76 + layer * 0.08);
      const amp = 7 + layer * 4;
      const freq = 0.008 + layer * 0.0025;
      const speed = (1.1 + layer * 0.55) * (layer % 2 === 0 ? 1 : 0.8);
      ctx.save();
      ctx.fillStyle =
        layer === 0
          ? 'rgba(14, 116, 144, 0.22)'
          : layer === 1
            ? 'rgba(8, 76, 110, 0.34)'
            : 'rgba(4, 34, 58, 0.62)';
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += 28) {
        const y = baseY + Math.sin(x * freq + tSec * speed) * amp;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    // Тепле світло місяця/зірок
    g.ambientSeeds.stars.slice(0, 32).forEach((s) => {
      const alpha = 0.25 + 0.35 * Math.sin(tSec * 2 + s.phase);
      ctx.fillStyle = `rgba(254, 243, 199, ${alpha})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y * 0.72, s.r * 0.85, 0, Math.PI * 2);
      ctx.fill();
    });
  } else {
    g.ambientSeeds.stars.forEach((s) => {
      const alpha = 0.32 + 0.55 * Math.sin(tSec * 2.4 + s.phase);
      ctx.fillStyle = `rgba(224, 252, 239, ${alpha})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    });
  }
}

export default function ChronoFlightGame({
  mode = 'projector', // 'projector' | 'solo'
  activeClassId = '',
  activeClass = null,
  initialPack = null,
  onElevationAwarded,
  studentSession = null,
  onClose,
}) {
  const isSolo = mode === 'solo';
  const isProjector = !isSolo;

  const [phase, setPhase] = useState('lobby'); // 'lobby' | 'playing' | 'ceremony'
  const [packs, setPacks] = useState([]);
  const [packsLoading, setPacksLoading] = useState(!initialPack);
  const [gradeFilter, setGradeFilter] = useState(() =>
    activeClass?.grade ? Number(activeClass.grade) : 'ALL'
  );
  const [selectedTopicId, setSelectedTopicId] = useState(initialPack?.meta?.id || '');
  const [worldId, setWorldId] = useState('plane');
  const [tempoId, setTempoId] = useState('comfort');
  const [muted, setMuted] = useState(false);

  const [hud, setHud] = useState({
    roundIdx: 0,
    totalRounds: 0,
    prompt: '',
    score: 0,
    combo: 0,
    shields: 3,
    inLeadIn: true,
    feedbackText: '',
    feedbackKind: '', // '' | 'ok' | 'bad'
  });

  const [ceremonyData, setCeremonyData] = useState(null);

  const canvasRef = useRef(null);
  const containerRef = useRef(null);
  const leadInBarRef = useRef(null);
  const rafRef = useRef(null);
  const audioRef = useRef(null);
  const timeoutsRef = useRef([]);
  const savedRef = useRef(false);
  const keysRef = useRef({ up: false, down: false });

  const gameRef = useRef({
    running: false,
    width: 1280,
    height: 720,
    topSafe: 148,
    world: FLIGHT_WORLDS.plane,
    worldId: 'plane',
    tempo: FLIGHT_TEMPOS.comfort,
    packMeta: null,
    rounds: [],
    roundIdx: 0,
    roundResolved: false,
    leadInElapsed: 0,
    waitingNext: false,
    gates: [],
    vehicleX: 180,
    vehicleY: 400,
    targetY: 400,
    tilt: 0,
    boostTimer: 0,
    flashAlpha: 0,
    shake: 0,
    trail: [],
    particles: [],
    floats: [],
    ambientSeeds: { clouds: [], stars: [] },
    score: 0,
    combo: 0,
    maxCombo: 0,
    correctCount: 0,
    shields: 3,
    strongestRound: null,
    hardestRound: null,
    lastTs: 0,
    tSec: 0,
  });

  const scheduleTimeout = useCallback((fn, ms) => {
    const id = window.setTimeout(() => {
      timeoutsRef.current = timeoutsRef.current.filter((x) => x !== id);
      fn();
    }, ms);
    timeoutsRef.current.push(id);
    return id;
  }, []);

  const clearAllTimers = useCallback(() => {
    timeoutsRef.current.forEach((id) => window.clearTimeout(id));
    timeoutsRef.current = [];
  }, []);

  // Ініціалізація аудіо
  useEffect(() => {
    audioRef.current = createFlightAudio();
    return () => {
      clearAllTimers();
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [clearAllTimers]);

  useEffect(() => {
    audioRef.current?.setMuted(muted);
  }, [muted]);

  // Завантаження пакетів для Лобі вчителя
  useEffect(() => {
    if (initialPack) {
      setPacks([
        {
          topicId: initialPack.meta?.id || 'pack',
          title: initialPack.meta?.title || 'Урок Clio.UA',
          grade: initialPack.meta?.grade || 11,
          subject: initialPack.meta?.subject || 'Історія України',
          flightRoundCount: buildFlightRounds(initialPack).length,
          pack: initialPack,
        },
      ]);
      setSelectedTopicId(initialPack.meta?.id || 'pack');
      setPacksLoading(false);
      return undefined;
    }

    let active = true;
    setPacksLoading(true);
    fetchFlightPacksForGrade(null)
      .then((list) => {
        if (!active) return;
        setPacks(list);
        if (list.length > 0) {
          const preferred =
            gradeFilter !== 'ALL'
              ? list.find((p) => matchesGrade(p, gradeFilter)) || list[0]
              : list[0];
          setSelectedTopicId((prev) => prev || preferred.topicId);
        }
      })
      .finally(() => {
        if (active) setPacksLoading(false);
      });
    return () => {
      active = false;
    };
  }, [initialPack]);

  const filteredPacks = useMemo(() => {
    if (gradeFilter === 'ALL') return packs;
    return packs.filter((p) => matchesGrade(p, gradeFilter));
  }, [packs, gradeFilter]);

  useEffect(() => {
    if (filteredPacks.length === 0) return;
    if (!filteredPacks.some((p) => p.topicId === selectedTopicId)) {
      setSelectedTopicId(filteredPacks[0].topicId);
    }
  }, [filteredPacks, selectedTopicId]);

  const selectedPackEntry = useMemo(
    () => packs.find((p) => p.topicId === selectedTopicId) || filteredPacks[0] || null,
    [packs, filteredPacks, selectedTopicId]
  );

  // Обчислення геометрії воріт для поточного раунду
  const spawnGatesForRound = useCallback((round) => {
    const g = gameRef.current;
    const count = round.gates.length;
    const safeTop = g.topSafe + 18;
    const safeBot = g.height - 28;
    const usableH = Math.max(220, safeBot - safeTop);

    const gateW = isProjector
      ? Math.min(340, Math.max(250, Math.round(g.width * 0.25)))
      : Math.min(255, Math.max(195, Math.round(g.width * 0.44)));

    const maxGateH = Math.floor((usableH - (count - 1) * 18) / count);
    const desiredH = isProjector ? (count === 2 ? 108 : 94) : count === 2 ? 88 : 78;
    const gateH = Math.max(66, Math.min(desiredH, maxGateH));

    const startX = g.width + gateW * 0.5 + 24;

    g.gates = round.gates.map((opt, idx) => {
      const frac = count === 2 ? (idx === 0 ? 0.30 : 0.70) : (idx === 0 ? 0.19 : idx === 1 ? 0.50 : 0.81);
      return {
        x: startX,
        y: safeTop + usableH * frac,
        w: gateW,
        h: gateH,
        label: opt.label,
        isCorrect: Boolean(opt.isCorrect),
        resolved: false,
      };
    });

    g.leadInElapsed = 0;
    g.roundResolved = false;
    g.waitingNext = false;

    if (leadInBarRef.current) {
      leadInBarRef.current.style.width = '0%';
    }

    setHud((prev) => ({
      ...prev,
      roundIdx: g.roundIdx,
      totalRounds: g.rounds.length,
      prompt: round.prompt,
      inLeadIn: true,
      feedbackText: '',
      feedbackKind: '',
    }));
  }, [isProjector]);

  const spawnSparks = useCallback((x, y, color, count = 24) => {
    const g = gameRef.current;
    for (let i = 0; i < count; i += 1) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
      const spd = 70 + Math.random() * 230;
      g.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 0.45 + Math.random() * 0.4,
        maxLife: 0.85,
        size: 2.5 + Math.random() * 4,
        color,
      });
    }
  }, []);

  // Завершення польоту (solo: grading.js + elevationEngine.js + OlympicCeremony personal)
  const finishFlight = useCallback(async () => {
    const g = gameRef.current;
    if (!g.running) return;
    g.running = false;
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    clearAllTimers();
    audioRef.current?.victory();

    const totalRounds = Math.max(1, g.rounds.length);
    const grade12 = calculateGrade12(g.correctCount, totalRounds);
    let elevationEarned = Math.round(g.correctCount * 20 + g.shields * 15);

    if (isSolo && studentSession?.studentId && !savedRef.current) {
      savedRef.current = true;
      const rawPackId = String(g.packMeta?.id || 'chronoflight');
      const topicKey = `warmup:flight-${rawPackId}`;
      const pct = Math.round((g.correctCount / totalRounds) * 100);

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
          badge: 'Хроно-Політ',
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
          sourceId: `flight:${rawPackId}`,
          sourceTitle: `Хроно-Політ: ${g.packMeta?.title || rawPackId}`,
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
        // Ігноруємо помилку нарахування висоти
      }
    }

    const data = buildFlightCeremonyData({
      mode: isSolo ? 'solo' : 'projector',
      packMeta: g.packMeta,
      worldId: g.worldId,
      score: g.score,
      correctCount: g.correctCount,
      totalRounds: g.rounds.length,
      maxCombo: g.maxCombo,
      shieldsLeft: g.shields,
      grade12,
      elevationEarned,
      studentName: studentSession?.displayName || 'Пілот',
      strongestRound: g.strongestRound,
      hardestRound: g.hardestRound,
    });

    setCeremonyData(data);
    setPhase('ceremony');
  }, [clearAllTimers, isSolo, studentSession, onElevationAwarded]);

  const advanceOrFinish = useCallback(() => {
    const g = gameRef.current;
    if (!g.running) return;
    if (g.shields <= 0 || g.roundIdx + 1 >= g.rounds.length) {
      finishFlight();
      return;
    }
    g.roundIdx += 1;
    spawnGatesForRound(g.rounds[g.roundIdx]);
  }, [finishFlight, spawnGatesForRound]);

  // Основний ігровий цикл 60 FPS
  const runLoop = useCallback((ts) => {
    const g = gameRef.current;
    const canvas = canvasRef.current;
    if (!g.running || !canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rawDt = g.lastTs ? (ts - g.lastTs) / 1000 : 0.016;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    g.lastTs = ts;
    g.tSec += dt;

    // Паралакс-частинки фону
    g.ambientSeeds.clouds.forEach((c) => {
      c.x -= c.speed * dt;
      if (c.x + c.rx < -20) {
        c.x = g.width + c.rx + Math.random() * 80;
        c.y = g.height * 0.14 + Math.random() * g.height * 0.76;
      }
    });
    g.ambientSeeds.stars.forEach((s) => {
      s.x -= s.speed * dt;
      if (s.x < -8) {
        s.x = g.width + 8;
        s.y = Math.random() * g.height;
      }
    });

    // Керування клавіатурою
    const keySpeed = isProjector ? 440 : 390;
    if (keysRef.current.up) g.targetY -= keySpeed * dt;
    if (keysRef.current.down) g.targetY += keySpeed * dt;

    const minY = g.topSafe + 34;
    const maxY = g.height - 38;
    g.targetY = Math.max(minY, Math.min(maxY, g.targetY));

    const prevY = g.vehicleY;
    g.vehicleY += (g.targetY - g.vehicleY) * Math.min(1, dt * 11.5);
    const vy = (g.vehicleY - prevY) / dt;
    g.tilt = Math.max(-0.36, Math.min(0.36, vy * 0.00075));

    if (g.boostTimer > 0) g.boostTimer = Math.max(0, g.boostTimer - dt);
    if (g.flashAlpha > 0) g.flashAlpha = Math.max(0, g.flashAlpha - dt * 2.4);
    if (g.shake > 0) g.shake = Math.max(0, g.shake - dt * 32);

    // Шлейф двигуна
    g.trail.push({ x: g.vehicleX - 28, y: g.vehicleY, life: 0.42 });
    if (g.trail.length > 26) g.trail.shift();
    g.trail.forEach((pt) => {
      pt.x -= (g.tempo.speed * 0.75 + 90) * dt;
      pt.life -= dt;
    });
    g.trail = g.trail.filter((pt) => pt.life > 0);

    // Фаза читання (Read Lead-In) перед вильотом воріт
    const round = g.rounds[g.roundIdx];
    const inLeadIn = round && !g.roundResolved && g.leadInElapsed < g.tempo.leadInSec;

    if (inLeadIn) {
      g.leadInElapsed = Math.min(g.tempo.leadInSec, g.leadInElapsed + dt);
      const pct = Math.min(100, (g.leadInElapsed / g.tempo.leadInSec) * 100);
      if (leadInBarRef.current) {
        leadInBarRef.current.style.width = `${pct.toFixed(1)}%`;
      }
      if (g.leadInElapsed >= g.tempo.leadInSec) {
        setHud((prev) => (prev.inLeadIn ? { ...prev, inLeadIn: false } : prev));
      }
    } else if (round && !g.waitingNext) {
      // Рух воріт праворуч → ліворуч
      g.gates.forEach((gate) => {
        gate.x -= g.tempo.speed * dt;
      });

      // Перевірка проходження/зіткнення
      if (!g.roundResolved) {
        const hitGate = g.gates.find((gate) => {
          const hitX = g.vehicleX + 24 >= gate.x - gate.w / 2 && g.vehicleX - 20 <= gate.x + gate.w / 2;
          const hitY = g.vehicleY + 14 >= gate.y - gate.h / 2 && g.vehicleY - 14 <= gate.y + gate.h / 2;
          return hitX && hitY;
        });

        if (hitGate) {
          g.roundResolved = true;
          g.waitingNext = true;
          g.gates.forEach((gt) => {
            gt.resolved = gt !== hitGate;
          });

          if (hitGate.isCorrect) {
            g.combo += 1;
            g.maxCombo = Math.max(g.maxCombo, g.combo);
            g.correctCount += 1;
            const pts = 100 + Math.min(4, g.combo - 1) * 50;
            g.score += pts;
            g.boostTimer = 0.7;
            g.strongestRound = g.strongestRound || round;

            audioRef.current?.gatePass(g.combo);
            spawnSparks(g.vehicleX + 18, g.vehicleY, g.world.accent, 28);
            g.floats.push({
              x: g.vehicleX + 20,
              y: g.vehicleY - 26,
              text: g.combo >= 2 ? `+${pts} ×${g.combo}` : `+${pts}`,
              life: 0.95,
              color: '#FDE047',
            });

            setHud((prev) => ({
              ...prev,
              score: g.score,
              combo: g.combo,
              feedbackText: `Вірно! ${round.fullAnswer}`,
              feedbackKind: 'ok',
            }));
            scheduleTimeout(advanceOrFinish, 820);
          } else {
            g.combo = 0;
            g.shields = Math.max(0, g.shields - 1);
            g.flashAlpha = 0.42;
            g.shake = 14;
            g.hardestRound = g.hardestRound || round;

            audioRef.current?.gateCrash();
            spawnSparks(g.vehicleX + 18, g.vehicleY, '#FB7185', 30);
            g.floats.push({
              x: g.vehicleX + 20,
              y: g.vehicleY - 26,
              text: '-1 ЩИТ',
              life: 1.0,
              color: '#FDA4AF',
            });

            setHud((prev) => ({
              ...prev,
              combo: 0,
              shields: g.shields,
              feedbackText: `Правильна відповідь: ${round.fullAnswer}`,
              feedbackKind: 'bad',
            }));
            scheduleTimeout(advanceOrFinish, 1450);
          }
        } else {
          // Якщо ворота пролетіли ліворуч повз гравця (жодного контакту)
          const rightmost = Math.max(...g.gates.map((gt) => gt.x + gt.w / 2));
          if (rightmost < g.vehicleX - 38) {
            g.roundResolved = true;
            g.waitingNext = true;
            g.combo = 0;
            g.shields = Math.max(0, g.shields - 1);
            g.flashAlpha = 0.34;
            g.shake = 10;
            g.hardestRound = g.hardestRound || round;

            audioRef.current?.gateCrash();
            setHud((prev) => ({
              ...prev,
              combo: 0,
              shields: g.shields,
              feedbackText: `Пропущено! Вірно: ${round.fullAnswer}`,
              feedbackKind: 'bad',
            }));
            scheduleTimeout(advanceOrFinish, 1300);
          }
        }
      }
    }

    // Оновлення частинок і спливаючого тексту
    g.particles.forEach((p) => {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
    });
    g.particles = g.particles.filter((p) => p.life > 0);

    g.floats.forEach((f) => {
      f.y -= 48 * dt;
      f.life -= dt;
    });
    g.floats = g.floats.filter((f) => f.life > 0);

    // ===== Малювання кадру =====
    ctx.save();
    if (g.shake > 0.2) {
      const sx = (Math.random() - 0.5) * g.shake;
      const sy = (Math.random() - 0.5) * g.shake;
      ctx.translate(sx, sy);
    }

    drawAmbientBackground(ctx, g, g.tSec);

    // Легка напрямна лінія висоти у фазі читання (допомагає дітям орієнтуватися)
    if (inLeadIn) {
      ctx.save();
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.14)';
      ctx.setLineDash([8, 10]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(g.vehicleX + 40, g.vehicleY);
      ctx.lineTo(g.width - 20, g.vehicleY);
      ctx.stroke();
      ctx.restore();
    }

    // Шлейф
    if (g.trail.length > 1) {
      for (let i = 1; i < g.trail.length; i += 1) {
        const prev = g.trail[i - 1];
        const curr = g.trail[i];
        const ratio = Math.max(0, curr.life / 0.42);
        ctx.save();
        ctx.globalAlpha = ratio * 0.65;
        ctx.strokeStyle = g.boostTimer > 0 ? '#FDE047' : g.world.trail;
        ctx.lineWidth = Math.max(1.5, ratio * (g.boostTimer > 0 ? 11 : 7));
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(prev.x, prev.y);
        ctx.lineTo(curr.x, curr.y);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Ворота
    g.gates.forEach((gate) => drawPortalGate(ctx, gate, g.world, isProjector));

    // Транспортний засіб
    drawVehicle(
      ctx,
      g.vehicleX,
      g.vehicleY,
      g.tilt,
      g.worldId,
      g.world.accent,
      g.boostTimer > 0
    );

    // Іскри
    g.particles.forEach((p) => {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });

    // Спливаючі бали
    g.floats.forEach((f) => {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, f.life * 1.4));
      ctx.font = `900 ${isProjector ? 26 : 20}px Montserrat, Inter, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
      ctx.restore();
    });

    // Червоний спалах при ударі
    if (g.flashAlpha > 0.01) {
      ctx.fillStyle = `rgba(244, 63, 94, ${g.flashAlpha})`;
      ctx.fillRect(-20, -20, g.width + 40, g.height + 40);
    }

    ctx.restore();

    rafRef.current = window.requestAnimationFrame(runLoop);
  }, [advanceOrFinish, isProjector, scheduleTimeout, spawnSparks]);

  // Синхронізація розміру <canvas> під екран
  useEffect(() => {
    if (phase !== 'playing') return undefined;

    const resize = () => {
      const canvas = canvasRef.current;
      const box = containerRef.current;
      if (!canvas || !box) return;
      const rect = box.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
      const ctx = canvas.getContext('2d');
      if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const g = gameRef.current;
      g.width = rect.width;
      g.height = rect.height;
      g.topSafe = rect.width < 640 ? 172 : 148;
      g.vehicleX = Math.max(76, Math.min(220, Math.round(rect.width * (isProjector ? 0.16 : 0.18))));
      g.vehicleY = Math.max(g.topSafe + 40, Math.min(g.height - 46, g.vehicleY || g.height * 0.56));
      g.targetY = Math.max(g.topSafe + 40, Math.min(g.height - 46, g.targetY || g.height * 0.56));
      g.ambientSeeds = buildAmbientSeeds(g.width, g.height);
    };

    resize();
    window.addEventListener('resize', resize);

    const g = gameRef.current;
    g.lastTs = 0;
    if (g.rounds.length > 0 && g.gates.length === 0) {
      spawnGatesForRound(g.rounds[0]);
    }
    rafRef.current = window.requestAnimationFrame(runLoop);

    return () => {
      window.removeEventListener('resize', resize);
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [phase, isProjector, runLoop, spawnGatesForRound]);

  // Клавіатура (ArrowUp/Down, W/S, укр ц/і, M, Escape)
  useEffect(() => {
    const onKeyDown = (e) => {
      const k = String(e.key || '').toLowerCase();
      if (e.key === 'Escape') {
        if (phase === 'playing') {
          gameRef.current.running = false;
          clearAllTimers();
        }
        onClose?.();
        return;
      }
      if (k === 'm' || k === 'ь') {
        setMuted((prev) => !prev);
        return;
      }
      if (phase !== 'playing') return;
      if (e.key === 'ArrowUp' || e.code === 'KeyW' || k === 'w' || k === 'ц') {
        e.preventDefault();
        keysRef.current.up = true;
      }
      if (e.key === 'ArrowDown' || e.code === 'KeyS' || k === 's' || k === 'і' || k === 'ы') {
        e.preventDefault();
        keysRef.current.down = true;
      }
    };

    const onKeyUp = (e) => {
      const k = String(e.key || '').toLowerCase();
      if (e.key === 'ArrowUp' || e.code === 'KeyW' || k === 'w' || k === 'ц') {
        keysRef.current.up = false;
      }
      if (e.key === 'ArrowDown' || e.code === 'KeyS' || k === 's' || k === 'і' || k === 'ы') {
        keysRef.current.down = false;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [phase, clearAllTimers, onClose]);

  const handlePointerMove = useCallback((clientY) => {
    const canvas = canvasRef.current;
    if (!canvas || !gameRef.current.running) return;
    const rect = canvas.getBoundingClientRect();
    gameRef.current.targetY = clientY - rect.top;
  }, []);

  const startFlight = useCallback(() => {
    if (!selectedPackEntry?.pack) return;
    const rounds = buildFlightRounds(selectedPackEntry.pack, 12);
    if (rounds.length === 0) return;

    audioRef.current?.unlock();
    clearAllTimers();
    savedRef.current = false;

    const chosenWorld = FLIGHT_WORLDS[worldId] || FLIGHT_WORLDS.plane;
    const chosenTempo = FLIGHT_TEMPOS[tempoId] || FLIGHT_TEMPOS.comfort;
    const g = gameRef.current;

    g.running = true;
    g.worldId = worldId;
    g.world = chosenWorld;
    g.tempo = chosenTempo;
    g.packMeta = {
      id: selectedPackEntry.pack.meta?.id || selectedPackEntry.topicId,
      title: selectedPackEntry.pack.meta?.title || selectedPackEntry.title,
      grade: selectedPackEntry.pack.meta?.grade || selectedPackEntry.grade,
      subject: selectedPackEntry.pack.meta?.subject || selectedPackEntry.subject,
    };
    g.rounds = rounds;
    g.roundIdx = 0;
    g.gates = [];
    g.score = 0;
    g.combo = 0;
    g.maxCombo = 0;
    g.correctCount = 0;
    g.shields = 3;
    g.boostTimer = 0;
    g.flashAlpha = 0;
    g.shake = 0;
    g.trail = [];
    g.particles = [];
    g.floats = [];
    g.strongestRound = null;
    g.hardestRound = null;
    g.vehicleY = 0;
    g.targetY = 0;
    g.waitingNext = false;
    g.roundResolved = false;

    setHud({
      roundIdx: 0,
      totalRounds: rounds.length,
      prompt: rounds[0].prompt,
      score: 0,
      combo: 0,
      shields: 3,
      inLeadIn: true,
      feedbackText: '',
      feedbackKind: '',
    });

    setPhase('playing');
  }, [selectedPackEntry, worldId, tempoId, clearAllTimers]);

  // ===== Екран 3: Олімпійська церемонія =====
  if (phase === 'ceremony' && ceremonyData) {
    return <OlympicCeremony {...ceremonyData} onClose={onClose} />;
  }

  // ===== Екран 1: Лобі =====
  if (phase === 'lobby') {
    const activeWorld = FLIGHT_WORLDS[worldId] || FLIGHT_WORLDS.plane;
    const canStart = Boolean(selectedPackEntry && selectedPackEntry.flightRoundCount >= 1);

    return (
      <div
        className="fixed inset-0 z-[100] h-[100dvh] w-full overflow-y-auto bg-[#162447] text-slate-50 flex flex-col"
        style={{
          paddingTop: 'env(safe-area-inset-top)',
          background: `linear-gradient(180deg, ${activeWorld.skyTop} 0%, ${activeWorld.skyMid} 55%, ${activeWorld.skyBot} 100%)`,
        }}
      >
        {/* Верхня панель Лобі */}
        <div className="flex items-center justify-between px-4 sm:px-8 py-4 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center border border-white/15"
              style={{ backgroundColor: `${activeWorld.accent}22`, color: activeWorld.accent }}
            >
              <Plane size={20} strokeWidth={1.75} />
            </div>
            <div>
              <h1 className="font-display text-lg sm:text-xl font-extrabold tracking-tight text-white">
                Хроно-Політ
              </h1>
              <p className="text-xs text-slate-300">
                {isSolo ? 'Соло-політ · 60 FPS' : 'Проєктор 16:9 · 60 FPS'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMuted((prev) => !prev)}
              aria-label={muted ? 'Увімкнути звук' : 'Вимкнути звук'}
              className="w-10 h-10 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-center text-slate-200 transition"
            >
              {muted ? <VolumeX size={18} strokeWidth={1.75} /> : <Volume2 size={18} strokeWidth={1.75} />}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Закрити"
              className="w-10 h-10 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-center text-slate-200 transition"
            >
              <X size={18} strokeWidth={1.75} />
            </button>
          </div>
        </div>

        {/* Основна картка налаштувань */}
        <div className="flex-1 flex items-center justify-center p-4 sm:p-6">
          <div className={`w-full max-w-2xl rounded-3xl p-5 sm:p-7 space-y-6 ${GLASS_CARD}`}>
            {/* Вибір теми (для вчителя) */}
            {!initialPack ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-300">
                    Тема уроку
                  </label>
                  <div className="flex flex-wrap gap-1">
                    {GRADE_FILTERS.map((g) => {
                      const active = String(gradeFilter) === String(g);
                      return (
                        <button
                          key={g}
                          type="button"
                          onClick={() => setGradeFilter(g)}
                          className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                            active
                              ? 'bg-amber-400 text-slate-950'
                              : 'bg-white/5 text-slate-300 hover:bg-white/10'
                          }`}
                        >
                          {g === 'ALL' ? 'Усі' : `${g}`}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {packsLoading ? (
                  <div className="rounded-xl bg-white/5 border border-white/10 px-4 py-3 text-sm text-slate-300">
                    Завантажуємо теми…
                  </div>
                ) : filteredPacks.length === 0 ? (
                  <div className="rounded-xl bg-white/5 border border-white/10 px-4 py-3 text-sm text-amber-200">
                    Для цього класу поки немає відповідних тем.
                  </div>
                ) : (
                  <select
                    value={selectedTopicId}
                    onChange={(e) => setSelectedTopicId(e.target.value)}
                    className="w-full rounded-xl bg-slate-900/90 border border-white/15 px-3.5 py-3 text-sm font-medium text-white focus:outline-none focus:ring-2 focus:ring-amber-400"
                  >
                    {filteredPacks.map((entry) => (
                      <option key={entry.topicId} value={entry.topicId}>
                        {entry.grade} кл. · {entry.title} ({entry.flightRoundCount} порталів)
                      </option>
                    ))}
                  </select>
                )}
              </div>
            ) : (
              <div className="rounded-2xl bg-white/5 border border-white/10 px-4 py-3">
                <div className="text-xs font-semibold text-slate-300">
                  {initialPack.meta?.grade ? `${initialPack.meta.grade} клас` : 'Тренування'}
                </div>
                <div className="font-display text-base sm:text-lg font-extrabold text-white leading-snug">
                  {initialPack.meta?.title || 'Урок Clio.UA'}
                </div>
              </div>
            )}

            {/* Вибір 1 із 3 світів */}
            <div className="space-y-2.5">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Світ і транспорт
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {FLIGHT_WORLD_OPTIONS.map((w) => {
                  const active = worldId === w.id;
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => setWorldId(w.id)}
                      className={`p-3 rounded-2xl border text-left transition ${
                        active
                          ? 'bg-white/12 border-amber-400 shadow-[0_0_20px_-6px_rgba(251,191,36,0.5)]'
                          : 'bg-white/5 border-white/10 hover:bg-white/10'
                      }`}
                    >
                      <div className={`h-1.5 w-10 rounded-full bg-gradient-to-r ${w.swatch} mb-2.5`} />
                      <div className="text-sm font-bold text-white leading-tight">{w.name}</div>
                      <div className="text-[11px] text-slate-300 mt-0.5">{w.vehicleLabel}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Вибір темпу польоту */}
            <div className="space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-300">
                <Gauge size={14} strokeWidth={1.75} />
                <span>Темп і час читання</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {Object.values(FLIGHT_TEMPOS).map((tp) => {
                  const active = tempoId === tp.id;
                  return (
                    <button
                      key={tp.id}
                      type="button"
                      onClick={() => setTempoId(tp.id)}
                      className={`p-3 rounded-2xl border text-left transition ${
                        active
                          ? 'bg-emerald-500/20 border-emerald-400'
                          : 'bg-white/5 border-white/10 hover:bg-white/10'
                      }`}
                    >
                      <div className="text-sm font-bold text-white leading-tight">{tp.label}</div>
                      <div className="text-[11px] font-mono text-slate-300 mt-1">{tp.desc}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Підказка керування */}
            <div className="text-xs text-slate-300 text-center">
              Керування: мишка або палець по висоті екрана · клавіші ↑/↓ або W/S · M — звук
            </div>

            <button
              type="button"
              disabled={!canStart}
              onClick={startFlight}
              className="w-full min-h-[52px] rounded-2xl bg-amber-400 hover:bg-amber-300 disabled:opacity-40 disabled:cursor-not-allowed text-slate-950 font-display text-base font-extrabold flex items-center justify-center gap-2 transition shadow-lg"
            >
              <Play size={18} strokeWidth={2.2} />
              <span>Почати політ</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ===== Екран 2: Ігрова арена 60 FPS =====
  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-[100] h-[100dvh] w-full overflow-hidden select-none touch-none bg-[#162447]"
      onPointerDown={(e) => {
        audioRef.current?.unlock();
        handlePointerMove(e.clientY);
      }}
      onPointerMove={(e) => {
        if (e.buttons === 1 || e.pointerType === 'touch') {
          handlePointerMove(e.clientY);
        }
      }}
      onMouseMove={(e) => handlePointerMove(e.clientY)}
    >
      <canvas ref={canvasRef} className="w-full h-full block" />

      {/* Верхній HUD: рахунок, щити, питання, смужка «Читай завдання...» */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 p-3 sm:p-4 space-y-2"
        style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#07111E]/85 border border-white/15 text-white text-xs sm:text-sm font-mono font-bold tabular-nums">
              <span>{hud.roundIdx + 1}/{hud.totalRounds}</span>
            </div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#07111E]/85 border border-white/15 text-amber-300 text-xs sm:text-sm font-mono font-bold tabular-nums">
              <span>{hud.score.toLocaleString('uk-UA')}</span>
            </div>
            {hud.combo >= 2 && (
              <div className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-400 text-slate-950 text-xs font-extrabold">
                <Flame size={13} strokeWidth={2.2} />
                <span>×{hud.combo}</span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 pointer-events-auto">
            <div className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#07111E]/85 border border-white/15">
              {[0, 1, 2].map((i) => (
                <Shield
                  key={i}
                  size={16}
                  strokeWidth={2}
                  className={i < hud.shields ? 'text-emerald-400 fill-emerald-400/25' : 'text-slate-600'}
                />
              ))}
            </div>

            <button
              type="button"
              onClick={() => setMuted((prev) => !prev)}
              aria-label={muted ? 'Увімкнути звук' : 'Вимкнути звук'}
              className="w-9 h-9 rounded-xl bg-[#07111E]/85 hover:bg-slate-800 border border-white/15 flex items-center justify-center text-slate-100 transition"
            >
              {muted ? <VolumeX size={16} strokeWidth={1.75} /> : <Volume2 size={16} strokeWidth={1.75} />}
            </button>

            <button
              type="button"
              onClick={() => {
                gameRef.current.running = false;
                clearAllTimers();
                onClose?.();
              }}
              aria-label="Вийти з гри"
              className="w-9 h-9 rounded-xl bg-[#07111E]/85 hover:bg-rose-600/80 border border-white/15 flex items-center justify-center text-slate-100 transition"
            >
              <X size={16} strokeWidth={1.75} />
            </button>
          </div>
        </div>

        {/* Плашка завдання + смужка фази читання (Read Lead-In) */}
        <div className="mx-auto max-w-4xl rounded-2xl bg-[#162447]/92 backdrop-blur-md border border-white/15 px-4 py-2.5 shadow-xl max-h-[22vh] overflow-y-auto pointer-events-auto">
          <div className="text-center font-display text-sm sm:text-base font-extrabold text-white leading-snug whitespace-normal break-words">
            {hud.prompt}
          </div>

          <div className="mt-2 space-y-1">
            {hud.inLeadIn ? (
              <div className="text-[11px] font-semibold tracking-wide text-amber-300 text-center">
                Читай завдання...
              </div>
            ) : hud.feedbackText ? (
              <div
                className={`text-xs sm:text-sm font-bold text-center ${
                  hud.feedbackKind === 'ok' ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                {hud.feedbackText}
              </div>
            ) : null}

            <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
              <div
                ref={leadInBarRef}
                className="h-full rounded-full transition-colors"
                style={{
                  width: '0%',
                  backgroundColor: hud.inLeadIn ? '#FBBF24' : '#34D399',
                }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
