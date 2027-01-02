import { useEffect, useMemo, useRef, useState } from 'react';
import { Maximize2, Minimize2, Mountain, RefreshCw, Users, X } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { extractGradeNumber, formatGradeLabel, shortSubjectTag } from '../../lib/clioSession';
import { getGradeColor, getZoneForElevation, WORLD_ZONES } from '../../data/clioWorldZones';
import CharacterPin from './CharacterPin';
import WorldMapCanvas16x9 from './WorldMapCanvas16x9';
import WorldVerticalPath from './WorldVerticalPath';
import WorldMapZoomModal from './WorldMapZoomModal';

const GRADE_FILTERS = ['ALL', 5, 6, 7, 8, 9, 10, 11];

function pickSchoolRepresentatives(zoneStudents) {
  const maxVisible = 6;
  const picked = [];
  const usedIds = new Set();
  const usedGrades = new Set();

  for (const st of zoneStudents) {
    if (picked.length >= maxVisible) break;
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

export default function TeacherWorldProjectorTab({ teacherId, globalClassId = '' }) {
  const stageRef = useRef(null);
  const [teacherClasses, setTeacherClasses] = useState([]);
  const [allClasses, setAllClasses] = useState([]);
  const [allStudents, setAllStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [scope, setScope] = useState('class'); // 'class' | 'school'
  const globalClassIdRef = useRef(globalClassId || '');
  globalClassIdRef.current = globalClassId || '';
  const [selectedClassId, setSelectedClassId] = useState(() => globalClassId || '');
  const [gradeFilter, setGradeFilter] = useState('ALL');
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [modalZoneId, setModalZoneId] = useState(null);
  const [modalGradeFilter, setModalGradeFilter] = useState('ALL');
  const [zoomModalOpen, setZoomModalOpen] = useState(false);

  async function loadWorldData() {
    setLoading(true);
    setError('');
    try {
      const [tClsRes, aClsRes, stRes] = await Promise.all([
        supabase
          .from('clio_classes')
          .select('id, name, grade, subject')
          .eq('teacher_id', teacherId)
          .order('grade', { ascending: true }),
        supabase
          .from('clio_classes')
          .select('id, name, grade, subject')
          .order('grade', { ascending: true }),
        supabase
          .from('clio_students')
          .select('id, class_id, display_name, avatar_id, elevation_m')
          .order('elevation_m', { ascending: false }),
      ]);

      if (tClsRes.error) throw tClsRes.error;
      if (aClsRes.error) throw aClsRes.error;
      if (stRes.error) throw stRes.error;

      const tClasses = tClsRes.data || [];
      const aClasses = aClsRes.data || [];
      const classById = {};
      aClasses.forEach((c) => {
        classById[c.id] = c;
      });

      const enrichedStudents = (stRes.data || []).map((st) => {
        const cls = classById[st.class_id];
        const grade = Number(cls?.grade) || extractGradeNumber(cls?.name) || null;
        const classLabel = formatGradeLabel(grade || cls?.name) || cls?.name || '';
        return { ...st, grade, classLabel };
      });

      setTeacherClasses(tClasses);
      setAllClasses(aClasses);
      setAllStudents(enrichedStudents);
      setSelectedClassId((prev) => {
        const preferred = globalClassIdRef.current || prev;
        return preferred && tClasses.some((c) => c.id === preferred)
          ? preferred
          : tClasses[0]?.id || '';
      });
      if (tClasses.length === 0) setScope('school');
    } catch (e) {
      setError(e.message || 'Не вдалося завантажити карту сходження.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (teacherId) loadWorldData();
  }, [teacherId]);

  // Синхронізація з глобальним перемикачем класу у верхній панелі кабінету
  useEffect(() => {
    if (!globalClassId) return;
    setSelectedClassId(globalClassId);
  }, [globalClassId]);

  useEffect(() => {
    function onFsChange() {
      try {
        setIsFullscreen(Boolean(document.fullscreenElement));
      } catch {
        setIsFullscreen(false);
      }
    }
    function onKeyDown(e) {
      if (e.key === 'Escape' && modalZoneId) {
        setModalZoneId(null);
      }
    }
    document.addEventListener('fullscreenchange', onFsChange);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [modalZoneId]);

  async function toggleFullscreen() {
    try {
      if (!document.fullscreenElement && stageRef.current?.requestFullscreen) {
        await stageRef.current.requestFullscreen();
      } else if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      } else {
        setZoomModalOpen(true);
      }
    } catch {
      setZoomModalOpen(true);
    }
  }

  const gradeCounts = useMemo(() => {
    const counts = {};
    teacherClasses.forEach((c) => {
      const g = Number(c.grade) || extractGradeNumber(c.name) || 0;
      counts[g] = (counts[g] || 0) + 1;
    });
    return counts;
  }, [teacherClasses]);

  const activeClass = useMemo(
    () => teacherClasses.find((c) => c.id === selectedClassId) || null,
    [teacherClasses, selectedClassId]
  );

  const visibleStudents = useMemo(() => {
    if (scope === 'class') {
      if (!selectedClassId) return [];
      return allStudents.filter((s) => s.class_id === selectedClassId);
    }
    if (gradeFilter === 'ALL') return allStudents;
    return allStudents.filter((s) => Number(s.grade) === Number(gradeFilter));
  }, [scope, selectedClassId, gradeFilter, allStudents]);

  const sharedElevation = useMemo(
    () => visibleStudents.reduce((sum, s) => sum + Number(s.elevation_m ?? 0), 0),
    [visibleStudents]
  );

  const groupedByZone = useMemo(() => {
    const map = {};
    WORLD_ZONES.forEach((z) => {
      map[z.id] = [];
    });
    visibleStudents.forEach((st) => {
      const z = getZoneForElevation(st.elevation_m);
      map[z.id].push(st);
    });
    return map;
  }, [visibleStudents]);

  const scopeTitle = useMemo(() => {
    if (scope === 'class') {
      if (!activeClass) return 'Карта класу';
      const base = formatGradeLabel(activeClass.grade) || activeClass.name;
      return activeClass.subject ? `${base} • ${activeClass.subject}` : base;
    }
    if (gradeFilter === 'ALL') {
      return `Вся школа (${allClasses.length} кл.)`;
    }
    return `Вся школа • ${gradeFilter} клас`;
  }, [scope, activeClass, gradeFilter, allClasses.length]);

  const zonesTopDown = useMemo(() => [...WORLD_ZONES].reverse(), []);
  const modalZone = WORLD_ZONES.find((z) => z.id === modalZoneId) || null;
  const modalStudentsAll = modalZone ? groupedByZone[modalZone.id] || [] : [];
  const modalStudentsFiltered = modalStudentsAll.filter(
    (s) => modalGradeFilter === 'ALL' || Number(s.grade) === Number(modalGradeFilter)
  );

  const pickVisible = (zone, zoneStudents) =>
    scope === 'school' && gradeFilter === 'ALL'
      ? pickSchoolRepresentatives(zoneStudents)
      : zoneStudents.slice(0, zone.slots.length);

  const handleOpenZone = (zoneId) => {
    setModalGradeFilter(scope === 'school' ? gradeFilter : 'ALL');
    setModalZoneId(zoneId);
  };

  if (loading) {
    return (
      <div className="clio-surface p-8 text-center text-sm text-slate-600 dark:text-slate-300">
        Завантажуємо карту сходження…
      </div>
    );
  }

  const fsSurface = isFullscreen
    ? 'bg-slate-800 border border-slate-700 rounded-2xl text-slate-50'
    : 'clio-surface';

  return (
    <div
      ref={stageRef}
      className={
        isFullscreen
          ? 'min-h-screen bg-slate-900 text-slate-50 p-5 sm:p-8 flex flex-col gap-5 overflow-y-auto'
          : 'space-y-4'
      }
    >
      {error && (
        <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-sm text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Панель керування проєктором */}
      <div className={`${fsSurface} p-4 space-y-3`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div
              className={`inline-flex p-1 rounded-xl border gap-1 ${
                isFullscreen
                  ? 'bg-slate-900 border-slate-700'
                  : 'bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-700'
              }`}
            >
              <button
                type="button"
                onClick={() => setScope('class')}
                disabled={teacherClasses.length === 0}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition disabled:opacity-40 ${
                  scope === 'class'
                    ? 'bg-emerald-600 dark:bg-emerald-500 text-white shadow-sm'
                    : isFullscreen
                    ? 'text-slate-300 hover:text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-50'
                }`}
              >
                Цей клас
              </button>
              <button
                type="button"
                onClick={() => setScope('school')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                  scope === 'school'
                    ? 'bg-emerald-600 dark:bg-emerald-500 text-white shadow-sm'
                    : isFullscreen
                    ? 'text-slate-300 hover:text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-50'
                }`}
              >
                Вся школа
              </button>
            </div>

            <button
              type="button"
              onClick={loadWorldData}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition ${
                isFullscreen
                  ? 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-700'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
              }`}
            >
              <RefreshCw size={14} strokeWidth={1.75} />
              <span>Оновити</span>
            </button>
          </div>

          <button
            type="button"
            onClick={toggleFullscreen}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white text-xs sm:text-sm font-semibold transition shadow-sm"
          >
            {isFullscreen ? (
              <>
                <Minimize2 size={16} strokeWidth={1.75} />
                <span>Вийти з 16:9</span>
              </>
            ) : (
              <>
                <Maximize2 size={16} strokeWidth={1.75} />
                <span>На весь екран (16:9)</span>
              </>
            )}
          </button>
        </div>

        {/* Перемикач класів (лише якщо не передано глобальний клас із шапки) або фільтр 5–11 */}
        {!globalClassId && scope === 'class' && teacherClasses.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {teacherClasses.map((cls) => {
              const g = Number(cls.grade) || extractGradeNumber(cls.name) || 0;
              const label = formatGradeLabel(g || cls.name) || cls.name;
              const pillLabel =
                gradeCounts[g] > 1 && cls.subject
                  ? `${label} · ${shortSubjectTag(cls.subject)}`
                  : label;
              const active = cls.id === selectedClassId;
              return (
                <button
                  key={cls.id}
                  type="button"
                  onClick={() => setSelectedClassId(cls.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                    active
                      ? 'bg-emerald-600 dark:bg-emerald-500 border-emerald-600 dark:border-emerald-500 text-white'
                      : isFullscreen
                      ? 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
                      : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {pillLabel}
                </button>
              );
            })}
          </div>
        )}

        {scope === 'school' && (
          <div className="flex flex-wrap items-center gap-1.5">
            {GRADE_FILTERS.map((g) => {
              const active = gradeFilter === g;
              const color = g === 'ALL' ? '#059669' : getGradeColor(g);
              return (
                <button
                  key={String(g)}
                  type="button"
                  onClick={() => setGradeFilter(g)}
                  style={active ? { backgroundColor: color, borderColor: color } : undefined}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                    active
                      ? 'text-white shadow-sm'
                      : isFullscreen
                      ? 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
                      : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {g === 'ALL' ? 'Усі класи' : `${g} клас`}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Спільна метрика на мобільному */}
      <div className={`md:hidden ${fsSurface} p-4 flex items-center justify-between gap-3`}>
        <div>
          <div className={`text-xs font-semibold ${isFullscreen ? 'text-slate-300' : 'text-slate-600 dark:text-slate-300'}`}>
            {scopeTitle}
          </div>
          <div className="text-2xl font-extrabold font-mono text-amber-600 dark:text-amber-400">
            {sharedElevation.toLocaleString('uk-UA')} м
          </div>
        </div>
        <div
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-bold ${
            isFullscreen
              ? 'bg-slate-900 border-slate-700 text-slate-100'
              : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100'
          }`}
        >
          <Users size={14} strokeWidth={1.75} className="text-emerald-600 dark:text-emerald-400" />
          <span>{visibleStudents.length}</span>
        </div>
      </div>

      {/* Мобільний вертикальний шлях + кнопка 3D-карти */}
      <div className="md:hidden">
        <WorldVerticalPath
          groupedByZone={groupedByZone}
          onSelectZone={handleOpenZone}
          onOpen3DMap={() => setZoomModalOpen(true)}
        />
      </div>

      {/* Десктоп / Проєктор 16:9 */}
      <div
        className={`hidden md:grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-4 items-start ${
          isFullscreen ? 'flex-1' : ''
        }`}
      >
        <WorldMapCanvas16x9
          groupedByZone={groupedByZone}
          mapScope={scope}
          focusZoneId={WORLD_ZONES[0].id}
          projectorMode={true}
          pickVisibleStudents={pickVisible}
          onSelectZone={handleOpenZone}
          onOpenZoomModal={() => setZoomModalOpen(true)}
        />

        <aside className="space-y-3">
          <div className={`${fsSurface} p-5 space-y-1.5`}>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              <Mountain size={14} strokeWidth={1.75} />
              <span>{scopeTitle}</span>
            </div>
            <div className={`text-xs ${isFullscreen ? 'text-slate-300' : 'text-slate-600 dark:text-slate-300'}`}>
              Спільна висота сходження
            </div>
            <div className="text-3xl sm:text-4xl font-extrabold font-mono text-amber-600 dark:text-amber-400">
              {sharedElevation.toLocaleString('uk-UA')} м
            </div>
            <div className={`inline-flex items-center gap-1.5 text-xs font-semibold pt-1 ${isFullscreen ? 'text-slate-200' : 'text-slate-700 dark:text-slate-200'}`}>
              <Users size={14} strokeWidth={1.75} className="text-emerald-600 dark:text-emerald-400" />
              <span>Дослідників на карті: {visibleStudents.length}</span>
            </div>
          </div>

          <div className={`${fsSurface} p-4 space-y-2`}>
            <div className={`text-xs font-bold uppercase tracking-wider ${isFullscreen ? 'text-slate-400' : 'text-slate-500 dark:text-slate-400'}`}>
              Локації (згори донизу)
            </div>
            <div className="space-y-1.5">
              {zonesTopDown.map((z) => {
                const count = (groupedByZone[z.id] || []).length;
                return (
                  <button
                    key={z.id}
                    type="button"
                    onClick={() => handleOpenZone(z.id)}
                    className={`w-full px-3 py-2.5 rounded-xl border flex items-center justify-between gap-2 text-left transition ${
                      isFullscreen
                        ? 'bg-slate-900/70 border-slate-700 hover:bg-slate-700/60'
                        : 'bg-slate-50 dark:bg-slate-900/60 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700/60'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className={`text-sm font-semibold truncate ${isFullscreen ? 'text-slate-100' : 'text-slate-900 dark:text-slate-50'}`}>
                        <span className="text-amber-600 dark:text-amber-400 font-bold mr-1">
                          {z.order}.
                        </span>
                        {z.name}
                      </div>
                      <div className={`text-[11px] font-mono ${isFullscreen ? 'text-slate-400' : 'text-slate-500 dark:text-slate-400'}`}>
                        {z.minM}–{z.maxM} м
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-xs font-bold font-mono shrink-0 ${
                        count > 0
                          ? 'bg-amber-600 dark:bg-amber-500 text-white'
                          : isFullscreen
                          ? 'bg-slate-800 border border-slate-700 text-slate-400'
                          : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-400'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className={`text-[11px] pt-1 ${isFullscreen ? 'text-slate-400' : 'text-slate-500 dark:text-slate-400'}`}>
              Приватні оцінки на проєкторі приховані.
            </p>
          </div>
        </aside>
      </div>

      {/* Інтерактивна 3D-карта (react-zoom-pan-pinch) */}
      <WorldMapZoomModal
        open={zoomModalOpen}
        onClose={() => setZoomModalOpen(false)}
        titleLabel={scopeTitle}
        groupedByZone={groupedByZone}
        mapScope={scope}
        focusZoneId={WORLD_ZONES[0].id}
        pickVisibleStudents={pickVisible}
        onSelectZone={handleOpenZone}
        isZoneModalOpen={Boolean(modalZoneId)}
      />

      {/* Модальне вікно галявини */}
      {modalZone && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setModalZoneId(null)}
          className="fixed inset-0 z-[110] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="clio-surface shadow-2xl max-w-2xl w-full p-5 sm:p-6 space-y-4 max-h-[88vh] flex flex-col"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  Локація {modalZone.order} • {modalZone.minM}–{modalZone.maxM} м
                </div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-slate-50">
                  {modalZone.name} ({modalStudentsFiltered.length})
                </h2>
              </div>
              <button
                type="button"
                aria-label="Закрити"
                onClick={() => setModalZoneId(null)}
                className="p-2 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 transition"
              >
                <X size={16} strokeWidth={1.75} />
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {GRADE_FILTERS.map((g) => {
                const active =
                  Number(modalGradeFilter) === Number(g) ||
                  (modalGradeFilter === 'ALL' && g === 'ALL');
                const color = g === 'ALL' ? '#059669' : getGradeColor(g);
                return (
                  <button
                    key={String(g)}
                    type="button"
                    onClick={() => setModalGradeFilter(g)}
                    style={active ? { backgroundColor: color, borderColor: color } : undefined}
                    className={`px-3 py-1 rounded-full text-xs font-semibold border transition ${
                      active
                        ? 'text-white shadow-sm'
                        : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {g === 'ALL' ? 'Усі' : `${g}`}
                  </button>
                );
              })}
            </div>

            <div className="flex-1 overflow-y-auto pr-1">
              {modalStudentsFiltered.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  На цій галявині ще немає дослідників обраного класу.
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {modalStudentsFiltered.map((st) => (
                    <div
                      key={st.id}
                      className="p-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 flex flex-col items-center text-center gap-1"
                    >
                      <CharacterPin
                        avatarId={st.avatar_id}
                        displayName={st.display_name}
                        grade={st.grade}
                        elevationM={st.elevation_m}
                        size="md"
                        hideLabel
                      />
                      <div className="text-xs font-bold text-slate-900 dark:text-slate-50 truncate max-w-full mt-1">
                        {st.display_name}
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-300">
                        {st.classLabel || `${st.grade} клас`} ·{' '}
                        <span className="font-mono font-semibold text-amber-600 dark:text-amber-400">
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
