import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Compass,
  ExternalLink,
  Maximize2,
  Minimize2,
  Mountain,
  Sparkles,
} from 'lucide-react';
import { findWarmupById } from '../data/warmupsRegistry';
import { fetchMarkerDetectorPackById } from '../data/markerDetectorPacks';
import { awardStudentElevation } from '../lib/elevationEngine';
import MarkerDetectorWarmup from './MarkerDetectorWarmup';
import VisualSniperWarmup from './VisualSniperWarmup';
import LogicPairsWarmup from './LogicPairsWarmup';

export default function WarmupViewer({
  warmupId,
  mode = 'student',
  studentSession,
  onElevationAwarded,
  onBack,
}) {
  const warmup = findWarmupById(warmupId);
  const [dynamicPack, setDynamicPack] = useState(null);
  const [loadingDynamic, setLoadingDynamic] = useState(() => !warmup);
  const containerRef = useRef(null);
  const awardedRef = useRef(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [elevationResult, setElevationResult] = useState(null);

  useEffect(() => {
    if (warmup) {
      setDynamicPack(null);
      setLoadingDynamic(false);
      return undefined;
    }
    let cancelled = false;
    setLoadingDynamic(true);
    fetchMarkerDetectorPackById(warmupId).then((pack) => {
      if (cancelled) return;
      setDynamicPack(pack);
      setLoadingDynamic(false);
    });
    return () => {
      cancelled = true;
    };
  }, [warmup, warmupId]);

  const handleCompleteWarmup = useCallback(async () => {
    if (!warmup || !studentSession?.studentId || awardedRef.current || claiming) return;
    awardedRef.current = true;
    setClaiming(true);
    try {
      const res = await awardStudentElevation({
        studentId: studentSession.studentId,
        activityType: 'warmup',
        sourceId: `warmup:${warmup.id}`,
        sourceTitle: warmup.title,
        grade12: null,
        honestyStatus: 'clean',
      });
      setElevationResult(res);
      if (res.persisted && (res.awardedDelta > 0 || res.newElevation > 0)) {
        onElevationAwarded?.({
          delta: res.awardedDelta,
          newElevation: res.newElevation,
          newStreak: res.newStreak,
        });
      }
    } catch {
      // Не блокуємо учня при помилці мережі
    } finally {
      setClaiming(false);
    }
  }, [warmup, studentSession?.studentId, claiming, onElevationAwarded]);

  useEffect(() => {
    if (
      warmup?.type === 'marker_detector' ||
      warmup?.type === 'visual_sniper' ||
      warmup?.type === 'logic_pairs' ||
      dynamicPack
    ) return undefined;
    const onFsChange = () => {
      try {
        setIsFullscreen(Boolean(document.fullscreenElement));
      } catch {
        setIsFullscreen(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !document.fullscreenElement) {
        onBack();
      }
    };
    const onMessage = (e) => {
      if (e?.data && e.data.type === 'clio-warmup-complete') {
        handleCompleteWarmup();
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('message', onMessage);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('message', onMessage);
    };
  }, [onBack, handleCompleteWarmup, warmup?.type, dynamicPack]);

  // Інтерактивні формати розминок (вбудовані або завантажені JSON)
  if (warmup?.type === 'logic_pairs' && warmup.pack) {
    return (
      <LogicPairsWarmup
        pack={warmup.pack}
        mode={mode}
        studentSession={studentSession}
        onElevationAwarded={onElevationAwarded}
        onBack={onBack}
      />
    );
  }

  if (warmup?.type === 'visual_sniper' && warmup.pack) {
    return (
      <VisualSniperWarmup
        pack={warmup.pack}
        mode={mode}
        studentSession={studentSession}
        onElevationAwarded={onElevationAwarded}
        onBack={onBack}
      />
    );
  }

  if (warmup?.type === 'marker_detector' && warmup.pack) {
    return (
      <MarkerDetectorWarmup
        pack={warmup.pack}
        mode={mode}
        studentSession={studentSession}
        onElevationAwarded={onElevationAwarded}
        onBack={onBack}
      />
    );
  }

  if (dynamicPack) {
    if (dynamicPack.meta?.type === 'logic_pairs') {
      return (
        <LogicPairsWarmup
          pack={dynamicPack}
          mode={mode}
          studentSession={studentSession}
          onElevationAwarded={onElevationAwarded}
          onBack={onBack}
        />
      );
    }
    if (dynamicPack.meta?.type === 'visual_sniper') {
      return (
        <VisualSniperWarmup
          pack={dynamicPack}
          mode={mode}
          studentSession={studentSession}
          onElevationAwarded={onElevationAwarded}
          onBack={onBack}
        />
      );
    }
    return (
      <MarkerDetectorWarmup
        pack={dynamicPack}
        mode={mode}
        studentSession={studentSession}
        onElevationAwarded={onElevationAwarded}
        onBack={onBack}
      />
    );
  }

  if (loadingDynamic) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6F8F7] dark:bg-slate-900 p-4 text-sm text-slate-600 dark:text-slate-300">
        Завантажуємо розминку…
      </div>
    );
  }

  function toggleFullscreen() {
    try {
      if (!document.fullscreenElement) {
        (containerRef.current || document.documentElement).requestFullscreen?.();
      } else {
        document.exitFullscreen?.();
      }
    } catch {
      if (warmup?.filePath) {
        window.open(warmup.filePath, '_blank', 'noopener,noreferrer');
      }
    }
  }

  if (!warmup) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6F8F7] dark:bg-slate-900 p-4">
        <div className="clio-surface p-6 max-w-md w-full text-center space-y-4">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-300 flex items-center justify-center">
            <Compass size={22} strokeWidth={1.75} />
          </div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-50">
            Розминку не знайдено
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Перевірте посилання або оберіть тему зі списку Clio.UA.
          </p>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 text-white text-sm font-semibold transition"
          >
            <ArrowLeft size={16} strokeWidth={1.75} />
            <span>Назад до Clio.UA</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="h-screen w-full flex flex-col overflow-hidden bg-[#F6F8F7] dark:bg-slate-900"
    >
      {/* Компактна верхня панель ~48px */}
      <header className="h-12 shrink-0 bg-white dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 px-3 sm:px-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-100 text-xs font-semibold shrink-0 transition"
          >
            <ArrowLeft size={14} strokeWidth={1.75} />
            <span className="hidden sm:inline">Назад</span>
          </button>
          <span className="hidden md:inline-block px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-500/30 text-[11px] font-semibold shrink-0">
            {warmup.grade} клас · {warmup.paragraph}
          </span>
          <h1 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-50 truncate">
            {warmup.title}
          </h1>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {studentSession?.studentId && !elevationResult && (
            <button
              type="button"
              disabled={claiming}
              onClick={handleCompleteWarmup}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 text-white text-xs font-semibold disabled:opacity-50 transition"
            >
              <CheckCircle2 size={14} strokeWidth={1.75} />
              <span>{claiming ? 'Зберігаємо…' : 'Завершити розминку'}</span>
            </button>
          )}
          <a
            href={warmup.filePath}
            target="_blank"
            rel="noopener noreferrer"
            title="Відкрити у новій вкладці"
            className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition"
          >
            <ExternalLink size={13} strokeWidth={1.75} />
            <span className="hidden lg:inline">Нова вкладка</span>
          </a>
          <button
            type="button"
            onClick={toggleFullscreen}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold transition"
          >
            {isFullscreen ? (
              <Minimize2 size={14} strokeWidth={1.75} />
            ) : (
              <Maximize2 size={14} strokeWidth={1.75} />
            )}
            <span className="hidden sm:inline">{isFullscreen ? 'Вийти' : 'На весь екран'}</span>
          </button>
        </div>
      </header>

      {/* Охайний банер нарахованої висоти після завершення розминки */}
      {elevationResult && (
        <div className="shrink-0 bg-emerald-50 dark:bg-slate-800 border-b border-emerald-200 dark:border-slate-700 px-4 py-2 flex flex-wrap items-center justify-center gap-3 text-xs sm:text-sm">
          {elevationResult.awardedDelta > 0 ? (
            <>
              <span className="inline-flex items-center gap-1.5 font-bold font-mono text-emerald-700 dark:text-emerald-400">
                <Mountain size={16} strokeWidth={1.75} />
                <span>+{elevationResult.awardedDelta} м до сходження</span>
              </span>
              {elevationResult.leveledUp && elevationResult.newStation?.name && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 text-amber-700 dark:text-amber-400 text-xs font-bold">
                  <Sparkles size={13} strokeWidth={1.75} />
                  <span>Нова станція: {elevationResult.newStation.name}!</span>
                </span>
              )}
            </>
          ) : (
            <span className="text-slate-600 dark:text-slate-300 font-medium">
              Найкращий підйом за цю розминку вже збережено
            </span>
          )}
        </div>
      )}

      {/* Вбудований самодостатній HTML без подвійного скролу */}
      <iframe
        src={warmup.filePath}
        title="Інтерактивна актуалізація"
        className="w-full flex-1 border-0 bg-white"
        allow="fullscreen"
      />
    </div>
  );
}
