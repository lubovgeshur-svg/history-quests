import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Castle,
  Check,
  Crown,
  Flag,
  Lightbulb,
  Loader2,
  Mountain,
  RefreshCw,
  Search,
  Sparkles,
  Swords,
  Trophy,
  Zap,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { extractLiveQuestions, loadLivePlayer, TEAM_META } from '../../lib/liveGame';
import { calculateGrade12 } from '../../lib/grading';
import { awardStudentElevation } from '../../lib/elevationEngine';
import { playDing, playSoftMiss } from '../../lib/sfx';
import MediaImage from '../MediaImage';
import SpeakButton from '../SpeakButton';
import { formatAnswersUk } from './LiveActivityComponents';

export default function LivePlayPage({
  sessionId,
  studentSession = null,
  initialPlayer = null,
  onElevationAwarded,
  onExit,
}) {
  const [player] = useState(() => initialPlayer || loadLivePlayer(sessionId));
  const [session, setSession] = useState(null);
  const [topicTitle, setTopicTitle] = useState('');
  const [questions, setQuestions] = useState([]);
  const [idx, setIdx] = useState(0);
  const [myAnswered, setMyAnswered] = useState(0);
  const [myCorrect, setMyCorrect] = useState(0);
  const [myScore, setMyScore] = useState(0);
  const [answered, setAnswered] = useState(null); // null | { right, explanation }
  const [flashGreen, setFlashGreen] = useState(false);
  const [status, setStatus] = useState('loading'); // 'loading' | 'ready' | 'not_found' | 'error'
  const [error, setError] = useState('');
  const [elevationResult, setElevationResult] = useState(null);

  const elevationAwardedRef = useRef(false);
  const flashTimerRef = useRef(null);

  const loadSessionData = useCallback(async () => {
    if (!sessionId) {
      setStatus('not_found');
      setError('Код сесії живої гри не вказано.');
      return;
    }

    setStatus('loading');
    setError('');

    try {
      const { data: sData, error: sErr } = await supabase
        .from('clio_live_sessions')
        .select('*')
        .eq('id', sessionId)
        .maybeSingle();

      if (sErr) {
        const isRls = sErr?.code === '42501' || /row-level security/i.test(sErr?.message || '');
        setError(
          isRls
            ? 'Немає доступу до даних живої гри (перевірте RLS-політики в Supabase).'
            : sErr?.message || 'Не вдалося завантажити сесію гри.'
        );
        setStatus('error');
        return;
      }

      if (!sData) {
        setSession(null);
        setError('Сесію гри не знайдено або її вже видалено.');
        setStatus('not_found');
        return;
      }

      setSession(sData);

      if (sData?.topic_id) {
        try {
          const { data: packRow } = await supabase
            .from('clio_lesson_packs')
            .select('title, pack_json')
            .eq('topic_id', sData.topic_id)
            .maybeSingle();

          if (packRow?.title) setTopicTitle(packRow.title);
          const extracted = extractLiveQuestions(packRow?.pack_json);
          setQuestions(Array.isArray(extracted) ? extracted : []);
        } catch {
          setQuestions([]);
        }
      } else {
        setQuestions([]);
      }

      setStatus('ready');
    } catch (e) {
      setError(e?.message || 'Помилка мережі при підключенні до гри.');
      setStatus('error');
    }
  }, [sessionId]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (cancelled) return;
      await loadSessionData();
    })();
    return () => {
      cancelled = true;
    };
  }, [loadSessionData]);

  // Очищення таймера спалаху при розмонтуванні
  useEffect(() => {
    return () => {
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    };
  }, []);

  // Realtime підписка на статус гри (лобі -> гра -> фініш)
  useEffect(() => {
    if (!sessionId) return undefined;
    let channel = null;
    try {
      channel = supabase
        .channel(`clio-live-play-${sessionId}`)
        .on(
          'postgres_changes',
          { event: 'UPDATE', schema: 'public', table: 'clio_live_sessions', filter: `id=eq.${sessionId}` },
          (payload) => {
            if (payload?.new) setSession(payload.new);
          }
        )
        .subscribe();
    } catch {
      // Не ламаємо гру, якщо WebSocket недоступний у WebView
    }

    return () => {
      if (channel) {
        try {
          supabase.removeChannel(channel);
        } catch {
          // Ігноруємо
        }
      }
    };
  }, [sessionId]);

  // Обчислення прапорців завершення ПЕРЕД useEffect (суворе дотримання Rules of Hooks)
  const safeQuestions = Array.isArray(questions) ? questions : [];
  const doneAll = safeQuestions.length > 0 && idx >= safeQuestions.length;
  const isFinished = Boolean(
    session && (session?.status === 'finished' || (session?.status === 'playing' && doneAll))
  );

  // Нарахування висоти після завершення живої гри (ВИЩЕ всіх умовних return!)
  useEffect(() => {
    if (!isFinished || !session?.id || !studentSession?.studentId || elevationAwardedRef.current) {
      return;
    }
    elevationAwardedRef.current = true;
    (async () => {
      try {
        const g12 = calculateGrade12(myCorrect, Math.max(1, safeQuestions.length));
        const res = await awardStudentElevation({
          studentId: studentSession.studentId,
          activityType: 'game',
          sourceId: `game:${session.id}`,
          sourceTitle:
            topicTitle || (session?.mode === 'boss' ? 'Спільний Бос теми' : 'Командна вежа'),
          grade12: g12,
          honestyStatus: 'clean',
        });
        setElevationResult(res || null);
        if (res?.persisted && (res.awardedDelta > 0 || res.newElevation > 0)) {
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
  }, [isFinished, session, studentSession?.studentId, myCorrect, safeQuestions.length, topicTitle, onElevationAwarded]);

  async function persistPlayerMetrics(nextAnswered, nextCorrect, nextScore) {
    if (!player?.playerId) return;
    try {
      const { error: upErr } = await supabase
        .from('clio_live_players')
        .update({
          answered_count: nextAnswered,
          correct_count: nextCorrect,
          score: nextScore,
          last_active_at: new Date().toISOString(),
        })
        .eq('id', player.playerId);

      if (upErr) {
        // Graceful fallback, якщо нові колонки ще не додано в Supabase
        await supabase
          .from('clio_live_players')
          .update({ correct_count: nextCorrect })
          .eq('id', player.playerId);
      }
    } catch {
      // Не ламаємо UI при короткому збої мережі
    }
  }

  async function applyBossDamage() {
    if (session?.mode !== 'boss') return;
    try {
      const { data: fresh } = await supabase
        .from('clio_live_sessions')
        .select('boss_hp')
        .eq('id', sessionId)
        .maybeSingle();
      if (fresh && Number(fresh.boss_hp) > 0) {
        const nextHp = Math.max(0, Number(fresh.boss_hp) - 100);
        await supabase
          .from('clio_live_sessions')
          .update({ boss_hp: nextHp })
          .eq('id', sessionId);
      }
    } catch {
      // Не ламаємо UI при короткому збої мережі
    }
  }

  function handleAnswer(isRight, explanation) {
    if (answered) return;
    const rightBool = Boolean(isRight);
    const nextAnswered = myAnswered + 1;
    const nextCorrect = rightBool ? myCorrect + 1 : myCorrect;
    const nextScore = rightBool ? myScore + 100 : myScore;

    setAnswered({ right: rightBool, explanation: explanation || '' });
    setMyAnswered(nextAnswered);

    if (rightBool) {
      setMyCorrect(nextCorrect);
      setMyScore(nextScore);
      setFlashGreen(true);
      try {
        playDing(true);
      } catch {
        // Ігноруємо помилки звуку у WebView
      }
      try {
        navigator?.vibrate?.(40);
      } catch {
        // Ігноруємо
      }
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
      flashTimerRef.current = window.setTimeout(() => setFlashGreen(false), 450);
      applyBossDamage();
    } else {
      try {
        playSoftMiss(true);
      } catch {
        // Ігноруємо
      }
    }

    persistPlayerMetrics(nextAnswered, nextCorrect, nextScore);
  }

  function goNext() {
    setAnswered(null);
    setIdx((i) => i + 1);
  }

  if (status === 'loading') {
    return (
      <div className="min-h-screen bg-[#F6F8F7] dark:bg-slate-900 text-[#0F172A] dark:text-slate-50 flex items-center justify-center p-4">
        <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-sm p-7 text-center space-y-3">
          <Loader2 size={28} strokeWidth={1.75} className="mx-auto text-emerald-600 dark:text-emerald-400 animate-spin" />
          <div className="text-sm font-semibold text-[#0F172A] dark:text-slate-50">
            Підключаємось до гри…
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Перевіряємо кімнату та завантажуємо запитання
          </p>
        </div>
      </div>
    );
  }

  if (status === 'error' || status === 'not_found' || !session) {
    return (
      <div className="min-h-screen bg-[#F6F8F7] dark:bg-slate-900 text-[#0F172A] dark:text-slate-50 flex items-center justify-center p-4">
        <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-sm p-6 text-center space-y-4">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-rose-600 dark:text-rose-400 flex items-center justify-center">
            <AlertCircle size={24} strokeWidth={1.75} />
          </div>
          <div className="space-y-1">
            <h1 className="text-lg font-bold text-[#0F172A] dark:text-slate-50">
              {status === 'not_found' ? 'Гру не знайдено' : 'Помилка підключення'}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {error || 'Не вдалося відкрити сесію живої гри.'}
            </p>
          </div>
          <div className="grid grid-cols-1 gap-2">
            {status === 'error' && (
              <button
                type="button"
                onClick={loadSessionData}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition"
              >
                <RefreshCw size={16} strokeWidth={1.75} />
                <span>Спробувати ще раз</span>
              </button>
            )}
            <button
              type="button"
              onClick={onExit}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-[#0F172A] dark:text-slate-50 text-sm font-semibold transition"
            >
              <ArrowLeft size={16} strokeWidth={1.75} />
              <span>На головну</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const teamInfo = player?.team && TEAM_META[player.team] ? TEAM_META[player.team] : null;
  const currentQ = safeQuestions[idx] || null;
  const currentOptions = Array.isArray(currentQ?.options) ? currentQ.options : [];

  return (
    <div
      className={`min-h-screen flex flex-col transition-colors duration-300 text-[#0F172A] dark:text-slate-50 ${
        flashGreen ? 'bg-emerald-100 dark:bg-emerald-950/60' : 'bg-[#F6F8F7] dark:bg-slate-900'
      }`}
    >
      <header className="bg-white/95 dark:bg-slate-800/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-700 sticky top-0 z-20">
        <div className="max-w-xl mx-auto px-4 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {teamInfo ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-[#0F172A] dark:text-slate-100 shrink-0">
                <span className={`w-2.5 h-2.5 rounded-full ${teamInfo.bg}`} />
                <span>{teamInfo.label}</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 text-amber-900 dark:text-amber-300 shrink-0">
                <Crown size={13} strokeWidth={1.75} />
                <span>Проти Боса</span>
              </span>
            )}
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 truncate">
              {player?.displayName || studentSession?.displayName || 'Гравець'}
            </span>
          </div>

          <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-400 font-mono tabular-nums shrink-0">
            {session?.mode === 'boss' ? (
              <>
                <Swords size={14} strokeWidth={1.75} />
                <span>{myCorrect * 100}</span>
              </>
            ) : (
              <>
                <Castle size={14} strokeWidth={1.75} />
                <span>+{myCorrect}</span>
              </>
            )}
          </span>
        </div>
      </header>

      {(session?.status === 'playing' || isFinished) && (
        <div className="bg-emerald-50/90 dark:bg-emerald-950/35 border-b border-emerald-200/80 dark:border-emerald-500/20">
          <div className="max-w-xl mx-auto px-4 py-1.5 flex items-center justify-between gap-2 text-[11px] sm:text-xs font-semibold text-emerald-900 dark:text-emerald-200">
            <span className="inline-flex items-center gap-1.5">
              <Activity size={13} strokeWidth={1.75} className="text-emerald-600 dark:text-emerald-400" />
              <span>Твій внесок: {formatAnswersUk(myAnswered)}</span>
            </span>
            <span className="font-mono tabular-nums text-emerald-800 dark:text-emerald-300">
              {myCorrect} вірно · {myScore} б.
            </span>
          </div>
        </div>
      )}

      <main className="flex-1 max-w-xl w-full mx-auto px-4 py-6 flex flex-col justify-center">
        {/* Очікування в лобі */}
        {session?.status === 'lobby' && (
          <div className="rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-sm p-7 text-center space-y-4">
            <div className="mx-auto w-14 h-14 rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <Sparkles size={28} strokeWidth={1.75} />
            </div>
            <h1 className="text-2xl font-bold text-[#0F172A] dark:text-slate-50">Ти в грі!</h1>
            {teamInfo && (
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-sm font-bold text-[#0F172A] dark:text-slate-50">
                <span className={`w-3 h-3 rounded-full ${teamInfo.bg}`} />
                <span>Твоя команда: {teamInfo.label}</span>
              </div>
            )}
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Дивись на проєктор — щойно вчитель натисне «Почати гру!», запитання з’являться тут автоматично.
            </p>
          </div>
        )}

        {/* Фініш гри */}
        {isFinished && (
          <div className="rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-sm p-7 text-center space-y-5">
            <div className="mx-auto w-14 h-14 rounded-2xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Trophy size={28} strokeWidth={1.75} />
            </div>
            <h1 className="text-2xl font-bold text-[#0F172A] dark:text-slate-50">
              {session?.status === 'finished' ? 'Гру завершено!' : 'Усі запитання пройдено!'}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {session?.mode === 'boss'
                ? `Твій внесок: ${myCorrect} влучань (${myCorrect * 100} шкоди Босу)!`
                : `Ти додав ${myCorrect} поверхів до вежі своєї команди!`}
            </p>
            {elevationResult && (
              <div className="space-y-2">
                {elevationResult.awardedDelta > 0 ? (
                  <>
                    <div className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-300 text-sm font-bold font-mono">
                      <Mountain size={16} strokeWidth={1.75} className="text-emerald-600 dark:text-emerald-400" />
                      <span>+{elevationResult.awardedDelta} м до сходження</span>
                    </div>
                    {elevationResult.leveledUp && elevationResult.newStation?.name && (
                      <div className="block">
                        <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-amber-50 dark:bg-amber-500/15 border border-amber-300 dark:border-amber-500/30 text-amber-900 dark:text-amber-300 text-xs font-bold">
                          <Sparkles size={13} strokeWidth={1.75} />
                          <span>Нова станція: {elevationResult.newStation.name}!</span>
                        </span>
                      </div>
                    )}
                  </>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Найкращий підйом за цю гру вже збережено
                  </p>
                )}
              </div>
            )}
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Поглянь на проєктор, щоб побачити результати класу!
            </p>
            <button
              type="button"
              onClick={onExit}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition"
            >
              <ArrowLeft size={16} strokeWidth={1.75} />
              <span>Повернутися до тем</span>
            </button>
          </div>
        )}

        {/* Активна гра без запитань у пакеті */}
        {session?.status === 'playing' && safeQuestions.length === 0 && (
          <div className="rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-sm p-7 text-center space-y-4">
            <AlertCircle size={28} strokeWidth={1.75} className="mx-auto text-amber-500" />
            <h2 className="text-lg font-bold text-[#0F172A] dark:text-slate-50">
              Запитання ще завантажуються або відсутні
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Спробуй оновити кімнату або повідом учителя.
            </p>
            <button
              type="button"
              onClick={loadSessionData}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition"
            >
              <RefreshCw size={15} strokeWidth={1.75} />
              <span>Оновити</span>
            </button>
          </div>
        )}

        {/* Активна гра */}
        {session?.status === 'playing' && !doneAll && currentQ && (
          <div className="rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-sm p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5 font-bold text-emerald-700 dark:text-emerald-400">
                {currentQ.kind === 'fact' ? (
                  <>
                    <Search size={14} strokeWidth={1.75} />
                    <span>Правда чи Фейк?</span>
                  </>
                ) : (
                  <>
                    <Zap size={14} strokeWidth={1.75} />
                    <span>Вибери відповідь</span>
                  </>
                )}
              </span>
              <span className="font-mono tabular-nums font-semibold">
                {idx + 1} / {safeQuestions.length}
              </span>
            </div>

            {currentQ.image_url && (
              <MediaImage src={currentQ.image_url} alt="Ілюстрація" maxHeight="max-h-48" />
            )}

            <div className="flex items-start justify-between gap-2">
              <h2 className="text-lg font-bold text-[#0F172A] dark:text-slate-50 leading-snug">
                {currentQ.text}
              </h2>
              <SpeakButton text={currentQ.text} />
            </div>

            {currentQ.kind === 'fact' ? (
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={Boolean(answered)}
                  onClick={() => handleAnswer(!currentQ.isFake, currentQ.explanation)}
                  className={`inline-flex items-center justify-center gap-2 py-4 rounded-xl border text-base font-bold transition ${
                    answered && !currentQ.isFake
                      ? 'bg-emerald-50 dark:bg-emerald-500/20 border-emerald-400 text-emerald-900 dark:text-emerald-200'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:border-emerald-500 text-[#0F172A] dark:text-slate-100'
                  }`}
                >
                  <Check size={18} strokeWidth={2} />
                  <span>Правда</span>
                </button>
                <button
                  type="button"
                  disabled={Boolean(answered)}
                  onClick={() => handleAnswer(Boolean(currentQ.isFake), currentQ.explanation)}
                  className={`inline-flex items-center justify-center gap-2 py-4 rounded-xl border text-base font-bold transition ${
                    answered && currentQ.isFake
                      ? 'bg-emerald-50 dark:bg-emerald-500/20 border-emerald-400 text-emerald-900 dark:text-emerald-200'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:border-rose-400 text-[#0F172A] dark:text-slate-100'
                  }`}
                >
                  <Flag size={17} strokeWidth={1.75} />
                  <span>Фейк</span>
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {currentOptions.map((opt, i) => {
                  const isCorrectOpt = i === currentQ.correct;
                  return (
                    <button
                      key={i}
                      type="button"
                      disabled={Boolean(answered)}
                      onClick={() => handleAnswer(isCorrectOpt, currentQ.explanation)}
                      className={`w-full text-left px-4 py-3 rounded-xl border text-sm font-semibold transition ${
                        answered && isCorrectOpt
                          ? 'bg-emerald-50 dark:bg-emerald-500/20 border-emerald-400 text-emerald-950 dark:text-emerald-200'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:border-emerald-500 text-[#0F172A] dark:text-slate-100'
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
                <div
                  className={`flex items-start gap-2 p-3.5 rounded-xl border text-xs sm:text-sm ${
                    answered.right
                      ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/30 text-emerald-950 dark:text-emerald-200 font-semibold'
                      : 'bg-amber-50 dark:bg-amber-500/15 border-amber-200 dark:border-amber-500/30 text-amber-950 dark:text-amber-200'
                  }`}
                >
                  {answered.right ? (
                    <Swords size={16} strokeWidth={1.75} className="shrink-0 mt-0.5" />
                  ) : (
                    <Lightbulb size={16} strokeWidth={1.75} className="shrink-0 mt-0.5" />
                  )}
                  <span>
                    {answered.right
                      ? session?.mode === 'boss'
                        ? 'Влучно! -100 HP Босу!'
                        : 'Супер! +1 поверх до вежі твоєї команди!'
                      : `Підказка: ${answered.explanation || 'Спробуй наступне запитання!'}`}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={goNext}
                  className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition"
                >
                  <span>Далі</span>
                  <ArrowRight size={16} strokeWidth={1.75} />
                </button>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
