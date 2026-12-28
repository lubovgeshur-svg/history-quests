import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Crown,
  Flame,
  Heart,
  Shield,
  ShieldAlert,
  Sparkles,
  Swords,
  Trophy,
} from 'lucide-react';
import { getBossConfig } from '../../config/bossRoster';

// Детерміновані CSS-іскри часу (60fps, без важкого Canvas)
const TIME_SPARKS = [
  { left: '12%', bottom: '18%', size: 5, delay: '0s', duration: '4.6s', color: '#A855F7' },
  { left: '22%', bottom: '28%', size: 4, delay: '1.1s', duration: '5.2s', color: '#F59E0B' },
  { left: '31%', bottom: '14%', size: 3, delay: '2.3s', duration: '4.1s', color: '#C084FC' },
  { left: '43%', bottom: '24%', size: 6, delay: '0.6s', duration: '5.5s', color: '#FBBF24' },
  { left: '54%', bottom: '16%', size: 4, delay: '1.9s', duration: '4.4s', color: '#A855F7' },
  { left: '63%', bottom: '30%', size: 5, delay: '0.3s', duration: '4.9s', color: '#F59E0B' },
  { left: '72%', bottom: '19%', size: 3, delay: '2.8s', duration: '4.3s', color: '#DDD6FE' },
  { left: '81%', bottom: '26%', size: 5, delay: '1.4s', duration: '5.1s', color: '#FBBF24' },
  { left: '88%', bottom: '15%', size: 4, delay: '0.9s', duration: '4.7s', color: '#A855F7' },
  { left: '48%', bottom: '34%', size: 4, delay: '2.5s', duration: '5.0s', color: '#FDE68A' },
];

