import { useEffect, useRef, useState } from 'react';
import { WORLD_MAP_16X9_SRC, WORLD_ZONES } from '../../data/clioWorldZones';
import CharacterPin from './CharacterPin';

function getPlaqueHorizontalShift(leftPercent) {
  if (leftPercent <= 20) return '-translate-x-[28%]';
  if (leftPercent >= 80) return '-translate-x-[72%]';
  return '-translate-x-1/2';
}

export default function WorldMapCanvas16x9({
  groupedByZone,
  mapScope = 'class',
  currentStudentId = null,
  focusZoneId = WORLD_ZONES[0].id,
  projectorMode = false,
  pickVisibleStudents,
  onSelectZone,
  onSelectStudent,
}) {
  const scrollRef = useRef(null);
  const [imgSrc, setImgSrc] = useState(WORLD_MAP_16X9_SRC);
  const [imgExhausted, setImgExhausted] = useState(false);

  // На телефонах (<768px) плавно центруємо горизонтальну прокрутку на потрібній локації
  useEffect(() => {
    const el = scrollRef.current;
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
  }, [focusZoneId]);

  function handleImgError() {
    if (imgSrc === WORLD_MAP_16X9_SRC) {
      setImgSrc('/clio-world/spaces/scroll-map.jpg');
    } else {
      setImgExhausted(true);
    }
  }

  return (
    <div className="space-y-2 w-full">
      <div
        ref={scrollRef}
        className="overflow-x-auto touch-pan-x pb-2 -mx-2 px-2 md:overflow-visible md:mx-0 md:px-0 md:pb-0"
      >
        <div
          className="relative min-w-[700px] md:min-w-0 w-full aspect-video rounded-2xl overflow-hidden border border-emerald-400/20 shadow-2xl bg-[#070f0c]"
          style={{
            backgroundImage:
              'radial-gradient(circle at 75% 20%, rgba(245, 158, 11, 0.16), transparent 45%), linear-gradient(160deg, #0b1e18 0%, #102b22 45%, #070f0c 100%)',
          }}
        >
          {/* Насичена 3D-карта 16:9 */}
          {!imgExhausted && (
            <img
              src={imgSrc}
              alt="Карта сходження Clio.UA"
              draggable={false}
              onError={handleImgError}
              className="w-full h-full object-cover select-none"
            />
          )}

          {/* М'яке темне віньєтування по краях */}
          <div className="pointer-events-none absolute inset-0 shadow-[inset_0_0_50px_rgba(7,15,12,0.75)]" />

          {/* 6 локацій та маркери учнів */}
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
                {/* Плашка локації */}
                <button
                  type="button"
                  onClick={() => onSelectZone?.(zone.id)}
                  style={{ left: `${zone.left}%`, top: `${zone.top}%` }}
                  className={`absolute ${shiftX} -translate-y-1/2 z-20 rounded-full bg-[#0a1612]/85 hover:bg-[#0a1612]/95 backdrop-blur-md border text-white shadow-lg flex items-center gap-1.5 whitespace-nowrap transition ${
                    isFocus ? 'border-amber-300 ring-1 ring-amber-300/40' : 'border-amber-400/35'
                  } ${
                    projectorMode
                      ? 'text-xs px-2.5 py-1 md:text-sm lg:text-base md:px-3.5 md:py-1.5 font-semibold'
                      : 'text-xs px-2.5 py-1 md:px-3 md:py-1.5 font-semibold'
                  }`}
                >
                  <span className="text-amber-300 font-bold">{zone.order}.</span>
                  <span>{zone.name}</span>
                  <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-stone-950 text-[10px] md:text-xs font-extrabold leading-none">
                    {mapScope === 'school' ? (
                      <>
                        <span className="hidden md:inline">Учнів: </span>
                        {zoneStudents.length}
                      </>
                    ) : (
                      zoneStudents.length
                    )}
                  </span>
                </button>

                {/* Маркери учнів зі зміщенням поруч зі станцією */}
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
                      className="absolute -translate-x-1/2 -translate-y-full"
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
                    className="absolute -translate-x-1/2 -translate-y-1/2 z-30 px-2 py-0.5 rounded-full bg-amber-400 hover:bg-amber-300 text-stone-950 text-[10px] font-extrabold border border-amber-600 shadow-md"
                  >
                    +{hiddenCount}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Підказка горизонтального гортання лише на мобільних */}
      <div className="md:hidden text-center text-xs font-medium text-emerald-900/75 select-none">
        ← Гортай карту вбік →
      </div>
    </div>
  );
}
