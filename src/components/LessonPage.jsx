import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { pickEffortBadge } from '../lib/lessonPack';
import Station1Warmup from './lesson/Station1Warmup';
import Station2Flashcards from './lesson/Station2Flashcards';
import Station3Pairs from './lesson/Station3Pairs';
import Station4Check from './lesson/Station4Check';
import LessonFinish from './lesson/LessonFinish';
import ProjectorLessonView from './lesson/ProjectorLessonView';

const STATION_TABS = [
  { id: 1, label: '1. Розігрів' },
  { id: 2, label: '2. Картки' },
  { id: 3, label: '3. Дати й пари' },
  { id: 4, label: '4. Перевірка' },
];

export default function LessonPage({ topicId, mode = 'student', studentSession, onBack }) {
  const [pack, setPack] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [station, setStation] = useState(1); // 1..4 | 'finish'
  const [completed, setCompleted] = useState([]);
  const [stats, setStats] = useState({
    flashcardsRetries: 0,
    pairsPerfect: false,
    factPerfect: false,
    quizPct: 0,
    badge: '',
    reflection: null,
  });

  useEffect(() => {
    (async () => {
      setLoading(true);
      setError('');
      const { data, error: err } = await supabase
        .from('clio_lesson_packs')
        .select('topic_id, pack_json')
        .eq('topic_id', topicId)
        .maybeSingle();

      if (err) {
        setError(err.message);
      } else if (!data?.pack_json) {
        setError('Для цієї теми ще не завантажено JSON-урок.');
      } else {
        setPack(data.pack_json);
      }
      setLoading(false);
    })();
  }, [topicId]);

  async function persistProgress(nextCompleted, nextStats) {
    if (!studentSession?.studentId) return;
    try {
      await supabase
        .from('clio_lesson_progress')
        .upsert(
          {
            student_id: studentSession.studentId,
            topic_id: topicId,
            completed_stations: nextCompleted,
            quiz_score: nextStats.quizPct,
            reflection: nextStats.reflection,
            badge: nextStats.badge || null,
          },
          { onConflict: 'student_id,topic_id' }
        );
    } catch {
      // Не блокуємо учня при тимчасовій помилці мережі
    }
  }

  function markStationDone(num, extraStats = {}) {
    const nextCompleted = completed.includes(num) ? completed : [...completed, num];
    const merged = { ...stats, ...extraStats };

    if (num === 4) {
      merged.badge = pickEffortBadge(merged);
      setCompleted(nextCompleted);
      setStats(merged);
      setStation('finish');
      persistProgress(nextCompleted, merged);
      return;
    }

    setCompleted(nextCompleted);
    setStats(merged);
    setStation(num + 1);
    persistProgress(nextCompleted, merged);
  }

  async function handleReflection(reflectionKey) {
    const merged = { ...stats, reflection: reflectionKey };
    setStats(merged);
    await persistProgress(completed, merged);
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-paper p-6 text-stone-500 text-sm">
        Завантажуємо урок…
      </div>
    );
  }

  if (error || !pack) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-paper p-4">
        <div className="warm-card p-6 max-w-md w-full space-y-4 text-center">
          <div className="text-3xl">📚</div>
          <p className="text-sm text-stone-700">{error || 'Урок не знайдено.'}</p>
          <button
            type="button"
            onClick={onBack}
            className="px-5 py-2.5 rounded-xl bg-teal-800 hover:bg-teal-900 text-white text-sm font-bold"
          >
            ← Повернутися назад
          </button>
        </div>
      </div>
    );
  }

  if (mode === 'projector') {
    return <ProjectorLessonView pack={pack} onExit={onBack} />;
  }

  return (
    <div className="min-h-screen flex flex-col bg-paper">
      <header className="bg-[#fffdf9]/95 backdrop-blur border-b border-line sticky top-0 z-30">
        <div className="max-w-3xl mx-auto px-4 py-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onBack}
              className="text-xs sm:text-sm font-semibold text-stone-600 hover:text-stone-900"
            >
              ← До тем
            </button>
            <div className="text-xs sm:text-sm font-bold text-stone-900 truncate max-w-[60%]">
              {pack.meta?.title}
            </div>
            <span className="text-[11px] font-semibold text-stone-500 shrink-0">
              {pack.meta?.paragraph || (pack.meta?.estimated_minutes ? `~${pack.meta.estimated_minutes} хв` : '')}
            </span>
          </div>

          {/* Верхня смуга прогресу з 4 станціями */}
          <div className="grid grid-cols-4 gap-1.5">
            {STATION_TABS.map((t) => {
              const isCur = station === t.id;
              const isDone = completed.includes(t.id);
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setStation(t.id)}
                  className={`py-1.5 px-2 rounded-xl text-[11px] sm:text-xs font-bold border transition truncate ${
                    isCur
                      ? 'bg-teal-800 text-white border-teal-800 shadow-sm'
                      : isDone
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-white text-stone-600 border-line hover:bg-[#f5efe6]'
                  }`}
                >
                  {isDone && !isCur ? '✓ ' : ''}{t.label}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 py-6">
        {station === 1 && (
          <Station1Warmup
            warmup={pack.warmup}
            onComplete={() => markStationDone(1)}
          />
        )}
        {station === 2 && (
          <Station2Flashcards
            flashcards={pack.flashcards}
            onComplete={({ retries }) => markStationDone(2, { flashcardsRetries: retries })}
          />
        )}
        {station === 3 && (
          <Station3Pairs
            sequencePairs={pack.sequence_pairs}
            onComplete={({ perfect }) => markStationDone(3, { pairsPerfect: perfect })}
          />
        )}
        {station === 4 && (
          <Station4Check
            factcheck={pack.factcheck}
            quickQuiz={pack.quick_quiz}
            onComplete={({ quizPct, factPerfect }) => markStationDone(4, { quizPct, factPerfect })}
          />
        )}
        {station === 'finish' && (
          <LessonFinish
            title={pack.meta?.title}
            quizPct={stats.quizPct}
            badge={stats.badge}
            savedReflection={stats.reflection}
            onSelectReflection={handleReflection}
            onBack={onBack}
          />
        )}
      </main>
    </div>
  );
}
