import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Anchor,
  ArrowLeft,
  Award,
  ChevronLeft,
  ChevronRight,
  Eye,
  Flame,
  Handshake,
  Mountain,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
  Tv,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import ArenaBackdrop, { ARENA_THEMES } from './ArenaBackdrop';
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
    iconBg: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40',
    metric: 'text-emerald-300',
  },
  amber: {
    border: 'border-amber-400/40',
    iconBg: 'bg-amber-500/20 text-amber-300 border-amber-400/45',
    metric: 'text-amber-300',
  },
  sky: {
    border: 'border-sky-400/35',
    iconBg: 'bg-sky-500/20 text-sky-300 border-sky-400/40',
    metric: 'text-sky-300',
  },
  violet: {
    border: 'border-violet-400/35',
    iconBg: 'bg-violet-500/20 text-violet-300 border-violet-400/40',
    metric: 'text-violet-300',
  },
};

const GOLD_TEXT =
  'bg-gradient-to-b from-amber-50 via-amber-300 to-amber-600 bg-clip-text text-transparent';
const GLASS_CARD =
  'bg-[#0D1915]/85 backdrop-blur-xl border border-white/10 shadow-[0_20px_50px_-20px_rgba(0,0,0,0.75)]';

/** Золотий кубок із смарагдовим кристалом у центрі та лавровим кільцем */
function OlympicTrophySVG({ className = 'w-24 h-24' }) {
  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="clioGoldCup" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFFBEB" />
          <stop offset="35%" stopColor="#FCD34D" />
          <stop offset="72%" stopColor="#D97706" />
          <stop offset="100%" stopColor="#92400E" />
        </linearGradient>
        <linearGradient id="clioEmeraldGem" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#6EE7B7" />
          <stop offset="55%" stopColor="#10B981" />
          <stop offset="100%" stopColor="#065F46" />
        </linearGradient>
        <radialGradient id="clioTrophyGlow" cx="50%" cy="46%" r="50%">
          <stop offset="0%" stopColor="rgba(245,158,11,0.42)" />
          <stop offset="100%" stopColor="rgba(245,158,11,0)" />
        </radialGradient>
      </defs>

      <circle cx="60" cy="56" r="52" fill="url(#clioTrophyGlow)" />
      {/* Лаврове кільце */}
      <g fill="none" stroke="url(#clioGoldCup)" strokeWidth="2.4" strokeLinecap="round" opacity="0.88">
        <path d="M24,78 C15,62 16,40 32,25" />
        <path d="M96,78 C105,62 104,40 88,25" />
        <path d="M18,60 L26,56 M18,46 L27,45 M24,33 L33,35" />
        <path d="M102,60 L94,56 M102,46 L93,45 M96,33 L87,35" />
      </g>
      {/* Ручки кубка */}
      <path d="M38,34 C24,34 24,57 41,58" fill="none" stroke="url(#clioGoldCup)" strokeWidth="5" strokeLinecap="round" />
      <path d="M82,34 C96,34 96,57 79,58" fill="none" stroke="url(#clioGoldCup)" strokeWidth="5" strokeLinecap="round" />
      {/* Чаша */}
      <path d="M36,24 H84 V52 C84,68 73,77 60,77 C47,77 36,68 36,52 Z" fill="url(#clioGoldCup)" stroke="#FEF3C7" strokeWidth="1.2" />
      {/* Вертикальний блік */}
      <path d="M44,28 H50 V53 C50,62 52,69 56,72 C48,70 44,62 44,52 Z" fill="rgba(255,255,255,0.34)" />
      {/* Смарагдовий кристал у центрі */}
      <polygon points="60,36 69,48 60,60 51,48" fill="url(#clioEmeraldGem)" stroke="#D1FAE5" strokeWidth="1.3" />
      <polygon points="60,39 65,48 60,57 55,48" fill="rgba(255,255,255,0.22)" />
      {/* Ніжка й постамент */}
      <rect x="54" y="76" width="12" height="14" rx="2" fill="url(#clioGoldCup)" />
      <rect x="40" y="89" width="40" height="7" rx="3" fill="url(#clioGoldCup)" stroke="#FEF3C7" strokeWidth="1" />
      <rect x="32" y="96" width="56" height="9" rx="3" fill="#1C1917" stroke="url(#clioGoldCup)" strokeWidth="1.6" />
    </svg>
  );
}

