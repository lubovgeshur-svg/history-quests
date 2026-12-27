import { Check, ChevronRight, Compass, Map, Mountain, Users } from 'lucide-react';
import { WORLD_ZONES } from '../../data/clioWorldZones';

export default function WorldVerticalPath({
  groupedByZone,
  currentZoneId = null,
  currentElevation = null,
  onSelectZone,
  onOpen3DMap,
}) {
  const currentOrder = currentZoneId
    ? WORLD_ZONES.find((z) => z.id === currentZoneId)?.order ?? 0
    : 0;

  return (
    <div className="space-y-4">
      {/* Головна дія мобільного екрана: відкрити інтерактивну 3D-карту з pinch-to-zoom */}
      <button
        type="button"
        onClick={onOpen3DMap}
        className="w-full py-3 px-4 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-sm font-bold flex items-center justify-center gap-2 transition shadow-lg"
      >
        <Map size={18} strokeWidth={1.75} />
        <span>Відкрити 3D-карту</span>
      </button>

      {/* Вертикальний Duolingo-шлях від Станції 1 до Станції 6 */}
      <div className="clio-dark-card p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2 pb-4 border-b border-emerald-500/15">
          <div className="flex items-center gap-2">
            <Mountain size={18} strokeWidth={1.75} className="text-emerald-400" />
            <h2 className="font-editorial text-base font-bold text-slate-50">
              Маршрут сходження
            </h2>
          </div>
          {currentElevation !== null && (
            <span className="text-xs font-mono font-semibold text-amber-400">
              {Number(currentElevation).toLocaleString('uk-UA')} м
            </span>
          )}
        </div>

        <div className="relative pt-4 space-y-3">
          {/* Вертикальна лінія маршруту */}
          <div
            aria-hidden="true"
            className="absolute left-[23px] top-8 bottom-8 w-0.5 bg-emerald-500/20"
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
                className={`relative z-10 w-full flex items-center gap-3.5 p-3 rounded-2xl border text-left transition active:scale-[0.99] ${
                  isCurrent
                    ? 'bg-amber-400/10 border-amber-400/45 shadow-md'
                    : isPassed
                      ? 'bg-[#060E0B]/70 border-emerald-500/30 hover:border-emerald-400/50'
                      : 'bg-[#060E0B]/40 border-emerald-500/12 hover:border-emerald-500/30'
                }`}
              >
                {/* Вузол прогресу */}
                <div
                  className={`w-10 h-10 rounded-full shrink-0 flex items-center justify-center border-2 transition ${
                    isCurrent
                      ? 'bg-amber-400 border-amber-300 text-slate-950 shadow-[0_0_18px_rgba(245,158,11,0.45)]'
                      : isPassed
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-400'
                        : 'bg-[#0D1915] border-emerald-500/25 text-slate-400'
                  }`}
                >
                  {isCurrent ? (
                    <Compass size={18} strokeWidth={2} />
                  ) : isPassed ? (
                    <Check size={18} strokeWidth={2.25} />
                  ) : (
                    <span className="text-sm font-bold font-mono">{zone.order}</span>
                  )}
                </div>

                {/* Назва та діапазон висоти */}
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`text-sm font-semibold leading-snug truncate ${
                        isCurrent ? 'text-amber-300' : 'text-slate-100'
                      }`}
                    >
                      {zone.order}. {zone.name}
                    </span>
                    {isCurrent && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-400/20 border border-amber-400/40 text-amber-300 text-[10px] font-bold">
                        Ти тут
                      </span>
                    )}
                  </div>
                  <div className="text-xs font-mono text-slate-400">
                    {zone.minM}–{zone.maxM} м
                  </div>
                </div>

                {/* Кількість учнів */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold font-mono border ${
                      count > 0
                        ? 'bg-emerald-400/12 border-emerald-400/30 text-emerald-300'
                        : 'bg-[#0D1915] border-emerald-500/15 text-slate-500'
                    }`}
                  >
                    <Users size={12} strokeWidth={1.75} />
                    {count}
                  </span>
                  <ChevronRight size={16} strokeWidth={1.75} className="text-slate-500" />
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