export default function BossArenaCard({
  hp = 0,
  maxHp = 1000,
  hitsCount = 0,
  bossName,
  bossId,
  lastHit = null,
}) {
  const boss = useMemo(() => getBossConfig(bossId, bossName), [bossId, bossName]);

  const safeMaxHp = Math.max(1, Number(maxHp) || 1);
  const safeHp = Math.max(0, Number(hp) || 0);
  const hpPct = Math.max(0, Math.min(100, Math.round((safeHp / safeMaxHp) * 100)));
  const isDefeated = safeHp <= 0;

  const [imgSrc, setImgSrc] = useState(boss.image);
  const [imgFailed, setImgFailed] = useState(false);
  const [defeatedImgSrc, setDefeatedImgSrc] = useState(boss.defeatedImage || '');
  const [defeatedImgFailed, setDefeatedImgFailed] = useState(false);
  const [isHit, setIsHit] = useState(false);
  const [floatingHits, setFloatingHits] = useState([]);

  const prevHpRef = useRef(null);
  const prevHitsRef = useRef(null);
  const hitTimerRef = useRef(null);
  const floatTimersRef = useRef([]);

  useEffect(() => {
    setImgSrc(boss.image);
    setImgFailed(false);
  }, [boss.image]);

  useEffect(() => {
    setDefeatedImgSrc(boss.defeatedImage || '');
    setDefeatedImgFailed(false);
  }, [boss.defeatedImage]);

  useEffect(() => {
    return () => {
      if (hitTimerRef.current) window.clearTimeout(hitTimerRef.current);
      floatTimersRef.current.forEach((id) => window.clearTimeout(id));
      floatTimersRef.current = [];
    };
  }, []);

  // Реакція на влучання класу (450мс)
  useEffect(() => {
    const prevHp = prevHpRef.current;
    const prevHits = prevHitsRef.current;

    const hpDropped = prevHp !== null && safeHp < prevHp;
    const hitsIncreased = prevHits !== null && hitsCount > prevHits;

    if (hpDropped || hitsIncreased) {
      const dmg = hpDropped ? Math.max(1, prevHp - safeHp) : 100;
      setIsHit(true);
      if (hitTimerRef.current) window.clearTimeout(hitTimerRef.current);
      hitTimerRef.current = window.setTimeout(() => {
        setIsHit(false);
      }, 450);

      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setFloatingHits((prev) => [...prev.slice(-4), { id, dmg }]);
      const rmTimer = window.setTimeout(() => {
        setFloatingHits((prev) => prev.filter((item) => item.id !== id));
      }, 950);
      floatTimersRef.current.push(rmTimer);
    }

    prevHpRef.current = safeHp;
    prevHitsRef.current = hitsCount;
  }, [safeHp, hitsCount]);

  // 3 фази бою за відсотком HP
  const phaseInfo = useMemo(() => {
    if (isDefeated) {
      return {
        label: 'Повалений на троні',
        Icon: Trophy,
        badgeCls: 'bg-amber-500/20 border-amber-400/60 text-amber-200',
        frameCls: 'border-amber-400/60',
        barCls: 'from-amber-500 to-amber-300',
        HpIcon: ShieldAlert,
      };
    }
    if (hpPct < 20) {
      return {
        label: 'Фаза III: Останній рубіж',
        Icon: Flame,
        badgeCls: 'bg-rose-500/20 border-rose-400/70 text-rose-200',
        frameCls: 'border-rose-400/80 animate-boss-phase-critical',
        barCls: 'from-rose-600 via-orange-500 to-amber-400',
        HpIcon: ShieldAlert,
      };
    }
    if (hpPct <= 50) {
      return {
        label: 'Фаза II: Тріщина часу',
        Icon: Sparkles,
        badgeCls: 'bg-purple-500/20 border-purple-400/70 text-amber-200',
        frameCls: 'border-purple-400/70 animate-boss-phase-crack',
        barCls: 'from-purple-500 via-fuchsia-500 to-amber-400',
        HpIcon: Heart,
      };
    }
    return {
      label: 'Фаза I: Спокій на троні',
      Icon: Shield,
      badgeCls: 'bg-slate-800/80 border-purple-400/45 text-slate-100',
      frameCls: 'border-slate-700/70',
      barCls: 'from-rose-600 via-amber-500 to-amber-400',
      HpIcon: Heart,
    };
  }, [hpPct, isDefeated]);

  const PhaseIcon = phaseInfo.Icon;
  const HpIcon = phaseInfo.HpIcon;

  function handleImageError() {
    if (boss.fallbackImage && imgSrc !== boss.fallbackImage) {
      setImgSrc(boss.fallbackImage);
      return;
    }
    setImgFailed(true);
  }

  function handleDefeatedImageError() {
    if (boss.defeatedFallbackImage && defeatedImgSrc !== boss.defeatedFallbackImage) {
      setDefeatedImgSrc(boss.defeatedFallbackImage);
      return;
    }
    setDefeatedImgFailed(true);
  }

  const useGrayscaleFallback = isDefeated && (!defeatedImgSrc || defeatedImgFailed);

  return (
    <div
      className={`relative w-full overflow-hidden rounded-2xl border bg-[#1E293B] shadow-2xl transition-colors duration-300 aspect-[4/5] min-h-[340px] max-h-[540px] md:aspect-auto md:max-h-none md:h-[clamp(380px,62vh,640px)] ${
        isHit
          ? 'animate-boss-hit-shake border-amber-400 ring-2 ring-amber-400/70'
          : phaseInfo.frameCls
      }`}
    >
      {/* Фоновий арт боса або градієнтний щит fallback */}
      {imgFailed ? (
        <div
          className={`absolute inset-0 flex items-center justify-center bg-gradient-to-br from-slate-800 via-purple-950/85 to-slate-900 transition-all duration-500 ${
            useGrayscaleFallback ? 'grayscale opacity-50 scale-95' : ''
          }`}
        >
          <div className="flex flex-col items-center gap-3 text-amber-300/90">
            <div className="w-28 h-28 md:w-36 md:h-36 rounded-3xl border-2 border-amber-400/50 bg-slate-900/70 flex items-center justify-center shadow-2xl">
              <Crown size={56} strokeWidth={1.75} />
            </div>
          </div>
        </div>
      ) : (
        <img
          src={imgSrc}
          alt={boss.name}
          onError={handleImageError}
          className={`w-full h-full object-cover object-[50%_20%] md:object-[50%_22%] transition-all duration-500 select-none ${
            isDefeated
              ? useGrayscaleFallback
                ? 'grayscale opacity-50 scale-95'
                : ''
              : 'animate-boss-breathe'
          } ${isHit ? 'brightness-125' : ''}`}
          draggable={false}
        />
      )}

      {/* Переможний арт поверх основного: кросфейд без мерехтіння при HP <= 0 */}
      {defeatedImgSrc && !defeatedImgFailed && (
        <img
          src={defeatedImgSrc}
          alt={`${boss.name} — переможений`}
          onError={handleDefeatedImageError}
          className={`absolute inset-0 w-full h-full object-cover object-[50%_20%] md:object-[50%_22%] pointer-events-none select-none transition-opacity duration-1000 ease-out ${
            isDefeated ? 'opacity-100' : 'opacity-0'
          }`}
          draggable={false}
        />
      )}

      {/* М'який верхній і нижній градієнтний оверлей для читабельності HUD */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-slate-950/85 via-transparent to-slate-950/90" />

      {/* Делікатне аметистово-золоте підсвічування при спалаху удару */}
      <div
        className={`pointer-events-none absolute inset-0 transition-opacity duration-200 bg-gradient-to-t from-amber-400/20 via-purple-500/10 to-amber-300/20 ${
          isHit ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Легкі CSS-частинки часу */}
      {!isDefeated && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          {TIME_SPARKS.map((sp, idx) => (
            <span
              key={idx}
              className="animate-boss-spark absolute rounded-full"
              style={{
                left: sp.left,
                bottom: sp.bottom,
                width: `${sp.size}px`,
                height: `${sp.size}px`,
                backgroundColor: sp.color,
                boxShadow: `0 0 10px ${sp.color}`,
                animationDelay: sp.delay,
                animationDuration: sp.duration,
              }}
            />
          ))}
        </div>
      )}

      {/* Спливаючі цифри шкоди над центром боса */}
      <div className="pointer-events-none absolute inset-x-0 top-[44%] z-20" aria-live="polite">
        {floatingHits.map((fh) => (
          <div
            key={fh.id}
            className="animate-boss-damage-float absolute left-1/2 top-0 font-mono text-2xl sm:text-4xl font-extrabold text-amber-300 drop-shadow-[0_4px_12px_rgba(15,23,42,0.95)] whitespace-nowrap"
          >
            -{fh.dmg} HP
          </div>
        ))}
      </div>

      {/* Верхній HUD */}
      <div className="absolute inset-x-0 top-0 z-10 p-4 sm:p-6 flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-purple-500/25 border border-purple-400/50 text-[11px] font-bold uppercase tracking-widest text-purple-100 backdrop-blur-sm">
            <Crown size={13} strokeWidth={1.75} className="text-amber-300" />
            <span>БОС ТЕМИ</span>
          </div>
          <h2 className="font-editorial text-2xl md:text-4xl font-bold text-amber-300 tracking-wide drop-shadow-[0_2px_10px_rgba(15,23,42,0.9)]">
            {boss.name}
          </h2>
          <p className="text-xs sm:text-sm font-medium text-[#F1F5F9]/85 drop-shadow">
            {boss.title}
          </p>
        </div>

        <div
          className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs sm:text-sm font-semibold backdrop-blur-sm ${phaseInfo.badgeCls}`}
        >
          <PhaseIcon size={15} strokeWidth={1.75} />
          <span>{phaseInfo.label}</span>
        </div>
      </div>

      {/* Урочистий золотий бейдж перемоги при HP === 0 */}
      {isDefeated && (
        <div className="absolute inset-0 z-20 flex items-center justify-center p-4">
          <div className="olympic-card-in px-6 py-5 sm:px-8 sm:py-6 rounded-2xl bg-[#1E293B]/88 border-2 border-amber-400/90 shadow-[0_0_40px_-6px_rgba(245,158,11,0.55)] backdrop-blur-md flex flex-col items-center text-center gap-2.5">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/20 border border-amber-300/60 text-[11px] font-bold uppercase tracking-widest text-amber-200">
              <Trophy size={14} strokeWidth={1.75} className="text-amber-300" />
              <span>Перемога класу</span>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-400/30 to-amber-600/20 border border-amber-300/70 flex items-center justify-center text-amber-300">
              <Trophy size={26} strokeWidth={1.75} />
            </div>
            <div className="font-editorial text-2xl sm:text-3xl font-bold text-amber-300 tracking-wide drop-shadow">
              Боса подолано! Час відновлено
            </div>
            <div className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#F1F5F9]/90">
              <Swords size={15} strokeWidth={1.75} className="text-amber-300" />
              <span>Загалом влучань класу:</span>
              <strong className="font-mono tabular-nums text-amber-300 text-base">{hitsCount}</strong>
            </div>
          </div>
        </div>
      )}

      {/* Нижній HUD */}
      <div className="absolute inset-x-0 bottom-0 z-10 p-4 sm:p-6 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm font-bold">
          <span className="inline-flex items-center gap-1.5 text-[#F1F5F9]">
            <HpIcon size={16} strokeWidth={1.75} className={hpPct < 20 ? 'text-rose-400' : 'text-rose-300'} />
            <span>Здоров’я Боса</span>
          </span>
          <span className="font-mono tabular-nums text-amber-300 text-sm sm:text-base">
            {safeHp} / {safeMaxHp} HP ({hpPct}%)
          </span>
        </div>

        <div className="h-5 md:h-6 w-full rounded-full bg-slate-900/90 border border-slate-600/80 overflow-hidden p-0.5 shadow-inner">
          <div
            className={`h-full rounded-full bg-gradient-to-r ${phaseInfo.barCls} transition-all duration-300`}
            style={{ width: `${hpPct}%` }}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
          <div className="inline-flex items-center gap-2 text-[#F1F5F9]/90 font-semibold">
            <Swords size={15} strokeWidth={1.75} className="text-amber-300" />
            <span>Влучань класу:</span>
            <strong className="font-mono tabular-nums text-amber-300 text-base sm:text-lg">
              {hitsCount}
            </strong>
          </div>

          {lastHit?.playerName && (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#1E293B]/85 border border-slate-600/60 text-xs text-[#F1F5F9]/90 backdrop-blur-sm">
              <Sparkles size={13} strokeWidth={1.75} className="text-purple-300" />
              <span>Останній удар:</span>
              <strong className="text-amber-300 font-semibold">{lastHit.playerName}</strong>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
