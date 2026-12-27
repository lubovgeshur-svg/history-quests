import { useEffect, useRef, useState } from 'react';
import { WORLD_MAP_16X9_SRC, WORLD_ZONES } from '../../data/clioWorldZones';
import CharacterPin from './CharacterPin';

function getPlaqueHorizontalShift(leftPercent, isOverlay = false) {
  if (leftPercent <= 20) return isOverlay ? '-translate-x-[22%]' : '-translate-x-[25%]';
  if (leftPercent >= 80) return isOverlay ? '-translate-x-[78%]' : '-translate-x-[75%]';
  return '-translate-x-1/2';
}

function detectMobilePortrait() {
  try {
    return window.innerWidth < 768 && window.innerHeight > window.innerWidth;
  } catch {
    return false;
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
  const overlayScrollRef = useRef(null);
  const [imgSrc, setImgSrc] = useState(WORLD_MAP_16X9_SRC);
  const [imgExhausted, setImgExhausted] = useState(false);
  const [isOverlayOpen, setIsOverlayOpen] = useState(false);
  const [isMobilePortrait, setIsMobilePortrait] = useState(() => detectMobilePortrait());

  const resolvedTitle = titleLabel || (mapScope === 'school' ? 'Вся школа' : 'Карта класу');

  // Слідкуємо за орієнтацією та розміром екрана
  useEffect(() => {
    function updateOrientation() {
      setIsMobilePortrait(detectMobilePortrait());
    }
    window.addEventListener('resize', updateOrientation);
    window.addEventListener('orientationchange', updateOrientation);
    return () => {
      window.removeEventListener('resize', updateOrientation);
      window.removeEventListener('orientationchange', updateOrientation);
    };
  }, []);

  // Блокування фонового скролу під час повноекранного оверлею (надійно працює на iOS Safari)
  useEffect(() => {
    if (!isOverlayOpen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOverlayOpen]);

  // Закриття повноекранного режиму клавішею Esc (якщо не відкрита модалка галявини)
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

  // Автоцентрування карти на поточній локації учня у портретному повноекранному режимі
  useEffect(() => {
    if (!isOverlayOpen || !isMobilePortrait) return undefined;
    const el = overlayScrollRef.current;
    if (!el) return undefined;

    const rafId = window.requestAnimationFrame(() => {
      if (el.scrollWidth <= el.clientWidth + 4) return;
      const targetZone = WORLD_ZONES.find((z) => z.id === focusZoneId) || WORLD_ZONES[0];
      const targetX = (targetZone.left / 100) * el.scrollWidth;
      const nextScrollLeft = Math.max(
        0,
        Math.min(el.scrollWidth - el.clientWidth, targetX - el.clientWidth / 2)
      );
      el.scrollLeft = nextScrollLeft;
    });

    return () => window.cancelAnimationFrame(rafId);
  }, [isOverlayOpen, isMobilePortrait, focusZoneId]);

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

  function renderFullMarkersAndPlaques(isOverlay) {
    return WORLD_ZONES.map((zone) => {
      const zoneStudents = groupedByZone[zone.id] || [];
      const visibleStudents = getVisibleForZone(zone, zoneStudents);
      const hiddenCount = Math.max(0, zoneStudents.length - visibleStudents.length);
      const shiftX = getPlaqueHorizontalShift(zone.left, isOverlay);
      const isFocus = zone.id === focusZoneId;

      return (
        <div key={zone.id}>
          {/* Повна плашка локації */}
          <button
            type="button"
            onClick={() => onSelectZone?.(zone.id)}
            style={{ left: `${zone.left}%`, top: `${zone.top}%` }}
            className={`absolute ${shiftX} -translate-y-1/2 z-20 rounded-full bg-[#0a1612]/85 hover:bg-[#0a1612]/95 backdrop-blur-md border text-white shadow-lg flex items-center gap-1.5 whitespace-nowrap transition ${
              isFocus ? 'border-amber-300 ring-1 ring-amber-300/40' : 'border-amber-400/35'
            } ${
              isOverlay
                ? 'text-xs sm:text-sm lg:text-base px-3 py-1 sm:px-3.5 sm:py-1.5 font-semibold'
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

          {/* Маркери учнів */}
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

          {/* Лічильник «+N» */}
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

  return (
    <>
      {/* Вбудований вигляд карти: повністю поміщається в ширину екрана телефону (390px) без обрізання */}
      <div
        className="relative w-full aspect-video rounded-2xl overflow-hidden border border-emerald-400/20 shadow-2xl bg-[#070f0c]"
        style={{
          backgroundImage:
            'radial-gradient(circle at 75% 20%, rgba(245, 158, 11, 0.16), transparent 45%), linear-gradient(160deg, #0b1e18 0%, #102b22 45%, #070f0c 100%)',
        }}
      >
        {!imgExhausted && (
          <img
            src={imgSrc}
            alt="Карта сходження Clio.UA"
            draggable={false}
            onError={handleImgError}
            className="w-full h-full object-cover select-none"
          />
        )}

        {/* М'яке темне віньєтування */}
        <div className="pointer-events-none absolute inset-0 shadow-[inset_0_0_50px_rgba(7,15,12,0.75)]" />

        {/* Кнопка «⛶ На весь екран» */}
        <button
          type="button"
          onClick={() => setIsOverlayOpen(true)}
          className="absolute top-2.5 right-2.5 z-30 bg-[#0a1612]/85 hover:bg-[#0a1612] backdrop-blur-md border border-amber-400/40 text-amber-300 text-xs font-semibold px-3 py-1.5 rounded-full shadow-lg flex items-center gap-1.5 transition"
        >
          <span aria-hidden="true">⛶</span>
          <span>На весь екран</span>
        </button>

        {/* Компактні круглі/капсульні піни на вузькому екрані (< 768px) */}
        <div className="md:hidden">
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
                className={`absolute -translate-x-1/2 -translate-y-1/2 z-20 inline-flex items-center gap-1 rounded-full bg-[#0a1612]/90 backdrop-blur-md border shadow-lg transition active:scale-95 ${
                  count > 0 ? 'pl-0.5 pr-1.5 py-0.5' : 'p-0.5'
                } ${
                  isFocus
                    ? 'border-amber-300 ring-2 ring-amber-300/70'
                    : 'border-amber-400/50'
                }`}
              >
                <span className="w-5 h-5 rounded-full bg-amber-400 text-stone-950 text-[11px] font-extrabold flex items-center justify-center leading-none">
                  {zone.order}
                </span>
                {count > 0 && (
                  <span className="text-[10px] font-extrabold text-amber-100 leading-none font-mono pr-0.5">
                    • {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Повні плашки та фігурки на комп'ютері / планшеті (md+) */}
        {renderFullMarkersAndPlaques(false)}
      </div>

      {/* Надійний повноекранний React-оверлей (працює на iOS Safari, Android і ПК) */}
      {isOverlayOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={resolvedTitle}
          className="fixed inset-0 z-[100] bg-[#060f0c] flex flex-col"
        >
          {/* Тонка верхня панель керування */}
          <div className="px-3 sm:px-5 py-2.5 flex items-center justify-between gap-2 bg-[#060f0c]/85 backdrop-blur-md border-b border-emerald-400/15 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-amber-300 text-sm">🏔</span>
              <span className="text-xs sm:text-sm font-bold text-white truncate">
                {resolvedTitle}
              </span>
            </div>

            {isMobilePortrait && (
              <div className="text-[10px] sm:text-xs font-medium text-amber-200/85 text-center leading-tight px-1">
                Поверни телефон горизонтально для кращого огляду
              </div>
            )}

            <button
              type="button"
              onClick={() => setIsOverlayOpen(false)}
              className="px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-bold whitespace-nowrap transition shrink-0"
            >
              ✕ Закрити
            </button>
          </div>

          {/* Область карти всередині оверлею */}
          <div className="flex-1 min-h-0 flex items-center justify-center p-2 sm:p-4 overflow-hidden">
            {isMobilePortrait ? (
              <div
                ref={overlayScrollRef}
                className="w-full overflow-x-auto touch-pan-x px-6 py-4"
              >
                <div
                  className="relative w-[860px] shrink-0 aspect-video rounded-2xl overflow-hidden border border-emerald-400/25 shadow-2xl bg-[#070f0c]"
                  style={{
                    backgroundImage:
                      'radial-gradient(circle at 75% 20%, rgba(245, 158, 11, 0.16), transparent 45%), linear-gradient(160deg, #0b1e18 0%, #102b22 45%, #070f0c 100%)',
                  }}
                >
                  {!imgExhausted && (
                    <img
                      src={imgSrc}
                      alt="Карта сходження Clio.UA"
                      draggable={false}
                      onError={handleImgError}
                      className="w-full h-full object-cover select-none"
                    />
                  )}
                  <div className="pointer-events-none absolute inset-0 shadow-[inset_0_0_50px_rgba(7,15,12,0.75)]" />
                  {renderFullMarkersAndPlaques(true)}
                </div>
              </div>
            ) : (
              <div
                className="relative aspect-video rounded-2xl overflow-hidden border border-emerald-400/25 shadow-2xl bg-[#070f0c]"
                style={{
                  width: 'min(100%, calc((100vh - 76px) * 16 / 9))',
                  maxHeight: '100%',
                  backgroundImage:
                    'radial-gradient(circle at 75% 20%, rgba(245, 158, 11, 0.16), transparent 45%), linear-gradient(160deg, #0b1e18 0%, #102b22 45%, #070f0c 100%)',
                }}
              >
                {!imgExhausted && (
                  <img
                    src={imgSrc}
                    alt="Карта сходження Clio.UA"
                    draggable={false}
                    onError={handleImgError}
                    className="w-full h-full object-cover select-none"
                  />
                )}
                <div className="pointer-events-none absolute inset-0 shadow-[inset_0_0_50px_rgba(7,15,12,0.75)]" />
                {renderFullMarkersAndPlaques(true)}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
