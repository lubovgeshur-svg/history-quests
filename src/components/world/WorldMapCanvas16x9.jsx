import { useEffect, useState } from 'react';
import { WORLD_MAP_16X9_SRC, WORLD_ZONES } from '../../data/clioWorldZones';
import CharacterPin from './CharacterPin';

const ZOOM_STEPS = [1, 1.5, 2];

function getPlaqueHorizontalShift(leftPercent, isOverlay = false) {
  if (leftPercent <= 20) return isOverlay ? '-translate-x-[22%]' : '-translate-x-[25%]';
  if (leftPercent >= 80) return isOverlay ? '-translate-x-[78%]' : '-translate-x-[75%]';
  return '-translate-x-1/2';
}

function readViewport() {
  try {
    return { w: window.innerWidth, h: window.innerHeight };
  } catch {
    return { w: 1280, h: 720 };
  }
}

export default function WorldMapCanvas16x9({
  groupedByZone,
  mapScope = 'class',
  currentStudentId = null,
  focusZoneId = WORLD_ZONES[0].id,
  projectorMode = false,
  titleLabel,
  isZoneModalOpen = false,
  pickVisibleStudents,
  onSelectZone,
  onSelectStudent,
}) {
  const [imgSrc, setImgSrc] = useState(WORLD_MAP_16X9_SRC);
  const [imgExhausted, setImgExhausted] = useState(false);
  const [isOverlayOpen, setIsOverlayOpen] = useState(false);
  const [isRotated, setIsRotated] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [viewport, setViewport] = useState(() => readViewport());

  const resolvedTitle = titleLabel || (mapScope === 'school' ? 'Вся школа' : 'Карта класу');
  const isMobile = viewport.w < 768;

  useEffect(() => {
    function handleResize() {
      setViewport(readViewport());
    }
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
    };
  }, []);

  // Блокування фонового скролу під час повноекранного режиму
  useEffect(() => {
    if (!isOverlayOpen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOverlayOpen]);

  // Закриття по Esc (тільки якщо не відкрита модалка галявини поверх)
  useEffect(() => {
    if (!isOverlayOpen) return undefined;
    function onKeyDown(e) {
      if (e.key === 'Escape' && !isZoneModalOpen) {
        setIsOverlayOpen(false);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOverlayOpen, isZoneModalOpen]);

  function openOverlay() {
    setZoom(1);
    setIsRotated(false);
    setViewport(readViewport());
    setIsOverlayOpen(true);
  }

  function closeOverlay() {
    setIsOverlayOpen(false);
    setIsRotated(false);
    setZoom(1);
  }

  function zoomOut() {
    setZoom((prev) => {
      const idx = ZOOM_STEPS.indexOf(prev);
      return idx > 0 ? ZOOM_STEPS[idx - 1] : ZOOM_STEPS[0];
    });
  }

  function zoomIn() {
    setZoom((prev) => {
      const idx = ZOOM_STEPS.indexOf(prev);
      return idx >= 0 && idx < ZOOM_STEPS.length - 1 ? ZOOM_STEPS[idx + 1] : ZOOM_STEPS[ZOOM_STEPS.length - 1];
    });
  }

  function handleImgError() {
    if (imgSrc === WORLD_MAP_16X9_SRC) {
      setImgSrc('/clio-world/spaces/scroll-map.jpg');
    } else {
      setImgExhausted(true);
    }
  }

  function getVisibleForZone(zone, zoneStudents) {
    return pickVisibleStudents
      ? pickVisibleStudents(zone, zoneStudents)
      : zoneStudents.slice(0, zone.slots.length);
  }

  // Маленькі круглі піни 1..6 (діаметр 24px, золотий акцент + маленький бейдж кількості учнів)
  function renderCompactPins(extraClass = '') {
    return (
      <div className={extraClass}>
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
              className={`absolute -translate-x-1/2 -translate-y-1/2 z-20 w-6 h-6 rounded-full bg-amber-400 hover:bg-amber-300 text-stone-950 text-[11px] font-extrabold border-2 border-[#060f0c] shadow-lg flex items-center justify-center transition active:scale-95 ${
                isFocus ? 'ring-2 ring-amber-200 ring-offset-1 ring-offset-[#060f0c]' : ''
              }`}
            >
              <span>{zone.order}</span>
              {count > 0 && (
                <span className="absolute -top-1.5 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-[#0a1612] border border-amber-300/80 text-[9px] font-extrabold text-amber-200 flex items-center justify-center leading-none font-mono shadow">
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>
    );
  }

  // Повні плашки локацій + маркери учнів (на ПК або в повноекранному режимі)
  function renderFullMarkersAndPlaques(isOverlay) {
    return WORLD_ZONES.map((zone) => {
      const zoneStudents = groupedByZone[zone.id] || [];
      const visibleStudents = getVisibleForZone(zone, zoneStudents);
      const hiddenCount = Math.max(0, zoneStudents.length - visibleStudents.length);
      const shiftX = getPlaqueHorizontalShift(zone.left, isOverlay);
      const isFocus = zone.id === focusZoneId;

      return (
        <div key={zone.id}>
          <button
            type="button"
            onClick={() => onSelectZone?.(zone.id)}
            style={{ left: `${zone.left}%`, top: `${zone.top}%` }}
            className={`absolute ${shiftX} -translate-y-1/2 z-20 rounded-full bg-[#0a1612]/85 hover:bg-[#0a1612]/95 backdrop-blur-md border text-white shadow-lg flex items-center gap-1.5 whitespace-nowrap transition ${
              isFocus ? 'border-amber-300 ring-1 ring-amber-300/40' : 'border-amber-400/35'
            } ${
              isOverlay
                ? 'text-xs sm:text-sm lg:text-base px-2.5 py-1 sm:px-3.5 sm:py-1.5 font-semibold'
                : projectorMode
                  ? 'hidden md:flex text-sm lg:text-base px-3.5 py-1.5 font-semibold'
                  : 'hidden md:flex text-xs px-3 py-1.5 font-semibold'
            }`}
          >
            <span className="text-amber-300 font-bold">{zone.order}.</span>
            <span>{zone.name}</span>
            <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-stone-950 text-[10px] md:text-xs font-extrabold leading-none">
              {mapScope === 'school' ? (
                <>
                  <span className="hidden sm:inline">Учнів: </span>
                  {zoneStudents.length}
                </>
              ) : (
                zoneStudents.length
              )}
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
                className={`absolute -translate-x-1/2 -translate-y-full ${
                  isOverlay ? 'block' : 'hidden md:block'
                }`}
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
              className={`absolute -translate-x-1/2 -translate-y-1/2 z-30 px-2 py-0.5 rounded-full bg-amber-400 hover:bg-amber-300 text-stone-950 text-[10px] font-extrabold border border-amber-600 shadow-md ${
                isOverlay ? 'block' : 'hidden md:block'
              }`}
            >
              +{hiddenCount}
            </button>
          )}
        </div>
      );
    });
  }

  // Розрахунки розмірів карти в повноекранному режимі (звичайному та повернутому на 90°)
  const topBarH = 56;
  const rotateActive = isMobile && isRotated;
  const stageAvailW = rotateActive
    ? Math.max(280, viewport.h - topBarH - 16)
    : Math.max(260, viewport.w - (isMobile ? 16 : 32));
  const stageAvailH = rotateActive
    ? Math.max(220, viewport.w - 16)
    : Math.max(180, viewport.h - topBarH - 16);

  const fitW = Math.min(stageAvailW, stageAvailH * (16 / 9));
  const fitH = fitW * (9 / 16);
  const mapW = Math.round(fitW * zoom);
  const mapH = Math.round(fitH * zoom);

  const showFullOverlayDetails = !isMobile || isRotated || zoom > 1 || viewport.w > viewport.h;

  const rotContainerStyle = rotateActive
    ? {
        position: 'absolute',
        top: '50%',
        left: '50%',
        width: Math.max(280, viewport.h - topBarH),
        height: Math.max(240, viewport.w),
        transform: 'translate(-50%, -50%) rotate(90deg)',
      }
    : undefined;

  return (
    <>
      {/* Звичайний вигляд: рівно 16:9 на всю ширину екрана без жодного обрізання та скролу */}
      <div
        className="relative w-full aspect-video rounded-2xl overflow-hidden bg-[#060f0c] border border-emerald-400/20 shadow-2xl"
        style={{
          backgroundImage:
            'radial-gradient(circle at 75% 20%, rgba(245, 158, 11, 0.16), transparent 45%), linear-gradient(160deg, #0b1e18 0%, #102b22 45%, #060f0c 100%)',
        }}
      >
        {!imgExhausted && (
          <img
            src={imgSrc}
            alt="Карта сходження Clio.UA"
            draggable={false}
            onError={handleImgError}
            className="w-full h-full object-contain block select-none"
          />
        )}

        <div className="pointer-events-none absolute inset-0 shadow-[inset_0_0_50px_rgba(7,15,12,0.75)]" />

        {/* Кнопка «⛶ На весь екран» */}
        <button
          type="button"
          onClick={openOverlay}
          className="absolute top-2.5 right-2.5 z-30 bg-[#0a1612]/85 hover:bg-[#0a1612] backdrop-blur-md border border-amber-400/40 text-amber-300 text-xs font-semibold px-3 py-1.5 rounded-full shadow-lg flex items-center gap-1.5 transition"
        >
          <span aria-hidden="true">⛶</span>
          <span>На весь екран</span>
        </button>

        {/* На вузькому екрані (< 768px) лише маленькі круглі піни 1..6 */}
        {renderCompactPins('md:hidden')}

        {/* На комп'ютері (md+) повні плашки локацій та фігурки */}
        {renderFullMarkersAndPlaques(false)}
      </div>

      {/* Повноекранний оверлей з поворотом 90° і масштабом 100% / 150% / 200% */}
      {isOverlayOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={resolvedTitle}
          className="fixed inset-0 z-[100] bg-[#060f0c] flex flex-col"
        >
          {/* Верхня панель: Назва + ↻ Повернути (моб.) + Масштаб (− / 100% / +) + ✕ Закрити */}
          <div className="px-2.5 sm:px-5 h-14 flex items-center justify-between gap-2 bg-[#060f0c]/95 backdrop-blur-md border-b border-emerald-400/15 shrink-0 z-20">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-amber-300 text-sm shrink-0">🏔</span>
              <span className="text-xs sm:text-sm font-bold text-white truncate">
                {resolvedTitle}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {/* 1) Повернути на 90° (тільки для мобільних < 768px) */}
              <button
                type="button"
                onClick={() => setIsRotated((r) => !r)}
                className={`md:hidden px-2.5 py-1.5 rounded-full border text-xs font-bold whitespace-nowrap transition ${
                  isRotated
                    ? 'bg-amber-400 border-amber-300 text-stone-950'
                    : 'bg-white/10 hover:bg-white/20 border-amber-400/40 text-amber-200'
                }`}
              >
                ↻ Повернути
              </button>

              {/* 2) Масштаб: − / 100% / + */}
              <div className="inline-flex items-center rounded-full bg-white/10 border border-white/20 p-0.5 text-white">
                <button
                  type="button"
                  aria-label="Зменшити масштаб"
                  disabled={zoom <= ZOOM_STEPS[0]}
                  onClick={zoomOut}
                  className="w-6 h-6 sm:w-7 sm:h-7 rounded-full hover:bg-white/15 disabled:opacity-35 text-xs font-extrabold flex items-center justify-center"
                >
                  −
                </button>
                <button
                  type="button"
                  title="Скинути до 100%"
                  onClick={() => setZoom(1)}
                  className="px-1.5 text-[11px] font-mono font-bold text-amber-200 min-w-[40px] text-center"
                >
                  {Math.round(zoom * 100)}%
                </button>
                <button
                  type="button"
                  aria-label="Збільшити масштаб"
                  disabled={zoom >= ZOOM_STEPS[ZOOM_STEPS.length - 1]}
                  onClick={zoomIn}
                  className="w-6 h-6 sm:w-7 sm:h-7 rounded-full hover:bg-white/15 disabled:opacity-35 text-xs font-extrabold flex items-center justify-center"
                >
                  +
                </button>
              </div>

              {/* 3) Закрити */}
              <button
                type="button"
                onClick={closeOverlay}
                className="px-2.5 sm:px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-bold whitespace-nowrap transition"
              >
                ✕ <span className="hidden sm:inline">Закрити</span>
              </button>
            </div>
          </div>

          {/* Область карти всередині повноекранного оверлею */}
          <div className="relative flex-1 min-h-0 w-full overflow-hidden">
            <div
              style={rotContainerStyle}
              className={`${rotateActive ? '' : 'w-full h-full'} flex p-2 sm:p-4 ${
                zoom > 1 ? 'overflow-auto touch-pan-x touch-pan-y' : 'overflow-hidden'
              }`}
            >
              <div
                style={{ width: mapW, height: mapH }}
                className="relative m-auto shrink-0 rounded-2xl overflow-hidden border border-emerald-400/25 shadow-2xl bg-[#060f0c]"
              >
                {!imgExhausted && (
                  <img
                    src={imgSrc}
                    alt="Карта сходження Clio.UA"
                    draggable={false}
                    onError={handleImgError}
                    className="w-full h-full object-contain block select-none"
                  />
                )}
                <div className="pointer-events-none absolute inset-0 shadow-[inset_0_0_50px_rgba(7,15,12,0.75)]" />

                {showFullOverlayDetails ? renderFullMarkersAndPlaques(true) : renderCompactPins()}
              </div>
            </div>

            {!showFullOverlayDetails && (
              <div className="pointer-events-none absolute bottom-4 inset-x-4 text-center">
                <span className="inline-block px-3.5 py-1.5 rounded-full bg-[#0a1612]/90 border border-amber-400/35 text-xs font-medium text-amber-200 shadow-lg">
                  Натисни «↻ Повернути» або «+», щоб побачити назви та фігурки
                </span>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
