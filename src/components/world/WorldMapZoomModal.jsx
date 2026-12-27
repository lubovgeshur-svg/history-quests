import { useEffect, useState } from 'react';
import { TransformComponent, TransformWrapper } from 'react-zoom-pan-pinch';
import { RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-react';
import { WORLD_MAP_16X9_SRC, WORLD_ZONES } from '../../data/clioWorldZones';

export default function WorldMapZoomModal({
  open,
  onClose,
  titleLabel = '3D-карта',
  groupedByZone,
  focusZoneId = WORLD_ZONES[0].id,
  onSelectZone,
  isZoneModalOpen = false,
}) {
  const [imgSrc, setImgSrc] = useState(WORLD_MAP_16X9_SRC);
  const [imgExhausted, setImgExhausted] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    function onKeyDown(e) {
      if (e.key === 'Escape' && !isZoneModalOpen) {
        onClose?.();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, isZoneModalOpen, onClose]);

  if (!open) return null;

  function handleImgError() {
    if (imgSrc === WORLD_MAP_16X9_SRC) {
      setImgSrc('/clio-world/spaces/scroll-map.jpg');
    } else {
      setImgExhausted(true);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={titleLabel}
      className="fixed inset-0 z-[100] bg-slate-900 flex flex-col"
    >
      <TransformWrapper
        initialScale={1}
        minScale={1}
        maxScale={3}
        centerOnInit
        doubleClick={{ mode: 'toggle' }}
        wheel={{ step: 0.25 }}
      >
        {({ zoomIn, zoomOut, resetTransform }) => (
          <>
            {/* Чиста верхня панель керування */}
            <div className="px-4 h-14 flex items-center justify-between gap-2 bg-white dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 shrink-0 z-20">
              <span className="text-sm font-bold text-slate-900 dark:text-slate-50 truncate">
                {titleLabel}
              </span>

              <div className="flex items-center gap-1.5 shrink-0">
                <div className="inline-flex items-center rounded-xl bg-slate-100 dark:bg-slate-700 p-0.5 text-slate-700 dark:text-slate-200">
                  <button
                    type="button"
                    aria-label="Зменшити масштаб"
                    onClick={() => zoomOut()}
                    className="w-8 h-8 rounded-lg hover:bg-white dark:hover:bg-slate-600 flex items-center justify-center transition"
                  >
                    <ZoomOut size={16} strokeWidth={1.75} />
                  </button>
                  <button
                    type="button"
                    aria-label="Скинути масштаб"
                    onClick={() => resetTransform()}
                    className="w-8 h-8 rounded-lg hover:bg-white dark:hover:bg-slate-600 flex items-center justify-center transition"
                  >
                    <RotateCcw size={15} strokeWidth={1.75} />
                  </button>
                  <button
                    type="button"
                    aria-label="Збільшити масштаб"
                    onClick={() => zoomIn()}
                    className="w-8 h-8 rounded-lg hover:bg-white dark:hover:bg-slate-600 flex items-center justify-center transition"
                  >
                    <ZoomIn size={16} strokeWidth={1.75} />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Закрити карту"
                  className="inline-flex items-center gap-1.5 px-3 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-900 dark:text-slate-50 text-xs font-semibold transition"
                >
                  <X size={16} strokeWidth={1.75} />
                  <span className="hidden sm:inline">Закрити</span>
                </button>
              </div>
            </div>

            {/* Нативний pinch-to-zoom & pan */}
            <div className="flex-1 min-h-0 w-full relative overflow-hidden">
              <TransformComponent
                wrapperStyle={{ width: '100%', height: '100%' }}
                contentStyle={{
                  width: '100%',
                  height: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '12px',
                }}
              >
                <div
                  className="relative w-full aspect-video rounded-2xl overflow-hidden shadow-2xl bg-slate-950"
                  style={{ maxWidth: 'min(100vw - 24px, (100vh - 96px) * 16 / 9)' }}
                >
                  {!imgExhausted && (
                    <img
                      src={imgSrc}
                      alt="3D-карта сходження Clio.UA"
                      draggable={false}
                      onError={handleImgError}
                      className="w-full h-full object-contain block select-none"
                    />
                  )}

                  {/* ТІЛЬКИ компактні круглі піни 1–6 (без текстових плашок!) */}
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
                        className={`absolute -translate-x-1/2 -translate-y-1/2 z-20 w-8 h-8 rounded-full font-extrabold text-xs flex items-center justify-center shadow-lg transition active:scale-95 ${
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
              </TransformComponent>
            </div>
          </>
        )}
      </TransformWrapper>
    </div>
  );
}
