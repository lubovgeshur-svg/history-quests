import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronDown,
  ClipboardList,
  Disc3,
  Home,
  Map,
  Monitor,
  Plus,
  X,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { CLIO_SUBJECTS, formatGradeLabel, generateJoinCode, shortSubjectTag } from '../lib/clioSession';
import {
  normalizeTeacherNav,
  pushTeacherNavToUrl,
  readTeacherNavFromUrl,
} from '../lib/teacherNav';
import { BUILTIN_LESSON_PACKS } from '../data/builtinLessons';
import TeacherHomeTab from './teacher/TeacherHomeTab';
import TeacherJournalTab from './TeacherJournalTab';
import TeacherActivitiesTab from './TeacherActivitiesTab';
import TeacherWorldProjectorTab from './world/TeacherWorldProjectorTab';
import ClassWheelOfChoice from './projector/ClassWheelOfChoice';
import ChronoExpeditionGame from './ChronoExpeditionGame';
import ChronoStormGame from './ChronoStormGame';
import BastionDuelGame from './BastionDuelGame';
import ChronoFlightGame from './ChronoFlightGame';
import LessonCoverBanner from './LessonCoverBanner';

const TEACHER_TABS = [
  { key: 'home', label: 'Головна', shortLabel: 'Головна', Icon: Home },
  { key: 'lessons', label: 'Уроки та ігри', shortLabel: 'Уроки', Icon: BookOpen },
  { key: 'journal', label: 'Журнал', shortLabel: 'Журнал', Icon: ClipboardList },
  { key: 'projector', label: 'Проєктор', shortLabel: 'Проєктор', Icon: Monitor },
];

const PROJECTOR_TOOLS = [
  { key: 'map', label: '3D-карта', Icon: Map },
  { key: 'wheel', label: 'Колесо вибору', Icon: Disc3 },
  { key: 'presentations', label: 'Готові уроки', Icon: BookOpen },
];

