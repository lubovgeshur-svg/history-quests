import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  Eye,
  Gamepad2,
  Lock,
  RefreshCw,
  X,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { extractGradeNumber, formatGradeLabel } from '../lib/clioSession';
import WarmupsSection from './WarmupsSection';

export default function StudentTopicsPage({
  studentSession,
  onOpenLesson,
  onOpenWarmup,
  onGoLiveJoin,
  onOpenTeacherLogin,
}) {
  const [topics, setTopics] = useState([]);
  const [quests, setQuests] = useState([]);
  const [packIds, setPackIds] = useState(() => new Set());
  const [progressByTopic, setProgressByTopic] = useState({});
  const [activeTopic, setActiveTopic] = useState(null);
  const [questNotice, setQuestNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const studentGrade = extractGradeNumber(studentSession.grade || studentSession.className);
  const gradeLabel = formatGradeLabel(studentGrade);

  async function loadTopics() {
    setLoading(true);
    setError('');
    try {
      const questsQuery = studentGrade
        ? supabase
            .from('quests')
            .select('id, title, grade, subject, description, is_active, settings')
            .eq('grade', studentGrade)
            .eq('is_active', true)
        : Promise.resolve({ data: [] });

      const [tRes, pRes, prRes, qRes] = await Promise.all([
        supabase
          .from('clio_topic_access')
          .select('id, class_id, topic_id, title, sort_order, is_unlocked, track_level, target_student_ids')
          .eq('class_id', studentSession.classId)
          .order('sort_order', { ascending: true }),
        supabase.from('clio_lesson_packs').select('topic_id'),
        supabase
          .from('clio_lesson_progress')
          .select('topic_id, quiz_score, badge, teacher_badge')
          .eq('student_id', studentSession.studentId),
        questsQuery,
      ]);

      if (tRes.error) setError(tRes.error.message);
      const visibleTopics = (tRes.data || []).filter(
        (t) =>
          t.target_student_ids === null ||
          !Array.isArray(t.target_student_ids) ||
          t.target_student_ids.includes(studentSession.studentId)
      );
      const prMap = {};
      (prRes.data || []).forEach((r) => {
        prMap[r.topic_id] = r;
      });

      setTopics(visibleTopics);
      setQuests(qRes.data || []);
      setPackIds(new Set((pRes.data || []).map((p) => p.topic_id)));
      setProgressByTopic(prMap);
    } catch (e) {
      setError(e?.message || 'Не вдалося завантажити уроки. Перевір з’єднання.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadTopics();
  }, [studentSession.classId, studentGrade]);

  if (activeTopic) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => setActiveTopic(null)}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-400 hover:text-slate-100 transition"
        >
          <ArrowLeft size={16} strokeWidth={1.75} />
          <span>До завдань</span>
        </button>

        <div className="clio-dark-card p-6 sm:p-7 space-y-5">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-400/10 text-emerald-400 border border-emerald-400/25 font-semibold">
              <Eye size={13} strokeWidth={1.75} />
              <span>Відкрито</span>
            </span>
            <span className="px-2.5 py-1 rounded-full bg-[#060E0B] border border-emerald-500/15 text-slate-400 font-mono">
              {activeTopic.topic_id}
            </span>
          </div>
          <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-slate-50 leading-tight">
            {activeTopic.title}
          </h1>
          <p className="text-sm text-slate-400 leading-relaxed max-w-xl">
            Урок активовано для {gradeLabel || 'твого класу'}. Інтерактивні завдання цієї теми вже готові до підключення.
          </p>
          <button
            type="button"
            onClick={() => setActiveTopic(null)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-sm font-bold transition"
          >
            <ArrowLeft size={16} strokeWidth={1.75} />
            <span>Повернутися до завдань</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Привітання */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-slate-50 tracking-tight">
            Привіт, {studentSession.displayName}
          </h1>
          <p className="text-sm text-slate-400">
            {gradeLabel}
            {studentSession.subject ? ` • ${studentSession.subject}` : ''}
            {studentSession.joinCode ? (
              <>
                {' '}• Код:{' '}
                <span className="font-mono font-semibold text-slate-200">
                  {studentSession.joinCode}
                </span>
              </>
            ) : null}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {onGoLiveJoin && (
            <button
              type="button"
              onClick={onGoLiveJoin}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs sm:text-sm font-bold transition"
            >
              <Gamepad2 size={16} strokeWidth={1.75} />
              <span>Жива гра</span>
            </button>
          )}
          <button
            type="button"
            onClick={loadTopics}
            aria-label="Оновити уроки"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0D1915] border border-emerald-500/15 hover:bg-emerald-500/10 text-xs font-medium text-slate-300 transition"
          >
            <RefreshCw size={14} strokeWidth={1.75} />
            <span className="hidden sm:inline">Оновити</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/25 text-sm text-rose-300">
          {error}
        </div>
      )}

      {/* Блок 1: Актуальні уроки від вчителя */}
      <section className="space-y-3.5">
        <h2 className="font-editorial text-lg font-bold text-slate-50">
          Актуальні уроки від вчителя
        </h2>

        {loading ? (
          <div className="clio-dark-card p-8 text-center text-sm text-slate-400">
            Завантажуємо уроки…
          </div>
        ) : topics.length === 0 ? (
          <div className="clio-dark-card p-8 text-center space-y-2">
            <div className="mx-auto w-11 h-11 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center">
              <BookOpen size={20} strokeWidth={1.75} />
            </div>
            <div className="font-semibold text-slate-100">Тем ще немає</div>
            <p className="text-sm text-slate-400 max-w-md mx-auto">
              Коли вчитель додасть і відкриє теми для {gradeLabel || 'твого класу'}, вони з’являться тут.
            </p>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 gap-4">
            {topics.map((topic, index) => {
              const prog = progressByTopic[topic.topic_id];
              if (topic.is_unlocked) {
                return (
                  <div
                    key={topic.id}
                    className="clio-dark-card p-5 flex flex-col justify-between gap-5 hover:border-amber-400/35 transition"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-400">
                          Тема {index + 1}
                        </span>
                        <div className="flex items-center gap-2">
                          {prog?.quiz_score !== null && prog?.quiz_score !== undefined && (
                            <span className="text-xs font-bold font-mono text-emerald-400">
                              {prog.quiz_score}%
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-400/10 text-emerald-400 border border-emerald-400/20">
                            <Eye size={12} strokeWidth={1.75} />
                            <span>Відкрито</span>
                          </span>
                        </div>
                      </div>
                      <h3 className="font-editorial text-lg font-bold text-slate-50 leading-snug">
                        {topic.title}
                      </h3>
                      {prog?.teacher_badge && (
                        <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-400">
                          <Award size={14} strokeWidth={1.75} />
                          <span>{prog.teacher_badge}</span>
                        </div>
                      )}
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
                      className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-sm font-bold transition"
                    >
                      <span>Почати</span>
                      <ArrowRight size={16} strokeWidth={1.75} />
                    </button>
                  </div>
                );
              }

              return (
                <div
                  key={topic.id}
                  aria-disabled="true"
                  className="rounded-2xl border border-emerald-500/10 bg-[#0A1411] p-5 flex flex-col justify-between gap-4 opacity-65 select-none cursor-not-allowed"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-slate-500">
                        Тема {index + 1}
                      </span>
                      <Lock size={15} strokeWidth={1.75} className="text-slate-500" />
                    </div>
                    <h3 className="font-editorial text-lg font-bold text-slate-400 leading-snug">
                      {topic.title}
                    </h3>
                  </div>
                  <div className="text-xs font-medium text-slate-500 inline-flex items-center gap-1.5">
                    <Lock size={12} strokeWidth={1.75} />
                    <span>Відкриє вчитель на уроці</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Блок 2: Квести мого класу */}
      {quests.length > 0 && (
        <section className="space-y-3.5">
          <h2 className="font-editorial text-lg font-bold text-slate-50">
            Квести мого класу ({gradeLabel})
          </h2>

          {questNotice && (
            <div className="p-4 rounded-2xl bg-amber-400/10 border border-amber-400/25 text-xs sm:text-sm text-amber-200 flex flex-wrap items-center justify-between gap-3">
              <span className="flex-1 min-w-[200px]">{questNotice}</span>
              <div className="flex items-center gap-2">
                {onOpenTeacherLogin && (
                  <button
                    type="button"
                    onClick={onOpenTeacherLogin}
                    className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold transition"
                  >
                    Увійти через Google / Email
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setQuestNotice('')}
                  aria-label="Закрити"
                  className="p-1 text-slate-400 hover:text-slate-100"
                >
                  <X size={15} strokeWidth={1.75} />
                </button>
              </div>
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-4">
            {quests.map((q) => (
              <div
                key={q.id}
                className="clio-dark-card p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="text-[11px] font-medium text-slate-400">
                    {q.grade} клас • {q.subject}
                    {q.settings?.textbook ? ` • ${q.settings.textbook}` : ''}
                  </div>
                  <div className="font-editorial text-base font-bold text-slate-50">
                    {q.title}
                  </div>
                  {q.description && (
                    <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">
                      {q.description}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setQuestNotice(
                      `Квест «${q.title}» потребує входу через Google або пошту для збереження офіційної оцінки ГР1–ГР3.`
                    )
                  }
                  className="self-start inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/20 text-emerald-300 text-xs font-semibold transition"
                >
                  <span>Відкрити квест</span>
                  <ArrowRight size={14} strokeWidth={1.75} />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Блок 3: Актуалізація до уроку */}
      <WarmupsSection dark grade={studentGrade} onOpenWarmup={onOpenWarmup} />
    </div>
  );
}
