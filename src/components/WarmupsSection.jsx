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

  if (dark) {
    return (
      <section className={compact ? 'space-y-2.5' : 'clio-dark-card p-5 space-y-3.5'}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="inline-flex items-center gap-2 font-editorial text-base sm:text-lg font-bold text-slate-50">
            <Zap size={18} strokeWidth={1.75} className="text-amber-400" />
            <span>Актуалізація до уроку</span>
          </h2>
          <span className="inline-flex items-center gap-1 text-xs text-slate-400">
            <Clock size={13} strokeWidth={1.75} />
            5–8 хв
          </span>
        </div>

        <div className="space-y-2.5">
          {items.map((w) => (
            <div
              key={w.id}
              className="p-4 rounded-xl bg-[#060E0B] border border-emerald-500/15 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="space-y-1 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="px-2 py-0.5 rounded-full bg-emerald-400/10 text-emerald-400 border border-emerald-400/25 font-semibold">
                    {w.grade} клас · {w.paragraph}
                  </span>
                  <span className="text-slate-400">{w.subject}</span>
                </div>
                <div className="font-editorial text-sm sm:text-base font-bold text-slate-50 leading-snug">
                  {w.title}
                </div>
                {!compact && w.subtitle && (
                  <p className="text-xs text-slate-400 leading-snug">{w.subtitle}</p>
                )}
              </div>

              <button
                type="button"
                onClick={() => onOpenWarmup(w.id)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/30 text-emerald-300 text-xs font-semibold shrink-0 transition"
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

  return (
    <section className={compact ? 'space-y-2' : 'warm-card p-5 space-y-3'}>
      <div className="flex items-center justify-between gap-2">
        <h2
          className={
            compact
              ? 'text-xs font-bold uppercase tracking-wider text-stone-500 px-1'
              : 'font-editorial text-base font-bold text-stone-900'
          }
        >
          Актуалізація до уроку
        </h2>
        <span className="text-[11px] text-stone-400">5–8 хв</span>
      </div>

      <div className="space-y-2">
        {items.map((w) => (
          <div
            key={w.id}
            className={`${
              compact ? 'warm-card p-4' : 'p-4 rounded-2xl bg-[#faf6ef] border border-line'
            } flex flex-wrap items-center justify-between gap-3`}
          >
            <div className="space-y-1 min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="px-2 py-0.5 rounded-full bg-teal-50 text-teal-900 border border-teal-200 font-bold">
                  {w.grade} клас · {w.paragraph}
                </span>
                <span className="text-stone-500">{w.subject}</span>
                <span className="text-stone-400">· {w.duration}</span>
              </div>
              <div className="font-editorial text-sm sm:text-base font-bold text-stone-900 leading-snug">
                {w.title}
              </div>
              {!compact && w.subtitle && (
                <p className="text-xs text-stone-600 leading-snug">{w.subtitle}</p>
              )}
            </div>

            <button
              type="button"
              onClick={() => onOpenWarmup(w.id)}
              className="px-4 py-2 rounded-xl bg-teal-800 hover:bg-teal-900 text-white text-xs font-bold shrink-0 transition shadow-sm"
            >
              Відкрити →
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}
