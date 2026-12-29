import { useEffect, useState } from 'react';
import { ArrowLeft, Gamepad2, Lock, Plane, Swords, Zap } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { extractGradeNumber, formatGradeLabel } from '../lib/clioSession';
import { getGradeTone, resolveGrade12 } from '../lib/grading';
import { fetchStormPacksForGrade } from '../utils/stormAdapter';
import { BUILTIN_LESSON_BY_ID, getBuiltinLessonsForGrade } from '../data/builtinLessons';
import WarmupsSection from './WarmupsSection';
import LessonCoverBanner from './LessonCoverBanner';
import ChronoStormGame from './ChronoStormGame';
import BastionDuelGame from './BastionDuelGame';
import ChronoFlightGame from './ChronoFlightGame';
import StudentAssessmentsSection from './student/StudentAssessmentsSection';

const SUB_TABS = [
  { key: 'lessons', label: 'Уроки' },
  { key: 'warmups', label: 'Розминки' },
  { key: 'games', label: 'Ігри' },
  { key: 'assessments', label: 'Контрольні' },
];

export default function StudentTopicsPage({
  studentSession,
  initialTab = 'lessons',
  onElevationAwarded,
  onOpenLesson,
  onOpenWarmup,
  onGoLiveJoin,
  onJoinLiveByPin,
}) {
  const [subTab, setSubTab] = useState(initialTab);

  useEffect(() => {
    setSubTab(initialTab);
  }, [initialTab]);
  const [topics, setTopics] = useState([]);
  const [packIds, setPackIds] = useState(() => new Set());
  const [packMetaByTopic, setPackMetaByTopic] = useState({});
  const [progressByTopic, setProgressByTopic] = useState({});
  const [liveSessions, setLiveSessions] = useState([]);
  const [stormPacks, setStormPacks] = useState([]);
  const [activeStormPack, setActiveStormPack] = useState(null);
  const [activeDuelPack, setActiveDuelPack] = useState(null);
  const [activeFlightPack, setActiveFlightPack] = useState(null);
  const [activeTopic, setActiveTopic] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [openAssessmentsCount, setOpenAssessmentsCount] = useState(0);

  const studentGrade = extractGradeNumber(studentSession.grade || studentSession.className);
  const gradeLabel = formatGradeLabel(studentGrade);

  async function loadData() {
    setLoading(true);
    setError('');
    try {
      const [tRes, pRes, prRes, liveRes] = await Promise.all([
        supabase
          .from('clio_topic_access')
          .select('id, class_id, topic_id, title, sort_order, is_unlocked, track_level, target_student_ids')
          .eq('class_id', studentSession.classId)
          .order('sort_order', { ascending: true }),
        supabase.from('clio_lesson_packs').select('topic_id, pack_json'),
        supabase
          .from('clio_lesson_progress')
          .select('topic_id, quiz_score, grade_12')
          .eq('student_id', studentSession.studentId),
        supabase
          .from('clio_live_sessions')
          .select('id, topic_id, mode, pin_code, status')
          .eq('class_id', studentSession.classId)
          .in('status', ['lobby', 'playing']),
      ]);

      let progressRows = prRes.data || [];
      if (prRes.error) {
        const fbRes = await supabase
          .from('clio_lesson_progress')
          .select('topic_id, quiz_score')
          .eq('student_id', studentSession.studentId);
        progressRows = fbRes.data || [];
      }

      if (tRes.error) setError(tRes.error.message);

      const visibleTopics = (tRes.data || []).filter(
        (t) =>
          t.target_student_ids === null ||
          !Array.isArray(t.target_student_ids) ||
          t.target_student_ids.includes(studentSession.studentId)
      );
      const prMap = {};
      progressRows.forEach((r) => {
        prMap[r.topic_id] = r;
      });

      const metaMap = {};
      Object.entries(BUILTIN_LESSON_BY_ID).forEach(([id, bp]) => {
        metaMap[id] = {
          cover: bp?.meta?.cover || null,
          paragraph: bp?.meta?.paragraph || '',
          grade: bp?.meta?.grade ?? null,
          subject: bp?.meta?.subject || '',
        };
      });
      const fetchedPackIds = new Set();
      (pRes.data || []).forEach((p) => {
        fetchedPackIds.add(p.topic_id);
        const bp = BUILTIN_LESSON_BY_ID[p.topic_id];
        metaMap[p.topic_id] = {
          cover: p.pack_json?.meta?.cover || bp?.meta?.cover || null,
          paragraph: p.pack_json?.meta?.paragraph || bp?.meta?.paragraph || '',
          grade: p.pack_json?.meta?.grade ?? bp?.meta?.grade ?? null,
          subject: p.pack_json?.meta?.subject || bp?.meta?.subject || '',
        };
      });

      // Автоматично додаємо вбудовані уроки свого класу, якщо вчитель ще не додав їх у clio_topic_access
      const existingTopicIds = new Set(visibleTopics.map((t) => t.topic_id));
      const builtinForGrade = getBuiltinLessonsForGrade(studentGrade).filter(
        (bp) => bp?.meta?.id && !existingTopicIds.has(bp.meta.id)
      );
      const mergedTopics = [
        ...visibleTopics,
        ...builtinForGrade.map((bp, idx) => {
          fetchedPackIds.add(bp.meta.id);
          return {
            id: `builtin:${bp.meta.id}`,
            topic_id: bp.meta.id,
            title: bp.meta.title,
            sort_order: 1000 + idx,
            is_unlocked: true,
            track_level: 'standard',
            isBuiltin: true,
          };
        }),
      ];

      setTopics(mergedTopics);
      setPackIds(fetchedPackIds);
      setPackMetaByTopic(metaMap);
      setProgressByTopic(prMap);
      setLiveSessions(liveRes.data || []);

      // Тиха перевірка наявності відкритих контрольних для індикатора на вкладці
      try {
        const { count } = await supabase
          .from('clio_assessments')
          .select('id', { count: 'exact', head: true })
          .eq('class_id', studentSession.classId)
          .eq('status', 'open');
        if (typeof count === 'number') setOpenAssessmentsCount(count);
      } catch {
        // Не блокуємо завантаження уроків
      }
    } catch (e) {
      setError(e?.message || 'Не вдалося завантажити дані.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, [studentSession.classId, studentGrade]);

  useEffect(() => {
    if (subTab !== 'games') return undefined;
    let active = true;
    fetchStormPacksForGrade(studentGrade).then((list) => {
      if (active) setStormPacks(list);
    });
    return () => {
      active = false;
    };
  }, [subTab, studentGrade]);

  if (activeTopic) {
    return (
      <div className="space-y-4 max-w-2xl mx-auto">
        <button
          type="button"
          onClick={() => setActiveTopic(null)}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition"
        >
          <ArrowLeft size={16} strokeWidth={1.75} />
          <span>Назад</span>
        </button>

        <div className="clio-surface p-6 space-y-4">
          <div className="text-xs font-medium text-slate-600 dark:text-slate-300">
            {gradeLabel}
          </div>
          <h1 className="font-editorial text-2xl font-bold text-slate-900 dark:text-slate-50">
            {activeTopic.title}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Урок відкрито вчителем. Інтерактивні завдання скоро будуть додані.
          </p>
          <button
            type="button"
            onClick={() => setActiveTopic(null)}
            className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 text-white text-sm font-semibold transition"
          >
            До списку уроків
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 max-w-2xl mx-auto">
      {/* Чистий segmented-перемикач: Уроки | Контрольні | Розминки | Ігри */}
      <div
        role="tablist"
        aria-label="Розділи завдань"
        className="grid grid-cols-4 p-1 rounded-2xl bg-slate-200/75 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 gap-1"
      >
        {SUB_TABS.map((t) => {
          const active = subTab === t.key;
          const showDot = t.key === 'assessments' && openAssessmentsCount > 0;
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSubTab(t.key)}
              className={`min-h-[42px] px-1 rounded-xl text-xs sm:text-sm font-semibold transition inline-flex items-center justify-center gap-1 whitespace-nowrap ${
                active
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-50 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <span>{t.label}</span>
              {showDot && (
                <span
                  aria-label="Є відкрита контрольна"
                  className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0"
                />
              )}
            </button>
          );
        })}
      </div>

      {error && (
        <div
          role="alert"
          className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-500/40 text-sm text-rose-700 dark:text-rose-200"
        >
          {error}
        </div>
      )}

      {/* Вкладка 1: Уроки (максимум 3 елементи в картці: Назва + статус/бал + 1 кнопка) */}
      {subTab === 'lessons' && (
        loading ? (
          <div className="clio-surface p-8 text-center text-sm text-slate-600 dark:text-slate-300">
            Завантажуємо уроки…
          </div>
        ) : topics.length === 0 ? (
          <div className="clio-surface p-8 text-center text-sm text-slate-600 dark:text-slate-300">
            Поки що відкритих уроків немає.
          </div>
        ) : (
          <div className="space-y-3">
            {topics.map((topic) => {
              const prog = progressByTopic[topic.topic_id];
              const g12 = resolveGrade12(prog);
              const hasScore = g12 !== null;
              const tone = getGradeTone(g12);

              const topicMeta = packMetaByTopic[topic.topic_id] || {};
              const coverSrc = topicMeta.cover || null;

              if (!topic.is_unlocked) {
                return (
                  <div
                    key={topic.id}
                    aria-disabled="true"
                    className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800/50 overflow-hidden opacity-70"
                  >
                    {coverSrc && (
                      <LessonCoverBanner
                        src={coverSrc}
                        title={topic.title}
                        paragraph={topicMeta.paragraph}
                        grade={topicMeta.grade}
                        variant="card"
                      />
                    )}
                    <div className="p-4 flex items-center justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="text-sm sm:text-base font-semibold text-slate-600 dark:text-slate-300 truncate">
                          {topic.title}
                        </div>
                        <span className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                          <Lock size={12} strokeWidth={1.75} />
                          <span>Відкриє вчитель</span>
                        </span>
                      </div>
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={topic.id}
                  className="clio-surface group overflow-hidden"
                >
                  {coverSrc && (
                    <LessonCoverBanner
                      src={coverSrc}
                      title={topic.title}
                      paragraph={topicMeta.paragraph}
                      grade={topicMeta.grade}
                      variant="card"
                    />
                  )}
                  <div className="p-4 flex items-center justify-between gap-3">
                    <div className="min-w-0 space-y-1.5">
                      <div className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-50 leading-snug">
                        {topic.title}
                      </div>
                      <span
                        className={`inline-block text-xs font-mono font-bold px-2.5 py-0.5 rounded-full border ${
                          hasScore
                            ? tone.badgeCls
                            : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 border-transparent font-sans font-semibold'
                        }`}
                      >
                        {hasScore ? `${g12} / 12` : 'Нова'}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        if (packIds.has(topic.topic_id) && onOpenLesson) {
                          onOpenLesson(topic.topic_id, topic.track_level || 'standard');
                        } else {
                          setActiveTopic(topic);
                        }
                      }}
                      className="shrink-0 min-h-[42px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white text-sm font-semibold transition"
                    >
                      {hasScore ? 'Перепройти' : 'Почати'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )
      )}

      {/* Вкладка 2: Контрольні роботи */}
      {subTab === 'assessments' && (
        <StudentAssessmentsSection
          studentSession={studentSession}
          onActiveCountChange={setOpenAssessmentsCount}
        />
      )}

      {/* Вкладка 3: Розминки */}
      {subTab === 'warmups' && (
        <WarmupsSection
          studentClean
          grade={studentGrade}
          progressByTopic={progressByTopic}
          onOpenWarmup={onOpenWarmup}
          emptyText="Для твого класу поки немає розминок."
        />
      )}

      {/* Вкладка 3: Ігри (живі ігри + аркада «Хроно-Шторм» Соло) */}
      {subTab === 'games' && (
        <div className="space-y-4">
          {loading ? (
            <div className="clio-surface p-8 text-center text-sm text-slate-600 dark:text-slate-300">
              Перевіряємо активні ігри…
            </div>
          ) : liveSessions.length > 0 ? (
            <div className="space-y-3">
              {liveSessions.map((ls) => (
                <div
                  key={ls.id}
                  className="clio-surface p-4 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-50">
                      {ls.mode === 'boss' ? 'Спільний Бос теми' : 'Командна вежа'}
                    </div>
                    <div className="text-xs font-mono font-semibold text-amber-600 dark:text-amber-400">
                      PIN: {ls.pin_code}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onJoinLiveByPin?.(ls.pin_code)}
                    className="shrink-0 min-h-[42px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white text-sm font-semibold transition"
                  >
                    Увійти
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="clio-surface p-6 text-center space-y-3">
              <div className="mx-auto w-10 h-10 rounded-2xl bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-300 flex items-center justify-center">
                <Gamepad2 size={19} strokeWidth={1.75} />
              </div>
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                Зараз активних живих ігор немає
              </p>
              {onGoLiveJoin && (
                <button
                  type="button"
                  onClick={onGoLiveJoin}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-900 dark:text-slate-50 text-sm font-semibold transition"
                >
                  Увійти за PIN
                </button>
              )}
            </div>
          )}

          {/* Аркадні екшн-ігри (Соло): «Хроно-Шторм» та «Дуель Бастіонів» */}
          {stormPacks.length > 0 && (
            <section className="space-y-2.5 pt-1">
              <div className="flex items-center gap-2 px-1">
                <Zap size={16} strokeWidth={1.75} className="text-amber-600 dark:text-amber-400" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-50">
                  Тренувальні ігри (Соло)
                </h2>
              </div>
              <div className="space-y-2.5">
                {stormPacks.map((entry) => (
                  <div
                    key={entry.topicId}
                    className="clio-surface p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="w-full min-w-0 space-y-1 sm:flex-1">
                      <div className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-50 leading-snug break-words">
                        {entry.title}
                      </div>
                      <span className="inline-block text-xs font-medium text-slate-600 dark:text-slate-300">
                        {entry.kindLabel} · {entry.stormWaveCount} завдань
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 w-full sm:flex sm:w-auto sm:shrink-0">
                      <button
                        type="button"
                        onClick={() => setActiveFlightPack(entry.pack)}
                        className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-2.5 sm:px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white text-xs sm:text-sm font-semibold transition"
                      >
                        <Plane size={14} strokeWidth={1.75} className="shrink-0" />
                        <span>Політ</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveDuelPack(entry.pack)}
                        className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-2.5 sm:px-3 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 dark:bg-amber-500 dark:hover:bg-amber-400 text-white text-xs sm:text-sm font-semibold transition"
                      >
                        <Swords size={14} strokeWidth={1.75} className="shrink-0" />
                        <span>Дуель</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveStormPack(entry.pack)}
                        className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-2.5 sm:px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 dark:bg-sky-500 dark:hover:bg-sky-400 text-white text-xs sm:text-sm font-semibold transition"
                      >
                        <Zap size={14} strokeWidth={1.75} className="shrink-0" />
                        <span>Шторм</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {activeStormPack && (
        <ChronoStormGame
          mode="solo"
          initialPack={activeStormPack}
          studentSession={studentSession}
          onElevationAwarded={onElevationAwarded}
          onClose={() => {
            setActiveStormPack(null);
            loadData();
          }}
        />
      )}

      {activeDuelPack && (
        <BastionDuelGame
          mode="solo"
          initialPack={activeDuelPack}
          studentSession={studentSession}
          onElevationAwarded={onElevationAwarded}
          onClose={() => {
            setActiveDuelPack(null);
            loadData();
          }}
        />
      )}

      {activeFlightPack && (
        <ChronoFlightGame
          mode="solo"
          initialPack={activeFlightPack}
          studentSession={studentSession}
          onElevationAwarded={onElevationAwarded}
          onClose={() => {
            setActiveFlightPack(null);
            loadData();
          }}
        />
      )}
    </div>
  );
}
