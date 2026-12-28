import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Anchor,
  ArrowLeft,
  ArrowRight,
  Award,
  ChevronLeft,
  ChevronRight,
  Crown,
  Eye,
  Flame,
  Handshake,
  Medal,
  Mountain,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import {
  getOlympicMuted,
  playActSwell,
  playBossReveal,
  playDrumroll,
  playMedalChime,
  playPodiumReveal,
  setOlympicMuted,
  stopOlympicAudio,
  unlockOlympicAudio,
} from '../utils/olympicAudio';

const TOTAL_ACTS = 5;

const NOMINATION_ICONS = {
  target: Target,
  trending: TrendingUp,
  flame: Flame,
  eye: Eye,
  shield: ShieldCheck,
  handshake: Handshake,
};

const ACCENT_STYLES = {
  emerald: {
    border: 'border-emerald-400/35',
    bg: 'bg-emerald-500/10',
    iconBg: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40',
    metric: 'text-emerald-300',
  },
  amber: {
    border: 'border-amber-400/40',
    bg: 'bg-amber-500/10',
    iconBg: 'bg-amber-500/20 text-amber-300 border-amber-400/45',
    metric: 'text-amber-300',
  },
  sky: {
    border: 'border-sky-400/35',
    bg: 'bg-sky-500/10',
    iconBg: 'bg-sky-500/20 text-sky-300 border-sky-400/40',
    metric: 'text-sky-300',
  },
  violet: {
    border: 'border-violet-400/35',
    bg: 'bg-violet-500/10',
    iconBg: 'bg-violet-500/20 text-violet-300 border-violet-400/40',
    metric: 'text-violet-300',
  },
};

function formatNumberUk(n) {
  return Math.round(Number(n) || 0).toLocaleString('uk-UA');
}

