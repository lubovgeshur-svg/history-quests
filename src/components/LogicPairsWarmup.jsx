import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  Link2,
  Mountain,
  Shuffle,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAntiCheat } from '../hooks/useAntiCheat';
import { calculateGrade12, getGradeTone, getHonestyStatus, resolveGrade12 } from '../lib/grading';
import { awardStudentElevation } from '../lib/elevationEngine';
import AntiCheatToast from './AntiCheatToast';
import ThemeToggleButton from './ThemeToggleButton';

const RIGHT_LETTERS = ['А', 'Б', 'В', 'Г', 'Д', 'Е', 'Є', 'Ж'];

/** Перемішує масив алгоритмом Fisher-Yates (гарантує, що порядок не збігається 1-в-1 при length >= 2) */
function shuffleRightColumn(pairs) {
  const arr = [...pairs];
  if (arr.length <= 1) return arr;

  for (let attempt = 0; attempt < 6; attempt += 1) {
    for (let i = arr.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    const isSameOrder = arr.every((p, idx) => p.id === pairs[idx].id);
    if (!isSameOrder) return arr;
  }

  // Гарантований зсув, якщо випадковість усе ще дала 1-в-1
  return [...arr.slice(1), arr[0]];
}

function getRightLetter(index) {
  return RIGHT_LETTERS[index] || String(index + 1);
}

export default function LogicPairsWarmup({
  pack,
  mode = 'student',
  studentSession = null,
  onElevationAwarded,
  onBack,
}) {
  const isProjector = mode === 'projector';
  const meta = pack?.meta || {};
  const topicKey = `warmup:${meta.id || 'logic-pairs'}`;

  const rounds = useMemo(() => {
    if (!Array.isArray(pack?.rounds)) return [];
    return pack.rounds.filter((r) => Array.isArray(r?.pairs) && r.pairs.length > 0);
  }, [pack]);

  const totalPairs = useMemo(
    () => rounds.reduce((sum, r) => sum + (r.pairs?.length || 0), 0),
    [rounds]
  );

  const [roundIdx, setRoundIdx] = useState(0);
  const currentRound = rounds[roundIdx] || null;
  const leftPairs = useMemo(() => currentRound?.pairs || [], [currentRound]);

  const [rightOrder, setRightOrder] = useState(() =>
    shuffleRightColumn(rounds[0]?.pairs || [])
  );
  const [selectedLeftId, setSelectedLeftId] = useState(null);
  const [selectedRightId, setSelectedRightId] = useState(null);
  const [matchedMap, setMatchedMap] = useState({}); // { [pairId]: { code: '1↔В' } }
  const [mismatchPair, setMismatchPair] = useState(null); // { leftId, rightId }
  const [mistakes, setMistakes] = useState(0);
  const [cleanMatches, setCleanMatches] = useState(0);
  const [finished, setFinished] = useState(false);
  const [saving, setSaving] = useState(false);
  const [elevationResult, setElevationResult] = useState(null);

  const dirtyLeftKeysRef = useRef(new Set());
  const mismatchTimerRef = useRef(null);
  const savedRef = useRef(false);

  const antiCheat = useAntiCheat(!isProjector && !finished && totalPairs > 0, 0);

  const clearMismatchTimer = useCallback(() => {
    if (mismatchTimerRef.current !== null) {
      window.clearTimeout(mismatchTimerRef.current);
      mismatchTimerRef.current = null;
    }
  }, []);

  useEffect(() => () => clearMismatchTimer(), [clearMismatchTimer]);

  // Перемішування правої колонки на старті кожного нового раунду
  useEffect(() => {
    clearMismatchTimer();
    setRightOrder(shuffleRightColumn(rounds[roundIdx]?.pairs || []));
    setSelectedLeftId(null);
    setSelectedRightId(null);
    setMatchedMap({});
    setMismatchPair(null);
  }, [roundIdx, rounds, clearMismatchTimer]);

  const matchedCountInRound = Object.keys(matchedMap).length;
  const allMatched = leftPairs.length > 0 && matchedCountInRound >= leftPairs.length;
  const isLastRound = roundIdx >= rounds.length - 1;

  const leftIndexById = useMemo(() => {
    const map = {};
    leftPairs.forEach((p, idx) => {
      map[p.id] = idx;
    });
    return map;
  }, [leftPairs]);

  const rightIndexById = useMemo(() => {
    const map = {};
    rightOrder.forEach((p, idx) => {
      map[p.id] = idx;
    });
    return map;
  }, [rightOrder]);

  const finalizeRun = useCallback(async () => {
    setFinished(true);
    if (isProjector || !studentSession?.studentId || savedRef.current) return;
    savedRef.current = true;
    setSaving(true);

    const safeTotal = Math.max(1, totalPairs);
    const pct = Math.round((cleanMatches / safeTotal) * 100);
    const grade12 = calculateGrade12(cleanMatches, safeTotal);
    const { tabSwitches, durationSec } = antiCheat.getSnapshot();
    const honesty = getHonestyStatus(tabSwitches, durationSec, safeTotal, grade12);
    const honestyStatus = honesty?.status || 'clean';

    try {
      // Best-score retention: зберігаємо у clio_lesson_progress як warmup:<id>
      const { data: existing } = await supabase
        .from('clio_lesson_progress')
        .select('*')
        .eq('student_id', studentSession.studentId)
        .eq('topic_id', topicKey)
        .maybeSingle();

      const prevScore = existing?.quiz_score ?? null;
      const bestScore = prevScore === null ? pct : Math.max(Number(prevScore), pct);
      const prevGrade12 = resolveGrade12(existing);
      const bestGrade12 = prevGrade12 === null ? grade12 : Math.max(Number(prevGrade12), grade12);

      const basePayload = {
        class_id: studentSession.classId,
        student_id: studentSession.studentId,
        topic_id: topicKey,
        completed_stations: [1],
        quiz_score: bestScore,
        reflection: existing?.reflection ?? null,
        badge: existing?.badge ?? 'Логічні пари',
      };

      const extendedPayload = {
        ...basePayload,
        grade_12: bestGrade12,
        tab_switches: tabSwitches,
        duration_sec: durationSec,
      };

      const { error: upsertErr } = await supabase
        .from('clio_lesson_progress')
        .upsert(extendedPayload, { onConflict: 'student_id,topic_id' });

      if (upsertErr) {
        await supabase
          .from('clio_lesson_progress')
          .upsert(basePayload, { onConflict: 'student_id,topic_id' });
      }
    } catch {
      // Не блокуємо показ результату учню при помилці мережі
    }

    try {
      const res = await awardStudentElevation({
        studentId: studentSession.studentId,
        activityType: 'warmup',
        sourceId: topicKey,
        sourceTitle: meta.title || 'Логічні пари 4×4',
        grade12,
        honestyStatus,
        tabSwitches,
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
      // Ігноруємо помилку висоти — оцінка вже збережена
    } finally {
      setSaving(false);
    }
  }, [isProjector, studentSession, totalPairs, cleanMatches, topicKey, meta.title, antiCheat, onElevationAwarded]);

  const attemptPair = useCallback(
    (leftId, rightId) => {
      if (!leftId || !rightId || mismatchPair) return;
      if (matchedMap[leftId] || matchedMap[rightId]) return;

      if (leftId === rightId) {
        const leftNum = (leftIndexById[leftId] ?? 0) + 1;
        const rightLetter = getRightLetter(rightIndexById[rightId] ?? 0);
        setMatchedMap((prev) => ({
          ...prev,
          [leftId]: { code: `${leftNum}↔${rightLetter}` },
        }));
        const dirtyKey = `${roundIdx}:${leftId}`;
        if (!dirtyLeftKeysRef.current.has(dirtyKey)) {
          setCleanMatches((c) => c + 1);
        }
        setSelectedLeftId(null);
        setSelectedRightId(null);
      } else {
        setMistakes((m) => m + 1);
        dirtyLeftKeysRef.current.add(`${roundIdx}:${leftId}`);
        setMismatchPair({ leftId, rightId });
        clearMismatchTimer();
        mismatchTimerRef.current = window.setTimeout(() => {
          setMismatchPair(null);
          setSelectedLeftId(null);
          setSelectedRightId(null);
          mismatchTimerRef.current = null;
        }, 450);
      }
    },
    [mismatchPair, matchedMap, leftIndexById, rightIndexById, roundIdx, clearMismatchTimer]
  );

  const handleTapLeft = useCallback(
    (id) => {
      if (finished || mismatchPair || matchedMap[id]) return;
      if (selectedLeftId === id) {
        setSelectedLeftId(null);
        return;
      }
      setSelectedLeftId(id);
      if (selectedRightId) {
        attemptPair(id, selectedRightId);
      }
    },
    [finished, mismatchPair, matchedMap, selectedLeftId, selectedRightId, attemptPair]
  );

  const handleTapRight = useCallback(
    (id) => {
      if (finished || mismatchPair || matchedMap[id]) return;
      if (selectedRightId === id) {
        setSelectedRightId(null);
        return;
      }
      setSelectedRightId(id);
      if (selectedLeftId) {
        attemptPair(selectedLeftId, id);
      }
    },
    [finished, mismatchPair, matchedMap, selectedRightId, selectedLeftId, attemptPair]
  );

  const handleRevealAllPairs = useCallback(() => {
    clearMismatchTimer();
    const next = {};
    leftPairs.forEach((p, idx) => {
      const rightIdx = rightIndexById[p.id] ?? idx;
      next[p.id] = { code: `${idx + 1}↔${getRightLetter(rightIdx)}` };
    });
    setMatchedMap(next);
    setSelectedLeftId(null);
    setSelectedRightId(null);
    setMismatchPair(null);
  }, [clearMismatchTimer, leftPairs, rightIndexById]);

  const handleReshuffleUnmatched = useCallback(() => {
    if (allMatched || mismatchPair) return;
    setRightOrder((prev) => {
      const unmatched = prev.filter((p) => !matchedMap[p.id]);
      if (unmatched.length <= 1) return prev;
      const shuffled = shuffleRightColumn(unmatched);
      let cursor = 0;
      return prev.map((p) => {
        if (matchedMap[p.id]) return p;
        const replacement = shuffled[cursor];
        cursor += 1;
        return replacement;
      });
    });
    setSelectedRightId(null);
  }, [allMatched, mismatchPair, matchedMap]);

  const handleNextRound = useCallback(() => {
    if (!allMatched) return;
    if (isLastRound) {
      finalizeRun();
      return;
    }
    setRoundIdx((r) => r + 1);
  }, [allMatched, isLastRound, finalizeRun]);

  // Клавіатурні скорочення для Режиму Проєктора 16:9
  useEffect(() => {
    if (!isProjector) return undefined;
    function onKey(e) {
      if (e.defaultPrevented) return;
      if (e.key === 'Escape') {
        onBack?.();
        return;
      }
      if (finished) {
        if (e.key === 'Enter') {
          e.preventDefault();
          onBack?.();
        }
        return;
      }
      if ((e.key === 'Enter' || e.key === 'ArrowRight') && allMatched) {
        e.preventDefault();
        handleNextRound();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isProjector, finished, allMatched, onBack, handleNextRound]);

  if (rounds.length === 0) {
    return (
      <div className="min-h-screen bg-[#F6F8F7] dark:bg-slate-900 flex items-center justify-center p-4">
        <div className="clio-surface p-6 max-w-md w-full text-center space-y-4">
          <Link2 size={28} strokeWidth={1.75} className="mx-auto text-slate-400" />
          <p className="text-sm text-slate-600 dark:text-slate-300">
            У цьому наборі ще немає раундів логічних пар.
          </p>
          <button
            type="button"
            onClick={onBack}
            className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition"
          >
            Повернутися до завдань
          </button>
        </div>
      </div>
    );
  }

  const finalGrade12 = calculateGrade12(cleanMatches, Math.max(1, totalPairs));
  const finalTone = getGradeTone(finalGrade12);
  const overallProgressPct = finished
    ? 100
    : Math.round(((roundIdx + (allMatched ? 1 : matchedCountInRound / Math.max(1, leftPairs.length))) / rounds.length) * 100);

  // Фінальний екран
  if (finished) {
    const finishCard = (
      <div className="clio-surface p-6 sm:p-8 max-w-lg w-full mx-auto text-center space-y-5">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
          <Sparkles size={28} strokeWidth={1.75} />
        </div>

        <div className="space-y-1">
          <h2 className="font-editorial text-2xl font-bold text-slate-900 dark:text-slate-50">
            {isProjector ? 'Усі раунди розібрано!' : 'Логічні пари завершено!'}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300">{meta.title}</p>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 p-3.5 space-y-1">
            <div className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
              З першої спроби
            </div>
            <div className="text-xl sm:text-2xl font-extrabold font-mono text-slate-900 dark:text-slate-50">
              {cleanMatches}/{totalPairs}
            </div>
          </div>

          <div className={`rounded-2xl border p-3.5 space-y-1 ${finalTone.badgeCls}`}>
            <div className="text-[11px] font-medium opacity-85">Оцінка</div>
            <div className="text-xl sm:text-2xl font-extrabold font-mono">
              {finalGrade12}/12
            </div>
          </div>

          <div className="rounded-2xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 p-3.5 space-y-1">
            <div className="text-[11px] font-medium text-rose-700 dark:text-rose-300">
              Помилок
            </div>
            <div className="text-xl sm:text-2xl font-extrabold font-mono text-rose-700 dark:text-rose-300">
              {mistakes}
            </div>
          </div>
        </div>

        {!isProjector && studentSession?.studentId && (
          <div className="rounded-2xl border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 p-3.5 text-sm">
            {saving && !elevationResult ? (
              <span className="text-slate-600 dark:text-slate-300">Зберігаємо результат…</span>
            ) : elevationResult?.awardedDelta > 0 ? (
              <div className="flex flex-wrap items-center justify-center gap-2 font-semibold text-amber-800 dark:text-amber-300">
                <Mountain size={17} strokeWidth={1.75} />
                <span className="font-mono">+{elevationResult.awardedDelta} м</span>
                <span>до висоти сходження</span>
                {elevationResult.leveledUp && elevationResult.newStation?.name && (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-xs font-bold">
                    Нова станція: {elevationResult.newStation.name}
                  </span>
                )}
              </div>
            ) : (
              <span className="text-slate-600 dark:text-slate-300">
                Найкращий результат і висоту за цю розминку збережено.
              </span>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={onBack}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white text-sm font-semibold transition"
        >
          <ArrowLeft size={16} strokeWidth={1.75} />
          <span>{isProjector ? 'Закрити проєктор' : 'Повернутися до завдань'}</span>
        </button>
      </div>
    );

    if (isProjector) {
      return (
        <div className="fixed inset-0 z-50 h-dvh w-screen overflow-hidden flex flex-col bg-[#F6F8F7] dark:bg-slate-900 text-slate-900 dark:text-slate-50">
          <div className="flex-1 min-h-0 flex flex-col overflow-y-auto px-4 py-6 items-center">
            <div className="my-auto w-full">{finishCard}</div>
          </div>
        </div>
      );
    }

    return (
      <div className="min-h-screen bg-[#F6F8F7] dark:bg-slate-900 px-4 py-8 flex items-center justify-center">
        {finishCard}
      </div>
    );
  }

  function cardStyle({ matched, selected, wrong }) {
    if (matched) {
      return 'border-emerald-500/70 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-950 dark:text-emerald-100 cursor-default';
    }
    if (wrong) {
      return 'border-rose-500 bg-rose-500/10 text-rose-900 dark:text-rose-200 animate-shake';
    }
    if (selected) {
      return 'border-amber-500 ring-2 ring-amber-500 bg-amber-50/70 dark:bg-amber-500/15 text-slate-900 dark:text-slate-50';
    }
    return 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 hover:border-amber-400 dark:hover:border-amber-500/60';
  }

  // Спільна двоколонкова сітка Tap-to-Match
  const matchingGrid = (
    <div className={isProjector ? 'grid grid-cols-2 gap-6' : 'grid grid-cols-2 gap-2.5'}>
      {/* Ліва колонка: 1–4 */}
      <div className={isProjector ? 'space-y-3' : 'space-y-2'}>
        <div className="text-[11px] sm:text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400 px-1 truncate">
          {currentRound.leftHeader || 'Поняття / Постать'}
        </div>
        {leftPairs.map((pair, idx) => {
          const match = matchedMap[pair.id];
          const isSelected = selectedLeftId === pair.id;
          const isWrong = mismatchPair?.leftId === pair.id;
          return (
            <button
              key={`L-${pair.id}`}
              type="button"
              disabled={Boolean(match)}
              onClick={() => handleTapLeft(pair.id)}
              className={`w-full text-left rounded-xl border transition flex flex-col justify-between gap-1.5 ${
                isProjector
                  ? 'p-4 min-h-[82px] text-[clamp(1rem,1.5vw,1.35rem)] leading-snug'
                  : 'p-2.5 min-h-[64px] text-xs sm:text-sm leading-snug'
              } ${cardStyle({ matched: Boolean(match), selected: isSelected, wrong: isWrong })}`}
            >
              <div className="flex items-start justify-between gap-1.5">
                <span
                  className={`shrink-0 rounded-lg font-mono font-bold flex items-center justify-center ${
                    isProjector ? 'w-7 h-7 text-sm' : 'w-5 h-5 text-[11px]'
                  } ${
                    match
                      ? 'bg-emerald-600 text-white'
                      : isSelected
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {idx + 1}
                </span>
                {match && (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-600/15 text-emerald-800 dark:text-emerald-300 font-mono text-[10px] sm:text-xs font-bold shrink-0">
                    <CheckCircle2 size={isProjector ? 14 : 12} strokeWidth={2} />
                    <span>{match.code}</span>
                  </span>
                )}
                {isWrong && (
                  <XCircle size={isProjector ? 18 : 14} strokeWidth={2} className="text-rose-600 dark:text-rose-400 shrink-0" />
                )}
              </div>
              <span className="font-semibold break-words">{pair.left}</span>
            </button>
          );
        })}
      </div>

      {/* Права колонка: А–Г (перемішана Fisher-Yates) */}
      <div className={isProjector ? 'space-y-3' : 'space-y-2'}>
        <div className="text-[11px] sm:text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400 px-1 truncate">
          {currentRound.rightHeader || 'Відповідник'}
        </div>
        {rightOrder.map((pair, idx) => {
          const match = matchedMap[pair.id];
          const isSelected = selectedRightId === pair.id;
          const isWrong = mismatchPair?.rightId === pair.id;
          return (
            <button
              key={`R-${pair.id}`}
              type="button"
              disabled={Boolean(match)}
              onClick={() => handleTapRight(pair.id)}
              className={`w-full text-left rounded-xl border transition flex flex-col justify-between gap-1.5 ${
                isProjector
                  ? 'p-4 min-h-[82px] text-[clamp(1rem,1.5vw,1.35rem)] leading-snug'
                  : 'p-2.5 min-h-[64px] text-xs sm:text-sm leading-snug'
              } ${cardStyle({ matched: Boolean(match), selected: isSelected, wrong: isWrong })}`}
            >
              <div className="flex items-start justify-between gap-1.5">
                <span
                  className={`shrink-0 rounded-lg font-mono font-bold flex items-center justify-center ${
                    isProjector ? 'w-7 h-7 text-sm' : 'w-5 h-5 text-[11px]'
                  } ${
                    match
                      ? 'bg-emerald-600 text-white'
                      : isSelected
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {getRightLetter(idx)}
                </span>
                {match && (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-600/15 text-emerald-800 dark:text-emerald-300 font-mono text-[10px] sm:text-xs font-bold shrink-0">
                    <CheckCircle2 size={isProjector ? 14 : 12} strokeWidth={2} />
                    <span>{match.code}</span>
                  </span>
                )}
                {isWrong && (
                  <XCircle size={isProjector ? 18 : 14} strokeWidth={2} className="text-rose-600 dark:text-rose-400 shrink-0" />
                )}
              </div>
              <span className="font-medium break-words">{pair.right}</span>
            </button>
          );
        })}
      </div>
    </div>
  );

  // Режим Проєктора 16:9
  if (isProjector) {
    return (
      <div className="fixed inset-0 z-50 h-dvh w-screen overflow-hidden flex flex-col bg-[#F6F8F7] dark:bg-slate-900 text-slate-900 dark:text-slate-50">
        <header className="shrink-0 h-14 px-4 sm:px-6 bg-white/95 dark:bg-slate-800/95 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between gap-4">
          <div className="min-w-0 flex-1 flex items-center gap-2.5">
            <span className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs font-bold whitespace-nowrap">
              <Link2 size={14} strokeWidth={1.75} />
              <span>Пари 4×4</span>
            </span>
            <h1 className="text-sm sm:text-base font-bold truncate" title={meta.title}>
              {meta.title}
            </h1>
          </div>

          <div className="shrink-0 flex items-center gap-2">
            <span className="text-xs sm:text-sm font-mono font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
              Раунд {roundIdx + 1} / {rounds.length}
            </span>
            <ThemeToggleButton />
            <button
              type="button"
              onClick={onBack}
              className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-semibold whitespace-nowrap transition"
            >
              Вийти (Esc)
            </button>
          </div>
        </header>

        <main className="flex-1 min-h-0 flex flex-col overflow-y-auto px-4 sm:px-6 py-3 items-center">
          <div className="my-auto w-full max-w-6xl shrink-0 clio-surface p-5 lg:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-editorial text-[clamp(1.1rem,1.75vw,1.5rem)] font-bold text-slate-900 dark:text-slate-50">
                {currentRound.title || `Раунд ${roundIdx + 1}`}
              </h2>
              <span className="text-xs sm:text-sm font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                З’єднано: {matchedCountInRound}/{leftPairs.length}
              </span>
            </div>

            {matchingGrid}
          </div>
        </main>

        <footer className="shrink-0 px-4 sm:px-6 py-2.5 bg-white/95 dark:bg-slate-800/95 border-t border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={allMatched}
              onClick={handleRevealAllPairs}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-500/15 dark:hover:bg-amber-500/25 border border-amber-300 dark:border-amber-500/40 text-amber-900 dark:text-amber-200 text-xs sm:text-sm font-semibold disabled:opacity-45 transition"
            >
              <Eye size={16} strokeWidth={1.75} />
              <span>Показати всі пари</span>
            </button>

            <button
              type="button"
              disabled={allMatched}
              onClick={handleReshuffleUnmatched}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-semibold disabled:opacity-45 transition"
            >
              <Shuffle size={15} strokeWidth={1.75} />
              <span>Перемішати</span>
            </button>
          </div>

          <span className="hidden md:inline text-xs text-slate-500 dark:text-slate-400">
            Натисни 2 картки, щоб з’єднати пару · Enter / → — далі
          </span>

          <button
            type="button"
            disabled={!allMatched}
            onClick={handleNextRound}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white text-xs sm:text-sm font-semibold disabled:opacity-40 transition"
          >
            <span>{isLastRound ? 'Підсумок' : 'Наступний раунд'}</span>
            <ArrowRight size={15} strokeWidth={1.75} />
          </button>
        </footer>
      </div>
    );
  }

  // Режим учня (Mobile-First)
  return (
    <div className="min-h-screen bg-[#F6F8F7] dark:bg-slate-900 text-slate-900 dark:text-slate-50 flex flex-col">
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-800/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-700">
        <div className="max-w-2xl mx-auto px-4 py-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white shrink-0"
            >
              <ArrowLeft size={16} strokeWidth={1.75} />
              <span>Назад</span>
            </button>

            <span className="text-xs sm:text-sm font-bold truncate text-center flex-1 px-1">
              {meta.title}
            </span>

            <span className="text-xs font-mono font-semibold text-rose-600 dark:text-rose-400 shrink-0">
              Помилки: {mistakes}
            </span>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] font-medium text-slate-600 dark:text-slate-300">
              <span>Раунд {roundIdx + 1} із {rounds.length}</span>
              <span>{matchedCountInRound}/{leftPairs.length} пар</span>
            </div>
            <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-600 dark:bg-emerald-500 transition-all duration-300"
                style={{ width: `${overallProgressPct}%` }}
              />
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-2xl w-full mx-auto px-3 sm:px-4 py-4 space-y-4">
        <div className="clio-surface p-3.5 sm:p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-editorial text-base sm:text-lg font-bold text-slate-900 dark:text-slate-50 leading-snug">
              {currentRound.title || `Раунд ${roundIdx + 1}`}
            </h2>
            <button
              type="button"
              disabled={allMatched}
              onClick={handleReshuffleUnmatched}
              aria-label="Перемішати праву колонку"
              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-200 disabled:opacity-40 transition shrink-0"
            >
              <Shuffle size={15} strokeWidth={1.75} />
            </button>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400">
            Натисни картку зліва та відповідну їй справа, щоб утворити пару.
          </p>

          {matchingGrid}

          {allMatched && (
            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={handleNextRound}
                className="w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white text-sm font-semibold transition"
              >
                <span>{isLastRound ? 'Завершити' : 'Наступний раунд'}</span>
                <ArrowRight size={16} strokeWidth={1.75} />
              </button>
            </div>
          )}
        </div>
      </main>

      <AntiCheatToast message={antiCheat.toastMessage} onDismiss={antiCheat.dismissToast} />
    </div>
  );
}
