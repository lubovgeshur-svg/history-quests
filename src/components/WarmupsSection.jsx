import { WARMUPS_REGISTRY } from '../data/warmupsRegistry';
import { extractGradeNumber } from '../lib/clioSession';

export default function WarmupsSection({ onOpenWarmup, grade = null, compact = false }) {
  if (!onOpenWarmup) return null;

  const targetGrade = grade !== null && grade !== undefined ? extractGradeNumber(grade) : null;
  const items = targetGrade
    ? WARMUPS_REGISTRY.filter((w) => Number(w.grade) === targetGrade)
    : WARMUPS_REGISTRY;

  if (items.length === 0) return null;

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
