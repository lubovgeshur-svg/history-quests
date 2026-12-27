import { useMemo, useState } from 'react';
import { getGradeColor, getZoneForElevation, WORLD_ZONES } from '../../data/clioWorldZones';
import CharacterPin from './CharacterPin';

const GRADE_FILTERS = ['ALL', 5, 6, 7, 8, 9, 10, 11];

function pickSchoolRepresentatives(zoneStudents, currentStudentId) {
  const maxVisible = 6;
  const me = zoneStudents.find((s) => s.id === currentStudentId);
  const picked = [];
  const usedIds = new Set();
  const usedGrades = new Set();

  if (me) {
    picked.push(me);
    usedIds.add(me.id);
    if (me.grade) usedGrades.add(Number(me.grade));
  }

  // Спочатку по одному представнику кожного різного класу
  for (const st of zoneStudents) {
    if (picked.length >= maxVisible) break;
    if (usedIds.has(st.id)) continue;
    const g = Number(st.grade);
    if (!usedGrades.has(g)) {
      picked.push(st);
      usedIds.add(st.id);
      usedGrades.add(g);
    }
  }

  // Якщо різних класів менше 6 — добираємо ще учнів до 6
  for (const st of zoneStudents) {
    if (picked.length >= maxVisible) break;
    if (usedIds.has(st.id)) continue;
    picked.push(st);
    usedIds.add(st.id);
  }

  return picked;
}

