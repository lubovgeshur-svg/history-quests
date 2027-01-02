import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Flame,
  Keyboard,
  Play,
  Shuffle,
  Swords,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { formatGradeLabel, matchesGrade, shortSubjectTag } from '../lib/clioSession';
import { calculateGrade12, resolveGrade12 } from '../lib/grading';
import { awardStudentElevation } from '../lib/elevationEngine';
import OlympicCeremony from './OlympicCeremony';
import {
  buildDuelCeremonyData,
  buildDuelRounds,
  DUEL_WORLDS,
  fetchDuelPacksForGrade,
} from '../utils/duelAdapter';

const GRADE_FILTERS = ['ALL', 5, 6, 7, 8, 9, 10, 11];
const LEFT_KEYS_LABELS = ['Q', 'W', 'E'];
const RIGHT_KEYS_LABELS = ['I', 'O', 'P'];
const MOBILE_OPTION_LABELS = ['А', 'Б', 'В'];
const GRADES_LIST = [5, 6, 7, 8, 9, 10, 11];
const GLASS_CARD =
  'bg-[#1E293B]/92 backdrop-blur-xl border border-slate-700/80 shadow-[0_20px_50px_-20px_rgba(15,23,42,0.8)]';

/** Алгоритм Fisher-Yates для чесного випадкового поділу класу */
function shuffleList(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function splitIntoTwoTeams(students) {
  const shuffled = shuffleList(students);
  const left = [];
  const right = [];
  shuffled.forEach((st, idx) => {
    if (idx % 2 === 0) left.push(st);
    else right.push(st);
  });
  return { left, right };
}

// ===== Процедурний Web Audio API синтезатор =====
function createDuelAudio() {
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
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + dur);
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
    cannon: () => {
      const c = ensureCtx();
      if (!c) return;
      try {
        tone(c, 165, 42, 'sawtooth', 0.24, 0.14);
        tone(c, 92, 32, 'triangle', 0.28, 0.16);
      } catch {}
    },
    explosion: (isSuper = false) => {
      const c = ensureCtx();
      if (!c) return;
      try {
        const dur = isSuper ? 0.5 : 0.34;
        const buf = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate);
        const ch = buf.getChannelData(0);
        for (let i = 0; i < ch.length; i += 1) ch[i] = Math.random() * 2 - 1;
        const src = c.createBufferSource();
        src.buffer = buf;
        const f = c.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.setValueAtTime(isSuper ? 1200 : 750, c.currentTime);
        f.frequency.exponentialRampToValueAtTime(120, c.currentTime + dur);
        const g = c.createGain();
        g.gain.setValueAtTime(isSuper ? 0.2 : 0.13, c.currentTime);
        g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
        src.connect(f);
        f.connect(g);
        g.connect(c.destination);
        src.start();
        tone(c, 110, 35, 'triangle', dur, isSuper ? 0.18 : 0.12);
      } catch {}
    },
    misfire: () => {
      const c = ensureCtx();
      if (!c) return;
      try {
        tone(c, 220, 120, 'square', 0.14, 0.055);
        tone(c, 130, 75, 'sawtooth', 0.22, 0.06, 0.09);
      } catch {}
    },
    victory: () => {
      const c = ensureCtx();
      if (!c) return;
      try {
        [392, 523.25, 659.25, 783.99].forEach((f, i) => {
          tone(c, f, null, 'triangle', i === 3 ? 0.8 : 0.18, 0.11, i * 0.13);
        });
      } catch {}
    },
  };
}

const VISUAL_WORLDS = {
  cossack: {
    skyTop: '#040917', skyMid: '#0D1B36', skyBot: '#182A4A',
    hillFar: '#0A1529', hillNear: '#0E1F38', ground: '#08121E',
    glow: 'rgba(251, 146, 60, 0.14)', ember: 'rgba(251, 146, 60, 0.65)'
  },
  archive: {
    skyTop: '#07080B', skyMid: '#13161E', skyBot: '#1D222D',
    hillFar: '#0E1016', hillNear: '#151821', ground: '#0A0C10',
    glow: 'rgba(251, 191, 36, 0.12)', ember: 'rgba(251, 191, 36, 0.55)'
  },
  antiquity: {
    skyTop: '#0B0714', skyMid: '#1B132C', skyBot: '#291D3D',
    hillFar: '#140E21', hillNear: '#1C142D', ground: '#0E0A17',
    glow: 'rgba(52, 211, 153, 0.13)', ember: 'rgba(52, 211, 153, 0.55)'
  }
};

