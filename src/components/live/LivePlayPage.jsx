import { useEffect, useRef, useState } from 'react';
import { Mountain, Sparkles } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { extractLiveQuestions, loadLivePlayer, TEAM_META } from '../../lib/liveGame';
import { calculateGrade12 } from '../../lib/grading';
import { awardStudentElevation } from '../../lib/elevationEngine';
import { playDing, playSoftMiss } from '../../lib/sfx';
import MediaImage from '../MediaImage';
import SpeakButton from '../SpeakButton';

export default function LivePlayPage({ sessionId, studentSession, onElevationAwarded, onExit }) {
  const [player] = useState(() => loadLivePlayer(sessionId));
  const [session, setSession] = useState(null);
  const [topicTitle, setTopicTitle] = useState('');
  const [questions, setQuestions] = useState([]);
  const [idx, setIdx] = useState(0);
  const [myCorrect, setMyCorrect] = useState(0);
  const [answered, setAnswered] = useState(null); // null | { right, explanation }
  const [flashGreen, setFlashGreen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [elevationResult, setElevationResult] = useState(null);
  const elevationAwardedRef = useRef(false);

  useEffect(() => {
    (async () => {
      setLoading(true);
      const { data: sData, error: sErr } = await supabase
        .from('clio_live_sessions')
        .select('*')
        .eq('id', sessionId)
        .maybeSingle();

      if (sErr || !sData) {
        setError(sErr?.message || 'Сесію гри не знайдено.');
        setLoading(false);
        return;
      }
      setSession(sData);

      const { data: packRow } = await supabase
        .from('clio_lesson_packs')
        .select('title, pack_json')
        .eq('topic_id', sData.topic_id)
        .maybeSingle();

      if (packRow?.title) setTopicTitle(packRow.title);
      setQuestions(extractLiveQuestions(packRow?.pack_json));
      setLoading(false);
    })();
  }, [sessionId]);

  // Realtime підписка на статус гри (лобі -> гра -> фініш)
  useEffect(() => {
    const channel = supabase
      .channel(`clio-live-play-${sessionId}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'clio_live_sessions', filter: `id=eq.${sessionId}` },
        (payload) => {
          if (payload.new) setSession(payload.new);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [sessionId]);

  async function registerCorrectHit() {
    const nextCount = myCorrect + 1;
    setMyCorrect(nextCount);
    setFlashGreen(true);
    playDing(true);
    try {
      navigator.vibrate?.(40);
    } catch {
      // Ігноруємо
    }
    setTimeout(() => setFlashGreen(false), 450);

    if (player?.playerId) {
      await supabase
        .from('clio_live_players')
        .update({ correct_count: nextCount })
        .eq('id', player.playerId);
    }

    if (session?.mode === 'boss') {
      // Зчитуємо актуальний boss_hp і зменшуємо на 100 (до мінімум 0)
      const { data: fresh } = await supabase
        .from('clio_live_sessions')
        .select('boss_hp')
        .eq('id', sessionId)
        .maybeSingle();
      if (fresh && fresh.boss_hp > 0) {
        const nextHp = Math.max(0, fresh.boss_hp - 100);
        await supabase
          .from('clio_live_sessions')
          .update({ boss_hp: nextHp })
          .eq('id', sessionId);
      }
    }
  }

  function handleAnswer(isRight, explanation) {
    if (answered) return;
    setAnswered({ right: isRight, explanation });
    if (isRight) {
      registerCorrectHit();
    } else {
      playSoftMiss(true);
    }
  }

  function goNext() {
    setAnswered(null);
    setIdx((i) => i + 1);
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-paper text-stone-500 text-sm">
        Підключаємось до гри…
      </div>
    );
  }

  if (error || !session) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-paper p-4">
        <div className="warm-card p-6 max-w-sm w-full text-center space-y-4">
          <p className="text-sm text-rose-700">{error || 'Гру не знайдено.'}</p>
          <button onClick={onExit} className="px-5 py-2.5 rounded-xl bg-teal-800 text-white text-sm font-bold">
            ← Назад
          </button>
        </div>
      </div>
    );
  }

  const teamInfo = player?.team && TEAM_META[player.team] ? TEAM_META[player.team] : null;
  const doneAll = idx >= questions.length;
  const isFinished = Boolean(session && (session.status === 'finished' || (session.status === 'playing' && doneAll)));

  // Нарахування висоти після завершення живої гри (антифармінг delta-only)
  useEffect(() => {
    if (!isFinished || !session || !studentSession?.studentId || elevationAwardedRef.current) return;
    elevationAwardedRef.current = true;
    (async () => {
      try {
        const g12 = calculateGrade12(myCorrect, Math.max(1, questions.length));
        const res = await awardStudentElevation({
          studentId: studentSession.studentId,
          activityType: 'game',
          sourceId: `game:${session.id}`,
          sourceTitle:
            topicTitle || (session.mode === 'boss' ? 'Спільний Бос теми' : 'Командна вежа'),
          grade12: g12,
          honestyStatus: 'clean',
        });
        setElevationResult(res);
        if (res.persisted && (res.awardedDelta > 0 || res.newElevation > 0)) {
          onElevationAwarded?.({
            delta: res.awardedDelta,
            newElevation: res.newElevation,
            newStreak: res.newStreak,
          });
        }
      } catch {
        // Не блокуємо завершення гри
      }
    })();
  }, [isFinished, session, studentSession?.studentId, myCorrect, questions.length, topicTitle, onElevationAwarded]);

  return (
    <div className={`min-h-screen flex flex-col transition-colors duration-300 ${flashGreen ? 'bg-emerald-100' : 'bg-paper'}`}>
      <header className="bg-[#fffdf9]/95 border-b border-line sticky top-0 z-20">
        <div className="max-w-xl mx-auto px-4 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {teamInfo ? (
              <span className={`px-2.5 py-1 rounded-full text-xs font-extrabold border ${teamInfo.soft}`}>
                {teamInfo.emoji} {teamInfo.label}
              </span>
            ) : (
              <span className="px-2.5 py-1 rounded-full text-xs font-extrabold bg-amber-50 border border-amber-200 text-amber-900">
                🐉 Проти Боса
              </span>
            )}
            <span className="text-xs font-bold text-stone-700 truncate">{player?.displayName || 'Гравець'}</span>
          </div>
          <span className="text-xs font-extrabold text-teal-800 shrink-0">
            {session.mode === 'boss' ? `💥 ${myCorrect * 100} шкоди` : `🏰 +${myCorrect} пов.`}
          </span>
        </div>
      </header>

      <main className="flex-1 max-w-xl w-full mx-auto px-4 py-6 flex flex-col justify-center">
        {/* Очікування в лобі */}
        {session.status === 'lobby' && (
          <div className="warm-card p-8 text-center space-y-4">
            <div className="text-5xl mascot-idle">🚀</div>
            <h1 className="font-editorial text-2xl font-bold text-stone-900">Ти в грі!</h1>
            {teamInfo && (
              <div className={`inline-block px-4 py-2 rounded-2xl border text-sm font-extrabold ${teamInfo.soft}`}>
                Твоя команда: {teamInfo.emoji} {teamInfo.label}
              </div>
            )}
            <p className="text-sm text-stone-600">
              Дивись на проєктор — щойно вчитель натисне «Почати гру!», запитання з’являться тут автоматично.
            </p>
          </div>
        )}

        {/* Фініш гри */}
        {isFinished && (
          <div className="warm-card p-8 text-center space-y-5">
            <div className="text-5xl">🏆</div>
            <h1 className="font-editorial text-2xl font-bold text-stone-900">
              {session.status === 'finished' ? 'Гру завершено!' : 'Усі запитання пройдено!'}
            </h1>
            <p className="text-sm text-stone-600">
              {session.mode === 'boss'
                ? `Твій внесок: ${myCorrect} влучань (${myCorrect * 100} шкоди Босу)!`
                : `Ти додав ${myCorrect} поверхів до вежі своєї команди!`}
            </p>
            {elevationResult && (
              <div className="space-y-2">
                {elevationResult.awardedDelta > 0 ? (
                  <>
                    <div className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-bold font-mono">
                      <Mountain size={16} strokeWidth={1.75} className="text-emerald-600" />
                      <span>+{elevationResult.awardedDelta} м до сходження</span>
                    </div>
                    {elevationResult.leveledUp && elevationResult.newStation?.name && (
                      <div className="block">
                        <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-amber-50 border border-amber-300 text-amber-900 text-xs font-bold">
                          <Sparkles size={13} strokeWidth={1.75} className="text-amber-600" />
                          <span>Нова станція: {elevationResult.newStation.name}!</span>
                        </span>
                      </div>
                    )}
                  </>
                ) : (
                  <p className="text-xs text-stone-500">
                    Найкращий підйом за цю гру вже збережено
                  </p>
                )}
              </div>
            )}
            <p className="text-xs text-stone-500">Поглянь на проєктор, щоб побачити результати класу!</p>
            <button
              type="button"
              onClick={onExit}
              className="px-6 py-3 rounded-2xl bg-teal-800 hover:bg-teal-900 text-white text-sm font-bold transition"
            >
              ← Повернутися до тем
            </button>
          </div>
        )}

        {/* Активна гра */}
        {session.status === 'playing' && !doneAll && questions[idx] && (
          <div className="warm-card p-6 space-y-4">
            <div className="flex items-center justify-between text-xs text-stone-500">
              <span className="font-bold text-teal-800">
                {questions[idx].kind === 'fact' ? '🔍 Правда чи Фейк?' : '⚡ Вибери відповідь'}
              </span>
              <span>{idx + 1} / {questions.length}</span>
            </div>

            <MediaImage src={questions[idx].image_url} alt="Ілюстрація" maxHeight="max-h-48" />

            <div className="flex items-start justify-between gap-2">
              <h2 className="font-editorial text-lg font-bold text-stone-900 leading-snug">
                {questions[idx].text}
              </h2>
              <SpeakButton text={questions[idx].text} />
            </div>

            {questions[idx].kind === 'fact' ? (
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={Boolean(answered)}
                  onClick={() => handleAnswer(!questions[idx].isFake, questions[idx].explanation)}
                  className={`py-4 rounded-2xl border text-base font-bold transition ${
                    answered && !questions[idx].isFake
                      ? 'bg-emerald-50 border-emerald-400 text-emerald-900'
                      : 'bg-white border-line hover:border-emerald-400 text-stone-800'
                  }`}
                >
                  ✓ Правда
                </button>
                <button
                  type="button"
                  disabled={Boolean(answered)}
                  onClick={() => handleAnswer(questions[idx].isFake, questions[idx].explanation)}
                  className={`py-4 rounded-2xl border text-base font-bold transition ${
                    answered && questions[idx].isFake
                      ? 'bg-emerald-50 border-emerald-400 text-emerald-900'
                      : 'bg-white border-line hover:border-rose-400 text-stone-800'
                  }`}
                >
                  🚩 Фейк
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {questions[idx].options.map((opt, i) => {
                  const isCorrectOpt = i === questions[idx].correct;
                  return (
                    <button
                      key={i}
                      type="button"
                      disabled={Boolean(answered)}
                      onClick={() => handleAnswer(isCorrectOpt, questions[idx].explanation)}
                      className={`w-full text-left px-4 py-3 rounded-2xl border text-sm font-semibold transition ${
                        answered && isCorrectOpt
                          ? 'bg-emerald-50 border-emerald-400 text-emerald-950'
                          : 'bg-white border-line hover:border-teal-600 text-stone-800'
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            )}

            {answered && (
              <div className="space-y-3 pt-1">
                <div className={`p-3.5 rounded-2xl border text-xs sm:text-sm ${
                  answered.right
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-950 font-bold'
                    : 'bg-amber-50 border-amber-200 text-amber-950'
                }`}>
                  {answered.right
                    ? session.mode === 'boss'
                      ? '💥 Влучно! -100 HP Босу!'
                      : '🏰 Супер! +1 поверх до вежі твоєї команди!'
                    : `💡 Підказка: ${answered.explanation || 'Спробуй наступне запитання!'}`}
                </div>
                <button
                  type="button"
                  onClick={goNext}
                  className="w-full py-3 rounded-2xl bg-teal-800 hover:bg-teal-900 text-white text-sm font-bold transition"
                >
                  Далі →
                </button>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