function formatTodayUk() {
  try {
    return new Date().toLocaleDateString('uk-UA', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}

export default function OlympicCeremony({ ceremonyData, onClose: onCloseProp, ...directProps }) {
  const data = ceremonyData || directProps;
  const {
    title = 'Олімпійський Фінал',
    subtitle = '',
    variant = 'projector',
    classStats = { totalElevation: 0, accuracyPercent: 0, participantsLabel: '' },
    podium = [],
    nominations = [],
    pedagogySummary = null,
    personalSummary = null,
    onClose: onCloseFromData,
  } = data;

  const handleClose = onCloseProp || onCloseFromData || (() => {});

  const [act, setAct] = useState(() => (variant === 'personal' ? 5 : 1));
  const [podiumStage, setPodiumStage] = useState(() => (variant === 'personal' ? 4 : 1)); // 1=3rd, 2=2nd, 3=drumroll, 4=1st
  const [visibleNomCount, setVisibleNomCount] = useState(0);
  const [muted, setMuted] = useState(() => getOlympicMuted());
  const [odometerElev, setOdometerElev] = useState(0);
  const [odometerAcc, setOdometerAcc] = useState(0);

  const canvasRef = useRef(null);
  const fxStateRef = useRef({ spotlightBoost: 0.25, pulseAt: 0, burstQueue: 0 });
  const timersRef = useRef([]);

  const clearScheduledTimers = useCallback(() => {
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

  const triggerGoldBurst = useCallback(() => {
    fxStateRef.current.burstQueue += 1;
    fxStateRef.current.spotlightBoost = 1.0;
  }, []);

  // Сортований Топ-3 (ніколи не показуємо нижню частину рейтингу)
  const top3 = useMemo(() => {
    const byRank = {};
    (Array.isArray(podium) ? podium : []).forEach((item) => {
      if (item && (item.rank === 1 || item.rank === 2 || item.rank === 3)) {
        byRank[item.rank] = item;
      }
    });
    return {
      1: byRank[1] || null,
      2: byRank[2] || null,
      3: byRank[3] || null,
    };
  }, [podium]);

  const nominationList = useMemo(
    () => (Array.isArray(nominations) ? nominations.slice(0, 6) : []),
    [nominations]
  );

  // Фоновий HTML5 <canvas> (60 FPS): золоті (#F59E0B) та смарагдові (#10B981) світлові частки,
  // промені прожектора та радіальний золотий спалах при розкритті 1-го місця
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    let rafId = null;
    let width = 0;
    let height = 0;
    const dpr = Math.min(2, window.devicePixelRatio || 1);

    const ambientParticles = Array.from({ length: 48 }, (_, i) => ({
      x: Math.random(),
      y: Math.random(),
      r: 1.4 + Math.random() * 2.8,
      vy: 0.00018 + Math.random() * 0.00038,
      vx: (Math.random() - 0.5) * 0.00022,
      phase: Math.random() * Math.PI * 2,
      isGold: i % 3 !== 0,
    }));

    const sparks = [];
    const rings = [];

    function resize() {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    resize();
    window.addEventListener('resize', resize);

    function spawnGoldBurst() {
      const cx = width * 0.5;
      const cy = height * 0.44;
      rings.push({ x: cx, y: cy, r: 16, maxR: Math.max(width, height) * 0.62, alpha: 0.72 });
      rings.push({ x: cx, y: cy, r: 8, maxR: Math.max(width, height) * 0.42, alpha: 0.45 });
      for (let i = 0; i < 64; i += 1) {
        const angle = (Math.PI * 2 * i) / 64 + (Math.random() - 0.5) * 0.14;
        const speed = 1.8 + Math.random() * 4.8;
        sparks.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 0.9,
          life: 1,
          decay: 0.011 + Math.random() * 0.014,
          size: 1.8 + Math.random() * 2.6,
          isGold: Math.random() > 0.2,
        });
      }
    }

    let t = 0;
    function render() {
      t += 0.016;
      ctx.clearRect(0, 0, width, height);

      // Спокійний глибокий фон із легким теплим градієнтом
      const bgGrad = ctx.createRadialGradient(
        width * 0.5,
        height * 0.42,
        width * 0.05,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.75
      );
      bgGrad.addColorStop(0, '#0E221B');
      bgGrad.addColorStop(0.55, '#07130F');
      bgGrad.addColorStop(1, '#050B09');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // Черга золотого спалаху
      if (fxStateRef.current.burstQueue > 0) {
        fxStateRef.current.burstQueue -= 1;
        spawnGoldBurst();
      }

      // М'яке згасання підсилення прожекторів
      fxStateRef.current.spotlightBoost = Math.max(
        0.22,
        fxStateRef.current.spotlightBoost * 0.992
      );
      const boost = fxStateRef.current.spotlightBoost;

      // Два промені прожектора до центру п'єдесталу
      const drawBeam = (originX, sway, colorRgb, intensity) => {
        const targetX = width * 0.5 + Math.sin(t * 0.45 + sway) * width * 0.06;
        const targetY = height * 0.58;
        const beamW = width * 0.16;
        const grad = ctx.createLinearGradient(originX, 0, targetX, targetY);
        grad.addColorStop(0, `rgba(${colorRgb}, ${intensity})`);
        grad.addColorStop(0.65, `rgba(${colorRgb}, ${intensity * 0.28})`);
        grad.addColorStop(1, `rgba(${colorRgb}, 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(originX - width * 0.04, 0);
        ctx.lineTo(originX + width * 0.04, 0);
        ctx.lineTo(targetX + beamW, targetY);
        ctx.lineTo(targetX - beamW, targetY);
        ctx.closePath();
        ctx.fill();
      };

      drawBeam(width * 0.18, 0, '16, 185, 129', 0.1 + boost * 0.07);
      drawBeam(width * 0.82, 2.2, '245, 158, 11', 0.11 + boost * 0.14);

      // Центральний вертикальний золотий прожектор під час барабанного дробу/1-го місця
      if (boost > 0.35) {
        const cGrad = ctx.createLinearGradient(width * 0.5, 0, width * 0.5, height * 0.72);
        cGrad.addColorStop(0, `rgba(245, 158, 11, ${(boost - 0.3) * 0.28})`);
        cGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
        ctx.fillStyle = cGrad;
        ctx.beginPath();
        ctx.moveTo(width * 0.44, 0);
        ctx.lineTo(width * 0.56, 0);
        ctx.lineTo(width * 0.68, height * 0.78);
        ctx.lineTo(width * 0.32, height * 0.78);
        ctx.closePath();
        ctx.fill();
      }

      // Плавні світлові частки
      ambientParticles.forEach((p) => {
        p.y -= p.vy;
        p.x += p.vx + Math.sin(t + p.phase) * 0.0001;
        if (p.y < -0.04) {
          p.y = 1.04;
          p.x = Math.random();
        }
        if (p.x < -0.04) p.x = 1.04;
        if (p.x > 1.04) p.x = -0.04;

        const alpha = 0.24 + (Math.sin(t * 1.4 + p.phase) * 0.5 + 0.5) * 0.42;
        const px = p.x * width;
        const py = p.y * height;
        ctx.beginPath();
        ctx.arc(px, py, p.r, 0, Math.PI * 2);
        ctx.fillStyle = p.isGold
          ? `rgba(245, 158, 11, ${alpha})`
          : `rgba(16, 185, 129, ${alpha * 0.85})`;
        ctx.fill();
      });

      // Радіальні золоті хвилі спалаху
      for (let i = rings.length - 1; i >= 0; i -= 1) {
        const ring = rings[i];
        ring.r += (ring.maxR - ring.r) * 0.065 + 4;
        ring.alpha *= 0.94;
        if (ring.alpha < 0.015) {
          rings.splice(i, 1);
          continue;
        }
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(245, 158, 11, ${ring.alpha})`;
        ctx.lineWidth = 3;
        ctx.stroke();
      }

      // Сяючі іскри (кружечки, без квадратиків конфеті)
      for (let i = sparks.length - 1; i >= 0; i -= 1) {
        const sp = sparks[i];
        sp.x += sp.vx;
        sp.y += sp.vy;
        sp.vy += 0.055;
        sp.vx *= 0.985;
        sp.life -= sp.decay;
        if (sp.life <= 0) {
          sparks.splice(i, 1);
          continue;
        }
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.size * sp.life, 0, Math.PI * 2);
        ctx.fillStyle = sp.isGold
          ? `rgba(251, 191, 36, ${sp.life})`
          : `rgba(52, 211, 153, ${sp.life * 0.9})`;
        ctx.fill();
      }

      rafId = window.requestAnimationFrame(render);
    }

    rafId = window.requestAnimationFrame(render);

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      clearScheduledTimers();
      stopOlympicAudio();
    };
  }, [clearScheduledTimers]);

  // Анімація та звук при переході між актами
  useEffect(() => {
    clearScheduledTimers();
    stopOlympicAudio();

    if (act === 1) {
      playActSwell();
      fxStateRef.current.spotlightBoost = 0.45;
      const targetElev = Math.max(0, Number(classStats?.totalElevation) || 0);
      const targetAcc = Math.max(0, Math.min(100, Number(classStats?.accuracyPercent) || 0));
      const startTime = performance.now();
      const duration = 1200;
      let odoRaf = null;

      function tick(now) {
        const elapsed = now - startTime;
        const p = Math.min(1, elapsed / duration);
        const eased = 1 - Math.pow(1 - p, 3);
        setOdometerElev(Math.round(targetElev * eased));
        setOdometerAcc(Math.round(targetAcc * eased));
        if (p < 1) {
          odoRaf = window.requestAnimationFrame(tick);
        }
      }
      odoRaf = window.requestAnimationFrame(tick);
      return () => {
        if (odoRaf !== null) window.cancelAnimationFrame(odoRaf);
      };
    }

    if (act === 2) {
      setPodiumStage(1);
      playPodiumReveal(3);
      return undefined;
    }

    if (act === 3) {
      setVisibleNomCount(0);
      nominationList.forEach((_, idx) => {
        schedule(() => {
          setVisibleNomCount(idx + 1);
          playMedalChime();
        }, 180 + idx * 250);
      });
      return undefined;
    }

    if (act === 4) {
      fxStateRef.current.spotlightBoost = 0.35;
      playBossReveal();
      return undefined;
    }

    if (act === 5) {
      setPodiumStage(4);
      setVisibleNomCount(nominationList.length);
      if (variant !== 'personal') {
        triggerGoldBurst();
      }
      return undefined;
    }
    return undefined;
  }, [act, classStats?.totalElevation, classStats?.accuracyPercent, nominationList, variant, clearScheduledTimers, schedule, triggerGoldBurst]);

  // Поетапне розкриття П'єдесталу в Акті 2
  const advancePodium = useCallback(() => {
    if (podiumStage === 1) {
      setPodiumStage(2);
      playPodiumReveal(2);
    } else if (podiumStage === 2) {
      setPodiumStage(3);
      fxStateRef.current.spotlightBoost = 0.95;
      playDrumroll(1400);
      schedule(() => {
        setPodiumStage(4);
        playPodiumReveal(1);
        triggerGoldBurst();
      }, 1400);
    } else if (podiumStage === 4) {
      setAct(3);
    }
  }, [podiumStage, schedule, triggerGoldBurst]);

  const handleNext = useCallback(() => {
    unlockOlympicAudio();
    if (act === 2 && podiumStage < 4) {
      if (podiumStage === 3) return; // йде барабанний дріб
      advancePodium();
      return;
    }
    if (act < TOTAL_ACTS) {
      setAct((a) => a + 1);
    }
  }, [act, podiumStage, advancePodium]);

  const handlePrev = useCallback(() => {
    unlockOlympicAudio();
    clearScheduledTimers();
    stopOlympicAudio();
    if (act === 2 && podiumStage > 1) {
      setPodiumStage(podiumStage >= 3 ? 2 : 1);
      return;
    }
    if (act > 1) {
      setAct((a) => a - 1);
    }
  }, [act, podiumStage, clearScheduledTimers]);

  const handleQuickFinale = useCallback(() => {
    unlockOlympicAudio();
    clearScheduledTimers();
    stopOlympicAudio();
    setAct(5);
    setPodiumStage(4);
    setVisibleNomCount(nominationList.length);
    playPodiumReveal(1);
    triggerGoldBurst();
  }, [clearScheduledTimers, nominationList.length, triggerGoldBurst]);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      setOlympicMuted(next);
      return next;
    });
  }, []);

  // Клавіатурні скорочення (ПК / Проєктор)
  useEffect(() => {
    function onKey(e) {
      if (e.defaultPrevented) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        handleClose();
      } else if (e.code === 'Space' || e.key === 'ArrowRight') {
        e.preventDefault();
        handleNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrev();
      } else if (e.code === 'KeyM' || String(e.key || '').toLowerCase() === 'm') {
        e.preventDefault();
        handleToggleMute();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleClose, handleNext, handlePrev, handleToggleMute]);

  // Рендер однієї сходинки п'єдесталу
  const renderPodiumBlock = (rank, compact = false) => {
    const item = top3[rank];
    if (!item) return null;

    const visible = compact || (rank === 3 && podiumStage >= 1) || (rank === 2 && podiumStage >= 2) || (rank === 1 && podiumStage >= 4);

    if (!visible) {
      return (
        <div
          key={`placeholder-${rank}`}
          className={`flex flex-col items-center justify-end ${
            rank === 1 ? 'order-1 md:order-2' : rank === 2 ? 'order-2 md:order-1' : 'order-3'
          }`}
        >
          <div
            className={`w-full rounded-2xl border border-dashed border-white/15 bg-white/[0.03] flex items-center justify-center text-white/30 font-mono text-sm ${
              compact ? 'h-24' : rank === 1 ? 'h-56 md:h-64' : rank === 2 ? 'h-44 md:h-52' : 'h-36 md:h-44'
            }`}
          >
            {rank === 1 && podiumStage === 3 ? (
              <span className="inline-flex items-center gap-2 text-amber-300 font-semibold animate-pulse">
                <Trophy size={22} strokeWidth={1.75} />
                <span>Золото…</span>
              </span>
            ) : (
              <span>{rank} місце</span>
            )}
          </div>
        </div>
      );
    }

    const styles =
      rank === 1
        ? {
            order: 'order-1 md:order-2',
            height: compact ? 'min-h-[140px] py-4 px-4' : 'min-h-[240px] md:min-h-[290px] py-7 px-6',
            box: 'border-amber-400/75 bg-gradient-to-b from-amber-500/25 via-amber-500/10 to-[#0D1915]/95 shadow-[0_0_50px_-10px_rgba(245,158,11,0.55)]',
            badge: 'bg-amber-400 text-slate-950',
            score: 'text-amber-300',
          }
        : rank === 2
          ? {
              order: 'order-2 md:order-1',
              height: compact ? 'min-h-[120px] py-3.5 px-3.5' : 'min-h-[200px] md:min-h-[235px] py-6 px-5',
              box: 'border-slate-300/50 bg-gradient-to-b from-slate-200/15 via-slate-300/5 to-[#0D1915]/95',
              badge: 'bg-slate-200 text-slate-950',
              score: 'text-slate-200',
            }
          : {
              order: 'order-3',
              height: compact ? 'min-h-[112px] py-3 px-3.5' : 'min-h-[175px] md:min-h-[205px] py-5 px-5',
              box: 'border-amber-700/60 bg-gradient-to-b from-amber-700/20 via-amber-800/5 to-[#0D1915]/95',
              badge: 'bg-amber-700 text-amber-50',
              score: 'text-amber-500',
            };

    return (
      <div
        key={`rank-${rank}`}
        className={`olympic-rise flex flex-col justify-end ${styles.order}`}
      >
        <div
          className={`w-full rounded-3xl border-2 flex flex-col items-center justify-center text-center gap-2.5 ${styles.height} ${styles.box}`}
        >
          {rank === 1 && !compact && (
            <Crown size={38} strokeWidth={1.75} className="text-amber-300 mb-0.5" />
          )}
          <span
            className={`inline-flex items-center gap-1 px-3 py-1 rounded-full font-mono text-xs font-extrabold uppercase tracking-wider ${styles.badge}`}
          >
            {rank === 1 ? (
              <Crown size={13} strokeWidth={2} />
            ) : (
              <Medal size={13} strokeWidth={2} />
            )}
            <span>{rank} місце</span>
          </span>

          <h3
            className={`font-editorial font-bold text-white leading-tight ${
              compact ? 'text-lg lg:text-xl' : rank === 1 ? 'text-2xl lg:text-3xl' : 'text-xl lg:text-2xl'
            }`}
          >
            {item.name}
          </h3>

          <div
            className={`font-mono font-extrabold ${styles.score} ${
              compact ? 'text-xl lg:text-2xl' : rank === 1 ? 'text-3xl lg:text-4xl' : 'text-2xl lg:text-3xl'
            }`}
          >
            {item.scoreLabel}
          </div>

          {item.highlight && !compact && (
            <p className="text-xs sm:text-sm text-slate-300 max-w-xs leading-snug">
              {item.highlight}
            </p>
          )}
        </div>
      </div>
    );
  };

  // Персональний мобільний Паспорт Чемпіона (variant="personal")
  const renderPersonalPassport = () => {
    const grade12 = personalSummary?.grade12 ?? null;
    const elev = Number(personalSummary?.elevationEarned ?? classStats?.totalElevation ?? 0);
    const studentName = personalSummary?.studentName || 'Чемпіон';
    const medalTitle = personalSummary?.medalTitle || nominationList[0]?.title || null;

    return (
      <div className="olympic-card-in w-full max-w-md mx-auto rounded-3xl border-2 border-amber-400/50 bg-[#0D1915]/95 p-6 text-center space-y-5 shadow-[0_0_50px_-14px_rgba(245,158,11,0.45)]">
        <div className="mx-auto w-16 h-16 rounded-2xl bg-amber-500/20 border border-amber-400/45 text-amber-300 flex items-center justify-center">
          <Trophy size={32} strokeWidth={1.75} />
        </div>

        <div className="space-y-1">
          <div className="text-xs font-bold uppercase tracking-[0.2em] text-amber-300">
            Паспорт Чемпіона
          </div>
          <h2 className="font-editorial text-2xl sm:text-3xl font-bold text-white">
            {studentName}
          </h2>
          <p className="text-xs text-slate-300">{title}</p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl border border-emerald-400/30 bg-emerald-500/10 p-4 space-y-1">
            <div className="text-[11px] font-medium text-emerald-200/80">Висота</div>
            <div className="font-mono text-2xl font-extrabold text-emerald-300">
              +{formatNumberUk(elev)} м
            </div>
          </div>

          <div className="rounded-2xl border border-amber-400/35 bg-amber-500/10 p-4 space-y-1">
            <div className="text-[11px] font-medium text-amber-200/80">Оцінка (НУШ)</div>
            <div className="font-mono text-2xl font-extrabold text-amber-300">
              {grade12 !== null ? `${grade12} / 12` : '—'}
            </div>
          </div>
        </div>

        {medalTitle && (
          <div className="rounded-2xl border border-amber-400/35 bg-white/[0.04] px-4 py-3 flex items-center justify-center gap-2 text-sm font-semibold text-amber-200">
            <Award size={18} strokeWidth={1.75} className="text-amber-300 shrink-0" />
            <span>Нагорода: {medalTitle}</span>
          </div>
        )}

        <button
          type="button"
          onClick={handleClose}
          className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-sm font-bold transition"
        >
          <ArrowLeft size={16} strokeWidth={2} />
          <span>Повернутися до завдань</span>
        </button>
      </div>
    );
  };

  const nextButtonLabel =
    act === 2 && podiumStage === 1
      ? '2 місце'
      : act === 2 && podiumStage === 2
        ? 'Розкрити золото'
        : act === 2 && podiumStage === 3
          ? 'Барабанний дріб…'
          : act >= TOTAL_ACTS
            ? 'Фінал'
            : 'Далі';

  return (
    <div
      className="fixed inset-0 z-50 h-dvh w-screen overflow-hidden bg-[#060E0B] text-slate-50 flex flex-col select-none"
      role="dialog"
      aria-modal="true"
      aria-label="Олімпійський Фінал"
    >
      {/* Фоновий Canvas 60 FPS */}
      <canvas
        ref={canvasRef}
        className="pointer-events-none fixed inset-0 w-full h-full"
        aria-hidden="true"
      />

      {/* Компактний верхній заголовок */}
      <header className="relative z-10 shrink-0 px-5 sm:px-8 pt-4 pb-2 flex items-center justify-between gap-4">
        <div className="min-w-0 flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-400/45 text-amber-300 flex items-center justify-center shrink-0">
            <Trophy size={19} strokeWidth={1.75} />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-amber-300/90 truncate">
              Олімпійський Фінал
            </div>
            <div className="text-xs sm:text-sm text-slate-300 truncate">{subtitle}</div>
          </div>
        </div>

        <button
          type="button"
          onClick={handleClose}
          aria-label="Закрити церемонію"
          className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-semibold text-slate-100 transition"
        >
          <X size={16} strokeWidth={1.75} />
          <span className="hidden sm:inline">Esc</span>
        </button>
      </header>

      {/* Центральна сцена 5 актів */}
      <main className="relative z-10 flex-1 min-h-0 overflow-y-auto px-4 sm:px-8 py-2 flex flex-col items-center">
        <div className="my-auto w-full max-w-6xl">
          {/* АКТ 1: Спільний рекорд Арени */}
          {act === 1 && (
            <div className="olympic-card-in text-center space-y-6 py-4">
              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/10 text-emerald-300 text-xs sm:text-sm font-bold uppercase tracking-widest">
                <Mountain size={16} strokeWidth={1.75} />
                <span>Спільне сходження класу</span>
              </div>

              <h1 className="font-editorial text-4xl sm:text-5xl lg:text-6xl font-bold text-white leading-tight max-w-4xl mx-auto">
                {title}
              </h1>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 max-w-3xl mx-auto pt-2">
                <div className="rounded-3xl border border-amber-400/40 bg-[#0D1915]/90 p-6 sm:p-8 space-y-2 shadow-[0_0_40px_-16px_rgba(245,158,11,0.5)]">
                  <div className="text-xs sm:text-sm font-semibold uppercase tracking-widest text-amber-300/90">
                    Загальна висота класу
                  </div>
                  <div className="font-mono text-4xl sm:text-5xl lg:text-6xl font-extrabold text-amber-300">
                    +{formatNumberUk(odometerElev)} м
                  </div>
                </div>

                <div className="rounded-3xl border border-emerald-400/35 bg-[#0D1915]/90 p-6 sm:p-8 space-y-2">
                  <div className="text-xs sm:text-sm font-semibold uppercase tracking-widest text-emerald-300/90">
                    Точність класу
                  </div>
                  <div className="font-mono text-4xl sm:text-5xl lg:text-6xl font-extrabold text-emerald-300">
                    {odometerAcc}%
                  </div>
                </div>
              </div>

              {classStats?.participantsLabel && (
                <p className="text-sm sm:text-base text-slate-300 font-medium">
                  Учасники: {classStats.participantsLabel}
                </p>
              )}
            </div>
          )}

          {/* АКТ 2: Сходження на П'єдестал */}
          {act === 2 && (
            <div className="space-y-6 py-2">
              <div className="text-center space-y-1.5">
                <div className="text-xs font-bold uppercase tracking-[0.2em] text-amber-300">
                  П’єдестал Олімпу
                </div>
                <h2 className="font-editorial text-3xl sm:text-4xl lg:text-5xl font-bold text-white">
                  Топ-3 сходження
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5 items-end max-w-5xl mx-auto">
                {renderPodiumBlock(2, false)}
                {renderPodiumBlock(1, false)}
                {renderPodiumBlock(3, false)}
              </div>
            </div>
          )}

          {/* АКТ 3: Номінації Олімпу */}
          {act === 3 && (
            <div className="space-y-6 py-2">
              <div className="text-center space-y-1.5">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.2em] text-emerald-300">
                  <Sparkles size={15} strokeWidth={1.75} />
                  <span>Особисті перемоги</span>
                </div>
                <h2 className="font-editorial text-3xl sm:text-4xl lg:text-5xl font-bold text-white">
                  Номінації Олімпу
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {nominationList.map((nom, idx) => {
                  const Icon = NOMINATION_ICONS[nom.icon] || Award;
                  const acc = ACCENT_STYLES[nom.accent] || ACCENT_STYLES.emerald;
                  const shown = idx < visibleNomCount;
                  return (
                    <div
                      key={nom.id || idx}
                      className={`rounded-2xl border p-5 bg-[#0D1915]/92 flex flex-col gap-3 transition-all duration-300 ${acc.border} ${
                        shown ? 'olympic-card-in opacity-100' : 'opacity-0 translate-y-4 pointer-events-none'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 ${acc.iconBg}`}>
                          <Icon size={22} strokeWidth={1.75} />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold uppercase tracking-wider text-slate-300 truncate">
                            {nom.title}
                          </div>
                          <div className="font-editorial text-lg sm:text-xl font-bold text-white truncate">
                            {nom.winnerName}
                          </div>
                        </div>
                      </div>
                      <div className={`text-sm font-semibold leading-snug ${acc.metric}`}>
                        {nom.metric}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* АКТ 4: Анатомія перемоги (Секретний Бос уроку) */}
          {act === 4 && (
            <div className="space-y-6 py-2">
              <div className="text-center space-y-1.5">
                <div className="text-xs font-bold uppercase tracking-[0.2em] text-amber-300">
                  Педагогічний підсумок
                </div>
                <h2 className="font-editorial text-3xl sm:text-4xl lg:text-5xl font-bold text-white">
                  Анатомія перемоги
                </h2>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* Фортеця класу */}
                <div className="olympic-card-in rounded-3xl border border-emerald-400/40 bg-[#0D1915]/95 p-6 sm:p-8 flex flex-col justify-between gap-5">
                  <div className="space-y-3">
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-xs font-bold uppercase tracking-wider">
                      <ShieldCheck size={15} strokeWidth={1.75} />
                      <span>Фортеця класу</span>
                    </div>
                    <h3 className="font-editorial text-2xl sm:text-3xl font-bold text-white leading-snug">
                      {pedagogySummary?.strongest?.label || 'Найсильніша тема уроку'}
                    </h3>
                  </div>

                  <div className="rounded-2xl border border-emerald-400/30 bg-emerald-500/10 p-4 text-lg sm:text-xl font-mono font-bold text-emerald-300">
                    {pedagogySummary?.strongest?.stat || '—'}
                  </div>
                </div>

                {/* Секретний бос уроку */}
                <div className="olympic-card-in rounded-3xl border border-amber-400/45 bg-[#0D1915]/95 p-6 sm:p-8 space-y-4">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-400/40 text-amber-300 text-xs font-bold uppercase tracking-wider">
                    <Target size={15} strokeWidth={1.75} />
                    <span>Секретний бос уроку</span>
                  </div>

                  <h3 className="font-editorial text-xl sm:text-2xl font-bold text-white leading-snug">
                    {pedagogySummary?.hardestBoss?.question || 'Найскладніше питання'}
                  </h3>

                  <div className="rounded-2xl border border-white/15 bg-white/[0.04] p-4 space-y-1">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                      Точна відповідь
                    </div>
                    <p className="text-sm sm:text-base text-slate-100 leading-snug">
                      {pedagogySummary?.hardestBoss?.answer}
                    </p>
                  </div>

                  {pedagogySummary?.hardestBoss?.memoryAnchor && (
                    <div className="rounded-2xl border border-amber-400/40 bg-amber-500/10 p-4 flex items-start gap-2.5">
                      <Anchor size={18} strokeWidth={1.75} className="text-amber-300 shrink-0 mt-0.5" />
                      <p className="text-sm text-amber-100 leading-snug">
                        {pedagogySummary.hardestBoss.memoryAnchor}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* АКТ 5: Олімпійський кадр уроку / Паспорт Чемпіона */}
          {act === 5 && (
            variant === 'personal' ? (
              renderPersonalPassport()
            ) : (
              <div className="olympic-card-in space-y-4">
                <div className="flex flex-wrap items-end justify-between gap-3 border-b border-white/15 pb-3">
                  <div>
                    <div className="text-xs font-bold uppercase tracking-[0.2em] text-amber-300">
                      Олімпійський кадр уроку
                    </div>
                    <h2 className="font-editorial text-2xl sm:text-3xl lg:text-4xl font-bold text-white leading-tight">
                      {title}
                    </h2>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-right">
                    <div className="px-3.5 py-1.5 rounded-xl bg-amber-500/15 border border-amber-400/40 font-mono text-base sm:text-lg font-extrabold text-amber-300">
                      +{formatNumberUk(classStats?.totalElevation)} м
                    </div>
                    <div className="px-3.5 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-400/35 font-mono text-base sm:text-lg font-extrabold text-emerald-300">
                      {classStats?.accuracyPercent}%
                    </div>
                    <div className="text-xs text-slate-300 leading-tight hidden sm:block">
                      <div>{formatTodayUk()}</div>
                      <div>{classStats?.participantsLabel}</div>
                    </div>
                  </div>
                </div>

                {/* Компактний П'єдестал Топ-3 */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 items-end">
                  {renderPodiumBlock(2, true)}
                  {renderPodiumBlock(1, true)}
                  {renderPodiumBlock(3, true)}
                </div>

                {/* Компактні бейджі всіх лауреатів номінацій */}
                {nominationList.length > 0 && (
                  <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 pt-1">
                    {nominationList.map((nom, idx) => {
                      const Icon = NOMINATION_ICONS[nom.icon] || Award;
                      const acc = ACCENT_STYLES[nom.accent] || ACCENT_STYLES.emerald;
                      return (
                        <div
                          key={nom.id || idx}
                          className={`rounded-xl border px-3 py-2 bg-[#0D1915]/90 flex items-center gap-2.5 ${acc.border}`}
                        >
                          <div className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${acc.iconBg}`}>
                            <Icon size={16} strokeWidth={1.75} />
                          </div>
                          <div className="min-w-0">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-300 truncate">
                              {nom.title}
                            </div>
                            <div className="text-xs sm:text-sm font-bold text-white truncate">
                              {nom.winnerName}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )
          )}
        </div>
      </main>

      {/* Нижній Пульт режисера */}
      {variant !== 'personal' && (
        <footer className="relative z-10 shrink-0 px-4 sm:px-8 py-3 bg-[#060E0B]/88 backdrop-blur-md border-t border-white/10">
          <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2.5">
            {/* Індикатор актів 1 / 5 ... 5 / 5 */}
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-xs font-bold text-amber-300 mr-1.5">
                {act} / {TOTAL_ACTS}
              </span>
              {[1, 2, 3, 4, 5].map((num) => (
                <button
                  key={num}
                  type="button"
                  aria-label={`Акт ${num}`}
                  onClick={() => {
                    unlockOlympicAudio();
                    setAct(num);
                  }}
                  className={`h-2 rounded-full transition-all ${
                    act === num
                      ? 'w-7 bg-amber-400'
                      : num < act
                        ? 'w-3 bg-emerald-400/70'
                        : 'w-3 bg-white/20 hover:bg-white/35'
                  }`}
                />
              ))}
            </div>

            {/* Керування */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={act === 1 && podiumStage === 1}
                onClick={handlePrev}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-35 text-xs font-semibold transition"
              >
                <ChevronLeft size={15} strokeWidth={1.75} />
                <span className="hidden sm:inline">Назад</span>
              </button>

              {act < TOTAL_ACTS && (
                <button
                  type="button"
                  disabled={act === 2 && podiumStage === 3}
                  onClick={handleNext}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-slate-950 text-xs font-bold transition"
                >
                  <span>{nextButtonLabel}</span>
                  <ChevronRight size={15} strokeWidth={2} />
                </button>
              )}

              {act < TOTAL_ACTS && (
                <button
                  type="button"
                  onClick={handleQuickFinale}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-xs font-semibold transition"
                >
                  <Zap size={14} strokeWidth={1.75} />
                  <span className="hidden md:inline">Швидкий фінал (15 с)</span>
                  <span className="md:hidden">Фінал</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleToggleMute}
                aria-label={muted ? 'Увімкнути звук' : 'Вимкнути звук'}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold transition"
              >
                {muted ? (
                  <VolumeX size={15} strokeWidth={1.75} className="text-rose-300" />
                ) : (
                  <Volume2 size={15} strokeWidth={1.75} className="text-emerald-300" />
                )}
                <span className="hidden lg:inline">{muted ? 'Без звуку' : 'Звук'}</span>
              </button>

              <button
                type="button"
                onClick={handleClose}
                className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-rose-500/25 border border-white/15 text-xs font-semibold transition"
              >
                <X size={14} strokeWidth={1.75} />
                <span>Завершити</span>
              </button>
            </div>
          </div>
        </footer>
      )}
    </div>
  );
}
