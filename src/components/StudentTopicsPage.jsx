import { useEffect, useState } from 'react';
import { ArrowLeft, Gamepad2, Lock } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { extractGradeNumber, formatGradeLabel } from '../lib/clioSession';
import { getGradeTone, resolveGrade12 } from '../lib/grading';
import { WARMUPS_REGISTRY } from '../data/warmupsRegistry';
import WarmupsSection from './WarmupsSection';

const SUB_TABS = [
  { key: 'lessons', label: 'Уроки' },
  { key: 'warmups', label: 'Розминки' },
  { key: 'games', label: 'Ігри' },
];

export default function StudentTopicsPage({
  studentSession,
  initialTab = 'lessons',
  onOpenLesson,
  onOpenWarmup,
  onGoLiveJoin,
  onJoinLiveByPin,
}) {
  const [subTab, setSubTab] = useState(initialTab);
  const [topics, setTopics] = useState([]);
  const [packIds, setPackIds] = useState(() => new Set());
  const [progressByTopic, setProgressByTopic] = useState({});
  const [liveSessions, setLiveSessions] = useState([]);
  const [activeTopic, setActiveTopic] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const studentGrade = extractGradeNumber(studentSession.grade || studentSession.className);
  const gradeLabel = formatGradeLabel(studentGrade);
  const hasWarmups = studentGrade
    ? WARMUPS_REGISTRY.some((w) => Number(w.grade) === studentGrade)
    : WARMUPS_REGISTRY.length > 0;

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
        supabase.from('clio_lesson_packs').select('topic_id'),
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

      setTopics(visibleTopics);
      setPackIds(new Set((pRes.data || []).map((p) => p.topic_id)));
      setProgressByTopic(prMap);
      setLiveSessions(liveRes.data || []);
    } catch (e) {
      setError(e?.message || 'Не вдалося завантажити дані.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, [studentSession.classId, studentGrade]);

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
      {/* Чистий segmented-перемикач: Уроки | Розминки | Ігри */}
      <div
        role="tablist"
        aria-label="Розділи завдань"
        className="grid grid-cols-3 p-1 rounded-2xl bg-slate-200/75 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 gap-1"
      >
        {SUB_TABS.map((t) => {
          const active = subTab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSubTab(t.key)}
              className={`min-h-[42px] rounded-xl text-sm font-semibold transition ${
                active
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-50 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {t.label}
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

              if (!topic.is_unlocked) {
                return (
                  <div
                    key={topic.id}
                    aria-disabled="true"
                    className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800/50 p-4 flex items-center justify-between gap-3 opacity-70"
                  >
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
                );
              }

              return (
                <div
                  key={topic.id}
                  className="clio-surface p-4 flex items-center justify-between gap-3"
                >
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
              );
            })}
          </div>
        )
      )}

      {/* Вкладка 2: Розминки */}
      {subTab === 'warmups' && (
        hasWarmups ? (
          <WarmupsSection studentClean grade={studentGrade} onOpenWarmup={onOpenWarmup} />
        ) : (
          <div className="clio-surface p-8 text-center text-sm text-slate-600 dark:text-slate-300">
            Для твого класу поки немає розминок.
          </div>
        )
      )}

      {/* Вкладка 3: Ігри (без важкого 16:9 банера) */}
      {subTab === 'games' && (
        loading ? (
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
          <div className="clio-surface p-8 text-center space-y-4">
            <div className="mx-auto w-11 h-11 rounded-2xl bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-300 flex items-center justify-center">
              <Gamepad2 size={20} strokeWidth={1.75} />
            </div>
            <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
              Зараз активних ігор немає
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
        )
      )}
    </div>
  );
}
