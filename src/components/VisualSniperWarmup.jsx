import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Anchor,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Crosshair,
  Flame,
  Mountain,
  Pause,
  Play,
  Timer,
  TimerOff,
  XCircle,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAntiCheat } from '../hooks/useAntiCheat';
import { calculateGrade12, getGradeTone, getHonestyStatus, resolveGrade12 } from '../lib/grading';
import { awardStudentElevation } from '../lib/elevationEngine';
import AntiCheatToast from './AntiCheatToast';
import LessonMedia from './LessonMedia';
import ThemeToggleButton from './ThemeToggleButton';

function getLimitSec(item, meta) {
  const raw = Number(item?.timeLimitSec ?? meta?.timeLimitSec ?? 10);
  if (!Number.isFinite(raw) || raw < 3) return 10;
  return Math.round(raw);
}

export default function VisualSniperWarmup({
  pack,
  mode = 'student',
  studentSession = null,
  onElevationAwarded,
  onBack,
}) {
  const isProjector = mode === 'projector';
  const items = useMemo(() => (Array.isArray(pack?.items) ? pack.items : []), [pack]);
  const meta = pack?.meta || {};
  const topicKey = `warmup:${meta.id || 'visual-sniper'}`;

  const [idx, setIdx] = useState(0);
  const currentItem = items[idx] || null;
  const limitSec = getLimitSec(currentItem, meta);
  const limitMs = limitSec * 1000;

  const [selectedOption, setSelectedOption] = useState(null);
  const [timedOut, setTimedOut] = useState(false);
  const [correctCount, setCorrectCount] = useState(0);
  const [streak, setStreak] = useState(0);
  const [maxStreak, setMaxStreak] = useState(0);
  const [finished, setFinished] = useState(false);
  const [saving, setSaving] = useState(false);
  const [elevationResult, setElevationResult] = useState(null);

  // Таймер та UDL «Без таймера»
  const [timerEnabled, setTimerEnabled] = useState(true);
  const [timerRunning, setTimerRunning] = useState(() => !isProjector);
  const [remainingMs, setRemainingMs] = useState(() => getLimitSec(items[0], meta) * 1000);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const savedRef = useRef(false);
  const lastTickRef = useRef(Date.now());

  const antiCheat = useAntiCheat(!isProjector && !finished && items.length > 0, 0);

  const resolved = selectedOption !== null || timedOut;
  const isLast = idx >= items.length - 1;

  const handleLightboxChange = useCallback((open) => {
    setLightboxOpen(Boolean(open));
  }, []);

  // Скидання таймера при переході до нового слайда
  useEffect(() => {
    const nextLimitMs = getLimitSec(items[idx], meta) * 1000;
    setRemainingMs(nextLimitMs);
    setTimerRunning(!isProjector);
    setLightboxOpen(false);
    lastTickRef.current = Date.now();
  }, [idx, isProjector, items, meta]);

  // Точний відлік часу (ставиться на паузу при відкритті Lightbox або вимкненому таймері)
  useEffect(() => {
    if (finished || resolved || !timerEnabled || !timerRunning || lightboxOpen) {
      return undefined;
    }

    lastTickRef.current = Date.now();
    const id = window.setInterval(() => {
      const now = Date.now();
      const delta = Math.max(0, now - lastTickRef.current);
      lastTickRef.current = now;
      setRemainingMs((prev) => Math.max(0, prev - delta));
    }, 100);

    return () => window.clearInterval(id);
  }, [finished, resolved, timerEnabled, timerRunning, lightboxOpen]);

  // Завершення раунду при вичерпанні часу (поза state updater)
  useEffect(() => {
    if (remainingMs <= 0 && !finished && !resolved && timerEnabled) {
      setTimedOut(true);
      setTimerRunning(false);
      setStreak(0);
    }
  }, [remainingMs, finished, resolved, timerEnabled]);

  const finalizeRun = useCallback(
    async (finalCorrect) => {
      setFinished(true);
      setTimerRunning(false);
      if (isProjector || !studentSession?.studentId || savedRef.current) return;
      savedRef.current = true;
      setSaving(true);

      const total = Math.max(1, items.length);
      const pct = Math.round((finalCorrect / total) * 100);
      const grade12 = calculateGrade12(finalCorrect, total);
      const { tabSwitches, durationSec } = antiCheat.getSnapshot();
      const honesty = getHonestyStatus(tabSwitches, durationSec, total, grade12);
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
          badge: existing?.badge ?? 'НМТ-Снайпер',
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
          sourceTitle: meta.title || 'НМТ-Снайпер',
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
    },
    [isProjector, studentSession, items.length, topicKey, meta.title, antiCheat, onElevationAwarded]
  );

  const handleSelectOption = useCallback(
    (optionIndex) => {
      if (resolved || !currentItem || finished) return;
      setSelectedOption(optionIndex);
      setTimerRunning(false);
      if (optionIndex === currentItem.correct) {
        setCorrectCount((c) => c + 1);
        setStreak((s) => {
          const next = s + 1;
          setMaxStreak((m) => Math.max(m, next));
          return next;
        });
      } else {
        setStreak(0);
      }
    },
    [resolved, currentItem, finished]
  );

  const handleToggleTimerEnabled = useCallback(() => {
    setTimerEnabled((enabled) => {
      const next = !enabled;
      if (next && !resolved && !isProjector) {
        setTimerRunning(true);
      }
      if (!next) {
        setTimerRunning(false);
      }
      return next;
    });
  }, [resolved, isProjector]);

  const handleToggleTimerRunning = useCallback(() => {
    if (!timerEnabled || resolved || lightboxOpen || remainingMs <= 0) return;
    lastTickRef.current = Date.now();
    setTimerRunning((r) => !r);
  }, [timerEnabled, resolved, lightboxOpen, remainingMs]);

  const handleNext = useCallback(() => {
    if (!currentItem) return;
    if (isLast) {
      finalizeRun(correctCount);
      return;
    }
    setIdx((i) => i + 1);
    setSelectedOption(null);
    setTimedOut(false);
  }, [currentItem, isLast, finalizeRun, correctCount]);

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
      if (e.code === 'Space' || e.key === ' ') {
        if (!lightboxOpen && timerEnabled && !resolved && remainingMs > 0) {
          e.preventDefault();
          handleToggleTimerRunning();
        }
        return;
      }
      if (e.key === '1' || e.key === '2' || e.key === '3' || e.key === '4') {
        const optIdx = Number(e.key) - 1;
        if (optIdx < (currentItem?.options || []).length && !resolved) {
          e.preventDefault();
          handleSelectOption(optIdx);
        }
        return;
      }
      if (e.key === 'ArrowRight' || (e.key === 'Enter' && resolved)) {
        e.preventDefault();
        handleNext();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    isProjector,
    finished,
    lightboxOpen,
    timerEnabled,
    resolved,
    remainingMs,
    currentItem,
    onBack,
    handleToggleTimerRunning,
    handleSelectOption,
    handleNext,
  ]);

  if (items.length === 0) {
    return (
      <div className="min-h-screen bg-[#F6F8F7] dark:bg-slate-900 flex items-center justify-center p-4">
        <div className="clio-surface p-6 max-w-md w-full text-center space-y-4">
          <Crosshair size={28} strokeWidth={1.75} className="mx-auto text-slate-400" />
          <p className="text-sm text-slate-600 dark:text-slate-300">
            У цьому наборі ще немає візуальних завдань.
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

  const remainingSec = Math.ceil(remainingMs / 1000);
  const timerPct = limitMs > 0 ? Math.max(0, Math.min(100, (remainingMs / limitMs) * 100)) : 0;
  const timerBarColor =
    remainingSec > 4
      ? 'bg-emerald-500'
      : remainingSec > 2
        ? 'bg-amber-500'
        : 'bg-rose-500';
  const timerTextColor =
    remainingSec > 4
      ? 'text-emerald-700 dark:text-emerald-400'
      : remainingSec > 2
        ? 'text-amber-700 dark:text-amber-400'
        : 'text-rose-700 dark:text-rose-400';

  const finalGrade12 = calculateGrade12(correctCount, items.length);
  const finalTone = getGradeTone(finalGrade12);
  const slideImage = currentItem?.image || currentItem?.image_url || null;

  // Фінальний екран
  if (finished) {
    const finishCard = (
      <div className="clio-surface p-6 sm:p-8 max-w-lg w-full mx-auto text-center space-y-5">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
          <Crosshair size={28} strokeWidth={1.75} />
        </div>

        <div className="space-y-1">
          <h2 className="font-editorial text-2xl font-bold text-slate-900 dark:text-slate-50">
            {isProjector ? 'Візуальний бліц завершено!' : 'НМТ-Снайпер пройдено!'}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300">{meta.title}</p>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 p-3.5 space-y-1">
            <div className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
              Влучно
            </div>
            <div className="text-xl sm:text-2xl font-extrabold font-mono text-slate-900 dark:text-slate-50">
              {correctCount}/{items.length}
            </div>
          </div>

          <div className={`rounded-2xl border p-3.5 space-y-1 ${finalTone.badgeCls}`}>
            <div className="text-[11px] font-medium opacity-85">Оцінка</div>
            <div className="text-xl sm:text-2xl font-extrabold font-mono">
              {finalGrade12}/12
            </div>
          </div>

          <div className="rounded-2xl border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 p-3.5 space-y-1">
            <div className="text-[11px] font-medium text-amber-800 dark:text-amber-300">
              Макс. серія
            </div>
            <div className="inline-flex items-center justify-center gap-1 text-xl sm:text-2xl font-extrabold font-mono text-amber-700 dark:text-amber-300">
              <Flame size={18} strokeWidth={2} />
              <span>{maxStreak}</span>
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

  // Плавна смужка таймера вгорі картки
  const timerStrip = timerEnabled ? (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className={`inline-flex items-center gap-1.5 font-mono font-bold ${timerTextColor}`}>
          <Timer size={14} strokeWidth={1.75} />
          <span>
            {timedOut
              ? 'Час вийшов'
              : lightboxOpen
                ? `${remainingSec} с (пауза — фото)`
                : !timerRunning && !resolved
                  ? `${remainingSec} с (на паузі)`
                  : `${remainingSec} с`}
          </span>
        </span>
        {currentItem.category && (
          <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-semibold">
            {currentItem.category}
          </span>
        )}
      </div>
      <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-100 ${timerBarColor}`}
          style={{ width: `${timerPct}%` }}
        />
      </div>
    </div>
  ) : (
    <div className="flex items-center justify-between gap-2 text-xs">
      <span className="inline-flex items-center gap-1.5 font-semibold text-slate-500 dark:text-slate-400">
        <TimerOff size={14} strokeWidth={1.75} />
        <span>Без таймера</span>
      </span>
      {currentItem.category && (
        <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-semibold">
          {currentItem.category}
        </span>
      )}
    </div>
  );

  // Антиспойлер: caption передаємо ТІЛЬКИ після відповіді або таймауту!
  const mediaBlock = slideImage && (
    <LessonMedia
      src={slideImage}
      caption={resolved ? currentItem.imageCaption || null : null}
      alt={currentItem.category || 'Ілюстрація НМТ-Снайпер'}
      variant={isProjector ? 'projector' : 'student'}
      maxHeight={isProjector ? 'max-h-[56vh]' : 'max-h-48'}
      onLightboxChange={handleLightboxChange}
    />
  );

  // Варіанти відповідей
  const optionsBlock = (
    <div
      className={
        isProjector
          ? 'grid grid-cols-1 sm:grid-cols-2 gap-3'
          : 'grid grid-cols-1 gap-2.5'
      }
    >
      {(currentItem.options || []).map((opt, i) => {
        const isCorrectOpt = i === currentItem.correct;
        const isPicked = selectedOption === i;

        let cls =
          'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 hover:border-amber-400 dark:hover:border-amber-500/60';
        if (resolved) {
          if (isCorrectOpt) {
            cls =
              'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-500 text-emerald-900 dark:text-emerald-200 font-semibold';
          } else if (isPicked) {
            cls =
              'bg-rose-50 dark:bg-rose-500/15 border-rose-500 text-rose-900 dark:text-rose-200';
          } else {
            cls =
              'bg-slate-50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-700/70 text-slate-500 dark:text-slate-400 opacity-60';
          }
        }

        return (
          <button
            key={i}
            type="button"
            disabled={resolved}
            onClick={() => handleSelectOption(i)}
            className={`min-h-[48px] w-full text-left px-4 py-3 rounded-xl border transition flex items-start gap-3 ${cls} ${
              isProjector ? 'text-[clamp(0.95rem,1.35vw,1.15rem)] leading-snug' : 'text-sm sm:text-base leading-snug'
            }`}
          >
            <span className="shrink-0 mt-0.5 w-6 h-6 rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-mono text-xs font-bold flex items-center justify-center">
              {i + 1}
            </span>
            <span className="flex-1">{opt}</span>
            {resolved && isCorrectOpt && (
              <CheckCircle2 size={18} strokeWidth={2} className="shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" />
            )}
            {resolved && isPicked && !isCorrectOpt && (
              <XCircle size={18} strokeWidth={2} className="shrink-0 text-rose-600 dark:text-rose-400 mt-0.5" />
            )}
          </button>
        );
      })}
    </div>
  );

  // Візуальний якір пам'яті (відкривається після відповіді або завершення часу)
  const anchorBlock = resolved && (
    <div className="space-y-2.5">
      {timedOut && (
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs font-bold">
          <TimerOff size={14} strokeWidth={1.75} />
          <span>Час вийшов — подивись правильну відповідь</span>
        </div>
      )}

      {currentItem.visualAnchor && (
        <div className="rounded-2xl border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-500/10 p-4 flex items-start gap-2.5">
          <Anchor size={18} strokeWidth={1.75} className="shrink-0 text-amber-700 dark:text-amber-300 mt-0.5" />
          <div className="space-y-0.5 text-sm leading-snug">
            <div className="font-bold text-amber-900 dark:text-amber-200">
              Візуальний якір пам’яті
            </div>
            <p className="text-amber-950 dark:text-amber-100">{currentItem.visualAnchor}</p>
          </div>
        </div>
      )}
    </div>
  );

  // Режим Проєктора 16:9
  if (isProjector) {
    return (
      <div className="fixed inset-0 z-50 h-dvh w-screen overflow-hidden flex flex-col bg-[#F6F8F7] dark:bg-slate-900 text-slate-900 dark:text-slate-50">
        <header className="shrink-0 h-14 px-4 sm:px-6 bg-white/95 dark:bg-slate-800/95 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between gap-4">
          <div className="min-w-0 flex-1 flex items-center gap-2.5">
            <span className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs font-bold whitespace-nowrap">
              <Crosshair size={14} strokeWidth={1.75} />
              <span>НМТ-Снайпер</span>
            </span>
            <h1 className="text-sm sm:text-base font-bold truncate" title={meta.title}>
              {meta.title}
            </h1>
          </div>

          <div className="shrink-0 flex items-center gap-2">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs font-mono font-bold">
              <Flame size={14} strokeWidth={1.75} />
              <span>{streak}</span>
            </span>
            <span className="text-xs sm:text-sm font-mono font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
              {idx + 1} / {items.length}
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
            {timerStrip}

            <div className={slideImage ? 'grid grid-cols-1 lg:grid-cols-[44%_1fr] gap-6 items-center' : 'space-y-4'}>
              {slideImage && <div className="min-w-0">{mediaBlock}</div>}

              <div className="min-w-0 space-y-4">
                <h2 className="font-editorial text-[clamp(1.15rem,2vw,1.65rem)] font-bold text-slate-900 dark:text-slate-50 leading-snug">
                  {currentItem.question}
                </h2>
                {optionsBlock}
                {anchorBlock}
              </div>
            </div>
          </div>
        </main>

        <footer className="shrink-0 px-4 sm:px-6 py-2.5 bg-white/95 dark:bg-slate-800/95 border-t border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {timerEnabled && !resolved && (
              <button
                type="button"
                onClick={handleToggleTimerRunning}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-500/15 dark:hover:bg-amber-500/25 border border-amber-300 dark:border-amber-500/40 text-amber-900 dark:text-amber-200 text-xs sm:text-sm font-semibold transition"
              >
                {timerRunning ? (
                  <>
                    <Pause size={15} strokeWidth={1.75} />
                    <span>Пауза</span>
                  </>
                ) : (
                  <>
                    <Play size={15} strokeWidth={1.75} />
                    <span>Старт {limitSec} с</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={handleToggleTimerEnabled}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-semibold transition"
            >
              {timerEnabled ? (
                <>
                  <TimerOff size={15} strokeWidth={1.75} />
                  <span>Без таймера</span>
                </>
              ) : (
                <>
                  <Timer size={15} strokeWidth={1.75} />
                  <span>З таймером</span>
                </>
              )}
            </button>
          </div>

          <span className="hidden md:inline text-xs text-slate-500 dark:text-slate-400">
            Пробіл — старт/пауза · 1–4 — відповідь · Enter / → — далі
          </span>

          <button
            type="button"
            onClick={handleNext}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white text-xs sm:text-sm font-semibold transition"
          >
            <span>{isLast ? 'Підсумок' : 'Наступне фото'}</span>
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
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white shrink-0"
          >
            <ArrowLeft size={16} strokeWidth={1.75} />
            <span>Назад</span>
          </button>

          <div className="flex items-center gap-2 shrink-0">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs font-mono font-bold">
              <Flame size={14} strokeWidth={1.75} />
              <span>{streak}</span>
            </span>

            <button
              type="button"
              onClick={handleToggleTimerEnabled}
              aria-label={timerEnabled ? 'Вимкнути таймер' : 'Увімкнути таймер'}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-200 text-xs font-semibold transition"
            >
              {timerEnabled ? (
                <>
                  <TimerOff size={13} strokeWidth={1.75} />
                  <span>Без таймера</span>
                </>
              ) : (
                <>
                  <Timer size={13} strokeWidth={1.75} />
                  <span>Таймер</span>
                </>
              )}
            </button>

            <span className="text-xs font-mono font-semibold text-slate-600 dark:text-slate-300">
              {idx + 1}/{items.length}
            </span>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-2xl w-full mx-auto px-4 py-5 space-y-4">
        <div className="clio-surface p-4 sm:p-5 space-y-4">
          {timerStrip}

          {mediaBlock}

          <h2 className="font-editorial text-lg font-bold text-slate-900 dark:text-slate-50 leading-snug">
            {currentItem.question}
          </h2>

          {optionsBlock}

          {anchorBlock}

          {resolved && (
            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={handleNext}
                className="w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white text-sm font-semibold transition"
              >
                <span>{isLast ? 'Показати результат' : 'Далі'}</span>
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
