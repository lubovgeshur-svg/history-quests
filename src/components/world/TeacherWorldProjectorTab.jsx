import { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { extractGradeNumber, formatGradeLabel } from '../../lib/clioSession';
import { getGradeColor, getZoneForElevation, WORLD_ZONES } from '../../data/clioWorldZones';
import CharacterPin from './CharacterPin';

const GRADE_FILTERS = ['ALL', 5, 6, 7, 8, 9, 10, 11];

function shortSubjectTag(subject) {
  const s = String(subject || '').trim();
  if (!s) return '';
  if (s === 'Історія України') return 'Іст. Укр.';
  if (s === 'Всесвітня історія') return 'Всесв.';
  if (s === 'Громадянська освіта') return 'Гром. осв.';
  return s;
}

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

export default function TeacherWorldProjectorTab({ teacherId }) {
  const stageRef = useRef(null);
  const [teacherClasses, setTeacherClasses] = useState([]);
  const [allClasses, setAllClasses] = useState([]);
  const [allStudents, setAllStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [scope, setScope] = useState('class'); // 'class' | 'school'
  const [selectedClassId, setSelectedClassId] = useState('');
  const [gradeFilter, setGradeFilter] = useState('ALL');
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [modalZoneId, setModalZoneId] = useState(null);
  const [modalGradeFilter, setModalGradeFilter] = useState('ALL');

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
        return {
          ...st,
          grade,
          classLabel,
        };
      });

      setTeacherClasses(tClasses);
      setAllClasses(aClasses);
      setAllStudents(enrichedStudents);
      setSelectedClassId((prev) =>
        prev && tClasses.some((c) => c.id === prev) ? prev : tClasses[0]?.id || ''
      );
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
      }
    } catch {
      // Браузер або iframe може обмежувати повноекранний режим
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

  if (loading) {
    return (
      <div className="warm-card p-8 text-center text-sm text-stone-500">
        Завантажуємо «Живий Сувій» сходження…
      </div>
    );
  }

  return (
    <div
      ref={stageRef}
      className={
        isFullscreen
          ? 'min-h-screen bg-[#13201d] text-[#fffdf9] p-4 sm:p-6 flex flex-col gap-4 overflow-y-auto'
          : 'space-y-4'
      }
    >
      {error && (
        <div className="warm-card p-3.5 text-sm text-rose-700 bg-rose-50 border-rose-200">
          {error}
        </div>
      )}

      {/* Панель керування проєктором */}
      <div
        className={`rounded-3xl border p-4 space-y-3 ${
          isFullscreen
            ? 'bg-stone-950/70 border-amber-300/30 text-white'
            : 'warm-card'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div
              className={`inline-flex p-1 rounded-2xl gap-1 ${
                isFullscreen ? 'bg-white/10' : 'bg-[#efe7da]'
              }`}
            >
              <button
                type="button"
                onClick={() => setScope('class')}
                disabled={teacherClasses.length === 0}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition disabled:opacity-40 ${
                  scope === 'class'
                    ? isFullscreen
                      ? 'bg-amber-400 text-stone-950 shadow-sm'
                      : 'bg-white text-stone-900 shadow-sm'
                    : isFullscreen
                      ? 'text-stone-200 hover:text-white'
                      : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                Карта класу
              </button>
              <button
                type="button"
                onClick={() => setScope('school')}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
                  scope === 'school'
                    ? isFullscreen
                      ? 'bg-amber-400 text-stone-950 shadow-sm'
                      : 'bg-white text-stone-900 shadow-sm'
                    : isFullscreen
                      ? 'text-stone-200 hover:text-white'
                      : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                Вся школа
              </button>
            </div>

            <button
              type="button"
              onClick={loadWorldData}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                isFullscreen
                  ? 'bg-white/10 border-white/20 text-stone-100 hover:bg-white/20'
                  : 'bg-white border-line text-stone-700 hover:bg-[#f5efe6]'
              }`}
            >
              ↻ Оновити
            </button>
          </div>

          <button
            type="button"
            onClick={toggleFullscreen}
            className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-extrabold transition shadow-sm"
          >
            {isFullscreen ? '✕ Вийти з 16:9' : '📺 На весь екран (16:9)'}
          </button>
        </div>

        {/* Перемикач класів (режим класу) або фільтр 5–11 (режим школи) */}
        {scope === 'class' && teacherClasses.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {teacherClasses.map((cls) => {
              const g = Number(cls.grade) || extractGradeNumber(cls.name) || 0;
              const label = formatGradeLabel(g || cls.name) || cls.name;
              const pillLabel =
                gradeCounts[g] > 1 && cls.subject
                  ? `${label} • ${shortSubjectTag(cls.subject)}`
                  : label;
              const active = cls.id === selectedClassId;
              return (
                <button
                  key={cls.id}
                  type="button"
                  onClick={() => setSelectedClassId(cls.id)}
                  className={`px-3 py-1 rounded-full text-xs font-bold border transition ${
                    active
                      ? 'bg-teal-800 border-teal-800 text-white shadow-sm'
                      : isFullscreen
                        ? 'bg-white/10 border-white/20 text-stone-100 hover:bg-white/20'
                        : 'bg-white border-line text-stone-700 hover:bg-[#faf6ef]'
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
              const color = g === 'ALL' ? '#0f5c52' : getGradeColor(g);
              return (
                <button
                  key={String(g)}
                  type="button"
                  onClick={() => setGradeFilter(g)}
                  style={active ? { backgroundColor: color, borderColor: color } : undefined}
                  className={`px-3 py-1 rounded-full text-xs font-bold border transition ${
                    active
                      ? 'text-white shadow-sm'
                      : isFullscreen
                        ? 'bg-white/10 border-white/20 text-stone-100 hover:bg-white/20'
                        : 'bg-white border-line text-stone-700 hover:bg-[#faf6ef]'
                  }`}
                >
                  {g === 'ALL' ? 'Усі класи' : `${g} клас`}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Сцена 16:9: ліворуч карта «Живий Сувій», праворуч спільна висота та легенда зон */}
      <div
        className={`grid lg:grid-cols-[minmax(0,1fr)_320px] gap-4 items-start ${
          isFullscreen ? 'flex-1' : ''
        }`}
      >
        {/* Карта «Живий Сувій» */}
        <div
          className={`rounded-3xl border p-3 sm:p-4 flex justify-center ${
            isFullscreen
              ? 'bg-stone-950/60 border-amber-300/25'
              : 'warm-card'
          }`}
        >
          <div
            className={`relative w-full aspect-[2/3] rounded-3xl overflow-hidden border-2 border-[#d6c7ac] shadow-xl bg-cover bg-center ${
              isFullscreen ? 'max-h-[78vh] max-w-[52vh]' : 'max-w-xl'
            }`}
            style={{
              backgroundImage:
                "url('/clio-world/spaces/scroll-map.jpg'), linear-gradient(180deg, #1e293b 0%, #334155 18%, #64748b 34%, #b59e7a 55%, #d6c5a4 78%, #2e4a3b 100%)",
            }}
          >
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/20 via-transparent to-black/35" />

            {WORLD_ZONES.map((zone) => {
              const zoneStudents = groupedByZone[zone.id] || [];
              const shownStudents =
                scope === 'school' && gradeFilter === 'ALL'
                  ? pickSchoolRepresentatives(zoneStudents)
                  : zoneStudents.slice(0, zone.slots.length);
              const hiddenCount = Math.max(0, zoneStudents.length - shownStudents.length);

              return (
                <div key={zone.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setModalGradeFilter(scope === 'school' ? gradeFilter : 'ALL');
                      setModalZoneId(zone.id);
                    }}
                    style={{ top: `${zone.labelY}%` }}
                    className="absolute left-1/2 -translate-x-1/2 -translate-y-1/2 z-20 px-3 py-1 rounded-full bg-stone-950/80 hover:bg-stone-950 text-[#fffdf9] border border-amber-300/60 backdrop-blur-sm text-[10px] sm:text-xs font-bold flex items-center gap-1.5 shadow-md whitespace-nowrap transition"
                  >
                    <span className="text-amber-300">{zone.order}.</span>
                    <span>{zone.name}</span>
                    <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-stone-950 text-[10px] font-extrabold leading-none">
                      {scope === 'school' ? `Учнів: ${zoneStudents.length}` : zoneStudents.length}
                    </span>
                  </button>

                  {shownStudents.map((st, slotIdx) => {
                    const slot = zone.slots[slotIdx % zone.slots.length];
                    return (
                      <div
                        key={st.id}
                        style={{
                          left: `${slot.x}%`,
                          top: `${slot.y}%`,
                          zIndex: 10 + slotIdx,
                        }}
                        className="absolute -translate-x-1/2 -translate-y-full"
                      >
                        <CharacterPin
                          avatarId={st.avatar_id}
                          displayName={st.display_name}
                          grade={st.grade}
                          elevationM={st.elevation_m}
                          size="sm"
                          onClick={() => {
                            setModalGradeFilter(scope === 'school' ? gradeFilter : 'ALL');
                            setModalZoneId(zone.id);
                          }}
                        />
                      </div>
                    );
                  })}

                  {hiddenCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setModalGradeFilter(scope === 'school' ? gradeFilter : 'ALL');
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
        </div>

        {/* Бокова панель 16:9: лише спільна висота та розподіл по зонах (без приватних оцінок) */}
        <aside className="space-y-3">
          <div
            className={`rounded-3xl border p-5 space-y-2 ${
              isFullscreen
                ? 'bg-stone-950/75 border-amber-300/35 text-white'
                : 'warm-card'
            }`}
          >
            <div
              className={`text-[11px] font-bold uppercase tracking-wider ${
                isFullscreen ? 'text-amber-300' : 'text-teal-800'
              }`}
            >
              {scopeTitle}
            </div>
            <div
              className={`text-xs ${
                isFullscreen ? 'text-stone-300' : 'text-stone-500'
              }`}
            >
              Спільна висота сходження
            </div>
            <div
              className={`text-3xl sm:text-4xl font-extrabold font-mono ${
                isFullscreen ? 'text-amber-300' : 'text-teal-900'
              }`}
            >
              {sharedElevation.toLocaleString('uk-UA')} м
            </div>
            <div
              className={`text-xs font-semibold pt-1 ${
                isFullscreen ? 'text-emerald-300' : 'text-stone-600'
              }`}
            >
              Дослідників на карті: {visibleStudents.length}
            </div>
          </div>

          <div
            className={`rounded-3xl border p-4 space-y-2 ${
              isFullscreen
                ? 'bg-stone-950/70 border-white/15 text-white'
                : 'warm-card'
            }`}
          >
            <div
              className={`text-xs font-bold uppercase tracking-wider mb-1 ${
                isFullscreen ? 'text-stone-300' : 'text-stone-500'
              }`}
            >
              Локації (згори донизу)
            </div>
            <div className="space-y-1.5">
              {zonesTopDown.map((z) => {
                const count = (groupedByZone[z.id] || []).length;
                return (
                  <button
                    key={z.id}
                    type="button"
                    onClick={() => {
                      setModalGradeFilter(scope === 'school' ? gradeFilter : 'ALL');
                      setModalZoneId(z.id);
                    }}
                    className={`w-full px-3 py-2 rounded-2xl border flex items-center justify-between gap-2 text-left transition ${
                      isFullscreen
                        ? 'bg-white/5 hover:bg-white/15 border-white/10 text-white'
                        : 'bg-[#faf6ef] hover:bg-[#f2e9da] border-line text-stone-900'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">
                        {z.order}. {z.name}
                      </div>
                      <div
                        className={`text-[10px] font-mono ${
                          isFullscreen ? 'text-stone-300' : 'text-stone-500'
                        }`}
                      >
                        {z.minM}–{z.maxM} м
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-xs font-extrabold font-mono shrink-0 ${
                        count > 0
                          ? 'bg-amber-400 text-stone-950'
                          : isFullscreen
                            ? 'bg-white/10 text-stone-300'
                            : 'bg-stone-200/70 text-stone-500'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
            <p
              className={`text-[11px] pt-1 ${
                isFullscreen ? 'text-stone-400' : 'text-stone-400'
              }`}
            >
              Натисніть на будь-яку локацію, щоб побачити всіх учнів на галявині. Приватні оцінки тут приховані.
            </p>
          </div>
        </aside>
      </div>

      {/* Модальне вікно галявини (без оцінок і без антирейтингу) */}
      {modalZone && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setModalZoneId(null)}
          className="fixed inset-0 z-50 bg-stone-950/65 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#fffdf9] text-stone-900 rounded-3xl border border-line shadow-2xl max-w-2xl w-full p-5 sm:p-6 space-y-4 max-h-[88vh] flex flex-col"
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

            <div className="flex flex-wrap gap-1.5">
              {GRADE_FILTERS.map((g) => {
                const active = Number(modalGradeFilter) === Number(g) || (modalGradeFilter === 'ALL' && g === 'ALL');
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
                      className="p-3 rounded-2xl border border-line bg-white flex flex-col items-center text-center gap-1"
                    >
                      <CharacterPin
                        avatarId={st.avatar_id}
                        displayName={st.display_name}
                        grade={st.grade}
                        elevationM={st.elevation_m}
                        size="md"
                        hideLabel
                      />
                      <div className="text-xs font-bold text-stone-900 truncate max-w-full mt-1">
                        {st.display_name}
                      </div>
                      <div className="text-[11px] text-stone-500">
                        {st.classLabel || `${st.grade} клас`} •{' '}
                        <span className="font-mono font-semibold">{st.elevation_m ?? 0} м</span>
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
