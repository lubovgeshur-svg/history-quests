import { useEffect, useMemo, useState } from 'react';
import { getGradeColor, getZoneForElevation, WORLD_ZONES } from '../../data/clioWorldZones';
import CharacterPin from './CharacterPin';
import WorldMapCanvas16x9 from './WorldMapCanvas16x9';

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

  const zonesTopDown = useMemo(() => [...WORLD_ZONES].reverse(), []);
  const modalZone = WORLD_ZONES.find((z) => z.id === modalZoneId) || null;

  useEffect(() => {
    if (!modalZoneId) return undefined;
    function onKeyDown(e) {
      if (e.key === 'Escape') setModalZoneId(null);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalZoneId]);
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

      {/* Насичена 3D-карта 16:9 + список 6 локацій (на мобільних список переноситься під карту) */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-4 items-start">
        <WorldMapCanvas16x9
          groupedByZone={groupedByZone}
          mapScope={mapScope}
          currentStudentId={currentStudent?.id}
          focusZoneId={myZone.id}
          projectorMode={false}
          titleLabel={mapScope === 'school' ? 'Вся школа' : 'Карта класу'}
          isZoneModalOpen={Boolean(modalZoneId)}
          pickVisibleStudents={(zone, zoneStudents) =>
            mapScope === 'school'
              ? pickSchoolRepresentatives(zoneStudents, currentStudent?.id)
              : (() => {
                  const me = zoneStudents.find((s) => s.id === currentStudent?.id);
                  const others = zoneStudents.filter((s) => s.id !== currentStudent?.id);
                  const ordered = me ? [me, ...others] : others;
                  return ordered.slice(0, zone.slots.length);
                })()
          }
          onSelectZone={(zoneId) => {
            setModalGradeFilter('ALL');
            setModalZoneId(zoneId);
          }}
          onSelectStudent={(st, zoneId) => {
            if (st.id === currentStudent?.id && onOpenTent) onOpenTent();
            else {
              setModalGradeFilter('ALL');
              setModalZoneId(zoneId);
            }
          }}
        />

        {/* Бічна панель 6 локацій (під картою на мобільних, праворуч на lg+) */}
        <aside className="rounded-2xl border border-emerald-400/20 bg-[#0b1c17] text-white p-4 shadow-xl space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-bold uppercase tracking-wider text-amber-300">
              Локації сходження
            </div>
            <span className="text-[11px] text-emerald-200/75 font-semibold">
              {mapScope === 'class' ? 'Мій клас' : 'Вся школа'}
            </span>
          </div>
          <div className="space-y-1.5">
            {zonesTopDown.map((z) => {
              const count = (groupedByZone[z.id] || []).length;
              const isMine = z.id === myZone.id;
              return (
                <button
                  key={z.id}
                  type="button"
                  onClick={() => {
                    setModalGradeFilter('ALL');
                    setModalZoneId(z.id);
                  }}
                  className={`w-full px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-left transition ${
                    isMine
                      ? 'bg-emerald-900/60 border-amber-300/60 text-white'
                      : 'bg-white/5 hover:bg-white/10 border-white/10 text-emerald-50'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate">
                      <span className="text-amber-300 font-bold mr-1">{z.order}.</span>
                      {z.name}
                      {isMine && <span className="ml-1.5 text-[10px] text-amber-300">• ти тут</span>}
                    </div>
                    <div className="text-[10px] font-mono text-emerald-200/70">
                      {z.minM}–{z.maxM} м
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-xs font-extrabold font-mono shrink-0 ${
                      count > 0 ? 'bg-amber-400 text-stone-950' : 'bg-white/10 text-emerald-200/60'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </aside>
      </div>

      {/* Модальне вікно галявини з фільтром по класах */}
      {modalZone && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setModalZoneId(null)}
          className="fixed inset-0 z-[110] bg-stone-950/60 backdrop-blur-sm flex items-center justify-center p-4"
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
