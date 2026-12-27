import { Check, ChevronRight, Map } from 'lucide-react';
import { WORLD_ZONES } from '../../data/clioWorldZones';

export default function WorldVerticalPath({
  groupedByZone,
  currentZoneId = null,
  onSelectZone,
  onOpen3DMap,
}) {
  const currentOrder = currentZoneId
    ? WORLD_ZONES.find((z) => z.id === currentZoneId)?.order ?? 0
    : 0;

  return (
    <div className="clio-surface p-4 sm:p-5 space-y-4">
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-700">
        <h2 className="font-editorial text-base sm:text-lg font-bold text-slate-900 dark:text-slate-50">
          Маршрут сходження
        </h2>
        <button
          type="button"
          onClick={onOpen3DMap}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white text-xs font-semibold transition"
        >
          <Map size={15} strokeWidth={1.75} />
          <span>3D-карта</span>
        </button>
      </div>

      <div className="relative space-y-2.5">
        <div
          aria-hidden="true"
          className="absolute left-[25px] top-6 bottom-6 w-0.5 bg-slate-200 dark:bg-slate-700"
        />

        {WORLD_ZONES.map((zone) => {
          const count = (groupedByZone[zone.id] || []).length;
          const isCurrent = zone.id === currentZoneId;
          const isPassed = currentOrder > 0 && zone.order < currentOrder;

          return (
            <button
              key={zone.id}
              type="button"
              onClick={() => onSelectZone?.(zone.id)}
              className={`relative z-10 w-full flex items-center gap-3.5 p-3 rounded-xl border text-left transition ${
                isCurrent
                  ? 'bg-amber-50 dark:bg-amber-500/10 border-amber-300 dark:border-amber-400/50'
                  : 'bg-slate-50/70 dark:bg-slate-900/40 border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
              }`}
            >
              <div
                className={`w-9 h-9 rounded-full shrink-0 flex items-center justify-center text-sm font-bold border-2 ${
                  isCurrent
                    ? 'bg-amber-500 border-amber-400 text-white'
                    : isPassed
                      ? 'bg-emerald-600 border-emerald-500 text-white'
                      : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300'
                }`}
              >
                {isPassed ? <Check size={17} strokeWidth={2.25} /> : zone.order}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-slate-900 dark:text-slate-50 truncate">
                    {zone.name}
                  </span>
                  {isCurrent && (
                    <span className="shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500 text-white">
                      Ти тут
                    </span>
                  )}
                </div>
                <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  {zone.minM}–{zone.maxM} м
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {count > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold font-mono">
                    {count}
                  </span>
                )}
                <ChevronRight size={16} strokeWidth={1.75} className="text-slate-400" />
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
