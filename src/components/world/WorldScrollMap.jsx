import { useEffect, useMemo, useState } from 'react';
import { Mountain, Sparkles, TrendingUp, Users, X } from 'lucide-react';
import { getGradeColor, getZoneForElevation, WORLD_ZONES } from '../../data/clioWorldZones';
import CharacterPin from './CharacterPin';
import WorldMapCanvas16x9 from './WorldMapCanvas16x9';
import WorldVerticalPath from './WorldVerticalPath';
import WorldMapZoomModal from './WorldMapZoomModal';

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
  const [zoomModalOpen, setZoomModalOpen] = useState(false);

  const myElevation = Number(currentStudent?.elevation_m ?? 0);
  const myZone = getZoneForElevation(myElevation);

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
  const modalStudentsAll = modalZone ? groupedByZone[modalZone.id] || [] : [];
  const modalStudentsFiltered = modalStudentsAll.filter(
    (s) => modalGradeFilter === 'ALL' || Number(s.grade) === modalGradeFilter
  );

  useEffect(() => {
    if (!modalZoneId) return undefined;
    function onKeyDown(e) {
      if (e.key === 'Escape') setModalZoneId(null);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalZoneId]);

  const pickVisible = (zone, zoneStudents) =>
    mapScope === 'school'
      ? pickSchoolRepresentatives(zoneStudents, currentStudent?.id)
      : (() => {
          const me = zoneStudents.find((s) => s.id === currentStudent?.id);
          const others = zoneStudents.filter((s) => s.id !== currentStudent?.id);
          const ordered = me ? [me, ...others] : others;
          return ordered.slice(0, zone.slots.length);
        })();

  const handleOpenZone = (zoneId) => {
    setModalGradeFilter('ALL');
    setModalZoneId(zoneId);
  };

  const handleSelectStudent = (st, zoneId) => {
    if (st.id === currentStudent?.id && onOpenTent) onOpenTent();
    else handleOpenZone(zoneId);
  };

  return (
    <div className="space-y-4">
      {/* Антитоксична панель сходження (Dark Emerald) */}
      <div className="clio-dark-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
              <Mountain size={13} strokeWidth={1.75} />
              <span>Карта сходження</span>
            </div>
            <h1 className="font-editorial text-xl sm:text-2xl font-bold text-slate-50">
              {myZone.name}
            </h1>
          </div>

          <div className="inline-flex p-1 rounded-xl bg-[#060E0B] border border-emerald-500/15 gap-1">
            <button
              type="button"
              onClick={() => setMapScope('class')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                mapScope === 'class'
                  ? 'bg-amber-400 text-slate-950 font-bold'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              Мій клас
            </button>
            <button
              type="button"
              onClick={() => setMapScope('school')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                mapScope === 'school'
                  ? 'bg-amber-400 text-slate-950 font-bold'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              Вся школа
            </button>
          </div>
        </div>

        <div className="grid sm:grid-cols-3 gap-3">
          <div className="p-4 rounded-xl bg-[#060E0B] border border-emerald-500/15 space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs text-slate-400">
              <TrendingUp size={13} strokeWidth={1.75} className="text-emerald-400" />
              <span>Твоя висота</span>
            </div>
            <div className="text-2xl font-extrabold text-slate-50 font-mono">
              {myElevation.toLocaleString('uk-UA')} м
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#060E0B] border border-emerald-500/15 space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs text-slate-400">
              <Users size={13} strokeWidth={1.75} className="text-amber-400" />
              <span>Спільна висота ({classNameLabel})</span>
            </div>
            <div className="text-2xl font-extrabold text-amber-400 font-mono">
              {classTotalElevation.toLocaleString('uk-UA')} м
            </div>
          </div>

          <div className="p-4 rounded-xl bg-emerald-500/8 border border-emerald-500/20 space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
              <Sparkles size={13} strokeWidth={1.75} />
              <span>Орієнтири вище</span>
            </div>
            {nearestAbove.length === 0 ? (
              <div className="text-xs font-semibold text-emerald-200 pt-0.5">
                Ти серед лідерів сходження класу
              </div>
            ) : (
              nearestAbove.map((st) => {
                const diff = Number(st.elevation_m ?? 0) - myElevation;
                return (
                  <div key={st.id} className="text-xs text-slate-200 truncate">
                    Ще <span className="font-mono font-bold text-amber-400">+{diff} м</span> до {st.display_name}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Мобільна (<768px): чистий вертикальний Duolingo-шлях + кнопка «Відкрити 3D-карту» */}
      <div className="md:hidden">
        <WorldVerticalPath
          groupedByZone={groupedByZone}
          currentZoneId={myZone.id}
          currentElevation={myElevation}
          onSelectZone={handleOpenZone}
          onOpen3DMap={() => setZoomModalOpen(true)}
        />
      </div>

      {/* Десктоп / планшет (md+): повноформатна 3D-карта 16:9 + список 6 локацій */}
      <div className="hidden md:grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-4 items-start">
        <WorldMapCanvas16x9
          groupedByZone={groupedByZone}
          mapScope={mapScope}
          currentStudentId={currentStudent?.id}
          focusZoneId={myZone.id}
          projectorMode={false}
          pickVisibleStudents={pickVisible}
          onSelectZone={handleOpenZone}
          onSelectStudent={handleSelectStudent}
          onOpenZoomModal={() => setZoomModalOpen(true)}
        />

        <aside className="clio-dark-card p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2 pb-1">
            <div className="text-xs font-bold uppercase tracking-wider text-amber-400">
              Локації сходження
            </div>
            <span className="text-[11px] text-slate-400 font-medium">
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
                  onClick={() => handleOpenZone(z.id)}
                  className={`w-full px-3 py-2.5 rounded-xl border flex items-center justify-between gap-2 text-left transition ${
                    isMine
                      ? 'bg-amber-400/10 border-amber-400/40 text-slate-50'
                      : 'bg-[#060E0B]/70 hover:bg-emerald-500/10 border-emerald-500/15 text-slate-200'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate">
                      <span className="text-amber-400 font-bold mr-1">{z.order}.</span>
                      {z.name}
                      {isMine && (
                        <span className="ml-1.5 text-[10px] font-bold text-amber-400">• ти тут</span>
                      )}
                    </div>
                    <div className="text-[10px] font-mono text-slate-400">
                      {z.minM}–{z.maxM} м
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-xs font-extrabold font-mono shrink-0 ${
                      count > 0
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-[#0D1915] border border-emerald-500/15 text-slate-500'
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

      {/* Інтерактивна повноекранна 3D-карта на базі react-zoom-pan-pinch */}
      <WorldMapZoomModal
        open={zoomModalOpen}
        onClose={() => setZoomModalOpen(false)}
        titleLabel={mapScope === 'school' ? 'Вся школа' : 'Карта мого класу'}
        groupedByZone={groupedByZone}
        mapScope={mapScope}
        currentStudentId={currentStudent?.id}
        focusZoneId={myZone.id}
        pickVisibleStudents={pickVisible}
        onSelectZone={handleOpenZone}
        onSelectStudent={handleSelectStudent}
        isZoneModalOpen={Boolean(modalZoneId)}
      />

      {/* Модальне вікно галявини (Dark Emerald, поверх z-[100]) */}
      {modalZone && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setModalZoneId(null)}
          className="fixed inset-0 z-[110] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#0D1915] text-slate-50 rounded-2xl border border-emerald-500/25 shadow-2xl max-w-2xl w-full p-5 sm:p-6 space-y-4 max-h-[88vh] flex flex-col"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-emerald-400">
                  Локація {modalZone.order} • {modalZone.minM}–{modalZone.maxM} м
                </div>
                <h2 className="font-editorial text-xl font-bold text-slate-50">
                  {modalZone.name} ({modalStudentsFiltered.length})
                </h2>
              </div>
              <button
                type="button"
                aria-label="Закрити"
                onClick={() => setModalZoneId(null)}
                className="p-2 rounded-xl bg-[#060E0B] hover:bg-emerald-500/15 border border-emerald-500/15 text-slate-300 transition"
              >
                <X size={16} strokeWidth={1.75} />
              </button>
            </div>

            {/* Фільтр по класах: Усі | 5..11 */}
            <div className="flex flex-wrap gap-1.5">
              {GRADE_FILTERS.map((g) => {
                const active = modalGradeFilter === g;
                const color = g === 'ALL' ? '#f59e0b' : getGradeColor(g);
                return (
                  <button
                    key={String(g)}
                    type="button"
                    onClick={() => setModalGradeFilter(g)}
                    style={active ? { backgroundColor: color, borderColor: color } : undefined}
                    className={`px-3 py-1 rounded-full text-xs font-bold border transition ${
                      active
                        ? 'text-slate-950 shadow-sm'
                        : 'bg-[#060E0B] border-emerald-500/20 text-slate-300 hover:border-emerald-400/40'
                    }`}
                  >
                    {g === 'ALL' ? 'Усі' : `${g}`}
                  </button>
                );
              })}
            </div>

            <div className="flex-1 overflow-y-auto pr-1">
              {modalStudentsFiltered.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-400">
                  На цій галявині ще немає дослідників обраного класу.
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {modalStudentsFiltered.map((st) => (
                    <div
                      key={st.id}
                      className={`p-3 rounded-2xl border flex flex-col items-center text-center gap-1 ${
                        st.id === currentStudent?.id
                          ? 'bg-amber-400/10 border-amber-400/40'
                          : 'bg-[#060E0B] border-emerald-500/15'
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
                      <div className="text-xs font-bold text-slate-100 truncate max-w-full mt-1">
                        {st.display_name}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {st.classLabel || `${st.grade} клас`} •{' '}
                        <span className="font-mono font-semibold text-emerald-400">
                          {st.elevation_m ?? 0} м
                        </span>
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
