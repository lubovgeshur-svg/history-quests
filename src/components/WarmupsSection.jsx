import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Clock, Crosshair, FileSearch, Link2, Monitor, Zap } from 'lucide-react';
import { WARMUPS_REGISTRY } from '../data/warmupsRegistry';
import { fetchDynamicMarkerWarmups } from '../data/markerDetectorPacks';
import { extractGradeNumber, matchesGrade } from '../lib/clioSession';
import { getGradeTone, resolveGrade12 } from '../lib/grading';

export default function WarmupsSection({
  onOpenWarmup,
  onOpenWarmupProjector = null,
  progressByTopic = null,
  refreshKey = 0,
  grade = null,
  compact = false,
  studentClean = false,
  emptyText = null,
  emptyActionLabel = null,
  onEmptyAction = null,
}) {
  const [dynamicItems, setDynamicItems] = useState([]);

  const targetGrade = grade !== null && grade !== undefined ? extractGradeNumber(grade) : null;

  useEffect(() => {
    let active = true;
    fetchDynamicMarkerWarmups(targetGrade).then((list) => {
      if (active) setDynamicItems(list);
    });
    return () => {
      active = false;
    };
  }, [targetGrade, refreshKey]);

  const items = useMemo(() => {
    const base = targetGrade
      ? WARMUPS_REGISTRY.filter((w) => matchesGrade(w, targetGrade))
      : WARMUPS_REGISTRY;
    const byId = new Map();
    base.forEach((w) => byId.set(w.id, w));
    dynamicItems.forEach((w) => byId.set(w.id, w));
    return [...byId.values()];
  }, [targetGrade, dynamicItems]);

  if (!onOpenWarmup) return null;

  if (items.length === 0) {
    if (!emptyText) return null;
    return (
      <div className="clio-surface p-8 text-center space-y-3">
        <p className="text-sm text-slate-600 dark:text-slate-300">{emptyText}</p>
        {emptyActionLabel && typeof onEmptyAction === 'function' && (
          <button
            type="button"
            onClick={onEmptyAction}
            className="inline-flex items-center justify-center px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white text-xs font-semibold transition"
          >
            {emptyActionLabel}
          </button>
        )}
      </div>
    );
  }

  if (studentClean) {
    return (
      <div className="space-y-3">
        {items.map((w) => {
          const isDetector = w.type === 'marker_detector';
          const isSniper = w.type === 'visual_sniper';
          const isPairs = w.type === 'logic_pairs';
          const prog = progressByTopic ? progressByTopic[`warmup:${w.id}`] : null;
          const g12 = resolveGrade12(prog);
          const hasScore = g12 !== null;
          const tone = getGradeTone(g12);

          return (
            <div
              key={w.id}
              className="clio-surface p-4 flex items-center justify-between gap-3"
            >
              <div className="min-w-0 space-y-1.5">
                <div className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-50 leading-snug">
                  {w.title}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300">
                    {isDetector && <FileSearch size={13} strokeWidth={1.75} className="text-amber-600 dark:text-amber-400" />}
                    {isSniper && <Crosshair size={13} strokeWidth={1.75} className="text-emerald-600 dark:text-emerald-400" />}
                    {isPairs && <Link2 size={13} strokeWidth={1.75} className="text-sky-600 dark:text-sky-400" />}
                    <span>{w.grade} клас · {w.paragraph}</span>
                  </span>
                  {hasScore && (
                    <span className={`text-xs font-mono font-bold px-2 py-0.5 rounded-full border ${tone.badgeCls}`}>
                      {g12} / 12
                    </span>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => onOpenWarmup(w.id)}
                className="shrink-0 min-h-[42px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white text-sm font-semibold transition"
              >
                {hasScore ? 'Ще раз' : 'Відкрити'}
              </button>
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <section className={compact ? 'space-y-2.5' : 'clio-surface p-5 space-y-3.5'}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="inline-flex items-center gap-2 text-base font-bold text-slate-900 dark:text-slate-50">
          <Zap size={18} strokeWidth={1.75} className="text-amber-600 dark:text-amber-400" />
          <span>Розминки до уроку</span>
        </h2>
        <span className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
          <Clock size={13} strokeWidth={1.75} />
          5–8 хв
        </span>
      </div>

      <div className="space-y-2.5">
        {items.map((w) => {
          const isDetector = w.type === 'marker_detector';
          const isSniper = w.type === 'visual_sniper';
          const isPairs = w.type === 'logic_pairs';
          const supportsProjector = isDetector || isSniper || isPairs;
          return (
            <div
              key={w.id}
              className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="space-y-1 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-500/30 font-semibold">
                    {isDetector && <FileSearch size={12} strokeWidth={1.75} />}
                    {isSniper && <Crosshair size={12} strokeWidth={1.75} />}
                    {isPairs && <Link2 size={12} strokeWidth={1.75} />}
                    <span>{w.grade} клас · {w.paragraph}</span>
                  </span>
                  <span className="text-slate-500 dark:text-slate-400">{w.subject}</span>
                  {w.duration && (
                    <span className="text-slate-500 dark:text-slate-400">· {w.duration}</span>
                  )}
                </div>
                <div className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-50 leading-snug">
                  {w.title}
                </div>
                {!compact && w.subtitle && (
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-snug">
                    {w.subtitle}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {supportsProjector && onOpenWarmupProjector && (
                  <button
                    type="button"
                    onClick={() => onOpenWarmupProjector(w.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 hover:opacity-90 text-white dark:text-slate-900 text-xs font-semibold transition"
                  >
                    <Monitor size={14} strokeWidth={1.75} />
                    <span>Проєктор</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onOpenWarmup(w.id)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white text-xs font-semibold transition"
                >
                  <span>Відкрити</span>
                  <ArrowRight size={14} strokeWidth={1.75} />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