export default function WorldScrollMap({
  currentStudent,
  classStudents,
  allStudents,
  classNameLabel,
  onOpenTent,
}) {
  const [mapScope, setMapScope] = useState('class'); // 'class' | 'school'
  const [modalZoneId, setModalZoneId] = useState(null);
  const [modalGradeFilter, setModalGradeFilter] = useState('ALL');

  const myElevation = Number(currentStudent?.elevation_m ?? 0);
  const myZone = getZoneForElevation(myElevation);

  // Спільна висота класу
  const classTotalElevation = useMemo(
    () => classStudents.reduce((sum, s) => sum + Number(s.elevation_m ?? 0), 0),
    [classStudents]
  );

  // Антитоксичність: лише 2 найближчі сусіди вище по схилу
  const nearestAbove = useMemo(() => {
    return classStudents
      .filter((s) => s.id !== currentStudent?.id && Number(s.elevation_m ?? 0) > myElevation)
      .sort((a, b) => Number(a.elevation_m ?? 0) - Number(b.elevation_m ?? 0))
      .slice(0, 2);
  }, [classStudents, currentStudent?.id, myElevation]);

  const sourceStudents = mapScope === 'class' ? classStudents : allStudents;

  const groupedByZone = useMemo(() => {
    const map = {};
    WORLD_ZONES.forEach((z) => {
      map[z.id] = [];
    });
    sourceStudents.forEach((st) => {
      const z = getZoneForElevation(st.elevation_m);
      map[z.id].push(st);
    });
    return map;
  }, [sourceStudents]);

  const modalZone = WORLD_ZONES.find((z) => z.id === modalZoneId) || null;
  const modalStudentsAll = modalZone ? groupedByZone[modalZone.id] || [] : [];
  const modalStudentsFiltered = modalStudentsAll.filter(
    (s) => modalGradeFilter === 'ALL' || Number(s.grade) === modalGradeFilter
  );

  return (
    <div className="space-y-4">
      {/* Антитоксична панель сходження */}
      <div className="warm-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-teal-800">
              Живий Сувій Сходження
            </div>
            <h1 className="font-editorial text-xl sm:text-2xl font-bold text-stone-900">
              {myZone.name}
            </h1>
          </div>

          <div className="inline-flex p-1 rounded-2xl bg-[#efe7da] gap-1">
            <button
              type="button"
              onClick={() => setMapScope('class')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
                mapScope === 'class' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Карта мого класу
            </button>
            <button
              type="button"
              onClick={() => setMapScope('school')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
                mapScope === 'school' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Загальна карта школи
            </button>
          </div>
        </div>

        <div className="grid sm:grid-cols-3 gap-3">
          <div className="p-3.5 rounded-2xl bg-[#faf6ef] border border-line">
            <div className="text-[11px] font-semibold text-stone-500">Твоя висота</div>
            <div className="text-2xl font-extrabold text-teal-900 font-mono">{myElevation} м</div>
          </div>

          <div className="p-3.5 rounded-2xl bg-[#faf6ef] border border-line">
            <div className="text-[11px] font-semibold text-stone-500">
              Спільна висота ({classNameLabel})
            </div>
            <div className="text-2xl font-extrabold text-amber-800 font-mono">
              {classTotalElevation.toLocaleString('uk-UA')} м
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-1">
            <div className="text-[11px] font-bold text-emerald-900">Найближчі орієнтири вище</div>
            {nearestAbove.length === 0 ? (
              <div className="text-xs font-bold text-emerald-800">
                🌟 Ти серед лідерів сходження класу!
              </div>
            ) : (
              nearestAbove.map((st) => {
                const diff = Number(st.elevation_m ?? 0) - myElevation;
                return (
                  <div key={st.id} className="text-xs text-emerald-950 font-semibold truncate">
                    Ще <span className="font-mono font-extrabold">+{diff} м</span> до {st.display_name}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Вертикальна карта 2:3 «Живий Сувій» */}
      <div
        className="relative w-full max-w-2xl mx-auto aspect-[2/3] rounded-3xl overflow-hidden border-2 border-[#d6c7ac] shadow-xl bg-cover bg-center"
        style={{
          backgroundImage:
            "url('/clio-world/spaces/scroll-map.jpg'), linear-gradient(180deg, #1e293b 0%, #334155 18%, #64748b 34%, #b59e7a 55%, #d6c5a4 78%, #2e4a3b 100%)",
        }}
      >
        {/* М'яке затемнення для читабельності бейджів */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/20 via-transparent to-black/35" />

        {/* 6 висотних зон (знизу догори) */}
        {WORLD_ZONES.map((zone) => {
          const zoneStudents = groupedByZone[zone.id] || [];
          const visibleStudents =
            mapScope === 'school'
              ? pickSchoolRepresentatives(zoneStudents, currentStudent?.id)
              : (() => {
                  const me = zoneStudents.find((s) => s.id === currentStudent?.id);
                  const others = zoneStudents.filter((s) => s.id !== currentStudent?.id);
                  const ordered = me ? [me, ...others] : others;
                  return ordered.slice(0, zone.slots.length);
                })();

          const hiddenCount = Math.max(0, zoneStudents.length - visibleStudents.length);

          return (
            <div key={zone.id}>
              {/* Клікабельний бейдж локації та лічильник */}
              <button
                type="button"
                onClick={() => {
                  setModalGradeFilter('ALL');
                  setModalZoneId(zone.id);
                }}
                style={{ top: `${zone.labelY}%` }}
                className="absolute left-1/2 -translate-x-1/2 -translate-y-1/2 z-20 px-3 py-1 rounded-full bg-stone-950/75 hover:bg-stone-950/90 text-[#fffdf9] border border-amber-300/60 backdrop-blur-sm text-[10px] sm:text-xs font-bold flex items-center gap-1.5 shadow-md whitespace-nowrap transition"
              >
                <span className="text-amber-300">{zone.order}.</span>
                <span>{zone.name}</span>
                <span className="opacity-65 hidden sm:inline">({zone.minM}–{zone.maxM} м)</span>
                <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-stone-950 text-[10px] font-extrabold leading-none">
                  {mapScope === 'school' ? `Учнів тут: ${zoneStudents.length}` : zoneStudents.length}
                </span>
              </button>

              {/* Розставлені по зміщених слотах фігурки */}
              {visibleStudents.map((st, slotIdx) => {
                const slot = zone.slots[slotIdx % zone.slots.length];
                const isMe = st.id === currentStudent?.id;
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
                        if (isMe && onOpenTent) onOpenTent();
                        else {
                          setModalGradeFilter('ALL');
                          setModalZoneId(zone.id);
                        }
                      }}
                    />
                  </div>
                );
              })}

              {/* Бейдж «+N ще», якщо в зоні більше учнів ніж показаних фігурок */}
              {hiddenCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setModalGradeFilter('ALL');
                    setModalZoneId(zone.id);
                  }}
                  style={{
                    left: `${zone.slots[zone.slots.length - 1].x}%`,
                    top: `${zone.slots[zone.slots.length - 1].y - 3}%`,
                  }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 z-30 px-2 py-1 rounded-full bg-amber-400 hover:bg-amber-300 text-stone-950 text-[10px] font-extrabold border border-amber-600 shadow"
                >
                  +{hiddenCount}
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Модальне вікно галявини з фільтром по класах */}
      {modalZone && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setModalZoneId(null)}
          className="fixed inset-0 z-50 bg-stone-950/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#fffdf9] rounded-3xl border border-line shadow-2xl max-w-2xl w-full p-5 sm:p-6 space-y-4 max-h-[88vh] flex flex-col"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-teal-800">
                  Локація {modalZone.order} • {modalZone.minM}–{modalZone.maxM} м
                </div>
                <h2 className="font-editorial text-xl font-bold text-stone-900">
                  {modalZone.name} ({modalStudentsFiltered.length})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setModalZoneId(null)}
                className="px-2.5 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 text-xs font-bold text-stone-600"
              >
                ✕
              </button>
            </div>

            {/* Фільтр по класах: Усі | 5 | 6 | 7 | 8 | 9 | 10 | 11 */}
            <div className="flex flex-wrap gap-1.5">
              {GRADE_FILTERS.map((g) => {
                const active = modalGradeFilter === g;
                const color = g === 'ALL' ? '#0f5c52' : getGradeColor(g);
                return (
                  <button
                    key={String(g)}
                    type="button"
                    onClick={() => setModalGradeFilter(g)}
                    style={active ? { backgroundColor: color, borderColor: color } : undefined}
                    className={`px-3 py-1 rounded-full text-xs font-bold border transition ${
                      active
                        ? 'text-white shadow-sm'
                        : 'bg-white border-line text-stone-700 hover:bg-[#faf6ef]'
                    }`}
                  >
                    {g === 'ALL' ? 'Усі' : `${g}`}
                  </button>
                );
              })}
            </div>

            <div className="flex-1 overflow-y-auto pr-1">
              {modalStudentsFiltered.length === 0 ? (
                <div className="py-10 text-center text-sm text-stone-500">
                  На цій галявині ще немає дослідників обраного класу.
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {modalStudentsFiltered.map((st) => (
                    <div
                      key={st.id}
                      className={`p-3 rounded-2xl border flex flex-col items-center text-center gap-1 ${
                        st.id === currentStudent?.id
                          ? 'bg-amber-50 border-amber-300'
                          : 'bg-white border-line'
                      }`}
                    >
                      <CharacterPin
                        avatarId={st.avatar_id}
                        displayName={st.display_name}
                        grade={st.grade}
                        elevationM={st.elevation_m}
                        isCurrentUser={st.id === currentStudent?.id}
                        size="md"
                        hideLabel
                      />
                      <div className="text-xs font-bold text-stone-900 truncate max-w-full mt-1">
                        {st.display_name}
                      </div>
                      <div className="text-[11px] text-stone-500">
                        {st.classLabel || `${st.grade} клас`} • <span className="font-mono font-semibold">{st.elevation_m ?? 0} м</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
