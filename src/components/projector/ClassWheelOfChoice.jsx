import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  Check,
  Maximize2,
  Minimize2,
  PanelRightClose,
  PanelRightOpen,
  Play,
  RotateCcw,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { shortSubjectTag } from '../../lib/clioSession';

const GRADES = [5, 6, 7, 8, 9, 10, 11];
const WHEEL_GRADE_KEY = 'clio_wheel_grade';
const WHEEL_SOUND_KEY = 'clio_wheel_sound';
const TWO_PI = Math.PI * 2;

// 10 контрастних гармонійних кольорів, які чітко розрізняються на проєкторі
const WHEEL_PALETTE = [
  '#059669', // emerald
  '#D97706', // amber
  '#2563EB', // blue
  '#DC2626', // red
  '#7C3AED', // violet
  '#0D9488', // teal
  '#EA580C', // orange
  '#4F46E5', // indigo
  '#0284C7', // sky
  '#BE123C', // rose
];

function loadSavedGrade() {
  try {
    const raw =
      window.localStorage.getItem(WHEEL_GRADE_KEY) ||
      window.localStorage.getItem('clio_teacher_grade');
    const n = Number(raw);
    if (GRADES.includes(n)) return n;
  } catch {
    // Ігноруємо помилки localStorage
  }
  return null;
}

function saveWheelGrade(g) {
  try {
    window.localStorage.setItem(WHEEL_GRADE_KEY, String(g));
  } catch {
    // Ігноруємо помилки localStorage
  }
}

function loadSoundEnabled() {
  try {
    const raw = window.localStorage.getItem(WHEEL_SOUND_KEY);
    return raw === null ? true : raw === '1';
  } catch {
    return true;
  }
}

function saveSoundEnabled(enabled) {
  try {
    window.localStorage.setItem(WHEEL_SOUND_KEY, enabled ? '1' : '0');
  } catch {
    // Ігноруємо помилки localStorage
  }
}

function easeOutQuint(t) {
  return 1 - Math.pow(1 - t, 5);
}

/**
 * Єдина формула визначення сектора під стрілкою (покажчик справа на 3 годині, кут 0 rad).
 * Використовується однаково для звукового клацання та для визначення переможця.
 */
export function getSectorIndexAtPointer(rotation, count) {
  if (!count || count <= 0) return -1;
  const slice = TWO_PI / count;
  const alpha = ((-rotation % TWO_PI) + TWO_PI) % TWO_PI;
  return Math.floor(alpha / slice) % count;
}

function pickSectorColor(index, total) {
  if (total <= 1) return WHEEL_PALETTE[0];
  let color = WHEEL_PALETTE[index % WHEEL_PALETTE.length];
  // Захист стику між останнім і першим сектором
  if (index === total - 1 && total > 1 && color === WHEEL_PALETTE[0]) {
    color = WHEEL_PALETTE[2];
  }
  return color;
}

function truncateTextToFit(ctx, text, maxWidth) {
  const clean = String(text || '').trim();
  if (ctx.measureText(clean).width <= maxWidth) return clean;
  let truncated = clean;
  while (truncated.length > 2 && ctx.measureText(`${truncated}…`).width > maxWidth) {
    truncated = truncated.slice(0, -1);
  }
  return `${truncated.trim()}…`;
}

