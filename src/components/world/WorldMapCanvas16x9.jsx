import { useState } from 'react';
import { Maximize2 } from 'lucide-react';
import { WORLD_MAP_16X9_SRC, WORLD_ZONES } from '../../data/clioWorldZones';

export default function WorldMapCanvas16x9({
  groupedByZone,
  focusZoneId = WORLD_ZONES[0].id,
  onSelectZone,
  onOpenZoomModal,
}) {
  const [imgSrc, setImgSrc] = useState(WORLD_MAP_16X9_SRC);
  const [imgExhausted, setImgExhausted] = useState(false);

  function handleImgError() {
    if (imgSrc === WORLD_MAP_16X9_SRC) {
      setImgSrc('/clio-world/spaces/scroll-map.jpg');
    } else {
      setImgExhausted(true);
    }
  }

  return (
    <div className="relative w-full aspect-video rounded-2xl overflow-hidden bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-sm">
      {!imgExhausted && (
        <img
          src={imgSrc}
          alt="3D-карта сходження Clio.UA"
          draggable={false}
          onError={handleImgError}
          className="w-full h-full object-contain block select-none"
        />
      )}

      {onOpenZoomModal && (
        <button
          type="button"
          onClick={onOpenZoomModal}
          className="absolute top-3 right-3 z-30 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/90 hover:bg-white text-slate-900 text-xs font-semibold shadow-md transition"
        >
          <Maximize2 size={14} strokeWidth={1.75} />
          <span>На весь екран</span>
        </button>
      )}

      {/* ТІЛЬКИ компактні круглі піни 1–6 (жодних текстових плашок поверх 3D-карти) */}
      {WORLD_ZONES.map((zone) => {
        const count = (groupedByZone[zone.id] || []).length;
        const isFocus = zone.id === focusZoneId;
        return (
          <button
            key={zone.id}
            type="button"
            aria-label={`${zone.order}. ${zone.name} (${count})`}
            onClick={() => onSelectZone?.(zone.id)}
            style={{ left: `${zone.left}%`, top: `${zone.top}%` }}
            className={`absolute -translate-x-1/2 -translate-y-1/2 z-20 w-8 h-8 rounded-full font-extrabold text-xs flex items-center justify-center shadow-lg transition hover:scale-110 ${
              isFocus
                ? 'bg-amber-500 text-white border-2 border-white ring-2 ring-amber-400/70'
                : 'bg-slate-900/90 text-white border-2 border-amber-400 hover:bg-slate-800'
            }`}
          >
            <span>{zone.order}</span>
            {count > 0 && (
              <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-emerald-600 text-white text-[10px] font-bold flex items-center justify-center leading-none border border-white/80 font-mono">
                {count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
