import { useEffect, useState } from 'react';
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
    // Адресні призначення: показуємо тему лише якщо для всього класу (null) або в списку є поточний учень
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
    setLoading(false);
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
          className="text-sm font-semibold text-stone-600 hover:text-stone-900"
        >
          ← До завдань
        </button>

        <div className="warm-card p-6 space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold">
              👁 Відкрито
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-[#f5efe6] text-stone-600 font-mono">
              {activeTopic.topic_id}
            </span>
          </div>
          <h1 className="font-editorial text-2xl font-bold text-stone-900">{activeTopic.title}</h1>
          <p className="text-sm text-stone-600 leading-relaxed">
            Урок активовано для {gradeLabel || 'твого класу'}. Інтерактивні завдання цієї теми вже готові до підключення.
          </p>
          <button
            type="button"
            onClick={() => setActiveTopic(null)}
            className="px-5 py-2.5 rounded-xl bg-teal-800 hover:bg-teal-900 text-white text-sm font-bold transition"
          >
            Повернутися до завдань
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Привітання */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="font-editorial text-2xl font-bold text-stone-900">
            Привіт, {studentSession.displayName}!
          </h1>
          <p className="text-sm text-stone-500">
            {gradeLabel}
            {studentSession.subject ? ` • ${studentSession.subject}` : ''}
            {studentSession.joinCode ? (
              <>
                {' '}• Код: <span className="font-mono font-semibold">{studentSession.joinCode}</span>
              </>
            ) : null}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {onGoLiveJoin && (
            <button
              type="button"
              onClick={onGoLiveJoin}
              className="px-3.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-500 text-stone-950 text-xs font-extrabold transition shadow-sm"
            >
              🎮 Жива гра
            </button>
          )}
          <button
            type="button"
            onClick={loadTopics}
            className="px-3.5 py-1.5 rounded-xl bg-white border border-line hover:bg-[#f5efe6] text-xs font-semibold text-stone-700"
          >
            ↻ Оновити
          </button>
        </div>
      </div>

      {error && (
        <div className="warm-card p-4 text-sm text-rose-700 bg-rose-50 border-rose-200">
          {error}
        </div>
      )}

      {/* Блок 1: Актуальні уроки від вчителя */}
      <section className="space-y-3">
        <h2 className="font-editorial text-lg font-bold text-stone-900">
          Актуальні уроки від вчителя
        </h2>

        {loading ? (
          <p className="text-sm text-stone-500">Завантажуємо уроки…</p>
        ) : topics.length === 0 ? (
          <div className="warm-card p-6 text-center space-y-1.5">
            <div className="text-2xl">📚</div>
            <div className="font-semibold text-stone-800">Тем ще немає</div>
            <p className="text-sm text-stone-500">
              Коли вчитель додасть і відкриє теми для {gradeLabel || 'твого класу'}, вони з’являться тут.
            </p>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 gap-3.5">
            {topics.map((topic, index) => {
              const prog = progressByTopic[topic.topic_id];
              if (topic.is_unlocked) {
                return (
                  <div
                    key={topic.id}
                    className="warm-card p-5 flex flex-col justify-between gap-4 border-teal-200 bg-white hover:border-teal-600 transition"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-teal-800">Тема {index + 1}</span>
                        <div className="flex items-center gap-1.5">
                          {prog?.quiz_score !== null && prog?.quiz_score !== undefined && (
                            <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-teal-50 text-teal-900 border border-teal-200">
                              {prog.quiz_score}%
                            </span>
                          )}
                          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                            👁 Відкрито
                          </span>
                        </div>
                      </div>
                      <h3 className="font-editorial text-lg font-bold text-stone-900 leading-snug">
                        {topic.title}
                      </h3>
                      {prog?.teacher_badge && (
                        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-amber-50 border border-amber-200 text-xs font-bold text-amber-950">
                          <span>🏅 Від учителя:</span>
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
                      className="w-full py-2.5 rounded-xl bg-teal-800 hover:bg-teal-900 text-white text-sm font-bold transition shadow-sm"
                    >
                      Почати →
                    </button>
                  </div>
                );
              }

              return (
                <div
                  key={topic.id}
                  aria-disabled="true"
                  className="rounded-2xl border border-line bg-stone-100/75 p-5 flex flex-col justify-between gap-4 opacity-70 select-none cursor-not-allowed"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-stone-500">Тема {index + 1}</span>
                      <span className="text-base" aria-label="Закрито">🔒</span>
                    </div>
                    <h3 className="font-editorial text-lg font-bold text-stone-600 leading-snug">
                      {topic.title}
                    </h3>
                  </div>
                  <div className="text-xs font-medium text-stone-500 flex items-center gap-1.5">
                    <span>🔒</span>
                    <span>Відкриє вчитель на уроці</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Блок 2: Квести мого класу (лише поточного grade!) */}
      {quests.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-editorial text-lg font-bold text-stone-900">
              Квести мого класу ({gradeLabel})
            </h2>
          </div>

          {questNotice && (
            <div className="warm-card p-3.5 text-xs sm:text-sm bg-amber-50 border-amber-200 text-amber-950 flex flex-wrap items-center justify-between gap-2">
              <span>{questNotice}</span>
              <div className="flex items-center gap-2">
                {onOpenTeacherLogin && (
                  <button
                    type="button"
                    onClick={onOpenTeacherLogin}
                    className="px-3 py-1 rounded-lg bg-teal-800 text-white text-xs font-bold"
                  >
                    Увійти через Google / Email
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setQuestNotice('')}
                  className="text-xs text-stone-500 hover:text-stone-900"
                >
                  ✕
                </button>
              </div>
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-3">
            {quests.map((q) => (
              <div
                key={q.id}
                className="warm-card p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="text-[11px] font-semibold text-stone-500">
                    {q.grade} клас • {q.subject}
                    {q.settings?.textbook ? ` • ${q.settings.textbook}` : ''}
                  </div>
                  <div className="font-editorial text-base font-bold text-stone-900">
                    {q.title}
                  </div>
                  {q.description && (
                    <p className="text-xs text-stone-600 line-clamp-2">{q.description}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setQuestNotice(
                      `Квест «${q.title}» потребує входу через Google або пошту для збереження офіційної оцінки ГР1–ГР3.`
                    )
                  }
                  className="self-start px-3.5 py-1.5 rounded-xl bg-[#f5efe6] hover:bg-[#e7e0d4] text-stone-800 text-xs font-bold transition"
                >
                  Відкрити квест →
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Блок 3: Актуалізація до уроку (тільки якщо є для класу учня!) */}
      <WarmupsSection grade={studentGrade} onOpenWarmup={onOpenWarmup} />
    </div>
  );
}
