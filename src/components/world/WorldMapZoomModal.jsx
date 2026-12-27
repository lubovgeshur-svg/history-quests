import { useEffect, useState } from 'react';
import { TransformComponent, TransformWrapper } from 'react-zoom-pan-pinch';
import { Mountain, RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-react';
import { WORLD_MAP_16X9_SRC, WORLD_ZONES } from '../../data/clioWorldZones';
import CharacterPin from './CharacterPin';

function getPlaqueHorizontalShift(leftPercent) {
  if (leftPercent <= 20) return '-translate-x-[22%]';
  if (leftPercent >= 80) return '-translate-x-[78%]';
  return '-translate-x-1/2';
}

export default function WorldMapZoomModal({
  open,
  onClose,
  titleLabel = '3D-карта сходження',
  groupedByZone,
  mapScope = 'class',
  currentStudentId = null,
  focusZoneId = WORLD_ZONES[0].id,
  pickVisibleStudents,
  onSelectZone,
  onSelectStudent,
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
      className="fixed inset-0 z-[100] bg-[#060E0B] flex flex-col"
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
            {/* Верхня панель керування */}
            <div className="px-3 sm:px-5 h-14 flex items-center justify-between gap-2 bg-[#060E0B]/92 backdrop-blur-md border-b border-emerald-500/15 shrink-0 z-20">
              <div className="flex items-center gap-2 min-w-0">
                <Mountain size={18} strokeWidth={1.75} className="text-amber-400 shrink-0" />
                <span className="text-sm font-semibold text-slate-50 truncate">
                  {titleLabel}
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <div className="inline-flex items-center rounded-xl bg-[#0D1915] border border-emerald-500/20 p-0.5 text-slate-200">
                  <button
                    type="button"
                    aria-label="Зменшити масштаб"
                    onClick={() => zoomOut()}
                    className="w-8 h-8 rounded-lg hover:bg-emerald-500/15 flex items-center justify-center transition"
                  >
                    <ZoomOut size={16} strokeWidth={1.75} />
                  </button>
                  <button
                    type="button"
                    aria-label="Скинути масштаб"
                    onClick={() => resetTransform()}
                    className="w-8 h-8 rounded-lg hover:bg-emerald-500/15 flex items-center justify-center transition text-amber-400"
                  >
                    <RotateCcw size={15} strokeWidth={1.75} />
                  </button>
                  <button
                    type="button"
                    aria-label="Збільшити масштаб"
                    onClick={() => zoomIn()}
                    className="w-8 h-8 rounded-lg hover:bg-emerald-500/15 flex items-center justify-center transition"
                  >
                    <ZoomIn size={16} strokeWidth={1.75} />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Закрити карту"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0D1915] hover:bg-emerald-500/15 border border-emerald-500/20 text-slate-100 text-xs font-semibold transition"
                >
                  <X size={16} strokeWidth={1.75} />
                  <span className="hidden sm:inline">Закрити</span>
                </button>
              </div>
            </div>

            {/* Нативний pinch-to-zoom & pan контейнер */}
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
                  className="relative w-full aspect-video rounded-2xl overflow-hidden border border-emerald-500/25 shadow-2xl bg-[#060E0B]"
                  style={{ maxWidth: 'min(100vw - 24px, (100vh - 96px) * 16 / 9)' }}
                >
                  {!imgExhausted && (
                    <img
                      src={imgSrc}
                      alt="Інтерактивна 3D-карта сходження Clio.UA"
                      draggable={false}
                      onError={handleImgError}
                      className="w-full h-full object-contain block select-none"
                    />
                  )}

                  <div className="pointer-events-none absolute inset-0 shadow-[inset_0_0_50px_rgba(6,14,11,0.72)]" />

                  {WORLD_ZONES.map((zone) => {
                    const zoneStudents = groupedByZone[zone.id] || [];
                    const visibleStudents = pickVisibleStudents
                      ? pickVisibleStudents(zone, zoneStudents)
                      : zoneStudents.slice(0, zone.slots.length);
                    const hiddenCount = Math.max(0, zoneStudents.length - visibleStudents.length);
                    const shiftX = getPlaqueHorizontalShift(zone.left);
                    const isFocus = zone.id === focusZoneId;

                    return (
                      <div key={zone.id}>
                        <button
                          type="button"
                          onClick={() => onSelectZone?.(zone.id)}
                          style={{ left: `${zone.left}%`, top: `${zone.top}%` }}
                          className={`absolute ${shiftX} -translate-y-1/2 z-20 rounded-full bg-[#060E0B]/88 hover:bg-[#0D1915] backdrop-blur-md border text-slate-50 shadow-lg flex items-center gap-1.5 whitespace-nowrap transition text-[10px] sm:text-sm px-2 py-0.5 sm:px-3 sm:py-1 font-semibold ${
                            isFocus ? 'border-amber-400 ring-1 ring-amber-400/50' : 'border-emerald-500/35'
                          }`}
                        >
                          <span className="text-amber-400 font-bold">{zone.order}.</span>
                          <span>{zone.name}</span>
                          <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[9px] sm:text-xs font-extrabold leading-none">
                            {mapScope === 'school' ? zoneStudents.length : zoneStudents.length}
                          </span>
                        </button>

                        {visibleStudents.map((st, slotIdx) => {
                          const slot = zone.slots[slotIdx % zone.slots.length];
                          const isMe = Boolean(currentStudentId && st.id === currentStudentId);
                          return (
                            <div
                              key={st.id}
                              style={{
                                left: `${slot.x}%`,
                                top: `${slot.y}%`,
                                zIndex: isMe ? 30 : 10 + slotIdx,
                              }}
                              className="absolute -translate-x-1/2 -translate-y-full hidden sm:block"
                            >
                              <CharacterPin
                                avatarId={st.avatar_id}
                                displayName={st.display_name}
                                grade={st.grade}
                                elevationM={st.elevation_m}
                                isCurrentUser={isMe}
                                size="sm"
                                onClick={() => {
                                  if (onSelectStudent) onSelectStudent(st, zone.id);
                                  else onSelectZone?.(zone.id);
                                }}
                              />
                            </div>
                          );
                        })}

                        {hiddenCount > 0 && (
                          <button
                            type="button"
                            onClick={() => onSelectZone?.(zone.id)}
                            style={{
                              left: `${zone.slots[zone.slots.length - 1].x}%`,
                              top: `${zone.slots[zone.slots.length - 1].y - 3}%`,
                            }}
                            className="absolute -translate-x-1/2 -translate-y-1/2 z-30 hidden sm:block px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-extrabold shadow-md"
                          >
                            +{hiddenCount}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </TransformComponent>

              <div className="pointer-events-none absolute bottom-3 inset-x-4 text-center sm:hidden">
                <span className="inline-block px-3 py-1 rounded-full bg-[#0D1915]/90 border border-emerald-500/25 text-[11px] font-medium text-slate-300">
                  Розведи пальцями для масштабування
                </span>
              </div>
            </div>
          </>
        )}
      </TransformWrapper>
    </div>
  );
}
