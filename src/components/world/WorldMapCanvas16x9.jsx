import { useState } from 'react';
import { Maximize2 } from 'lucide-react';
import { WORLD_MAP_16X9_SRC, WORLD_ZONES } from '../../data/clioWorldZones';
import CharacterPin from './CharacterPin';

function getPlaqueHorizontalShift(leftPercent) {
  if (leftPercent <= 20) return '-translate-x-[25%]';
  if (leftPercent >= 80) return '-translate-x-[75%]';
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
    <div
      className="relative w-full aspect-video rounded-2xl overflow-hidden bg-[#060E0B] border border-emerald-500/20 shadow-2xl"
      style={{
        backgroundImage:
          'radial-gradient(circle at 75% 20%, rgba(245, 158, 11, 0.14), transparent 45%), linear-gradient(160deg, #0b1e18 0%, #102b22 45%, #060E0B 100%)',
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

      {/* М'яке темне віньєтування */}
      <div className="pointer-events-none absolute inset-0 shadow-[inset_0_0_50px_rgba(6,14,11,0.75)]" />

      {/* Кнопка відкриття повноекранної 3D-карти (react-zoom-pan-pinch) */}
      {onOpenZoomModal && (
        <button
          type="button"
          onClick={onOpenZoomModal}
          className="absolute top-3 right-3 z-30 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#060E0B]/85 hover:bg-[#0D1915] backdrop-blur-md border border-amber-400/40 text-amber-300 text-xs font-semibold shadow-lg transition"
        >
          <Maximize2 size={14} strokeWidth={1.75} />
          <span>На весь екран</span>
        </button>
      )}

      {/* 6 станцій + маркери учнів (для ПК та проєктора 16:9) */}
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
              className={`absolute ${shiftX} -translate-y-1/2 z-20 rounded-full bg-[#060E0B]/88 hover:bg-[#0D1915] backdrop-blur-md border text-slate-50 shadow-lg flex items-center gap-1.5 whitespace-nowrap transition ${
                isFocus ? 'border-amber-400 ring-1 ring-amber-400/45' : 'border-emerald-500/35'
              } ${
                projectorMode
                  ? 'text-sm lg:text-base px-3.5 py-1.5 font-semibold'
                  : 'text-xs px-3 py-1.5 font-semibold'
              }`}
            >
              <span className="text-amber-400 font-bold">{zone.order}.</span>
              <span>{zone.name}</span>
              <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[11px] font-extrabold leading-none">
                {mapScope === 'school' ? `Учнів: ${zoneStudents.length}` : zoneStudents.length}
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

            {hiddenCount > 0 && (
              <button
                type="button"
                onClick={() => onSelectZone?.(zone.id)}
                style={{
                  left: `${zone.slots[zone.slots.length - 1].x}%`,
                  top: `${zone.slots[zone.slots.length - 1].y - 3}%`,
                }}
                className="absolute -translate-x-1/2 -translate-y-1/2 z-30 px-2 py-0.5 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 text-[10px] font-extrabold shadow-md"
              >
                +{hiddenCount}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