/** Металеві медальйони 1 / 2 / 3 з градієнтами */
function RankMedalSVG({ rank = 1, className = 'w-12 h-12' }) {
  const gradId = `clioMedal-${rank}`;
  const palette =
    rank === 1
      ? { c0: '#FFFBEB', c1: '#FCD34D', c2: '#D97706', c3: '#78350F', stroke: '#FEF3C7', ribbon: '#10B981', text: '#451A03' }
      : rank === 2
        ? { c0: '#FFFFFF', c1: '#E2E8F0', c2: '#94A3B8', c3: '#475569', stroke: '#F1F5F9', ribbon: '#38BDF8', text: '#0F172A' }
        : { c0: '#FFEDD5', c1: '#FDBA74', c2: '#C2410C', c3: '#7C2D12', stroke: '#FED7AA', ribbon: '#F59E0B', text: '#431407' };

  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={palette.c0} />
          <stop offset="40%" stopColor={palette.c1} />
          <stop offset="78%" stopColor={palette.c2} />
          <stop offset="100%" stopColor={palette.c3} />
        </linearGradient>
      </defs>
      {/* Стрічки */}
      <polygon points="20,4 30,4 32,22 24,22" fill={palette.ribbon} opacity="0.9" />
      <polygon points="34,4 44,4 40,22 32,22" fill={palette.ribbon} opacity="0.72" />
      {/* Зовнішнє кільце та медальйон */}
      <circle cx="32" cy="39" r="20" fill={`url(#${gradId})`} stroke={palette.stroke} strokeWidth="2" />
      <circle cx="32" cy="39" r="15" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="1.2" />
      <text
        x="32"
        y="46"
        textAnchor="middle"
        fill={palette.text}
        fontSize="20"
        fontWeight="900"
        fontFamily="Montserrat, Inter, sans-serif"
      >
        {rank}
      </text>
    </svg>
  );
}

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

