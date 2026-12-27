import { ArrowRight, Clock, Zap } from 'lucide-react';
import { WARMUPS_REGISTRY } from '../data/warmupsRegistry';
import { extractGradeNumber } from '../lib/clioSession';

export default function WarmupsSection({
  onOpenWarmup,
  grade = null,
  compact = false,
  dark = false,
  studentClean = false,
}) {
  if (!onOpenWarmup) return null;

  const targetGrade = grade !== null && grade !== undefined ? extractGradeNumber(grade) : null;
  const items = targetGrade
    ? WARMUPS_REGISTRY.filter((w) => Number(w.grade) === targetGrade)
    : WARMUPS_REGISTRY;

  if (items.length === 0) return null;

  if (studentClean) {
    return (
      <div className="space-y-3">
        {items.map((w) => (
          <div
            key={w.id}
            className="clio-surface p-4 flex items-center justify-between gap-3"
          >
            <div className="min-w-0 space-y-1">
              <div className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-50 leading-snug">
                {w.title}
              </div>
              <span className="inline-block text-xs font-medium text-slate-600 dark:text-slate-300">
                {w.grade} клас · {w.paragraph}
              </span>
            </div>

            <button
              type="button"
              onClick={() => onOpenWarmup(w.id)}
              className="shrink-0 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white text-sm font-semibold transition"
            >
              Відкрити
            </button>
          </div>
        ))}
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
        {items.map((w) => (
          <div
            key={w.id}
            className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="space-y-1 min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <span className="px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-500/30 font-semibold">
                  {w.grade} клас · {w.paragraph}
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

            <button
              type="button"
              onClick={() => onOpenWarmup(w.id)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white text-xs font-semibold shrink-0 transition"
            >
              <span>Відкрити</span>
              <ArrowRight size={14} strokeWidth={1.75} />
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}
