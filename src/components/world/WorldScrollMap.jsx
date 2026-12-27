import { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { getGradeColor, getZoneForElevation, WORLD_ZONES } from '../../data/clioWorldZones';
import CharacterPin from './CharacterPin';
import WorldVerticalPath from './WorldVerticalPath';
import WorldMapZoomModal from './WorldMapZoomModal';

const GRADE_FILTERS = ['ALL', 5, 6, 7, 8, 9, 10, 11];

export default function WorldScrollMap({
  currentStudent,
  classStudents,
  allStudents,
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

  useEffect(() => {
    if (!modalZoneId) return undefined;
    function onKeyDown(e) {
      if (e.key === 'Escape') setModalZoneId(null);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalZoneId]);

  const handleOpenZone = (zoneId) => {
    setModalGradeFilter('ALL');
    setModalZoneId(zoneId);
  };

  return (
    <div className="space-y-4 max-w-2xl mx-auto">
      {/* Перемикач Мій клас / Вся школа + 2 головні показники */}
      <div className="clio-surface p-4 space-y-4">
        <div
          role="tablist"
          aria-label="Масштаб прогресу"
          className="grid grid-cols-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-900/60 gap-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mapScope === 'class'}
            onClick={() => setMapScope('class')}
            className={`min-h-[38px] rounded-lg text-sm font-semibold transition ${
              mapScope === 'class'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-50 shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Мій клас
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mapScope === 'school'}
            onClick={() => setMapScope('school')}
            className={`min-h-[38px] rounded-lg text-sm font-semibold transition ${
              mapScope === 'school'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-50 shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Вся школа
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700">
            <div className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Твоя висота
            </div>
            <div className="text-2xl font-extrabold font-mono text-slate-900 dark:text-slate-50 mt-0.5">
              {myElevation.toLocaleString('uk-UA')} м
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700">
            <div className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Висота класу
            </div>
            <div className="text-2xl font-extrabold font-mono text-amber-600 dark:text-amber-400 mt-0.5">
              {classTotalElevation.toLocaleString('uk-UA')} м
            </div>
          </div>
        </div>
      </div>

      {/* Вертикальний шлях 6 станцій (за замовчуванням і на телефоні, і на ПК) + кнопка 3D-карта */}
      <WorldVerticalPath
        groupedByZone={groupedByZone}
        currentZoneId={myZone.id}
        onSelectZone={handleOpenZone}
        onOpen3DMap={() => setZoomModalOpen(true)}
      />

      {/* 3D-карта з круглими пінами 1–6 */}
      <WorldMapZoomModal
        open={zoomModalOpen}
        onClose={() => setZoomModalOpen(false)}
        titleLabel={mapScope === 'school' ? 'Вся школа' : 'Мій клас'}
        groupedByZone={groupedByZone}
        focusZoneId={myZone.id}
        onSelectZone={handleOpenZone}
        isZoneModalOpen={Boolean(modalZoneId)}
      />

      {/* Bottom Sheet (на мобільному) / Модалка (на ПК) для станції */}
      {modalZone && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setModalZoneId(null)}
          className="fixed inset-0 z-[110] bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50 rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl max-w-xl w-full p-5 space-y-4 max-h-[82vh] flex flex-col"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                  Станція {modalZone.order} · {modalZone.minM}–{modalZone.maxM} м
                </div>
                <h2 className="font-editorial text-xl font-bold text-slate-900 dark:text-slate-50">
                  {modalZone.name} ({modalStudentsFiltered.length})
                </h2>
              </div>
              <button
                type="button"
                aria-label="Закрити"
                onClick={() => setModalZoneId(null)}
                className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 flex items-center justify-center transition"
              >
                <X size={18} strokeWidth={1.75} />
              </button>
            </div>

            {mapScope === 'school' && (
              <div className="flex flex-wrap gap-1.5">
                {GRADE_FILTERS.map((g) => {
                  const active = modalGradeFilter === g;
                  const color = g === 'ALL' ? '#059669' : getGradeColor(g);
                  return (
                    <button
                      key={String(g)}
                      type="button"
                      onClick={() => setModalGradeFilter(g)}
                      style={active ? { backgroundColor: color, borderColor: color } : undefined}
                      className={`px-3 py-1 rounded-full text-xs font-bold border transition ${
                        active
                          ? 'text-white'
                          : 'bg-slate-50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {g === 'ALL' ? 'Усі' : `${g}`}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex-1 overflow-y-auto pr-1">
              {modalStudentsFiltered.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  На цій станції поки немає учнів.
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {modalStudentsFiltered.map((st) => (
                    <div
                      key={st.id}
                      className={`p-3 rounded-xl border flex flex-col items-center text-center gap-1 ${
                        st.id === currentStudent?.id
                          ? 'bg-amber-50 dark:bg-amber-500/10 border-amber-300 dark:border-amber-400/50'
                          : 'bg-slate-50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <CharacterPin
                        avatarId={st.avatar_id}
                        displayName={st.display_name}
                        grade={st.grade}
                        elevationM={st.elevation_m}
                        isCurrentUser={false}
                        size="md"
                        hideLabel
                      />
                      <div className="text-xs font-bold text-slate-900 dark:text-slate-50 truncate max-w-full mt-1">
                        {st.display_name}
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-300 font-mono">
                        {st.elevation_m ?? 0} м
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