export default function OlympicCeremony({
  ceremonyData,
  onClose: onCloseProp,
  ...directProps
}) {
  const data = ceremonyData || directProps;
  const {
    title = 'Олімпійський Фінал',
    subtitle = '',
    variant = 'projector',
    themeId: initialThemeId = 'olympic',
    classStats = { totalElevation: 0, accuracyPercent: 0, participantsLabel: '' },
    podium = [],
    nominations = [],
    pedagogySummary = null,
    personalSummary = null,
    onClose: onCloseFromData,
  } = data;

  const handleClose = onCloseProp || onCloseFromData || (() => {});

  const [themeId, setThemeId] = useState(initialThemeId);
  const [viewVariant, setViewVariant] = useState(variant);
  const [act, setAct] = useState(() => (variant === 'personal' ? 5 : 1));
  const [podiumStage, setPodiumStage] = useState(() => (variant === 'personal' ? 4 : 1));
  const [visibleNomCount, setVisibleNomCount] = useState(0);
  const [muted, setMuted] = useState(() => getOlympicMuted());
  const [odometerElev, setOdometerElev] = useState(0);
  const [odometerAcc, setOdometerAcc] = useState(0);
  const [spotlightBoost, setSpotlightBoost] = useState(0.32);
  const [burstSignal, setBurstSignal] = useState(0);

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
    setSpotlightBoost(1.0);
    setBurstSignal((s) => s + 1);
  }, []);

  useEffect(() => {
    return () => {
      clearScheduledTimers();
      stopOlympicAudio();
    };
  }, [clearScheduledTimers]);

  // Топ-3 (нижня частина рейтингу ніколи не відображається)
  const top3 = useMemo(() => {
    const byRank = {};
    (Array.isArray(podium) ? podium : []).forEach((item) => {
      if (item && (item.rank === 1 || item.rank === 2 || item.rank === 3)) {
        byRank[item.rank] = item;
      }
    });
    return { 1: byRank[1] || null, 2: byRank[2] || null, 3: byRank[3] || null };
  }, [podium]);

  const nominationList = useMemo(
    () => (Array.isArray(nominations) ? nominations.slice(0, 6) : []),
    [nominations]
  );

  // Анімація та процедурний звук на кожному акті
  useEffect(() => {
    clearScheduledTimers();
    stopOlympicAudio();

    if (act === 1) {
      playActSwell();
      setSpotlightBoost(0.45);
      const targetElev = Math.max(0, Number(classStats?.totalElevation) || 0);
      const targetAcc = Math.max(0, Math.min(100, Number(classStats?.accuracyPercent) || 0));
      const startTime = performance.now();
      const duration = 1200;
      let odoRaf = null;

      function tick(now) {
        const p = Math.min(1, (now - startTime) / duration);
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
      setSpotlightBoost(0.35);
      playPodiumReveal(3);
      return undefined;
    }

    if (act === 3) {
      setVisibleNomCount(0);
      setSpotlightBoost(0.28);
      nominationList.forEach((_, idx) => {
        schedule(() => {
          setVisibleNomCount(idx + 1);
          playMedalChime();
        }, 160 + idx * 240);
      });
      return undefined;
    }

    if (act === 4) {
      setSpotlightBoost(0.34);
      playBossReveal();
      return undefined;
    }

    if (act === 5) {
      setPodiumStage(4);
      setVisibleNomCount(nominationList.length);
      if (viewVariant !== 'personal') {
        triggerGoldBurst();
      }
      return undefined;
    }
    return undefined;
  }, [
    act,
    classStats?.totalElevation,
    classStats?.accuracyPercent,
    nominationList,
    viewVariant,
    clearScheduledTimers,
    schedule,
    triggerGoldBurst,
  ]);

  const advancePodium = useCallback(() => {
    if (podiumStage === 1) {
      setPodiumStage(2);
      setSpotlightBoost(0.5);
      playPodiumReveal(2);
    } else if (podiumStage === 2) {
      setPodiumStage(3);
      setSpotlightBoost(0.95);
      playDrumroll(1350);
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
      if (podiumStage === 3) return;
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
    setViewVariant('projector');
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

  // Гарячі клавіші: Space / ArrowRight, ArrowLeft, M, Esc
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

  // 3D-тумба п'єдесталу
  const renderPodiumPedestal = (rank, compact = false) => {
    const item = top3[rank];
    if (!item) return null;

    const visible =
      compact ||
      (rank === 3 && podiumStage >= 1) ||
      (rank === 2 && podiumStage >= 2) ||
      (rank === 1 && podiumStage >= 4);

    const orderCls =
      rank === 1 ? 'order-1 md:order-2' : rank === 2 ? 'order-2 md:order-1' : 'order-3';

    if (!visible) {
      return (
        <div key={`slot-${rank}`} className={`flex flex-col justify-end ${orderCls}`}>
          <div
            className={`w-full rounded-t-3xl border border-dashed border-white/15 bg-white/[0.03] flex flex-col items-center justify-center gap-2 ${
              rank === 1 ? 'h-56 md:h-72' : rank === 2 ? 'h-48 md:h-60' : 'h-40 md:h-52'
            }`}
          >
            {rank === 1 && podiumStage === 3 ? (
              <div className="flex flex-col items-center gap-2 animate-pulse">
                <OlympicTrophySVG className="w-16 h-16 opacity-85" />
                <span className="font-display text-xs font-extrabold uppercase tracking-[0.22em] text-amber-300">
                  Золото Олімпу
                </span>
              </div>
            ) : (
              <span className="font-display text-5xl font-black tabular-nums text-white/15">
                {rank}
              </span>
            )}
          </div>
        </div>
      );
    }

    const cfg =
      rank === 1
        ? {
            topBorder: 'border-t-[3px] border-amber-200',
            bgGrad: 'bg-gradient-to-b from-amber-400/25 via-amber-700/18 to-[#07110D]/95',
            sideBorder: 'border-x border-b border-amber-400/35',
            glow: 'shadow-[0_0_70px_-10px_rgba(245,158,11,0.58),0_20px_50px_-20px_rgba(0,0,0,0.85)]',
            floorGlow: 'bg-amber-400/35',
            numCls: 'text-amber-200/12',
            scoreCls: GOLD_TEXT,
            height: compact ? 'min-h-[146px] py-4 px-4' : 'min-h-[260px] md:min-h-[300px] py-7 px-6',
          }
        : rank === 2
          ? {
              topBorder: 'border-t-[3px] border-slate-200',
              bgGrad: 'bg-gradient-to-b from-slate-200/18 via-slate-500/12 to-[#07110D]/95',
              sideBorder: 'border-x border-b border-slate-300/25',
              glow: 'shadow-[0_20px_50px_-20px_rgba(0,0,0,0.8)]',
              floorGlow: 'bg-slate-300/20',
              numCls: 'text-slate-100/10',
              scoreCls: 'text-slate-100',
              height: compact ? 'min-h-[126px] py-3.5 px-3.5' : 'min-h-[215px] md:min-h-[245px] py-6 px-5',
            }
          : {
              topBorder: 'border-t-[3px] border-orange-300',
              bgGrad: 'bg-gradient-to-b from-orange-400/18 via-amber-900/15 to-[#07110D]/95',
              sideBorder: 'border-x border-b border-orange-400/25',
              glow: 'shadow-[0_20px_50px_-20px_rgba(0,0,0,0.8)]',
              floorGlow: 'bg-orange-400/20',
              numCls: 'text-orange-200/10',
              scoreCls: 'text-orange-200',
              height: compact ? 'min-h-[118px] py-3 px-3.5' : 'min-h-[188px] md:min-h-[214px] py-5 px-5',
            };

    return (
      <div key={`rank-${rank}`} className={`olympic-rise relative flex flex-col justify-end ${orderCls}`}>
        {/* Медальйон над тумбою */}
        <div className="flex justify-center -mb-5 relative z-20">
          {rank === 1 && !compact ? (
            <OlympicTrophySVG className="w-20 h-20 drop-shadow-[0_8px_18px_rgba(245,158,11,0.45)]" />
          ) : (
            <RankMedalSVG rank={rank} className={compact ? 'w-11 h-11' : 'w-14 h-14'} />
          )}
        </div>

        {/* 3D-тумба з верхньою світловою кромкою та великою напівпрозорою цифрою */}
        <div
          className={`relative overflow-hidden rounded-t-3xl backdrop-blur-xl flex flex-col items-center justify-end text-center gap-2 ${cfg.height} ${cfg.topBorder} ${cfg.sideBorder} ${cfg.bgGrad} ${cfg.glow}`}
        >
          <span
            aria-hidden="true"
            className={`pointer-events-none select-none font-display font-black tabular-nums leading-none absolute inset-x-0 top-3 ${
              compact ? 'text-[92px]' : 'text-[148px] md:text-[170px]'
            } ${cfg.numCls}`}
          >
            {rank}
          </span>

          <div className="relative z-10 space-y-1.5 w-full pt-4">
            <h3
              className={`font-display font-extrabold text-white leading-tight ${
                compact
                  ? 'text-base lg:text-lg'
                  : rank === 1
                    ? 'text-xl lg:text-2xl'
                    : 'text-lg lg:text-xl'
              }`}
            >
              {item.name}
            </h3>

            <div
              className={`font-display font-black tabular-nums leading-none ${cfg.scoreCls} ${
                compact ? 'text-2xl lg:text-3xl' : rank === 1 ? 'text-3xl lg:text-4xl' : 'text-2xl lg:text-3xl'
              }`}
            >
              {item.scoreLabel}
            </div>

            {item.highlight && !compact && (
              <p className="text-xs sm:text-sm text-slate-300/90 max-w-[260px] mx-auto leading-snug pt-0.5">
                {item.highlight}
              </p>
            )}
          </div>
        </div>

        {/* Зовнішнє підлогове світіння під тумбою */}
        <div
          aria-hidden="true"
          className={`h-2 w-[86%] mx-auto rounded-full blur-md opacity-80 ${cfg.floorGlow}`}
        />
      </div>
    );
  };

  // Мобільний Паспорт Чемпіона (variant="personal")
  const renderPersonalPassport = () => {
    const grade12 = personalSummary?.grade12 ?? null;
    const elev = Number(personalSummary?.elevationEarned ?? classStats?.totalElevation ?? 0);
    const studentName = personalSummary?.studentName || 'Чемпіон';
    const medalTitle = personalSummary?.medalTitle || nominationList[0]?.title || null;
    const rank = personalSummary?.rank || 1;

    return (
      <div
        className={`olympic-card-in w-full max-w-md mx-auto rounded-3xl p-6 text-center space-y-5 border-amber-400/35 ${GLASS_CARD}`}
      >
        <div className="flex justify-center">
          <RankMedalSVG rank={rank} className="w-20 h-20" />
        </div>

        <div className="space-y-1">
          <div className="font-display text-xs font-extrabold uppercase tracking-[0.22em] text-amber-300">
            Паспорт Чемпіона
          </div>
          <h2 className={`font-display text-2xl sm:text-3xl font-black leading-tight ${GOLD_TEXT}`}>
            {studentName}
          </h2>
          <p className="text-xs text-slate-300">{title}</p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl border border-emerald-400/30 bg-emerald-500/10 p-4 space-y-1">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-200/80">
              Висота
            </div>
            <div className="font-display text-2xl font-black tabular-nums text-emerald-300">
              +{formatNumberUk(elev)} м
            </div>
          </div>

          <div className="rounded-2xl border border-amber-400/35 bg-amber-500/10 p-4 space-y-1">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-200/80">
              Оцінка
            </div>
            <div className="font-display text-2xl font-black tabular-nums text-amber-300">
              {grade12 !== null ? `${grade12}/12` : '—'}
            </div>
          </div>
        </div>

        {medalTitle && (
          <div className="rounded-2xl border border-amber-400/30 bg-white/[0.04] px-4 py-3 flex items-center justify-center gap-2 text-sm font-semibold text-amber-200">
            <Award size={18} strokeWidth={1.75} className="text-amber-300 shrink-0" />
            <span>{medalTitle}</span>
          </div>
        )}

        <button
          type="button"
          onClick={handleClose}
          className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display text-sm font-extrabold transition"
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
          : 'Далі';

  return (
    <div
      className="fixed inset-0 z-50 h-dvh w-screen overflow-hidden bg-[#050B09] text-slate-50 flex flex-col select-none font-sans"
      role="dialog"
      aria-modal="true"
      aria-label="Олімпійський Фінал"
    >
      {/* 5 сюжетних сцен епох (SVG + Canvas 60 FPS) */}
      <ArenaBackdrop
        themeId={themeId}
        spotlightBoost={spotlightBoost}
        burstSignal={burstSignal}
      />

      {/* Верхня лінія трансляції */}
      <header className="relative z-10 shrink-0 px-5 sm:px-8 pt-4 pb-2 flex items-center justify-between gap-4">
        <div className="min-w-0 flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-300 flex items-center justify-center shrink-0">
            <Trophy size={18} strokeWidth={1.75} />
          </div>
          <div className="min-w-0">
            <div className="font-display text-[11px] font-extrabold uppercase tracking-[0.2em] text-amber-300 truncate">
              Олімпійський Фінал
            </div>
            <div className="text-xs sm:text-sm text-slate-300 truncate">{subtitle}</div>
          </div>
        </div>

        <button
          type="button"
          onClick={handleClose}
          aria-label="Закрити церемонію"
          className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/10 text-xs font-semibold text-slate-100 transition"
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
            <div className="olympic-card-in text-center space-y-5 py-2">
              <div className="flex justify-center">
                <OlympicTrophySVG className="w-28 h-28 sm:w-32 sm:h-32 drop-shadow-[0_12px_30px_rgba(245,158,11,0.4)]" />
              </div>

              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/10 text-emerald-300 font-display text-xs font-extrabold uppercase tracking-[0.18em]">
                <Mountain size={15} strokeWidth={1.75} />
                <span>Спільний рекорд Арени</span>
              </div>

              <h1 className="font-display text-3xl sm:text-5xl lg:text-6xl font-black text-white leading-[1.08] tracking-tight max-w-4xl mx-auto">
                {title}
              </h1>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 max-w-3xl mx-auto pt-2">
                <div className={`rounded-3xl p-6 sm:p-7 space-y-2 border-amber-400/30 ${GLASS_CARD}`}>
                  <div className="font-display text-xs font-bold uppercase tracking-[0.18em] text-amber-200/80">
                    Загальна висота класу
                  </div>
                  <div className={`font-display text-4xl sm:text-5xl lg:text-6xl font-black tabular-nums ${GOLD_TEXT}`}>
                    +{formatNumberUk(odometerElev)} м
                  </div>
                </div>

                <div className={`rounded-3xl p-6 sm:p-7 space-y-2 border-emerald-400/30 ${GLASS_CARD}`}>
                  <div className="font-display text-xs font-bold uppercase tracking-[0.18em] text-emerald-200/80">
                    Точність класу
                  </div>
                  <div className="font-display text-4xl sm:text-5xl lg:text-6xl font-black tabular-nums text-emerald-300">
                    {odometerAcc}%
                  </div>
                </div>
              </div>

              {classStats?.participantsLabel && (
                <p className="text-sm font-medium text-slate-300">
                  {classStats.participantsLabel}
                </p>
              )}
            </div>
          )}

          {/* АКТ 2: Сходження на 3D-П'єдестал */}
          {act === 2 && (
            <div className="space-y-4 py-1">
              <div className="text-center space-y-1">
                <div className="font-display text-xs font-extrabold uppercase tracking-[0.22em] text-amber-300">
                  Сходження на П’єдестал
                </div>
                <h2 className={`font-display text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight ${GOLD_TEXT}`}>
                  Топ-3 Арени
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5 items-end max-w-5xl mx-auto pt-4">
                {renderPodiumPedestal(2, false)}
                {renderPodiumPedestal(1, false)}
                {renderPodiumPedestal(3, false)}
              </div>
            </div>
          )}

          {/* АКТ 3: Номінації Олімпу */}
          {act === 3 && (
            <div className="space-y-5 py-1">
              <div className="text-center space-y-1">
                <div className="inline-flex items-center gap-1.5 font-display text-xs font-extrabold uppercase tracking-[0.22em] text-emerald-300">
                  <Sparkles size={15} strokeWidth={1.75} />
                  <span>Особисті відзнаки</span>
                </div>
                <h2 className={`font-display text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight ${GOLD_TEXT}`}>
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
                      className={`rounded-2xl p-5 flex flex-col gap-3 transition-all duration-300 ${GLASS_CARD} ${acc.border} ${
                        shown ? 'olympic-card-in opacity-100' : 'opacity-0 translate-y-4 pointer-events-none'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 ${acc.iconBg}`}>
                          <Icon size={21} strokeWidth={1.75} />
                        </div>
                        <div className="min-w-0">
                          <div className="font-display text-[11px] font-extrabold uppercase tracking-wider text-slate-300 truncate">
                            {nom.title}
                          </div>
                          <div className="font-display text-lg font-extrabold text-white truncate">
                            {nom.winnerName}
                          </div>
                        </div>
                      </div>
                      <div className={`text-sm font-semibold tabular-nums leading-snug ${acc.metric}`}>
                        {nom.metric}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* АКТ 4: Скарбничка знань */}
          {act === 4 && (
            <div className="space-y-5 py-1">
              <div className="text-center space-y-1">
                <div className="font-display text-xs font-extrabold uppercase tracking-[0.22em] text-amber-300">
                  Педагогічний підсумок
                </div>
                <h2 className={`font-display text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight ${GOLD_TEXT}`}>
                  Скарбничка знань
                </h2>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className={`olympic-card-in rounded-3xl p-6 sm:p-8 flex flex-col justify-between gap-5 border-emerald-400/35 ${GLASS_CARD}`}>
                  <div className="space-y-3">
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 font-display text-xs font-extrabold uppercase tracking-wider">
                      <ShieldCheck size={15} strokeWidth={1.75} />
                      <span>Фортеця класу</span>
                    </div>
                    <h3 className="font-display text-xl sm:text-2xl font-extrabold text-white leading-snug">
                      {pedagogySummary?.strongest?.label || 'Найсильніша тема уроку'}
                    </h3>
                  </div>

                  <div className="rounded-2xl border border-emerald-400/30 bg-emerald-500/10 p-4 font-display text-lg sm:text-xl font-black tabular-nums text-emerald-300">
                    {pedagogySummary?.strongest?.stat || '—'}
                  </div>
                </div>

                <div className={`olympic-card-in rounded-3xl p-6 sm:p-8 space-y-4 border-amber-400/40 ${GLASS_CARD}`}>
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-400/40 text-amber-300 font-display text-xs font-extrabold uppercase tracking-wider">
                    <Target size={15} strokeWidth={1.75} />
                    <span>Секретний бос уроку</span>
                  </div>

                  <h3 className="font-display text-lg sm:text-xl font-extrabold text-white leading-snug">
                    {pedagogySummary?.hardestBoss?.question || 'Найскладніше питання'}
                  </h3>

                  <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 space-y-1">
                    <div className="font-display text-[10px] font-extrabold uppercase tracking-widest text-emerald-300">
                      Точна відповідь
                    </div>
                    <p className="text-sm sm:text-base text-slate-100 leading-snug">
                      {pedagogySummary?.hardestBoss?.answer}
                    </p>
                  </div>

                  {pedagogySummary?.hardestBoss?.memoryAnchor && (
                    <div className="rounded-2xl border border-amber-400/35 bg-amber-500/10 p-4 flex items-start gap-2.5">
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
          {act === 5 &&
            (viewVariant === 'personal' ? (
              renderPersonalPassport()
            ) : (
              <div className="olympic-card-in space-y-4">
                <div className="flex flex-wrap items-end justify-between gap-3 border-b border-white/10 pb-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <OlympicTrophySVG className="w-12 h-12 shrink-0" />
                    <div className="min-w-0">
                      <div className="font-display text-[11px] font-extrabold uppercase tracking-[0.22em] text-amber-300">
                        Олімпійський кадр уроку
                      </div>
                      <h2 className="font-display text-xl sm:text-2xl lg:text-3xl font-black text-white leading-tight truncate">
                        {title}
                      </h2>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 text-right">
                    <div className="px-3.5 py-1.5 rounded-xl bg-amber-500/15 border border-amber-400/35 font-display text-base sm:text-lg font-black tabular-nums text-amber-300">
                      +{formatNumberUk(classStats?.totalElevation)} м
                    </div>
                    <div className="px-3.5 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-400/35 font-display text-base sm:text-lg font-black tabular-nums text-emerald-300">
                      {classStats?.accuracyPercent}%
                    </div>
                    <div className="text-[11px] text-slate-300 leading-tight hidden sm:block">
                      <div>{formatTodayUk()}</div>
                      <div>{classStats?.participantsLabel}</div>
                    </div>
                  </div>
                </div>

                {/* 3D-П'єдестал Топ-3 */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 items-end pt-3">
                  {renderPodiumPedestal(2, true)}
                  {renderPodiumPedestal(1, true)}
                  {renderPodiumPedestal(3, true)}
                </div>

                {/* Компактні бейджі всіх лауреатів номінацій */}
                {nominationList.length > 0 && (
                  <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {nominationList.map((nom, idx) => {
                      const Icon = NOMINATION_ICONS[nom.icon] || Award;
                      const acc = ACCENT_STYLES[nom.accent] || ACCENT_STYLES.emerald;
                      return (
                        <div
                          key={nom.id || idx}
                          className={`rounded-xl px-3 py-2 flex items-center gap-2.5 ${GLASS_CARD} ${acc.border}`}
                        >
                          <div className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${acc.iconBg}`}>
                            <Icon size={15} strokeWidth={1.75} />
                          </div>
                          <div className="min-w-0">
                            <div className="font-display text-[10px] font-bold uppercase tracking-wider text-slate-300 truncate">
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
            ))}
        </div>
      </main>

      {/* Нижній Пульт режисера з перемикачем 5 сюжетних сцен */}
      <footer className="relative z-10 shrink-0 px-3 sm:px-6 py-2.5 bg-[#050B09]/85 backdrop-blur-xl border-t border-white/10">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
          {/* Прогрес актів + перемикач 5 сцен епох */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1.5">
              <span className="font-display text-xs font-black tabular-nums text-amber-300 mr-1">
                {act}/{TOTAL_ACTS}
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
                        ? 'w-3 bg-emerald-400/75'
                        : 'w-2.5 bg-white/20 hover:bg-white/40'
                  }`}
                />
              ))}
            </div>

            <div
              className="inline-flex items-center gap-1 p-1 rounded-xl bg-white/[0.05] border border-white/10 overflow-x-auto max-w-full"
              role="group"
              aria-label="Сюжетна сцена"
            >
              {ARENA_THEMES.map((th) => {
                const active = themeId === th.id;
                return (
                  <button
                    key={th.id}
                    type="button"
                    title={th.label}
                    onClick={() => setThemeId(th.id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
                      active
                        ? 'bg-white/15 text-white border border-white/20'
                        : 'text-slate-300/80 hover:text-white hover:bg-white/5 border border-transparent'
                    }`}
                  >
                    <span className={`w-2.5 h-2.5 rounded-full bg-gradient-to-br ${th.swatch}`} />
                    <span>{th.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Керування */}
          <div className="flex flex-wrap items-center gap-1.5">
            {act === 5 && (
              <button
                type="button"
                onClick={() =>
                  setViewVariant((v) => (v === 'personal' ? 'projector' : 'personal'))
                }
                title="Перемкнути вигляд 16:9 / Мобільний Паспорт"
                className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/10 text-xs font-semibold transition"
              >
                {viewVariant === 'personal' ? (
                  <>
                    <Tv size={14} strokeWidth={1.75} />
                    <span className="hidden sm:inline">16:9</span>
                  </>
                ) : (
                  <>
                    <Smartphone size={14} strokeWidth={1.75} />
                    <span className="hidden sm:inline">Паспорт</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              disabled={act === 1 && podiumStage === 1}
              onClick={handlePrev}
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-35 text-xs font-semibold transition"
            >
              <ChevronLeft size={15} strokeWidth={1.75} />
              <span className="hidden sm:inline">Назад</span>
            </button>

            {act < TOTAL_ACTS && (
              <button
                type="button"
                disabled={act === 2 && podiumStage === 3}
                onClick={handleNext}
                className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-slate-950 font-display text-xs font-extrabold transition"
              >
                <span>{nextButtonLabel}</span>
                <ChevronRight size={15} strokeWidth={2} />
              </button>
            )}

            {act < TOTAL_ACTS && (
              <button
                type="button"
                onClick={handleQuickFinale}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-xs font-semibold transition"
              >
                <Zap size={14} strokeWidth={1.75} />
                <span className="hidden md:inline">Швидкий фінал</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={muted ? 'Увімкнути звук' : 'Вимкнути звук'}
              className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold transition"
            >
              {muted ? (
                <VolumeX size={15} strokeWidth={1.75} className="text-rose-300" />
              ) : (
                <Volume2 size={15} strokeWidth={1.75} className="text-emerald-300" />
              )}
            </button>

            <button
              type="button"
              onClick={handleClose}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white/10 hover:bg-rose-500/25 border border-white/15 text-xs font-semibold transition"
            >
              <X size={14} strokeWidth={1.75} />
              <span className="hidden sm:inline">Завершити</span>
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