function drawWorldBackdrop(ctx, W, H, groundY, worldKey, ts, embers) {
  const w = VISUAL_WORLDS[worldKey] || VISUAL_WORLDS.cossack;
  // 1. Об'ємне небо
  const sky = ctx.createLinearGradient(0, 0, 0, groundY);
  sky.addColorStop(0, w.skyTop);
  sky.addColorStop(0.55, w.skyMid);
  sky.addColorStop(1, w.skyBot);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // 2. Радіальне сяйво горизонту + тонкі прожектори
  const glow = ctx.createRadialGradient(W * 0.5, groundY, 20, W * 0.5, groundY, W * 0.55);
  glow.addColorStop(0, w.glow);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, groundY);

  // 3. Дальні та ближні силуети пагорбів
  ctx.fillStyle = w.hillFar;
  ctx.beginPath();
  ctx.moveTo(0, groundY);
  ctx.quadraticCurveTo(W * 0.22, groundY - 95, W * 0.48, groundY - 38);
  ctx.quadraticCurveTo(W * 0.78, groundY - 110, W, groundY - 25);
  ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath();
  ctx.fill();

  ctx.fillStyle = w.hillNear;
  ctx.beginPath();
  ctx.moveTo(0, groundY);
  ctx.quadraticCurveTo(W * 0.3, groundY - 45, W * 0.55, groundY - 12);
  ctx.quadraticCurveTo(W * 0.82, groundY - 52, W, groundY - 10);
  ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath();
  ctx.fill();

  // 4. Земля + світлова лінія горизонту
  ctx.fillStyle = w.ground;
  ctx.fillRect(0, groundY, W, H - groundY);
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(0, groundY); ctx.lineTo(W, groundY); ctx.stroke();

  // 5. Живі іскри, що піднімаються вгору
  ctx.fillStyle = w.ember;
  for (const e of embers) {
    ctx.beginPath();
    ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawDetailedBastion(ctx, x, groundY, side, accent, recoil, hitFlash, ts) {
  ctx.save();
  ctx.translate(x, groundY);
  const dir = side === 1 ? 1 : -1;

  // Світіння під фортецею
  const baseGlow = ctx.createRadialGradient(0, 0, 8, 0, 0, 95);
  baseGlow.addColorStop(0, side === 1 ? 'rgba(16,185,129,0.28)' : 'rgba(245,158,11,0.28)');
  baseGlow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = baseGlow;
  ctx.fillRect(-95, -95, 190, 95);

  // Прапор, що майорить на вітрі
  const wave = Math.sin(ts * 0.006 + side) * 4;
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, -86); ctx.lineTo(0, -124); ctx.stroke();
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.moveTo(0, -122);
  ctx.quadraticCurveTo(dir * 16, -118 + wave, dir * 32, -112 - wave * 0.5);
  ctx.lineTo(0, -104);
  ctx.closePath();
  ctx.fill();

  // Головний кам'яний бастіон із зубцями (кренеляж — БЕЗ трикутного даху!)
  const wallGrad = ctx.createLinearGradient(0, -88, 0, 0);
  wallGrad.addColorStop(0, hitFlash > 0.1 ? '#9F1239' : '#1E293B');
  wallGrad.addColorStop(1, hitFlash > 0.1 ? '#4C0519' : '#0B1320');
  ctx.fillStyle = wallGrad;
  ctx.strokeStyle = hitFlash > 0.1 ? '#FB7185' : accent;
  ctx.lineWidth = 2.5;
  ctx.shadowColor = hitFlash > 0.1 ? '#F43F5E' : accent;
  ctx.shadowBlur = 16;

  ctx.beginPath();
  ctx.moveTo(-58, 0);
  ctx.lineTo(-52, -74);
  // Зубці вежі
  ctx.lineTo(-38, -74); ctx.lineTo(-38, -60);
  ctx.lineTo(-22, -60); ctx.lineTo(-22, -86);
  ctx.lineTo(22, -86);  ctx.lineTo(22, -60);
  ctx.lineTo(38, -60);  ctx.lineTo(38, -74);
  ctx.lineTo(52, -74);
  ctx.lineTo(58, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Світлова арка воріт
  ctx.shadowBlur = 10;
  ctx.fillStyle = side === 1 ? 'rgba(16,185,129,0.22)' : 'rgba(245,158,11,0.22)';
  ctx.beginPath();
  ctx.arc(0, -18, 16, Math.PI, 0);
  ctx.lineTo(16, 0); ctx.lineTo(-16, 0); ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Енергетичне ядро вежі
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(0, -56, 7 + Math.sin(ts * 0.005) * 1.5, 0, Math.PI * 2);
  ctx.fill();

  // Масивна гармата на бойовій платформі з віддачею
  ctx.save();
  ctx.translate(dir * (36 - recoil), -52);
  ctx.rotate(dir * -0.32);
  ctx.fillStyle = '#0F172A';
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.roundRect(dir === 1 ? -6 : -42, -9, 48, 18, 6);
  ctx.fill();
  ctx.stroke();
  // Дульне кільце
  ctx.fillStyle = accent;
  ctx.fillRect(dir === 1 ? 36 : -42, -10, 6, 20);
  ctx.restore();

  ctx.restore();
}

export default function BastionDuelGame({
  mode = 'projector',
  teacherId = null,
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
  const [selectedTopicId, setSelectedTopicId] = useState(() => initialPack?.meta?.id || '');
  const [worldId, setWorldId] = useState('cossack');
  const [leftName, setLeftName] = useState(() =>
    isSolo ? (studentSession?.displayName || 'МОЯ ФОРТЕЦЯ') : 'СІЧ · ЗАХІД'
  );
  const [rightName, setRightName] = useState(() => (isSolo ? 'ОЛІМП-БОТ' : 'ОЛІМП · СХІД'));
  const [udlCalm, setUdlCalm] = useState(false);
  const [muted, setMuted] = useState(false);

  // Режим поділу класу та авто-естафета пар (тільки mode="projector")
  const [projectorFormat, setProjectorFormat] = useState('class'); // 'class' | 'quick'
  const [rosterGrade, setRosterGrade] = useState(() =>
    activeClass?.grade ? Number(activeClass.grade) : 6
  );
  const [rosterByGrade, setRosterByGrade] = useState({});
  const [loadingRoster, setLoadingRoster] = useState(!isSolo);
  const [absentIds, setAbsentIds] = useState(() => new Set());
  const [leftTeamRoster, setLeftTeamRoster] = useState([]);
  const [rightTeamRoster, setRightTeamRoster] = useState([]);
  const [hasSplitOnce, setHasSplitOnce] = useState(false);
  const [pairIdx, setPairIdx] = useState(0);

  // Реактивний HUD
  const [hud, setHud] = useState({
    leftHp: 100,
    rightHp: 100,
    ropePos: 50,
    roundIdx: 0,
    round: null,
    leftStreak: 0,
    rightStreak: 0,
    leftCooldown: false,
    rightCooldown: false,
  });

  const [ceremonyData, setCeremonyData] = useState(null);
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );

  const canvasRef = useRef(null);
  const arenaBoxRef = useRef(null);
  const audioRef = useRef(null);
  const rafRef = useRef(null);
  const timersRef = useRef([]);
  const botTimerRef = useRef(null);
  const savedRef = useRef(false);

  if (!audioRef.current) audioRef.current = createDuelAudio();

  const gameRef = useRef({
    running: false,
    ending: false,
    compactArena: false,
    width: 800,
    height: 600,
    world: DUEL_WORLDS[0],
    rounds: [],
    roundIdx: 0,
    leftHp: 100,
    rightHp: 100,
    ropePos: 50,
    leftRecoil: 0,
    rightRecoil: 0,
    leftFlash: 0,
    rightFlash: 0,
    leftCooldownUntil: 0,
    rightCooldownUntil: 0,
    leftStats: { hits: 0, shots: 0, streak: 0, maxStreak: 0 },
    rightStats: { hits: 0, shots: 0, streak: 0, maxStreak: 0 },
    misfireRound: null,
    strongestRound: null,
    projectiles: [],
    particles: [],
    floats: [],
    shake: 0,
    packMeta: null,
  });

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
    if (botTimerRef.current !== null) {
      window.clearTimeout(botTimerRef.current);
      botTimerRef.current = null;
    }
  }, []);

  const schedule = useCallback((fn, ms) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      fn();
    }, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  useEffect(() => {
    const checkViewport = () => {
      setIsMobileViewport(window.innerWidth < 768);
    };
    window.addEventListener('resize', checkViewport);
    return () => window.removeEventListener('resize', checkViewport);
  }, []);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
      clearTimers();
    };
  }, [clearTimers]);

  useEffect(() => {
    if (isSolo || initialPack) return undefined;
    let active = true;
    setLoadingPacks(true);
    fetchDuelPacksForGrade(null).then((list) => {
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

  // Завантаження учнів із Supabase (БЕЗ pin_hash): строго активний activeClassId,
  // із безпечним fallback для автономного запуску без переданого activeClassId
  useEffect(() => {
    if (isSolo) return undefined;
    let active = true;
    (async () => {
      setLoadingRoster(true);
      try {
        if (activeClassId) {
          const { data: stData, error: stErr } = await supabase
            .from('clio_students')
            .select('id, class_id, display_name')
            .eq('class_id', activeClassId)
            .order('display_name', { ascending: true });

          if (!active) return;
          if (stErr || !Array.isArray(stData)) {
            setRosterByGrade({});
            setLeftTeamRoster([]);
            setRightTeamRoster([]);
            setHasSplitOnce(false);
            setLoadingRoster(false);
            return;
          }

          const targetGrade = Number(activeClass?.grade) || 6;
          const seen = new Set();
          const list = [];
          stData.forEach((st) => {
            const norm = String(st.display_name || '').trim().toLowerCase();
            if (!norm || seen.has(norm)) return;
            seen.add(norm);
            list.push({ id: st.id, display_name: st.display_name });
          });

          setRosterGrade(targetGrade);
          setRosterByGrade({ [targetGrade]: list });
          setAbsentIds(new Set());
          if (list.length > 0) {
            const initSplit = splitIntoTwoTeams(list);
            setLeftTeamRoster(initSplit.left);
            setRightTeamRoster(initSplit.right);
            setHasSplitOnce(true);
          } else {
            setLeftTeamRoster([]);
            setRightTeamRoster([]);
            setHasSplitOnce(false);
          }
          setLoadingRoster(false);
          return;
        }

        // Безпечний fallback, якщо гру відкрили без переданого activeClassId
        let uid = teacherId;
        if (!uid) {
          const { data: userRes } = await supabase.auth.getUser();
          uid = userRes?.user?.id || null;
        }
        if (!uid) {
          if (active) setLoadingRoster(false);
          return;
        }

        const { data: clsData, error: clsErr } = await supabase
          .from('clio_classes')
          .select('id, name, grade, subject')
          .eq('teacher_id', uid)
          .order('grade', { ascending: true });
        if (clsErr || !Array.isArray(clsData) || clsData.length === 0) {
          if (active) setLoadingRoster(false);
          return;
        }

        const classIds = clsData.map((c) => c.id);
        const classGradeById = {};
        clsData.forEach((c) => {
          classGradeById[c.id] = Number(c.grade);
        });

        const { data: stData, error: stErr } = await supabase
          .from('clio_students')
          .select('id, class_id, display_name')
          .in('class_id', classIds)
          .order('display_name', { ascending: true });

        if (!active || stErr || !Array.isArray(stData)) {
          if (active) setLoadingRoster(false);
          return;
        }

        const grouped = {};
        const seenByGrade = {};
        stData.forEach((st) => {
          const g = classGradeById[st.class_id];
          if (!GRADES_LIST.includes(g)) return;
          if (!grouped[g]) {
            grouped[g] = [];
            seenByGrade[g] = new Set();
          }
          const norm = String(st.display_name || '').trim().toLowerCase();
          if (!norm || seenByGrade[g].has(norm)) return;
          seenByGrade[g].add(norm);
          grouped[g].push({ id: st.id, display_name: st.display_name });
        });

        if (!active) return;
        setRosterByGrade(grouped);

        const firstWithStudents = GRADES_LIST.find((g) => (grouped[g] || []).length > 0);
        if (firstWithStudents) {
          setRosterGrade(firstWithStudents);
          const initSplit = splitIntoTwoTeams(grouped[firstWithStudents]);
          setLeftTeamRoster(initSplit.left);
          setRightTeamRoster(initSplit.right);
          setHasSplitOnce(true);
        }
      } catch {
        // Якщо список не завантажився — учитель завжди може перейти на 1-на-1
      } finally {
        if (active) setLoadingRoster(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [isSolo, teacherId, activeClassId, activeClass?.grade]);

  const gradeStudents = useMemo(
    () => rosterByGrade[rosterGrade] || [],
    [rosterByGrade, rosterGrade]
  );

  const handleSelectRosterGrade = useCallback(
    (g) => {
      setRosterGrade(g);
      setAbsentIds(new Set());
      const list = rosterByGrade[g] || [];
      if (list.length > 0) {
        const sp = splitIntoTwoTeams(list);
        setLeftTeamRoster(sp.left);
        setRightTeamRoster(sp.right);
        setHasSplitOnce(true);
      } else {
        setLeftTeamRoster([]);
        setRightTeamRoster([]);
        setHasSplitOnce(false);
      }
    },
    [rosterByGrade]
  );

  const handleRandomSplit = useCallback(() => {
    const present = gradeStudents.filter((s) => !absentIds.has(s.id));
    const sp = splitIntoTwoTeams(present);
    setLeftTeamRoster(sp.left);
    setRightTeamRoster(sp.right);
    setHasSplitOnce(true);
  }, [gradeStudents, absentIds]);

  const handleToggleAbsent = useCallback((studentId) => {
    setAbsentIds((prev) => {
      const next = new Set(prev);
      if (next.has(studentId)) next.delete(studentId);
      else next.add(studentId);
      return next;
    });
  }, []);

  const activeLeftRoster = useMemo(
    () => leftTeamRoster.filter((s) => !absentIds.has(s.id)),
    [leftTeamRoster, absentIds]
  );
  const activeRightRoster = useMemo(
    () => rightTeamRoster.filter((s) => !absentIds.has(s.id)),
    [rightTeamRoster, absentIds]
  );
  const isClassRelayActive =
    !isSolo && projectorFormat === 'class' && activeLeftRoster.length > 0 && activeRightRoster.length > 0;
  const currentLeftShooter = isClassRelayActive
    ? activeLeftRoster[pairIdx % activeLeftRoster.length]
    : null;
  const currentRightShooter = isClassRelayActive
    ? activeRightRoster[pairIdx % activeRightRoster.length]
    : null;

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
    () => DUEL_WORLDS.find((w) => w.id === worldId) || DUEL_WORLDS[0],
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

  const syncHud = useCallback(() => {
    const g = gameRef.current;
    const now = Date.now();
    setHud({
      leftHp: Math.max(0, Math.round(g.leftHp)),
      rightHp: Math.max(0, Math.round(g.rightHp)),
      ropePos: Math.max(0, Math.min(100, g.ropePos)),
      roundIdx: g.roundIdx,
      round: g.rounds[g.roundIdx % Math.max(1, g.rounds.length)] || null,
      leftStreak: g.leftStats.streak,
      rightStreak: g.rightStats.streak,
      leftCooldown: now < g.leftCooldownUntil,
      rightCooldown: now < g.rightCooldownUntil,
    });
  }, []);

  const spawnBurst = useCallback((x, y, color, count = 26) => {
    const g = gameRef.current;
    for (let i = 0; i < count; i += 1) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.25;
      const spd = 70 + Math.random() * 240;
      g.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 70,
        life: 0.45 + Math.random() * 0.45,
        size: 2.2 + Math.random() * 4.2,
        color: i % 3 === 0 ? '#FDE68A' : color,
      });
    }
  }, []);

  // Завершення дуелі -> 1s вибух перемоги -> <OlympicCeremony />
  const concludeDuel = useCallback(
    async (winnerSide) => {
      const g = gameRef.current;
      if (g.ending) return;
      g.ending = true;
      if (botTimerRef.current !== null) {
        window.clearTimeout(botTimerRef.current);
        botTimerRef.current = null;
      }

      audioRef.current?.victory();
      const targetX = winnerSide === 'left' ? (g.compactArena ? g.width - 54 : g.width - 110) : (g.compactArena ? 54 : 110);
      const targetY = g.compactArena ? Math.max(40, g.height - 52) : g.height - 150;
      spawnBurst(targetX, targetY, '#F59E0B', 60);
      g.shake = 22;

      const leftWon = winnerSide === 'left';
      const grade12 = calculateGrade12(
        g.leftStats.hits,
        Math.max(1, g.leftStats.shots)
      );
      let elevationEarned = Math.round(g.leftStats.hits * 25 + (leftWon ? 80 : 20));

      if (isSolo && studentSession?.studentId && !savedRef.current) {
        savedRef.current = true;
        const rawPackId = String(g.packMeta?.id || 'bastionduel');
        const topicKey = `warmup:duel-${rawPackId}`;
        const pct = g.leftStats.shots > 0 ? Math.round((g.leftStats.hits / g.leftStats.shots) * 100) : 0;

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
            badge: 'Дуель Бастіонів',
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
            sourceId: `duel:${rawPackId}`,
            sourceTitle: `Дуель Бастіонів: ${g.packMeta?.title || rawPackId}`,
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

      schedule(() => {
        g.running = false;
        if (rafRef.current !== null) {
          window.cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
        const data = buildDuelCeremonyData({
          mode: isSolo ? 'solo' : 'projector',
          packMeta: g.packMeta,
          worldId,
          leftName,
          rightName,
          winner: winnerSide,
          leftStats: { ...g.leftStats, hp: Math.max(0, Math.round(g.leftHp)) },
          rightStats: { ...g.rightStats, hp: Math.max(0, Math.round(g.rightHp)) },
          misfireRound: g.misfireRound,
          strongestRound: g.strongestRound,
          grade12,
          elevationEarned,
        });
        setCeremonyData(data);
        setPhase('ceremony');
      }, 1000);
    },
    [spawnBurst, isSolo, studentSession, onElevationAwarded, schedule, worldId, leftName, rightName]
  );

  // Запуск снаряда (звичайного або 3-серійного Супер-Залпу)
  const launchCannonball = useCallback((side, damage, ropeShift, isSuper) => {
    const g = gameRef.current;
    const isLeft = side === 'left';
    const isCompact = Boolean(g.compactArena);
    const groundY = isCompact ? g.height - 18 : g.height - (g.width < 640 ? 220 : 185);
    const fortScale = isCompact ? Math.min(0.62, Math.max(0.46, (g.height - 28) / 170)) : 1;
    const leftX = isCompact ? Math.max(46, Math.round(g.width * 0.14)) : 112;
    const rightX = g.width - leftX;
    const startX = isCompact ? (isLeft ? leftX + Math.round(24 * fortScale) : rightX - Math.round(24 * fortScale)) : (isLeft ? 128 : g.width - 128);
    const targetX = isCompact ? (isLeft ? rightX : leftX) : (isLeft ? g.width - 110 : 110);
    const cannonY = isCompact ? groundY - Math.round(62 * fortScale) : groundY - 70;

    if (isLeft) g.leftRecoil = 14;
    else g.rightRecoil = 14;

    audioRef.current?.cannon();

    g.projectiles.push({
      side,
      startX,
      targetX,
      startY: cannonY,
      targetY: cannonY + 2,
      progress: 0,
      speed: isSuper ? 2.1 : 1.75,
      damage,
      ropeShift,
      isSuper,
    });
  }, []);

  // Обробка відповіді сторони ('left' | 'right')
  const handleSideAnswer = useCallback(
    (side, optionIdx) => {
      const g = gameRef.current;
      if (!g.running || g.ending) return;
      const now = Date.now();
      const cooldownUntil = side === 'left' ? g.leftCooldownUntil : g.rightCooldownUntil;
      if (now < cooldownUntil) return;

      const round = g.rounds[g.roundIdx % g.rounds.length];
      if (!round || optionIdx < 0 || optionIdx >= round.options.length) return;

      audioRef.current?.unlock();
      const stats = side === 'left' ? g.leftStats : g.rightStats;
      stats.shots += 1;

      const isCorrect = optionIdx === round.correctIdx;

      if (isCorrect) {
        stats.hits += 1;
        stats.streak += 1;
        stats.maxStreak = Math.max(stats.maxStreak, stats.streak);
        g.strongestRound = g.strongestRound || round;

        const isSuper = stats.streak >= 3;
        if (isSuper) {
          stats.streak = 0;
          // 3-серійний «Супер-Залп» (3 ядра поспіль!)
          g.floats.push({
            x: g.compactArena ? g.width / 2 : (side === 'left' ? 150 : g.width - 150),
            y: g.compactArena ? 38 : g.height - 270,
            text: 'СУПЕР-ЗАЛП!',
            color: '#FCD34D',
            life: 1.2,
          });
          launchCannonball(side, 12, 5, true);
          schedule(() => { if (g.running && !g.ending) launchCannonball(side, 12, 5, true); }, 170);
          schedule(() => { if (g.running && !g.ending) launchCannonball(side, 12, 6, true); }, 340);
        } else {
          launchCannonball(side, 25, 11, false);
        }

        // Перехід до наступного раунду та авто-естафета наступної пари
        g.roundIdx = (g.roundIdx + 1) % g.rounds.length;
        if (!isSolo && projectorFormat === 'class') {
          setPairIdx((p) => p + 1);
        }
        syncHud();
      } else {
        // Осічка -> перезарядка 1.4 с
        stats.streak = 0;
        g.misfireRound = round;
        audioRef.current?.misfire();
        const fx = g.compactArena
          ? (side === 'left' ? Math.max(46, Math.round(g.width * 0.14)) : g.width - Math.max(46, Math.round(g.width * 0.14)))
          : (side === 'left' ? 115 : g.width - 115);
        const fy = g.compactArena ? Math.max(44, g.height - 62) : g.height - 220;
        spawnBurst(fx, fy, '#94A3B8', 16);
        g.floats.push({
          x: fx,
          y: g.compactArena ? Math.max(28, fy - 24) : g.height - 255,
          text: 'ОСІЧКА!',
          color: '#FDA4AF',
          life: 1.0,
        });

        if (side === 'left') g.leftCooldownUntil = now + 1400;
        else g.rightCooldownUntil = now + 1400;
        syncHud();
        schedule(() => syncHud(), 1420);
      }
    },
    [launchCannonball, schedule, spawnBurst, syncHud, isSolo, projectorFormat]
  );

  // Планування пострілу ШІ-бота «Олімп-Бот» у solo-режимі
  const scheduleBotTurn = useCallback(() => {
    if (!isSolo) return;
    if (botTimerRef.current !== null) window.clearTimeout(botTimerRef.current);

    const delayMs = udlCalm
      ? 9000 + Math.random() * 3000
      : 5500 + Math.random() * 2000;

    botTimerRef.current = window.setTimeout(() => {
      const g = gameRef.current;
      if (!g.running || g.ending) return;
      const round = g.rounds[g.roundIdx % g.rounds.length];
      if (round) {
        const hitChance = udlCalm ? 0.45 : 0.65;
        const willHit = Math.random() < hitChance;
        const chosenIdx = willHit
          ? round.correctIdx
          : round.options.findIndex((_, idx) => idx !== round.correctIdx);
        handleSideAnswer('right', chosenIdx >= 0 ? chosenIdx : 0);
      }
      scheduleBotTurn();
    }, delayMs);
  }, [isSolo, udlCalm, handleSideAnswer]);

  // Старт дуелі
  const startDuel = useCallback(() => {
    if (!activePack) return;
    const rounds = buildDuelRounds(activePack);
    if (rounds.length === 0) return;

    audioRef.current?.unlock();
    clearTimers();
    savedRef.current = false;

    const g = gameRef.current;
    g.rounds = rounds;
    g.roundIdx = 0;
    g.leftHp = 100;
    g.rightHp = 100;
    g.ropePos = 50;
    g.leftRecoil = 0;
    g.rightRecoil = 0;
    g.leftFlash = 0;
    g.rightFlash = 0;
    g.leftCooldownUntil = 0;
    g.rightCooldownUntil = 0;
    g.leftStats = { hits: 0, shots: 0, streak: 0, maxStreak: 0 };
    g.rightStats = { hits: 0, shots: 0, streak: 0, maxStreak: 0 };
    g.misfireRound = null;
    g.strongestRound = null;
    g.projectiles = [];
    g.particles = [];
    g.floats = [];
    g.shake = 0;
    g.ending = false;
    g.running = true;
    g.packMeta = activePack.meta || {};
    g.world = activeWorld;

    setPairIdx(0);
    setPhase('playing');
    syncHud();
  }, [activePack, activeWorld, clearTimers, syncHud]);

  // Ігровий цикл 60 FPS Canvas
  useEffect(() => {
    if (phase !== 'playing') return undefined;
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const g = gameRef.current;
    const resize = () => {
      const box = isMobileViewport ? arenaBoxRef.current : null;
      const w = box ? Math.max(240, box.clientWidth || window.innerWidth) : window.innerWidth;
      const h = box ? Math.max(150, box.clientHeight || 175) : window.innerHeight;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      g.compactArena = Boolean(isMobileViewport);
      g.width = w;
      g.height = h;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);
    let ro = null;
    if (isMobileViewport && arenaBoxRef.current && typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => resize());
      ro.observe(arenaBoxRef.current);
    }
    if (isSolo) scheduleBotTurn();

    const embers = Array.from({ length: 42 }, () => ({
      x: Math.random() * g.width,
      y: Math.random() * g.height,
      r: 1.1 + Math.random() * 2.2,
      vy: 14 + Math.random() * 26,
      vx: (Math.random() - 0.5) * 14,
    }));

    let last = performance.now();
    const tick = (now) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;

      g.leftRecoil = Math.max(0, g.leftRecoil - dt * 45);
      g.rightRecoil = Math.max(0, g.rightRecoil - dt * 45);
      g.leftFlash = Math.max(0, g.leftFlash - dt * 3.5);
      g.rightFlash = Math.max(0, g.rightFlash - dt * 3.5);
      g.shake = Math.max(0, g.shake - dt * 40);

      const w = g.width;
      const h = g.height;
      const isCompact = Boolean(g.compactArena);
      const isMobile = isCompact || w < 640;
      const groundY = isCompact ? h - 18 : h - (isMobile ? 220 : 185);
      const fortScale = isCompact
        ? Math.min(0.62, Math.max(0.46, (h - 28) / 170))
        : (isMobile ? 0.68 : 1);
      const leftX = isCompact ? Math.max(46, Math.round(w * 0.14)) : (isMobile ? 64 : 112);
      const rightX = w - leftX;

      // Оновлення живих іскор фону
      for (const e of embers) {
        e.y -= e.vy * dt;
        e.x += (e.vx + Math.sin(now * 0.001 + e.r * 5) * 8) * dt;
        if (e.y < -6) {
          e.y = groundY + 12;
          e.x = Math.random() * w;
        }
        if (e.x < -8) e.x = w + 8;
        if (e.x > w + 8) e.x = -8;
      }

      // Фізика параболічних снарядів
      for (let i = g.projectiles.length - 1; i >= 0; i -= 1) {
        const p = g.projectiles[i];
        p.progress += p.speed * dt;
        const t = Math.min(1, p.progress);
        const cx = p.startX + (p.targetX - p.startX) * t;
        const arcH = isCompact
          ? Math.min(h * 0.42, Math.abs(p.targetX - p.startX) * 0.22)
          : Math.min(200, Math.abs(p.targetX - p.startX) * 0.28);
        const cy = p.startY + (p.targetY - p.startY) * t - Math.sin(t * Math.PI) * arcH;

        // Вогняний шлейф
        g.particles.push({
          x: cx,
          y: cy,
          vx: (Math.random() - 0.5) * 28,
          vy: (Math.random() - 0.5) * 28,
          life: 0.24,
          size: p.isSuper ? 5 : 3.6,
          color: p.isSuper ? '#FDE047' : '#FB923C',
        });

        if (t >= 1) {
          g.projectiles.splice(i, 1);
          audioRef.current?.explosion(p.isSuper);
          g.shake = Math.max(g.shake, p.isSuper ? 16 : 11);
          spawnBurst(p.targetX, p.targetY, p.isSuper ? '#F59E0B' : '#FB923C', p.isSuper ? 34 : 24);

          if (!g.ending) {
            if (p.side === 'left') {
              g.rightHp = Math.max(0, g.rightHp - p.damage);
              g.ropePos = Math.min(96, g.ropePos + p.ropeShift);
              g.rightFlash = 1;
            } else {
              g.leftHp = Math.max(0, g.leftHp - p.damage);
              g.ropePos = Math.max(4, g.ropePos - p.ropeShift);
              g.leftFlash = 1;
            }

            g.floats.push({
              x: p.targetX,
              y: isCompact ? Math.max(24, p.targetY - 24) : p.targetY - 36,
              text: isCompact ? `-${p.damage} HP` : `ВЛУЧАННЯ! -${p.damage} HP`,
              color: p.isSuper ? '#FCD34D' : '#FCA5A5',
              life: 1.0,
            });
            syncHud();

            if (g.rightHp <= 0 || g.ropePos >= 92) {
              concludeDuel('left');
            } else if (g.leftHp <= 0 || g.ropePos <= 8) {
              concludeDuel('right');
            }
          }
        }
      }

      // ===== МАЛЮВАННЯ СЦЕНИ =====
      ctx.save();
      if (g.shake > 0.4) {
        ctx.translate((Math.random() - 0.5) * g.shake, (Math.random() - 0.5) * g.shake);
      }

      // Фон, пагорби, земля та живі іскри (Canvas-еталон)
      const worldKey = g.world.id === 'archive20' ? 'archive' : g.world.id;
      drawWorldBackdrop(ctx, w, h, groundY, worldKey, now, embers);

      // Енергетичний канат із пульсуючим ядром
      const ropeY = isCompact ? groundY - Math.round(52 * fortScale) : groundY - 58;
      const ropePad = isCompact ? Math.round(28 * fortScale) : 36;
      const markerX = leftX + ropePad + ((rightX - ropePad - (leftX + ropePad)) * g.ropePos) / 100;
      ctx.save();
      ctx.strokeStyle = '#10B981';
      ctx.shadowColor = '#10B981';
      ctx.shadowBlur = 10;
      ctx.lineWidth = isCompact ? 3 : 4;
      ctx.beginPath();
      ctx.moveTo(leftX + ropePad, ropeY);
      ctx.lineTo(markerX, ropeY);
      ctx.stroke();

      ctx.strokeStyle = '#F59E0B';
      ctx.shadowColor = '#F59E0B';
      ctx.beginPath();
      ctx.moveTo(markerX, ropeY);
      ctx.lineTo(rightX - ropePad, ropeY);
      ctx.stroke();

      const pulseR = (isCompact ? 7 : 10) + Math.sin(now * 0.008) * (isCompact ? 2 : 3);
      ctx.shadowColor = '#FCD34D';
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.arc(markerX, ropeY, pulseR + 5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(245, 158, 11, 0.25)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(markerX, ropeY, pulseR, 0, Math.PI * 2);
      ctx.fillStyle = '#FCD34D';
      ctx.fill();
      ctx.restore();

      // 2 деталізовані кам'яні бастіони з кренеляжем (без трикутних дахів)
      ctx.save();
      ctx.translate(leftX, groundY);
      ctx.scale(fortScale, fortScale);
      drawDetailedBastion(ctx, 0, 0, 1, '#10B981', g.leftRecoil, g.leftFlash, now);
      ctx.restore();

      ctx.save();
      ctx.translate(rightX, groundY);
      ctx.scale(fortScale, fortScale);
      drawDetailedBastion(ctx, 0, 0, 2, '#F59E0B', g.rightRecoil, g.rightFlash, now);
      ctx.restore();

      // Снаряди (гарматні ядра)
      g.projectiles.forEach((p) => {
        const t = Math.min(1, p.progress);
        const cx = p.startX + (p.targetX - p.startX) * t;
        const arcH = isCompact
          ? Math.min(h * 0.42, Math.abs(p.targetX - p.startX) * 0.22)
          : Math.min(200, Math.abs(p.targetX - p.startX) * 0.28);
        const cy = p.startY + (p.targetY - p.startY) * t - Math.sin(t * Math.PI) * arcH;
        ctx.beginPath();
        ctx.arc(cx, cy, p.isSuper ? 10 : 8, 0, Math.PI * 2);
        ctx.fillStyle = p.isSuper ? '#FDE047' : '#F8FAFC';
        ctx.fill();
        ctx.strokeStyle = '#FB923C';
        ctx.lineWidth = 3;
        ctx.stroke();
      });

      // Частинки вибухів / диму
      for (let i = g.particles.length - 1; i >= 0; i -= 1) {
        const pt = g.particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vy += 280 * dt;
        pt.life -= dt;
        if (pt.life <= 0) {
          g.particles.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = Math.max(0, pt.life);
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size * pt.life, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Спливаючий текст
      ctx.font = `900 ${isMobile ? 14 : 18}px Montserrat, Inter, sans-serif`;
      ctx.textAlign = 'center';
      for (let i = g.floats.length - 1; i >= 0; i -= 1) {
        const f = g.floats[i];
        f.y -= 44 * dt;
        f.life -= dt;
        if (f.life <= 0) {
          g.floats.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = Math.max(0, Math.min(1, f.life));
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, f.x, f.y);
      }
      ctx.globalAlpha = 1;

      ctx.restore();

      if (g.running) rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);

    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      window.removeEventListener('resize', resize);
      if (ro) ro.disconnect();
      if (botTimerRef.current !== null) {
        window.clearTimeout(botTimerRef.current);
        botTimerRef.current = null;
      }
    };
  }, [phase, isSolo, isMobileViewport, scheduleBotTurn, spawnBurst, syncHud, concludeDuel]);

  // Клавіатура: Q/W/E (EN) + й/ц/у (UA) vs I/O/P (EN) + ш/щ/з (UA), M, Esc
  useEffect(() => {
    if (phase !== 'playing') return undefined;
    const onKey = (e) => {
      if (e.defaultPrevented) return;
      const code = e.code;
      const k = String(e.key || '').toLowerCase();

      if (k === 'escape') {
        onClose?.();
        return;
      }
      if (code === 'KeyM' || k === 'm' || k === 'ь') {
        e.preventDefault();
        toggleMute();
        return;
      }

      // Ліва фортеця (Q/W/E та й/ц/у)
      if (code === 'KeyQ' || k === 'q' || k === 'й') {
        e.preventDefault();
        handleSideAnswer('left', 0);
      } else if (code === 'KeyW' || k === 'w' || k === 'ц') {
        e.preventDefault();
        handleSideAnswer('left', 1);
      } else if (code === 'KeyE' || k === 'e' || k === 'у') {
        e.preventDefault();
        handleSideAnswer('left', 2);
      }

      // Права фортеця (тільки у projector: I/O/P та ш/щ/з)
      if (!isSolo) {
        if (code === 'KeyI' || k === 'i' || k === 'ш') {
          e.preventDefault();
          handleSideAnswer('right', 0);
        } else if (code === 'KeyO' || k === 'o' || k === 'щ') {
          e.preventDefault();
          handleSideAnswer('right', 1);
        } else if (code === 'KeyP' || k === 'p' || k === 'з') {
          e.preventDefault();
          handleSideAnswer('right', 2);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, isSolo, onClose, toggleMute, handleSideAnswer]);

  // ФАЗА 3: Олімпійський Фінал
  if (phase === 'ceremony' && ceremonyData) {
    return <OlympicCeremony {...ceremonyData} onClose={onClose} />;
  }

  // ФАЗА 1: ЛОБІ
  if (phase === 'lobby') {
    return (
      <div
        className="fixed inset-0 z-[100] bg-[#162447] overflow-hidden h-[100dvh] w-full text-[#F1F5F9] flex flex-col font-sans"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
        role="dialog"
        aria-modal="true"
        aria-label="Дуель Бастіонів"
      >
        <div
          className="pointer-events-none absolute inset-0"
          style={{ background: `radial-gradient(circle at 50% 25%, ${activeWorld.bgTop}, ${activeWorld.bgBottom})` }}
        />

        <header className="relative z-10 shrink-0 h-14 px-4 sm:px-6 border-b border-white/10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-300 flex items-center justify-center shrink-0">
              <Swords size={17} strokeWidth={1.75} />
            </div>
            <span className="font-display text-sm sm:text-base font-black uppercase tracking-wider text-amber-300 truncate">
              Дуель Бастіонів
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

        <main className="relative z-10 flex-1 min-h-0 overflow-y-auto px-4 py-4 flex flex-col items-center">
          <div className={`my-auto w-full ${isSolo ? 'max-w-md' : 'max-w-5xl'} rounded-3xl p-5 sm:p-6 space-y-4 ${GLASS_CARD}`}>
            <div className="text-center space-y-1">
              <h1 className="font-display text-2xl sm:text-3xl font-black text-white">
                {activePack?.meta?.title || 'Артилерія та Канат'}
              </h1>
              <p className="text-xs sm:text-sm text-slate-300">
                {isSolo
                  ? 'Захисти свою фортецю проти ШІ-бота «Олімп-Бот»'
                  : 'Оберіть формат, тему — і натискайте «Почати дуель»'}
              </p>
            </div>

            {/* Крок 1: Перемикач формату для вчителя */}
            {!isSolo && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setProjectorFormat('class')}
                  className={`py-2.5 px-3 rounded-xl border text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition ${
                    projectorFormat === 'class'
                      ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                      : 'border-white/10 bg-white/[0.04] text-slate-300 hover:border-white/25'
                  }`}
                >
                  <Users size={16} strokeWidth={1.75} />
                  <span>Весь клас (2 команди)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setProjectorFormat('quick')}
                  className={`py-2.5 px-3 rounded-xl border text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition ${
                    projectorFormat === 'quick'
                      ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                      : 'border-white/10 bg-white/[0.04] text-slate-300 hover:border-white/25'
                  }`}
                >
                  <Swords size={16} strokeWidth={1.75} />
                  <span>Швидка дуель 1-на-1 (без списку)</span>
                </button>
              </div>
            )}

            {/* Режим «Весь клас (2 команди)»: вибір класу + випадковий поділ у 2 колонки */}
            {!isSolo && projectorFormat === 'class' && (
              <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {activeClassId ? (
                      <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 border border-emerald-400/40 text-xs sm:text-sm font-bold text-white">
                        <span className="text-slate-300 font-medium">Клас:</span>
                        <span>
                          {formatGradeLabel(activeClass?.grade) || activeClass?.name || `${rosterGrade} клас`}
                          {shortSubjectTag(activeClass?.subject)
                            ? ` · ${shortSubjectTag(activeClass.subject)}`
                            : ''}
                        </span>
                        <span className="text-emerald-300 font-mono">
                          ({gradeStudents.length} уч.)
                        </span>
                      </div>
                    ) : (
                      <>
                        <label htmlFor="duel-grade-select" className="text-xs font-bold text-slate-300">
                          Клас:
                        </label>
                        <select
                          id="duel-grade-select"
                          value={rosterGrade}
                          onChange={(e) => handleSelectRosterGrade(Number(e.target.value))}
                          className="px-3 py-1.5 rounded-xl bg-slate-900 border border-white/20 text-xs sm:text-sm font-bold text-white focus:outline-none focus:border-amber-400"
                        >
                          {GRADES_LIST.map((g) => (
                            <option key={g} value={g}>
                              {g} клас ({(rosterByGrade[g] || []).length} уч.)
                            </option>
                          ))}
                        </select>
                      </>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={gradeStudents.length === 0}
                    onClick={handleRandomSplit}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-slate-950 font-display text-xs font-extrabold transition"
                  >
                    <Shuffle size={14} strokeWidth={2} />
                    <span>{hasSplitOnce ? 'Перемішати ще раз' : 'Поділити клас випадково'}</span>
                  </button>
                </div>

                {loadingRoster ? (
                  <div className="py-4 text-center text-xs text-slate-400">
                    Завантажуємо списки учнів…
                  </div>
                ) : gradeStudents.length === 0 ? (
                  <div className="py-3 text-center text-xs text-slate-400">
                    У {rosterGrade} класі ще немає завантажених учнів. Додайте їх у «Журналі» або оберіть «Швидка дуель 1-на-1».
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="rounded-xl border border-emerald-400/40 bg-emerald-500/10 p-2.5 space-y-2">
                        <div className="flex items-center justify-between text-xs font-display font-extrabold text-emerald-300">
                          <span>СІЧ · ЗАХІД</span>
                          <span className="font-mono">{activeLeftRoster.length} уч.</span>
                        </div>
                        <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                          {leftTeamRoster.map((st) => {
                            const isAbsent = absentIds.has(st.id);
                            return (
                              <button
                                key={st.id}
                                type="button"
                                onClick={() => handleToggleAbsent(st.id)}
                                title={isAbsent ? 'Повернути до команди' : 'Позначити відсутнім'}
                                className={`px-2 py-1 rounded-lg text-[11px] font-semibold border transition ${
                                  isAbsent
                                    ? 'border-white/10 bg-white/[0.02] text-slate-500 line-through opacity-45'
                                    : 'border-emerald-400/35 bg-emerald-500/15 text-emerald-100 hover:bg-emerald-500/25'
                                }`}
                              >
                                {st.display_name}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-2.5 space-y-2">
                        <div className="flex items-center justify-between text-xs font-display font-extrabold text-amber-300">
                          <span>ОЛІМП · СХІД</span>
                          <span className="font-mono">{activeRightRoster.length} уч.</span>
                        </div>
                        <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                          {rightTeamRoster.map((st) => {
                            const isAbsent = absentIds.has(st.id);
                            return (
                              <button
                                key={st.id}
                                type="button"
                                onClick={() => handleToggleAbsent(st.id)}
                                title={isAbsent ? 'Повернути до команди' : 'Позначити відсутнім'}
                                className={`px-2 py-1 rounded-lg text-[11px] font-semibold border transition ${
                                  isAbsent
                                    ? 'border-white/10 bg-white/[0.02] text-slate-500 line-through opacity-45'
                                    : 'border-amber-400/35 bg-amber-500/15 text-amber-100 hover:bg-amber-500/25'
                                }`}
                              >
                                {st.display_name}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-400 text-center">
                      Натисніть на ім’я учня, щоб тимчасово позначити його відсутнім сьогодні.
                    </p>
                  </>
                )}
              </div>
            )}

            {/* Крок 2: Тема дуелі */}
            {!isSolo && !initialPack && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-display text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                    Тема дуелі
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
                  <div className="py-5 text-center text-xs text-slate-300">Завантажуємо теми…</div>
                ) : (
                  <div className="max-h-32 overflow-y-auto space-y-1.5 pr-1">
                    {filteredPacks.map((entry) => {
                      const selected = activePack?.meta?.id === entry.topicId;
                      return (
                        <button
                          key={entry.topicId}
                          type="button"
                          onClick={() => setSelectedTopicId(entry.topicId)}
                          className={`w-full text-left px-3.5 py-2 rounded-xl border transition flex items-center justify-between gap-2 ${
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
                            {entry.duelRoundCount} р.
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Назви команд (у режимі швидкої дуелі 1-на-1) */}
            {!isSolo && projectorFormat === 'quick' && (
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-sky-300">Команда ліворуч (Q/W/E)</label>
                  <input
                    value={leftName}
                    onChange={(e) => setLeftName(e.target.value)}
                    maxLength={20}
                    className="w-full px-3 py-2 rounded-xl bg-white/[0.06] border border-white/15 text-sm font-bold text-white focus:outline-none focus:border-amber-400"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-orange-300">Команда праворуч (I/O/P)</label>
                  <input
                    value={rightName}
                    onChange={(e) => setRightName(e.target.value)}
                    maxLength={20}
                    className="w-full px-3 py-2 rounded-xl bg-white/[0.06] border border-white/15 text-sm font-bold text-white focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>
            )}

            {/* 3 світи */}
            <div className="grid grid-cols-3 gap-2">
              {DUEL_WORLDS.map((wItem) => (
                <button
                  key={wItem.id}
                  type="button"
                  onClick={() => setWorldId(wItem.id)}
                  className={`p-2 rounded-xl border text-center space-y-1 transition ${
                    worldId === wItem.id
                      ? 'border-amber-400 bg-white/15 text-white'
                      : 'border-white/10 bg-white/[0.04] text-slate-300 hover:border-white/25'
                  }`}
                >
                  <div className={`h-2 rounded-full bg-gradient-to-r ${wItem.swatch}`} />
                  <div className="text-[11px] font-bold truncate">{wItem.shortLabel}</div>
                </button>
              ))}
            </div>

            {isSolo && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setUdlCalm(false)}
                  className={`py-2.5 rounded-xl border text-xs font-bold transition ${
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
                  className={`py-2.5 rounded-xl border text-xs font-bold transition ${
                    udlCalm
                      ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                      : 'border-white/10 bg-white/[0.04] text-slate-300'
                  }`}
                >
                  UDL Спокійний темп
                </button>
              </div>
            )}

            <button
              type="button"
              disabled={!activePack}
              onClick={startDuel}
              className="w-full min-h-[48px] rounded-2xl bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-slate-950 font-display text-base font-black uppercase tracking-wider inline-flex items-center justify-center gap-2 transition"
            >
              <Play size={18} strokeWidth={2.2} />
              <span>Почати дуель</span>
            </button>

            {/* 1-рядкова візуальна інструкція для проєктора */}
            {!isSolo && (
              <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] sm:text-xs text-slate-300 border-t border-white/10 pt-2.5">
                <span className="inline-flex items-center gap-1">
                  <Keyboard size={13} strokeWidth={1.75} className="text-emerald-300" />
                  <span><strong className="text-emerald-300">СІЧ</strong> (зліва): клік або Q·W·E</span>
                </span>
                <span className="text-white/25">|</span>
                <span className="inline-flex items-center gap-1">
                  <Keyboard size={13} strokeWidth={1.75} className="text-amber-300" />
                  <span><strong className="text-amber-300">ОЛІМП</strong> (справа): клік або I·O·P</span>
                </span>
                <span className="text-white/25">|</span>
                <span className="inline-flex items-center gap-1">
                  <Flame size={13} strokeWidth={1.75} className="text-amber-400" />
                  <span>3 влучання поспіль = потрійний Супер-Залп</span>
                </span>
              </div>
            )}
          </div>
        </main>
      </div>
    );
  }

  // ФАЗА 2: ІГРОВА АРЕНА 60 FPS
  const curRound = hud.round;

  // Чистий 4-блоковий мобільний макет (< 768px) — ZERO накладання та ZERO обрізання тексту
  if (isMobileViewport) {
    return (
      <div
        className="fixed inset-0 z-[100] bg-[#162447] h-[100dvh] w-full overflow-hidden flex flex-col text-[#F1F5F9] select-none font-sans"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
        role="dialog"
        aria-modal="true"
        aria-label="Дуель Бастіонів — Мобільна арена"
      >
        {/* Блок 1: Компактна шапка HUD (shrink-0) */}
        <div className="shrink-0 px-3 py-2 bg-[#111827] grid grid-cols-[1fr_auto_1fr] items-center gap-2">
          <div className="rounded-xl bg-[#1E293B] border border-slate-700/80 px-2.5 py-1.5 space-y-1 min-w-0">
            <div className="flex items-start justify-between gap-1.5">
              <span className="text-[11px] font-bold leading-tight text-sky-300 whitespace-normal break-words">
                {leftName}
              </span>
              <span className="font-mono text-[11px] font-extrabold tabular-nums text-[#F1F5F9] shrink-0">
                {hud.leftHp}
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-slate-700/70 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-sky-500 to-emerald-400 transition-all duration-300"
                style={{ width: `${hud.leftHp}%` }}
              />
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'Увімкнути звук' : 'Вимкнути звук'}
              className="w-8 h-8 rounded-xl bg-[#1E293B] border border-slate-700/80 flex items-center justify-center"
            >
              {muted ? (
                <VolumeX size={14} strokeWidth={1.75} className="text-rose-300" />
              ) : (
                <Volume2 size={14} strokeWidth={1.75} className="text-emerald-300" />
              )}
            </button>
            <button
              type="button"
              onClick={() => concludeDuel(hud.leftHp >= hud.rightHp ? 'left' : 'right')}
              title="До Олімпійського Фіналу"
              aria-label="Завершити дуель"
              className="w-8 h-8 rounded-xl bg-amber-500/20 border border-amber-400/45 flex items-center justify-center text-amber-300"
            >
              <Trophy size={14} strokeWidth={1.75} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Вийти"
              className="w-8 h-8 rounded-xl bg-[#1E293B] border border-slate-700/80 flex items-center justify-center text-[#F1F5F9]"
            >
              <X size={14} strokeWidth={1.75} />
            </button>
          </div>

          <div className="rounded-xl bg-[#1E293B] border border-slate-700/80 px-2.5 py-1.5 space-y-1 min-w-0">
            <div className="flex items-start justify-between gap-1.5">
              <span className="font-mono text-[11px] font-extrabold tabular-nums text-[#F1F5F9] shrink-0">
                {hud.rightHp}
              </span>
              <span className="text-[11px] font-bold leading-tight text-amber-300 text-right whitespace-normal break-words">
                {rightName}
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-slate-700/70 overflow-hidden flex justify-end">
              <div
                className="h-full bg-gradient-to-l from-orange-500 to-amber-300 transition-all duration-300"
                style={{ width: `${hud.rightHp}%` }}
              />
            </div>
          </div>
        </div>

        {/* Блок 2: Окрема компактна Canvas-арена (shrink-0, 24vh, без накладання) */}
        <div
          ref={arenaBoxRef}
          className="relative shrink-0 w-full h-[24vh] min-h-[150px] max-h-[210px] overflow-hidden border-y border-slate-700/70 bg-[#111827]"
        >
          <canvas ref={canvasRef} className="w-full h-full block" />
        </div>

        {/* Блок 3: Смуга «Серія: X/3» + Картка запитання (shrink-0, без обрізання «…») */}
        <div className="shrink-0 px-3 pt-2.5 pb-1.5 space-y-2 bg-[#111827]">
          <div className="flex items-center justify-between gap-2 text-xs px-0.5">
            <span className="inline-flex items-center gap-1.5 font-bold text-amber-300">
              <Flame size={14} strokeWidth={1.75} />
              <span>Серія: {hud.leftStreak}/3 до Супер-Залпу</span>
            </span>
            {hud.leftCooldown && (
              <span className="font-bold text-rose-300 animate-pulse">Перезарядка 1.4 с…</span>
            )}
          </div>

          {curRound && (
            <div className="rounded-2xl bg-[#1E293B] border border-slate-700/80 px-3.5 py-2.5 max-h-[22vh] overflow-y-auto shadow-sm">
              <div className="text-sm sm:text-base font-bold text-[#F1F5F9] leading-snug whitespace-normal break-words">
                {curRound.prompt}
              </div>
            </div>
          )}
        </div>

        {/* Блок 4: Кнопки відповідей стовпчиком (flex-1 overflow-y-auto, А/Б/В, без обрізання) */}
        {curRound && (
          <div className="flex-1 min-h-0 overflow-y-auto px-3 pt-1 pb-4 bg-[#111827]">
            <div className="flex flex-col gap-2.5 pb-2">
              {curRound.options.map((opt, idx) => (
                <button
                  key={`M-${idx}`}
                  type="button"
                  disabled={hud.leftCooldown}
                  title={opt}
                  onClick={() => handleSideAnswer('left', idx)}
                  className="w-full min-h-[58px] min-w-0 px-3.5 py-2.5 rounded-xl border border-sky-400/45 bg-[#1E293B] hover:bg-sky-500/20 active:bg-sky-500/25 disabled:opacity-45 text-left flex items-center gap-3 transition"
                >
                  <span className="shrink-0 w-7 h-7 rounded-full bg-sky-500/25 border border-sky-400/45 text-sky-200 font-display text-xs font-black flex items-center justify-center">
                    {MOBILE_OPTION_LABELS[idx] || String(idx + 1)}
                  </span>
                  <span className="flex-1 min-w-0 text-sm leading-snug line-clamp-2 break-words font-semibold text-[#F1F5F9]">
                    {opt}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-[100] bg-[#162447] overflow-hidden h-[100dvh] w-full text-[#F1F5F9] select-none font-sans"
      role="dialog"
      aria-modal="true"
      aria-label="Дуель Бастіонів — Арена"
    >
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />

      {/* Верхній HUD: HP-бари, енергетичний канат, 3 світи, Mute */}
      <div className="fixed top-0 inset-x-0 z-10 p-2.5 sm:p-4 space-y-2">
        <div className="max-w-6xl mx-auto grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-3">
          {/* Ліва фортеця */}
          <div className="rounded-xl bg-black/55 backdrop-blur-md border border-white/10 p-2 space-y-1">
            <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs">
              <span className="font-display font-extrabold text-sky-300 truncate">{leftName}</span>
              <span className="font-display font-black tabular-nums text-white shrink-0">{hud.leftHp} HP</span>
            </div>
            <div className="h-2 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-sky-500 to-emerald-400 transition-all duration-300"
                style={{ width: `${hud.leftHp}%` }}
              />
            </div>
          </div>

          {/* Центр: керування + світ + канат */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'Увімкнути звук' : 'Вимкнути звук'}
              className="w-8 h-8 rounded-xl bg-black/55 border border-white/10 flex items-center justify-center"
            >
              {muted ? <VolumeX size={14} className="text-rose-300" /> : <Volume2 size={14} className="text-emerald-300" />}
            </button>
            <button
              type="button"
              onClick={() => concludeDuel(hud.leftHp >= hud.rightHp ? 'left' : 'right')}
              title="До Олімпійського Фіналу"
              className="w-8 h-8 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-amber-200"
            >
              <Trophy size={14} strokeWidth={1.75} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Вийти"
              className="w-8 h-8 rounded-xl bg-black/55 border border-white/10 flex items-center justify-center"
            >
              <X size={14} strokeWidth={1.75} />
            </button>
          </div>

          {/* Права фортеця */}
          <div className="rounded-xl bg-black/55 backdrop-blur-md border border-white/10 p-2 space-y-1">
            <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs">
              <span className="font-display font-black tabular-nums text-white shrink-0">{hud.rightHp} HP</span>
              <span className="font-display font-extrabold text-orange-300 truncate">{rightName}</span>
            </div>
            <div className="h-2 rounded-full bg-white/10 overflow-hidden flex justify-end">
              <div
                className="h-full bg-gradient-to-l from-orange-500 to-amber-300 transition-all duration-300"
                style={{ width: `${hud.rightHp}%` }}
              />
            </div>
          </div>
        </div>

        {/* Перемикач 3 світів + шкала каната */}
        <div className="max-w-3xl mx-auto flex items-center justify-center gap-2">
          <div className="hidden sm:inline-flex gap-1 bg-black/45 p-0.5 rounded-lg border border-white/10">
            {DUEL_WORLDS.map((wItem) => (
              <button
                key={wItem.id}
                type="button"
                onClick={() => setWorldId(wItem.id)}
                className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition ${
                  worldId === wItem.id ? 'bg-amber-400 text-slate-950' : 'text-slate-300'
                }`}
              >
                {wItem.shortLabel}
              </button>
            ))}
          </div>
          <div className="flex-1 max-w-xs h-2 rounded-full bg-white/15 relative overflow-hidden">
            <div
              className="absolute top-0 bottom-0 w-3 -ml-1.5 rounded-full bg-amber-300 shadow-[0_0_12px_#FCD34D] transition-all duration-300"
              style={{ left: `${hud.ropePos}%` }}
            />
          </div>
        </div>

        {/* Плашка авто-естафети поточної пари стрільців */}
        {isClassRelayActive && currentLeftShooter && currentRightShooter && (
          <div className="max-w-3xl mx-auto px-3.5 py-2 rounded-2xl bg-[#0D1915]/90 backdrop-blur-md border border-amber-400/45 flex flex-wrap items-center justify-between gap-2 shadow-lg">
            <div className="text-xs sm:text-sm font-display font-extrabold text-white flex flex-wrap items-center gap-1.5">
              <span className="text-slate-300 font-semibold">До пульта:</span>
              <span className="text-emerald-300">{currentLeftShooter.display_name}</span>
              <span className="text-amber-400 font-black">vs</span>
              <span className="text-amber-200">{currentRightShooter.display_name}</span>
            </div>
            <button
              type="button"
              onClick={() => setPairIdx((p) => p + 1)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-400/20 hover:bg-amber-400/35 border border-amber-400/45 text-amber-200 text-xs font-bold transition"
            >
              <span>Наступна пара</span>
              <ArrowRight size={13} strokeWidth={2} />
            </button>
          </div>
        )}

        {/* Запитання поточного раунду */}
        {curRound && (
          <div className="max-w-3xl mx-auto px-3.5 py-2.5 rounded-2xl bg-[#1E293B]/90 backdrop-blur-md border border-slate-700/80 text-center max-h-[24vh] overflow-y-auto">
            <div className="font-display text-sm sm:text-base lg:text-lg font-extrabold text-[#F1F5F9] leading-snug whitespace-normal break-words">
              {curRound.prompt}
            </div>
          </div>
        )}
      </div>

      {/* Нижні панелі відповідей */}
      {curRound && (
        <div className="fixed bottom-0 inset-x-0 z-10 p-2.5 sm:p-4 bg-gradient-to-t from-black/75 via-black/40 to-transparent">
          {isSolo ? (
            /* Мобільний / Solo макет: лише 2–3 великі кнопки учня (без пульта бота!) */
            <div className="max-w-2xl mx-auto space-y-1.5">
              <div className="flex items-center justify-between text-[11px] px-1">
                <span className="inline-flex items-center gap-1 font-bold text-amber-300">
                  <Flame size={13} strokeWidth={2} />
                  <span>Серія: {hud.leftStreak}/3 до Супер-Залпу</span>
                </span>
                {hud.leftCooldown && (
                  <span className="font-bold text-rose-300 animate-pulse">Перезарядка 1.4 с…</span>
                )}
              </div>
              <div className={`grid auto-rows-fr gap-2 ${curRound.options.length === 2 ? 'grid-cols-2' : 'grid-cols-1 sm:grid-cols-3'}`}>
                {curRound.options.map((opt, idx) => (
                  <button
                    key={idx}
                    type="button"
                    disabled={hud.leftCooldown}
                    title={opt}
                    onClick={() => handleSideAnswer('left', idx)}
                    className="min-h-[76px] min-w-0 h-full px-3 py-2.5 rounded-xl border border-sky-400/45 bg-[#0D1915]/92 hover:bg-sky-500/20 disabled:opacity-45 text-left sm:text-center flex items-center gap-2 text-xs sm:text-sm leading-snug font-bold text-white transition"
                  >
                    <span className="hidden md:flex shrink-0 w-6 h-6 rounded-lg bg-sky-500/25 text-sky-200 font-display text-xs font-black items-center justify-center">
                      {LEFT_KEYS_LABELS[idx]}
                    </span>
                    <span className="flex-1 min-w-0 leading-snug line-clamp-2 break-words">{opt}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            /* Проєктор 16:9: одночасний бій 2 команд (Q/W/E проти I/O/P) */
            <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-3">
              {/* Панель лівої команди */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] px-1">
                  <span className="font-display font-extrabold text-sky-300">{leftName} (Q/W/E)</span>
                  <span className="text-amber-300 font-bold">
                    {hud.leftCooldown ? 'Осічка…' : `Серія ${hud.leftStreak}/3`}
                  </span>
                </div>
                <div className={`grid auto-rows-fr gap-2 ${curRound.options.length === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}>
                  {curRound.options.map((opt, idx) => (
                    <button
                      key={`L-${idx}`}
                      type="button"
                      disabled={hud.leftCooldown}
                      title={opt}
                      onClick={() => handleSideAnswer('left', idx)}
                      className="min-h-[76px] min-w-0 h-full px-2.5 py-2.5 rounded-xl border border-sky-400/45 bg-[#0D1915]/92 hover:bg-sky-500/20 disabled:opacity-40 flex flex-col items-center justify-center text-center gap-1 transition"
                    >
                      <span className="px-1.5 py-0.5 rounded bg-sky-500/25 text-sky-200 font-display text-[10px] font-black">
                        {LEFT_KEYS_LABELS[idx]}
                      </span>
                      <span className="w-full min-w-0 text-xs sm:text-sm leading-snug line-clamp-2 break-words font-bold text-white">
                        {opt}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Панель правої команди */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] px-1">
                  <span className="text-amber-300 font-bold">
                    {hud.rightCooldown ? 'Осічка…' : `Серія ${hud.rightStreak}/3`}
                  </span>
                  <span className="font-display font-extrabold text-orange-300">{rightName} (I/O/P)</span>
                </div>
                <div className={`grid auto-rows-fr gap-2 ${curRound.options.length === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}>
                  {curRound.options.map((opt, idx) => (
                    <button
                      key={`R-${idx}`}
                      type="button"
                      disabled={hud.rightCooldown}
                      title={opt}
                      onClick={() => handleSideAnswer('right', idx)}
                      className="min-h-[76px] min-w-0 h-full px-2.5 py-2.5 rounded-xl border border-orange-400/45 bg-[#0D1915]/92 hover:bg-orange-500/20 disabled:opacity-40 flex flex-col items-center justify-center text-center gap-1 transition"
                    >
                      <span className="px-1.5 py-0.5 rounded bg-orange-500/25 text-orange-200 font-display text-[10px] font-black">
                        {RIGHT_KEYS_LABELS[idx]}
                      </span>
                      <span className="w-full min-w-0 text-xs sm:text-sm leading-snug line-clamp-2 break-words font-bold text-white">
                        {opt}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
