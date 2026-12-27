import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import WarmupsSection from './WarmupsSection';

export default function StudentTopicsPage({ studentSession, onLogout, onOpenLesson, onGoLiveJoin, onOpenWarmup, onOpenWorld }) {
  const [topics, setTopics] = useState([]);
  const [packIds, setPackIds] = useState(() => new Set());
  const [progressByTopic, setProgressByTopic] = useState({});
  const [activeTopic, setActiveTopic] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function loadTopics() {
    setLoading(true);
    setError('');
    const [tRes, pRes, prRes] = await Promise.all([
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
    setPackIds(new Set((pRes.data || []).map((p) => p.topic_id)));
    setProgressByTopic(prMap);
    setLoading(false);
  }

  useEffect(() => {
    loadTopics();
  }, [studentSession.classId]);

  return (
    <div className="min-h-screen flex flex-col bg-paper">
      <header className="bg-[#fffdf9]/95 backdrop-blur border-b border-line sticky top-0 z-30">
        <div className="max-w-4xl mx-auto px-4 h-14 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setActiveTopic(null)}
            className="flex items-center gap-2.5 text-left"
          >
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-teal-800 to-amber-700 text-amber-100 flex items-center justify-center">
              🧭
            </div>
            <div className="leading-tight">
              <div className="text-sm font-bold text-stone-900">Clio.UA</div>
              <div className="text-[11px] text-stone-500 hidden sm:block">
                {studentSession.className}{studentSession.subject ? ` • ${studentSession.subject}` : ''}
              </div>
            </div>
          </button>

          <div className="flex items-center gap-2">
            <span className="px-3 py-1.5 rounded-full text-xs font-semibold border border-line bg-[#f5efe6] max-w-[180px] truncate">
              {studentSession.displayName}
            </span>
            <button
              type="button"
              onClick={onLogout}
              className="px-3 py-1.5 rounded-lg bg-stone-200 hover:bg-stone-300 text-xs font-semibold text-stone-800 transition"
            >
              Змінити учня / Вийти
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 py-6 space-y-5">
        {activeTopic ? (
          <div className="space-y-4">
            <button
              type="button"
              onClick={() => setActiveTopic(null)}
              className="text-sm font-semibold text-stone-600 hover:text-stone-900"
            >
              ← До карти тем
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
                Урок активовано для класу <strong>{studentSession.className}</strong>. Інтерактивні завдання цієї теми вже готові до підключення в наступному релізі Clio.UA 2.0.
              </p>
              <button
                type="button"
                onClick={() => setActiveTopic(null)}
                className="px-5 py-2.5 rounded-xl bg-teal-800 hover:bg-teal-900 text-white text-sm font-bold transition"
              >
                Повернутися до списку тем
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h1 className="font-editorial text-2xl font-bold text-stone-900">
                  Привіт, {studentSession.displayName}!
                </h1>
                <p className="text-sm text-stone-500">
                  {studentSession.className} • Код класу: <span className="font-mono font-semibold">{studentSession.joinCode}</span>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {onOpenWorld && (
                  <button
                    type="button"
                    onClick={onOpenWorld}
                    className="px-4 py-1.5 rounded-xl bg-teal-800 hover:bg-teal-900 text-white text-xs font-extrabold transition shadow-sm"
                  >
                    🏔 Всесвіт Clio
                  </button>
                )}
                {onGoLiveJoin && (
                  <button
                    type="button"
                    onClick={onGoLiveJoin}
                    className="px-4 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-500 text-stone-950 text-xs font-extrabold transition shadow-sm"
                  >
                    🎮 Увійти в живу гру
                  </button>
                )}
                <button
                  type="button"
                  onClick={loadTopics}
                  className="px-3.5 py-1.5 rounded-xl bg-white border border-line hover:bg-[#f5efe6] text-xs font-semibold text-stone-700"
                >
                  ↻ Оновити теми
                </button>
              </div>
            </div>

            {error && (
              <div className="warm-card p-4 text-sm text-rose-700 bg-rose-50 border-rose-200">
                {error}
              </div>
            )}

            {loading ? (
              <p className="text-sm text-stone-500">Завантажуємо карту тем…</p>
            ) : topics.length === 0 ? (
              <div className="warm-card p-6 text-center space-y-1.5">
                <div className="text-2xl">📚</div>
                <div className="font-semibold text-stone-800">Тем ще немає</div>
                <p className="text-sm text-stone-500">
                  Коли вчитель додасть і відкриє теми для твого класу, вони з’являться тут.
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
                          <h2 className="font-editorial text-lg font-bold text-stone-900 leading-snug">
                            {topic.title}
                          </h2>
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
                        <h2 className="font-editorial text-lg font-bold text-stone-600 leading-snug">
                          {topic.title}
                        </h2>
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

            <WarmupsSection onOpenWarmup={onOpenWarmup} />
          </>
        )}
      </main>
    </div>
  );
}