export default function ClassWheelOfChoice({ teacherId, globalGrade = null, globalClassId = '' }) {
  const stageRef = useRef(null);
  const wheelBoxRef = useRef(null);
  const canvasRef = useRef(null);
  const audioCtxRef = useRef(null);
  const rafRef = useRef(null);

  // Ref-и для 60fps анімації без зайвих ре-рендерів
  const rotationRef = useRef(0);
  const lastSectorRef = useRef(-1);
  const pointerKickRef = useRef(0);
  const spinningRef = useRef(false);
  const itemsRef = useRef([]);
  const soundEnabledRef = useRef(true);

  const [classes, setClasses] = useState([]);
  const [studentsByClass, setStudentsByClass] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [mode, setMode] = useState('class'); // 'class' | 'custom'
  const globalClassIdRef = useRef(globalClassId || '');
  globalClassIdRef.current = globalClassId || '';
  const globalGradeRef = useRef(globalGrade);
  globalGradeRef.current = globalGrade;
  const [selectedGrade, setSelectedGrade] = useState(() =>
    globalGrade !== null && globalGrade !== undefined && GRADES.includes(Number(globalGrade))
      ? Number(globalGrade)
      : (loadSavedGrade() ?? 6)
  );
  const [selectedClassId, setSelectedClassId] = useState(() => globalClassId || '');
  const [excludedIds, setExcludedIds] = useState(() => new Set());
  const [customText, setCustomText] = useState('Питання 1\nПитання 2\nПитання 3\nПитання 4\nПитання 5\nПитання 6');
  const [excludedCustom, setExcludedCustom] = useState(() => new Set());

  const [panelOpen, setPanelOpen] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(() => loadSoundEnabled());
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const [winner, setWinner] = useState(null); // { id, label }
  const [canvasSize, setCanvasSize] = useState(460);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  // Завантаження класів та учнів (ТІЛЬКИ читання, без pin_hash)
  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      setError('');
      try {
        const { data: clsData, error: clsErr } = await supabase
          .from('clio_classes')
          .select('id, name, grade, subject')
          .eq('teacher_id', teacherId)
          .order('grade', { ascending: true });
        if (clsErr) throw clsErr;

        const clsList = clsData || [];
        if (!active) return;
        setClasses(clsList);

        let stMap = {};
        if (clsList.length > 0) {
          const ids = clsList.map((c) => c.id);
          const { data: stData, error: stErr } = await supabase
            .from('clio_students')
            .select('id, class_id, display_name')
            .in('class_id', ids)
            .order('display_name', { ascending: true });
          if (stErr) throw stErr;

          (stData || []).forEach((s) => {
            if (!stMap[s.class_id]) stMap[s.class_id] = [];
            stMap[s.class_id].push(s);
          });
        }
        if (!active) return;
        setStudentsByClass(stMap);

        if (globalClassIdRef.current) {
          const matchedGlobal = clsList.find((c) => c.id === globalClassIdRef.current);
          if (matchedGlobal) {
            setSelectedClassId(matchedGlobal.id);
            setSelectedGrade(Number(matchedGlobal.grade));
          }
        } else if (
          globalGradeRef.current === null ||
          globalGradeRef.current === undefined
        ) {
          const saved = loadSavedGrade();
          if (saved && clsList.some((c) => Number(c.grade) === saved)) {
            setSelectedGrade(saved);
          } else if (clsList.length > 0) {
            const withStudents = clsList.find((c) => (stMap[c.id] || []).length > 0);
            setSelectedGrade(Number((withStudents || clsList[0]).grade));
          }
        }
      } catch (e) {
        if (active) setError(e.message || 'Не вдалося завантажити списки учнів.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [teacherId]);

  // Синхронізація з глобальним перемикачем класу у верхній панелі кабінету
  useEffect(() => {
    if (globalGrade !== null && globalGrade !== undefined && GRADES.includes(Number(globalGrade))) {
      setSelectedGrade(Number(globalGrade));
    }
    if (globalClassId) {
      setSelectedClassId(globalClassId);
    }
  }, [globalGrade, globalClassId]);

  const gradeClasses = useMemo(
    () => classes.filter((c) => Number(c.grade) === Number(selectedGrade)),
    [classes, selectedGrade]
  );

  // Обираємо клас із учнями за замовчуванням при зміні паралелі (не перебиваємо глобальний classId)
  useEffect(() => {
    if (globalClassId && classes.some((c) => c.id === globalClassId)) {
      if (selectedClassId !== globalClassId) {
        setSelectedClassId(globalClassId);
        setExcludedIds(new Set());
      }
      return;
    }
    if (gradeClasses.length === 0) {
      setSelectedClassId('');
      return;
    }
    if (!gradeClasses.some((c) => c.id === selectedClassId)) {
      const withStudents = gradeClasses.find((c) => (studentsByClass[c.id] || []).length > 0);
      setSelectedClassId((withStudents || gradeClasses[0]).id);
    }
    setExcludedIds(new Set());
  }, [selectedGrade, gradeClasses, selectedClassId, studentsByClass, globalClassId, classes]);

  // Повний та активний списки секторів
  const classStudents = useMemo(
    () => (selectedClassId ? studentsByClass[selectedClassId] || [] : []),
    [selectedClassId, studentsByClass]
  );

  const customItems = useMemo(() => {
    return customText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((label, idx) => ({ id: `custom:${idx}:${label}`, label }));
  }, [customText]);

  const allItems = useMemo(() => {
    if (mode === 'custom') return customItems;
    return classStudents.map((s) => ({ id: s.id, label: s.display_name }));
  }, [mode, customItems, classStudents]);

  const activeExcluded = mode === 'custom' ? excludedCustom : excludedIds;

  const activeItems = useMemo(
    () => allItems.filter((it) => !activeExcluded.has(it.id)),
    [allItems, activeExcluded]
  );

  useEffect(() => {
    itemsRef.current = activeItems;
  }, [activeItems]);

  // Web Audio API: синтез звуків без MP3
  const ensureAudioCtx = useCallback(() => {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioCtx();
      }
      if (audioCtxRef.current.state === 'suspended') {
        audioCtxRef.current.resume().catch(() => {});
      }
      return audioCtxRef.current;
    } catch {
      return null;
    }
  }, []);

  const playWoodTick = useCallback(() => {
    if (!soundEnabledRef.current) return;
    try {
      const ctx = ensureAudioCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(620, now);
      osc.frequency.exponentialRampToValueAtTime(190, now + 0.032);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.042);
    } catch {
      // Ігноруємо помилки аудіо
    }
  }, [ensureAudioCtx]);

  const playWinChime = useCallback(() => {
    if (!soundEnabledRef.current) return;
    try {
      const ctx = ensureAudioCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 E5 G5 C6
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        const start = now + i * 0.075;
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(0.11, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.55);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.58);
      });
    } catch {
      // Ігноруємо помилки аудіо
    }
  }, [ensureAudioCtx]);

  // Малювання колеса на <canvas> з урахуванням devicePixelRatio
  const drawWheel = useCallback((rotation, kick = 0) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = canvasSize;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(size * dpr) || canvas.height !== Math.round(size * dpr)) {
      canvas.width = Math.round(size * dpr);
      canvas.height = Math.round(size * dpr);
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);

    const cx = size / 2;
    const cy = size / 2;
    const outerRadius = size / 2 - 22;
    const items = itemsRef.current;
    const count = items.length;

    // Зовнішнє обіддя колеса
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, outerRadius + 6, 0, TWO_PI);
    ctx.fillStyle = '#0f172a';
    ctx.shadowColor = 'rgba(15, 23, 42, 0.25)';
    ctx.shadowBlur = 18;
    ctx.fill();
    ctx.restore();

    if (count === 0) {
      ctx.beginPath();
      ctx.arc(cx, cy, outerRadius, 0, TWO_PI);
      ctx.fillStyle = '#e2e8f0';
      ctx.fill();
      ctx.fillStyle = '#475569';
      ctx.font = '600 16px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Додайте хоча б 2 сектори', cx, cy);
      return;
    }

    const slice = TWO_PI / count;
    const hubRadius = Math.max(36, outerRadius * 0.19);
    const fontSize =
      count <= 6 ? Math.max(15, size * 0.04) :
      count <= 12 ? Math.max(13, size * 0.033) :
      count <= 20 ? Math.max(11, size * 0.026) :
      count <= 28 ? Math.max(10, size * 0.021) :
      9.5;
    const maxTextWidth = outerRadius - hubRadius - 26;

    // Сектори
    for (let i = 0; i < count; i++) {
      const start = rotation + i * slice;
      const end = start + slice;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, outerRadius, start, end);
      ctx.closePath();
      ctx.fillStyle = pickSectorColor(i, count);
      ctx.fill();
      ctx.lineWidth = count > 24 ? 1.2 : 2;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.stroke();

      // Підпис сектора
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(start + slice / 2);
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.font = `700 ${fontSize}px Inter, system-ui, sans-serif`;
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = 'rgba(15, 23, 42, 0.35)';
      ctx.shadowBlur = 3;
      const displayLabel = truncateTextToFit(ctx, items[i].label, maxTextWidth);
      ctx.fillText(displayLabel, outerRadius - 14, 0);
      ctx.restore();
    }

    // Декоративні металеві штифти на обідді
    for (let i = 0; i < count; i++) {
      const angle = rotation + i * slice;
      const px = cx + Math.cos(angle) * (outerRadius + 1);
      const py = cy + Math.sin(angle) * (outerRadius + 1);
      ctx.beginPath();
      ctx.arc(px, py, count > 24 ? 2.2 : 3.2, 0, TWO_PI);
      ctx.fillStyle = '#fde68a';
      ctx.fill();
    }

    // Внутрішня тінь обіддя для об’єму
    ctx.beginPath();
    ctx.arc(cx, cy, outerRadius, 0, TWO_PI);
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.stroke();

    // Центральне кільце під кнопку «Крутити»
    ctx.beginPath();
    ctx.arc(cx, cy, hubRadius, 0, TWO_PI);
    ctx.fillStyle = '#0f172a';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#fbbf24';
    ctx.stroke();

    // Покажчик-стрілка справа (на куті 0 rad) із фізичним «здриганням»
    const tipX = cx + outerRadius - 10;
    const baseX = cx + outerRadius + 20;
    ctx.save();
    ctx.translate(baseX, cy);
    ctx.rotate(kick);
    ctx.beginPath();
    ctx.moveTo(tipX - baseX, 0);
    ctx.lineTo(0, -15);
    ctx.lineTo(0, 15);
    ctx.closePath();
    ctx.fillStyle = '#f59e0b';
    ctx.shadowColor = 'rgba(15, 23, 42, 0.4)';
    ctx.shadowBlur = 8;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.restore();
  }, [canvasSize]);

  // Адаптивний розмір canvas через ResizeObserver
  useEffect(() => {
    const el = wheelBoxRef.current;
    if (!el) return undefined;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      const maxCap = isFullscreen ? 680 : 500;
      const next = Math.max(260, Math.min(maxCap, Math.floor(Math.min(rect.width, rect.height || rect.width))));
      setCanvasSize(next);
    };
    updateSize();

    let ro;
    try {
      ro = new ResizeObserver(updateSize);
      ro.observe(el);
    } catch {
      window.addEventListener('resize', updateSize);
    }
    return () => {
      if (ro) ro.disconnect();
      else window.removeEventListener('resize', updateSize);
    };
  }, [isFullscreen, panelOpen]);

  // Перемальовуємо при зміні списку чи розміру
  useEffect(() => {
    drawWheel(rotationRef.current, pointerKickRef.current);
  }, [activeItems, canvasSize, drawWheel]);

  // Зупинка анімації при розмонтуванні
  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      try {
        audioCtxRef.current?.close();
      } catch {
        // Ігноруємо
      }
    };
  }, []);

  // Відстеження Fullscreen API
  useEffect(() => {
    const onFsChange = () => {
      try {
        setIsFullscreen(Boolean(document.fullscreenElement));
      } catch {
        setIsFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const spinWheel = useCallback(() => {
    if (spinningRef.current || itemsRef.current.length < 2) return;
    ensureAudioCtx();
    setWinner(null);
    spinningRef.current = true;
    setSpinning(true);

    const startRotation = rotationRef.current;
    const fullSpins = 6 + Math.floor(Math.random() * 4); // 6–9 повних обертів
    const randomOffset = Math.random() * TWO_PI;
    const targetRotation = startRotation + fullSpins * TWO_PI + randomOffset;
    const duration = 4500 + Math.random() * 1000; // 4.5–5.5 сек
    const startTime = performance.now();

    lastSectorRef.current = getSectorIndexAtPointer(startRotation, itemsRef.current.length);

    function frame(now) {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / duration);
      const eased = easeOutQuint(t);
      const currentRot = startRotation + (targetRotation - startRotation) * eased;
      rotationRef.current = currentRot;

      const curItems = itemsRef.current;
      const curSector = getSectorIndexAtPointer(currentRot, curItems.length);
      if (curSector !== lastSectorRef.current && curSector !== -1) {
        lastSectorRef.current = curSector;
        pointerKickRef.current = -0.34;
        playWoodTick();
      }
      pointerKickRef.current *= 0.8;

      drawWheel(currentRot, pointerKickRef.current);

      if (t < 1) {
        rafRef.current = requestAnimationFrame(frame);
      } else {
        rafRef.current = null;
        pointerKickRef.current = 0;
        const normalizedRot = ((currentRot % TWO_PI) + TWO_PI) % TWO_PI;
        rotationRef.current = normalizedRot;
        drawWheel(normalizedRot, 0);

        const winIdx = getSectorIndexAtPointer(normalizedRot, curItems.length);
        const picked = curItems[winIdx] || curItems[0] || null;
        spinningRef.current = false;
        setSpinning(false);

        if (picked) {
          playWinChime();
          setWinner(picked);
          try {
            confetti({ particleCount: 70, spread: 70, origin: { y: 0.55 } });
          } catch {
            // Ігноруємо помилки confetti
          }
        }
      }
    }

    rafRef.current = requestAnimationFrame(frame);
  }, [drawWheel, ensureAudioCtx, playWinChime, playWoodTick]);

  // Запуск клавішею Space (коли фокус не в полі вводу й картка переможця закрита)
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.code === 'Space') {
        const tag = (e.target?.tagName || '').toLowerCase();
        if (tag === 'textarea' || tag === 'input' || tag === 'select' || e.target?.isContentEditable) {
          return;
        }
        if (winner) return;
        e.preventDefault();
        spinWheel();
      } else if (e.key === 'Escape' && winner) {
        setWinner(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [spinWheel, winner]);

  async function toggleFullscreen() {
    try {
      if (!document.fullscreenElement && stageRef.current?.requestFullscreen) {
        await stageRef.current.requestFullscreen();
      } else if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      // Ігноруємо обмеження браузера
    }
  }

  function handleSelectGrade(g) {
    if (spinning) return;
    setSelectedGrade(g);
    saveWheelGrade(g);
    setWinner(null);
  }

  function toggleItemIncluded(id) {
    if (spinning) return;
    if (mode === 'custom') {
      setExcludedCustom((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
    } else {
      setExcludedIds((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
    }
  }

  function restoreAll() {
    if (spinning) return;
    if (mode === 'custom') setExcludedCustom(new Set());
    else setExcludedIds(new Set());
    setWinner(null);
  }

  function removeWinnerFromRound() {
    if (!winner) return;
    if (mode === 'custom') {
      setExcludedCustom((prev) => new Set([...prev, winner.id]));
    } else {
      setExcludedIds((prev) => new Set([...prev, winner.id]));
    }
    setWinner(null);
  }

  function toggleSound() {
    setSoundEnabled((prev) => {
      const next = !prev;
      saveSoundEnabled(next);
      return next;
    });
  }

  const fsSurface = isFullscreen
    ? 'bg-slate-800 border border-slate-700 rounded-2xl text-slate-50'
    : 'clio-surface';

  const canSpin = !spinning && activeItems.length >= 2;
  const hubBtnSize = Math.max(70, Math.round(canvasSize * 0.165));

  return (
    <div
      ref={stageRef}
      className={
        isFullscreen
          ? 'min-h-screen bg-slate-900 text-slate-50 p-4 sm:p-6 flex flex-col gap-4 overflow-y-auto'
          : 'space-y-4'
      }
    >
      {/* Верхня панель керування */}
      <div className={`${fsSurface} p-3.5 sm:p-4 space-y-3`}>
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Перемикач режиму: Клас | Свій список */}
          <div className="flex flex-wrap items-center gap-2">
            <div
              className={`inline-flex p-1 rounded-xl border gap-1 ${
                isFullscreen
                  ? 'bg-slate-900 border-slate-700'
                  : 'bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-700'
              }`}
            >
              <button
                type="button"
                disabled={spinning}
                onClick={() => {
                  setMode('class');
                  setWinner(null);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  mode === 'class'
                    ? 'bg-emerald-600 dark:bg-emerald-500 text-white shadow-sm'
                    : isFullscreen
                    ? 'text-slate-300 hover:text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-50'
                }`}
              >
                Клас
              </button>
              <button
                type="button"
                disabled={spinning}
                onClick={() => {
                  setMode('custom');
                  setWinner(null);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  mode === 'custom'
                    ? 'bg-emerald-600 dark:bg-emerald-500 text-white shadow-sm'
                    : isFullscreen
                    ? 'text-slate-300 hover:text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-50'
                }`}
              >
                Свій список
              </button>
            </div>

            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-bold font-mono ${
                isFullscreen
                  ? 'bg-slate-900 border-slate-700 text-slate-100'
                  : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100'
              }`}
            >
              <Users size={13} strokeWidth={1.75} className="text-emerald-600 dark:text-emerald-400" />
              <span>У колі: {activeItems.length} із {allItems.length}</span>
            </span>
          </div>

          {/* Дії праворуч */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={spinning || activeExcluded.size === 0}
              onClick={restoreAll}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition disabled:opacity-40 ${
                isFullscreen
                  ? 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-700'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
              }`}
            >
              <RotateCcw size={14} strokeWidth={1.75} />
              <span className="hidden sm:inline">Повернути всіх</span>
            </button>

            <button
              type="button"
              onClick={toggleSound}
              aria-label={soundEnabled ? 'Вимкнути звук' : 'Увімкнути звук'}
              title={soundEnabled ? 'Вимкнути звук' : 'Увімкнути звук'}
              className={`p-2 rounded-xl border transition ${
                isFullscreen
                  ? 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-700'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
              }`}
            >
              {soundEnabled ? (
                <Volume2 size={16} strokeWidth={1.75} />
              ) : (
                <VolumeX size={16} strokeWidth={1.75} className="text-slate-400" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setPanelOpen((o) => !o)}
              aria-label={panelOpen ? 'Згорнути список' : 'Показати список'}
              title={panelOpen ? 'Згорнути список' : 'Показати список'}
              className={`p-2 rounded-xl border transition ${
                isFullscreen
                  ? 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-700'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
              }`}
            >
              {panelOpen ? (
                <PanelRightClose size={16} strokeWidth={1.75} />
              ) : (
                <PanelRightOpen size={16} strokeWidth={1.75} />
              )}
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 text-white text-xs font-semibold transition"
            >
              {isFullscreen ? (
                <>
                  <Minimize2 size={15} strokeWidth={1.75} />
                  <span className="hidden sm:inline">Вийти</span>
                </>
              ) : (
                <>
                  <Maximize2 size={15} strokeWidth={1.75} />
                  <span className="hidden sm:inline">На весь екран</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Вибір класу 5–11 */}
        {mode === 'class' && (
          <div className="flex flex-wrap items-center gap-1.5">
            {GRADES.map((g) => {
              const active = Number(selectedGrade) === g;
              const hasClass = classes.some((c) => Number(c.grade) === g);
              return (
                <button
                  key={g}
                  type="button"
                  disabled={spinning}
                  onClick={() => handleSelectGrade(g)}
                  className={`relative px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition ${
                    active
                      ? 'bg-emerald-600 dark:bg-emerald-500 border-emerald-600 dark:border-emerald-500 text-white shadow-sm'
                      : isFullscreen
                      ? 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <span>{g}</span>
                  {hasClass && !active && (
                    <span
                      aria-hidden="true"
                      className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-emerald-500"
                    />
                  )}
                </button>
              );
            })}

            {gradeClasses.length > 1 && (
              <div className="flex flex-wrap items-center gap-1 ml-2 pl-2 border-l border-slate-200 dark:border-slate-700">
                {gradeClasses.map((c) => {
                  const active = c.id === selectedClassId;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      disabled={spinning}
                      onClick={() => {
                        setSelectedClassId(c.id);
                        setExcludedIds(new Set());
                        setWinner(null);
                      }}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition ${
                        active
                          ? 'bg-amber-600 dark:bg-amber-500 border-amber-600 dark:border-amber-500 text-white'
                          : isFullscreen
                          ? 'bg-slate-900 border-slate-700 text-slate-300'
                          : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {shortSubjectTag(c.subject) || c.subject}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {error && (
        <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-sm text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Основна робоча область: Колесо + компактна бокова панель */}
      <div
        className={`grid gap-4 items-start ${
          panelOpen ? 'grid-cols-1 lg:grid-cols-[1fr_290px]' : 'grid-cols-1'
        } ${isFullscreen ? 'flex-1 items-center' : ''}`}
      >
        {/* Полотно колеса */}
        <div
          className={`${fsSurface} p-4 sm:p-6 flex flex-col items-center justify-center gap-3 ${
            isFullscreen ? 'min-h-[72vh]' : 'min-h-[420px]'
          }`}
        >
          {loading && mode === 'class' ? (
            <p className={`text-sm ${isFullscreen ? 'text-slate-300' : 'text-slate-600 dark:text-slate-300'}`}>
              Завантажуємо список учнів…
            </p>
          ) : (
            <>
              <div
                ref={wheelBoxRef}
                className={`relative w-full flex items-center justify-center ${
                  isFullscreen ? 'max-w-[720px] min-h-[500px]' : 'max-w-[520px] min-h-[340px]'
                }`}
              >
                <div
                  className="relative flex items-center justify-center"
                  style={{ width: `${canvasSize}px`, height: `${canvasSize}px` }}
                >
                  <canvas
                    ref={canvasRef}
                    style={{ width: `${canvasSize}px`, height: `${canvasSize}px` }}
                    className="block"
                    aria-label="Колесо вибору учнів"
                  />
                  {/* Центральна кнопка «Крутити» */}
                  <button
                    type="button"
                    disabled={!canSpin}
                    onClick={spinWheel}
                    style={{ width: `${hubBtnSize}px`, height: `${hubBtnSize}px` }}
                    className="absolute rounded-full bg-amber-400 hover:bg-amber-300 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed text-slate-950 font-extrabold text-xs sm:text-sm shadow-lg flex flex-col items-center justify-center gap-0.5 transition"
                  >
                    <Play size={16} strokeWidth={2.25} className="fill-current" />
                    <span>{spinning ? '…' : 'Крутити'}</span>
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
                <span className={isFullscreen ? 'text-slate-400' : 'text-slate-500 dark:text-slate-400'}>
                  {activeItems.length < 2
                    ? 'Для обертання потрібно щонайменше 2 учасники в колі'
                    : 'Натисніть «Крутити» або клавішу Space (Пробіл)'}
                </span>
              </div>
            </>
          )}
        </div>

        {/* Бокова панель (список учнів або власний список) */}
        {panelOpen && (
          <aside className={`${fsSurface} p-4 space-y-3`}>
            {mode === 'class' ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <h3 className={`text-sm font-bold ${isFullscreen ? 'text-slate-50' : 'text-slate-900 dark:text-slate-50'}`}>
                    {selectedGrade} клас ({activeItems.length}/{allItems.length})
                  </h3>
                  {excludedIds.size > 0 && (
                    <button
                      type="button"
                      disabled={spinning}
                      onClick={restoreAll}
                      className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
                    >
                      Усі
                    </button>
                  )}
                </div>

                {allItems.length === 0 ? (
                  <p className={`text-xs ${isFullscreen ? 'text-slate-400' : 'text-slate-500 dark:text-slate-400'}`}>
                    У цьому класі ще немає учнів. Додайте їх у вкладці «Журнал → Додати списком».
                  </p>
                ) : (
                  <div className="max-h-[420px] overflow-y-auto space-y-1 pr-1">
                    {allItems.map((it) => {
                      const included = !excludedIds.has(it.id);
                      return (
                        <button
                          key={it.id}
                          type="button"
                          disabled={spinning}
                          onClick={() => toggleItemIncluded(it.id)}
                          className={`w-full px-2.5 py-2 rounded-xl border text-left text-xs font-medium flex items-center gap-2 transition ${
                            included
                              ? isFullscreen
                                ? 'bg-slate-900/70 border-slate-700 text-slate-100'
                                : 'bg-slate-50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-50'
                              : isFullscreen
                              ? 'bg-slate-900/30 border-slate-800 text-slate-500 line-through'
                              : 'bg-white dark:bg-slate-800/50 border-slate-200/70 dark:border-slate-700/70 text-slate-400 line-through'
                          }`}
                        >
                          <span
                            className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 ${
                              included
                                ? 'bg-emerald-600 border-emerald-600 text-white'
                                : 'border-slate-300 dark:border-slate-600'
                            }`}
                          >
                            {included && <Check size={11} strokeWidth={2.5} />}
                          </span>
                          <span className="truncate">{it.label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </>
            ) : (
              <>
                <h3 className={`text-sm font-bold ${isFullscreen ? 'text-slate-50' : 'text-slate-900 dark:text-slate-50'}`}>
                  Свій список (1 рядок = 1 сектор)
                </h3>
                <textarea
                  rows={10}
                  value={customText}
                  disabled={spinning}
                  onChange={(e) => {
                    setCustomText(e.target.value);
                    setExcludedCustom(new Set());
                    setWinner(null);
                  }}
                  placeholder={'Тема 1\nТема 2\nТема 3'}
                  className={`w-full px-3 py-2 text-sm rounded-xl border focus:outline-none focus:border-emerald-600 resize-y ${
                    isFullscreen
                      ? 'bg-slate-900 border-slate-700 text-slate-50'
                      : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-600 text-slate-900 dark:text-slate-50'
                  }`}
                />
                {excludedCustom.size > 0 && (
                  <button
                    type="button"
                    onClick={restoreAll}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
                  >
                    <RotateCcw size={13} strokeWidth={1.75} />
                    <span>Повернути прибрані ({excludedCustom.size})</span>
                  </button>
                )}
              </>
            )}
          </aside>
        )}
      </div>

      {/* Екран переможця (контрастна картка для проєктора) */}
      {winner && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Обрано переможця"
          onClick={() => setWinner(null)}
          className="fixed inset-0 z-[120] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="clio-surface shadow-2xl max-w-lg w-full p-6 sm:p-8 text-center space-y-6 border-2 border-amber-400"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                {mode === 'class' ? 'До відповіді' : 'Випало'}
              </span>
              <button
                type="button"
                aria-label="Закрити"
                onClick={() => setWinner(null)}
                className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
              >
                <X size={16} strokeWidth={1.75} />
              </button>
            </div>

            <div className="text-3xl sm:text-5xl font-extrabold text-slate-900 dark:text-slate-50 leading-tight break-words py-2">
              {winner.label}
            </div>

            <div className="grid sm:grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                onClick={removeWinnerFromRound}
                className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white text-sm font-semibold transition"
              >
                Прибрати з кола
              </button>
              <button
                type="button"
                onClick={() => setWinner(null)}
                className="w-full py-3 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-900 dark:text-slate-50 text-sm font-semibold transition"
              >
                Залишити в колі
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