export default function TeacherDashboard({
  teacherId,
  quests,
  onToggleQuest,
  onOpenQuest,
  onEditQuest,
  onCreateQuest,
  onOpenProjector,
  onStartLive,
  onOpenWarmup,
  onOpenWarmupProjector,
}) {
  const [nav, setNav] = useState(() => readTeacherNavFromUrl());
  const [classes, setClasses] = useState([]);
  const [loadingClasses, setLoadingClasses] = useState(true);
  const [classesRefreshKey, setClassesRefreshKey] = useState(0);
  const [classMenuOpen, setClassMenuOpen] = useState(false);
  const [journalUnsyncedNonce, setJournalUnsyncedNonce] = useState(0);
  const [newAssessmentNonce, setNewAssessmentNonce] = useState(0);

  // Глобальна модалка створення нового класу
  const [createClassOpen, setCreateClassOpen] = useState(false);
  const [newClass, setNewClass] = useState({ name: '6 клас', grade: 6, subject: CLIO_SUBJECTS[0] });
  const [creatingClass, setCreatingClass] = useState(false);
  const [createClassError, setCreateClassError] = useState('');

  const dropdownRef = useRef(null);

  // Синхронізуємо початковий стан у URL (щоб F5 завжди зберігав точний екран)
  useEffect(() => {
    const synced = pushTeacherNavToUrl(nav, { replace: true });
    setNav((prev) =>
      prev.tab === synced.tab &&
      prev.sub === synced.sub &&
      prev.classId === synced.classId &&
      prev.game === synced.game
        ? prev
        : synced
    );
  }, []);

  // Підтримка кнопки браузера «← Назад» / «Вперед»
  useEffect(() => {
    function handlePopState() {
      if (window.location.pathname !== '/') return;
      setNav(readTeacherNavFromUrl());
    }
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Закриття dropdown класу по кліку поза ним або Escape
  useEffect(() => {
    if (!classMenuOpen && !createClassOpen) return undefined;
    function onDocClick(e) {
      if (classMenuOpen && dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setClassMenuOpen(false);
      }
    }
    function onKey(e) {
      if (e.key === 'Escape') {
        setClassMenuOpen(false);
        if (createClassOpen && !creatingClass) setCreateClassOpen(false);
      }
    }
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKey);
    };
  }, [classMenuOpen, createClassOpen, creatingClass]);

  const applyNav = useCallback((patch, options = {}) => {
    setNav((prev) => {
      const merged = normalizeTeacherNav({ ...prev, ...patch });
      return pushTeacherNavToUrl(merged, options);
    });
  }, []);

  const selectTab = useCallback(
    (nextTab) => {
      const defaultSub =
        nextTab === 'lessons' ? 'topics' : nextTab === 'projector' ? 'map' : '';
      applyNav({ tab: nextTab, sub: defaultSub, game: '' });
    },
    [applyNav]
  );

  const selectSub = useCallback(
    (nextSub) => {
      applyNav({ sub: nextSub, game: '' });
    },
    [applyNav]
  );

  const selectClass = useCallback(
    (nextClassId) => {
      applyNav({ classId: nextClassId, game: '' });
      setClassMenuOpen(false);
    },
    [applyNav]
  );

  const openArcadeGame = useCallback(
    (gameKey) => {
      applyNav({ game: gameKey }, { replace: false });
    },
    [applyNav]
  );

  const closeArcadeGame = useCallback(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.has('game')) {
        window.history.back();
        return;
      }
    } catch {
      // Фолбек нижче
    }
    applyNav({ game: '' }, { replace: true });
  }, [applyNav]);

  // Завантаження списку класів учителя (Single Source of Truth)
  const loadClasses = useCallback(async () => {
    if (!teacherId) return;
    setLoadingClasses(true);
    try {
      const { data, error } = await supabase
        .from('clio_classes')
        .select('id, teacher_id, name, grade, subject, join_code')
        .eq('teacher_id', teacherId)
        .order('grade', { ascending: true });
      if (error) throw error;
      const list = data || [];
      setClasses(list);
      setNav((prev) => {
        const exists = prev.classId && list.some((c) => c.id === prev.classId);
        const targetClassId = exists ? prev.classId : list[0]?.id || '';
        if (targetClassId === prev.classId) return prev;
        return pushTeacherNavToUrl({ ...prev, classId: targetClassId }, { replace: true });
      });
    } catch {
      // Залишаємо попередній список
    } finally {
      setLoadingClasses(false);
    }
  }, [teacherId]);

  useEffect(() => {
    loadClasses();
  }, [loadClasses]);

  const activeClass = useMemo(
    () => classes.find((c) => c.id === nav.classId) || classes[0] || null,
    [classes, nav.classId]
  );

  const activeClassId = activeClass?.id || '';

  const formatClassBadge = useCallback((cls) => {
    if (!cls) return 'Оберіть клас';
    const gradeLabel = formatGradeLabel(cls.grade) || cls.name;
    const subj = shortSubjectTag(cls.subject);
    return subj ? `${gradeLabel} · ${subj}` : gradeLabel;
  }, []);

  async function generateUniqueCode(grade) {
    for (let i = 0; i < 10; i += 1) {
      const candidate = generateJoinCode(grade);
      const { data } = await supabase
        .from('clio_classes')
        .select('id')
        .eq('join_code', candidate)
        .maybeSingle();
      if (!data) return candidate;
    }
    return generateJoinCode(grade);
  }

  async function handleCreateClass(e) {
    e.preventDefault();
    const cleanName = String(newClass.name || '').trim();
    if (!cleanName || creatingClass) return;
    setCreatingClass(true);
    setCreateClassError('');
    try {
      const joinCode = await generateUniqueCode(newClass.grade);
      const { data, error: insErr } = await supabase
        .from('clio_classes')
        .insert({
          teacher_id: teacherId,
          name: cleanName,
          grade: Number(newClass.grade),
          subject: newClass.subject,
          join_code: joinCode,
        })
        .select('id, teacher_id, name, grade, subject, join_code')
        .single();
      if (insErr) throw insErr;
      setClasses((prev) => [...prev, data].sort((a, b) => a.grade - b.grade));
      setClassesRefreshKey((k) => k + 1);
      setCreateClassOpen(false);
      setNewClass({ name: `${newClass.grade} клас`, grade: newClass.grade, subject: newClass.subject });
      applyNav({ classId: data.id }, { replace: true });
    } catch (err) {
      setCreateClassError(err?.message || 'Не вдалося створити клас.');
    } finally {
      setCreatingClass(false);
    }
  }

  function handleClassesUpdated(nextList) {
    const sorted = [...(nextList || [])].sort((a, b) => a.grade - b.grade);
    setClasses(sorted);
    setClassesRefreshKey((k) => k + 1);
    const stillExists = nav.classId && sorted.some((c) => c.id === nav.classId);
    if (!stillExists) {
      applyNav({ classId: sorted[0]?.id || '' }, { replace: true });
    }
  }

  const readyLessons = useMemo(
    () => BUILTIN_LESSON_PACKS.filter((p) => p?.meta?.cover),
    []
  );

  return (
    <div className="space-y-4 pb-20 md:pb-4">
      {/* Рівень 1: 3 головні вкладки + 1 глобальний перемикач класу */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div
          role="tablist"
          aria-label="Розділи кабінету учителя"
          className="hidden md:inline-flex p-1 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-sm gap-1"
        >
          {TEACHER_TABS.map(({ key, label, Icon }) => {
            const active = nav.tab === key;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => selectTab(key)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition ${
                  active
                    ? 'bg-emerald-600 dark:bg-emerald-500 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-50 hover:bg-slate-100 dark:hover:bg-slate-700/60'
                }`}
              >
                <Icon size={17} strokeWidth={1.75} />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* Глобальний випадаючий список класу */}
        <div className="relative ml-auto" ref={dropdownRef}>
          <button
            type="button"
            aria-haspopup="listbox"
            aria-expanded={classMenuOpen}
            onClick={() => setClassMenuOpen((o) => !o)}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-emerald-400 dark:hover:border-emerald-500/60 text-sm font-semibold text-slate-900 dark:text-slate-50 shadow-sm transition"
          >
            <span className="max-w-[200px] truncate">
              {loadingClasses ? 'Завантаження…' : activeClass ? formatClassBadge(activeClass) : 'Додати клас'}
            </span>
            <ChevronDown
              size={16}
              strokeWidth={1.75}
              className={`text-slate-500 dark:text-slate-400 transition-transform ${
                classMenuOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {classMenuOpen && (
            <div
              role="listbox"
              aria-label="Вибір класу"
              className="absolute right-0 mt-1.5 w-64 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-xl z-40 py-1.5"
            >
              {classes.length === 0 ? (
                <div className="px-3.5 py-2.5 text-xs text-slate-500 dark:text-slate-400">
                  Класів ще немає
                </div>
              ) : (
                <div className="max-h-72 overflow-y-auto">
                  {classes.map((cls) => {
                    const selected = cls.id === activeClassId;
                    return (
                      <button
                        key={cls.id}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        onClick={() => selectClass(cls.id)}
                        className={`w-full px-3.5 py-2 text-left text-sm flex items-center justify-between gap-2 transition ${
                          selected
                            ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold'
                            : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/60'
                        }`}
                      >
                        <span className="truncate">{formatClassBadge(cls)}</span>
                        {selected && <Check size={15} strokeWidth={2} className="shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="my-1 border-t border-slate-200 dark:border-slate-700" />
              <button
                type="button"
                onClick={() => {
                  setClassMenuOpen(false);
                  setCreateClassError('');
                  setNewClass({ name: '6 клас', grade: 6, subject: CLIO_SUBJECTS[0] });
                  setCreateClassOpen(true);
                }}
                className="w-full px-3.5 py-2 text-left text-sm font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 flex items-center gap-2 transition"
              >
                <Plus size={15} strokeWidth={2} />
                <span>Новий клас</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Вміст обраної вкладки */}
      {nav.tab === 'home' ? (
        <TeacherHomeTab
          teacherId={teacherId}
          activeClass={activeClass}
          onOpenLessons={() => applyNav({ tab: 'lessons', sub: 'topics', game: '' })}
          onNewAssessment={() => {
            setNewAssessmentNonce((n) => n + 1);
            applyNav({ tab: 'lessons', sub: 'assessments', game: '' });
          }}
          onLaunchLiveGame={() => applyNav({ tab: 'lessons', sub: 'games', game: '' })}
          onOpenJournalUnsynced={() => {
            setJournalUnsyncedNonce((n) => n + 1);
            applyNav({ tab: 'journal', sub: '', game: '' });
          }}
          onOpenJournal={() => applyNav({ tab: 'journal', sub: '', game: '' })}
          onRequestCreateClass={() => {
            setCreateClassError('');
            setNewClass({ name: '6 клас', grade: 6, subject: CLIO_SUBJECTS[0] });
            setCreateClassOpen(true);
          }}
        />
      ) : nav.tab === 'journal' ? (
        <TeacherJournalTab
          teacherId={teacherId}
          quests={quests}
          globalClass={activeClass}
          classesRefreshKey={classesRefreshKey}
          openUnsyncedNonce={journalUnsyncedNonce}
        />
      ) : nav.tab === 'lessons' ? (
        <TeacherActivitiesTab
          teacherId={teacherId}
          quests={quests}
          subTab={nav.sub || 'topics'}
          onChangeSubTab={selectSub}
          externalClasses={classes}
          selectedClassId={activeClassId}
          onSelectClassId={selectClass}
          onClassesUpdated={handleClassesUpdated}
          openNewAssessmentNonce={newAssessmentNonce}
          onRequestCreateClass={() => {
            setCreateClassError('');
            setNewClass({ name: '6 клас', grade: 6, subject: CLIO_SUBJECTS[0] });
            setCreateClassOpen(true);
          }}
          onLaunchArcade={openArcadeGame}
          onToggleQuest={onToggleQuest}
          onOpenQuest={onOpenQuest}
          onEditQuest={onEditQuest}
          onCreateQuest={onCreateQuest}
          onOpenProjector={onOpenProjector}
          onStartLive={onStartLive}
          onOpenWarmup={onOpenWarmup}
          onOpenWarmupProjector={onOpenWarmupProjector}
        />
      ) : (
        <div className="space-y-4">
          {/* Рівень 2 (Проєктор): 3 чисті інструменти для дошки */}
          <div className="inline-flex flex-wrap p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 gap-1">
            {PROJECTOR_TOOLS.map(({ key, label, Icon }) => {
              const active = (nav.sub || 'map') === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => selectSub(key)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition ${
                    active
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-50 shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-50'
                  }`}
                >
                  <Icon size={15} strokeWidth={1.75} />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {(nav.sub || 'map') === 'wheel' ? (
            <ClassWheelOfChoice
              teacherId={teacherId}
              globalGrade={activeClass?.grade ?? null}
              globalClassId={activeClassId}
            />
          ) : (nav.sub || 'map') === 'presentations' ? (
            <section className="clio-surface p-4 sm:p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-50">
                <BookOpen size={16} strokeWidth={1.75} className="text-emerald-600 dark:text-emerald-400" />
                <span>Готові уроки</span>
              </div>
              {readyLessons.length === 0 ? (
                <p className="text-sm text-slate-600 dark:text-slate-300 py-4">
                  Поки немає готових уроків для показу на дошці.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {readyLessons.map((pack) => (
                    <div
                      key={pack.meta.id}
                      className="group rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 overflow-hidden shadow-sm flex flex-col"
                    >
                      <LessonCoverBanner
                        src={pack.meta.cover}
                        title={pack.meta.title}
                        paragraph={pack.meta.paragraph}
                        grade={pack.meta.grade}
                        variant="card"
                      />
                      <div className="p-3.5 flex flex-col justify-between gap-2.5 flex-1">
                        <div className="space-y-0.5">
                          <div className="text-sm font-bold text-slate-900 dark:text-slate-50 leading-snug">
                            {pack.meta.title}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {pack.meta.subject} · {pack.meta.grade} клас
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onOpenProjector?.(pack.meta.id)}
                          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white text-xs font-semibold transition"
                        >
                          <Monitor size={14} strokeWidth={1.75} />
                          <span>Запустити на проєкторі</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          ) : (
            <TeacherWorldProjectorTab
              teacherId={teacherId}
              globalClassId={activeClassId}
            />
          )}
        </div>
      )}

      {/* Аркадні ігри (стан ?game= у URL, тож браузерна кнопка «Назад» повертає на попередній екран) */}
      {nav.game === 'flight' && (
        <ChronoFlightGame
          mode="projector"
          activeClassId={activeClassId}
          activeClass={activeClass}
          onClose={closeArcadeGame}
        />
      )}
      {nav.game === 'duel' && (
        <BastionDuelGame
          mode="projector"
          teacherId={teacherId}
          activeClassId={activeClassId}
          activeClass={activeClass}
          onClose={closeArcadeGame}
        />
      )}
      {nav.game === 'storm' && (
        <ChronoStormGame
          mode="projector"
          activeClassId={activeClassId}
          activeClass={activeClass}
          onClose={closeArcadeGame}
        />
      )}
      {nav.game === 'expedition' && (
        <ChronoExpeditionGame
          activeClassId={activeClassId}
          activeClass={activeClass}
          onClose={closeArcadeGame}
        />
      )}

      {/* Модалка створення нового класу з глобального меню */}
      {createClassOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => !creatingClass && setCreateClassOpen(false)}
        >
          <form
            onSubmit={handleCreateClass}
            onClick={(e) => e.stopPropagation()}
            className="clio-surface shadow-xl max-w-sm w-full p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
                Новий клас
              </h2>
              <button
                type="button"
                aria-label="Закрити"
                onClick={() => !creatingClass && setCreateClassOpen(false)}
                className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
              >
                <X size={16} strokeWidth={1.75} />
              </button>
            </div>

            {createClassError && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-xs text-rose-700 dark:text-rose-300">
                {createClassError}
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Паралель
                </label>
                <select
                  value={newClass.grade}
                  onChange={(e) => {
                    const g = Number(e.target.value);
                    setNewClass((prev) => ({ ...prev, grade: g, name: `${g} клас` }));
                  }}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50"
                >
                  {[5, 6, 7, 8, 9, 10, 11].map((g) => (
                    <option key={g} value={g}>
                      {g} клас
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Предмет
                </label>
                <select
                  value={newClass.subject}
                  onChange={(e) => setNewClass((prev) => ({ ...prev, subject: e.target.value }))}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50"
                >
                  {CLIO_SUBJECTS.map((subj) => (
                    <option key={subj} value={subj}>
                      {subj}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Назва класу
                </label>
                <input
                  required
                  value={newClass.name}
                  onChange={(e) => setNewClass((prev) => ({ ...prev, name: e.target.value }))}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={creatingClass}
                onClick={() => setCreateClassOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Скасувати
              </button>
              <button
                type="submit"
                disabled={creatingClass}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold transition"
              >
                {creatingClass ? 'Створюємо…' : 'Створити'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Мобільна нижня панель: 4 вкладки */}
      <nav
        aria-label="Навігація кабінету учителя"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-slate-800/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-700 grid grid-cols-4"
      >
        {TEACHER_TABS.map(({ key, label, shortLabel, Icon }) => {
          const active = nav.tab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => selectTab(key)}
              className={`py-2.5 px-2 flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition ${
                active
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon size={20} strokeWidth={1.75} />
              <span className="truncate max-w-full">{shortLabel || label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
