import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  FileSearch,
  Highlighter,
  Mountain,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAntiCheat } from '../hooks/useAntiCheat';
import { calculateGrade12, getGradeTone, getHonestyStatus, resolveGrade12 } from '../lib/grading';
import { awardStudentElevation } from '../lib/elevationEngine';
import AntiCheatToast from './AntiCheatToast';
import LessonMedia from './LessonMedia';
import ThemeToggleButton from './ThemeToggleButton';

function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildMarkerPattern(marker) {
  return escapeRegExp(marker).replace(/['’ʼ]/g, "['’ʼ]");
}

/**
 * Безпечно розбиває текст джерела на React-фрагменти та підсвічує перші revealCount знайдених маркерів.
 * Без вставки сирого HTML.
 */
export function highlightMarkers(text, markers = [], revealCount = 0) {
  const safeText = String(text ?? '');
  if (!safeText || !Array.isArray(markers) || markers.length === 0 || revealCount <= 0) {
    return [safeText];
  }

  const cleaned = markers
    .map((m) => String(m || '').trim())
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);

  if (cleaned.length === 0) return [safeText];

  let regex;
  try {
    const pattern = cleaned.map(buildMarkerPattern).join('|');
    regex = new RegExp(`(${pattern})`, 'giu');
  } catch {
    return [safeText];
  }

  const nodes = [];
  let lastIndex = 0;
  let highlighted = 0;
  let match;

  while ((match = regex.exec(safeText)) !== null) {
    const matchText = match[0];
    if (!matchText) {
      regex.lastIndex += 1;
      continue;
    }
    const start = match.index;
    if (start > lastIndex) {
      nodes.push(safeText.slice(lastIndex, start));
    }
    if (highlighted < revealCount) {
      highlighted += 1;
      nodes.push(
        <mark
          key={`mk-${start}-${highlighted}`}
          className="bg-amber-400/30 dark:bg-amber-400/25 text-amber-950 dark:text-amber-200 font-semibold px-1 rounded transition-colors duration-300"
        >
          {matchText}
        </mark>
      );
    } else {
      nodes.push(matchText);
    }
    lastIndex = start + matchText.length;
  }

  if (lastIndex < safeText.length) {
    nodes.push(safeText.slice(lastIndex));
  }

  return nodes.length > 0 ? nodes : [safeText];
}

export default function MarkerDetectorWarmup({
  pack,
  mode = 'student',
  studentSession = null,
  onElevationAwarded,
  onBack,
}) {
  const isProjector = mode === 'projector';
  const items = useMemo(() => (Array.isArray(pack?.items) ? pack.items : []), [pack]);
  const meta = pack?.meta || {};
  const topicKey = `warmup:${meta.id || 'marker-detector'}`;

  const [idx, setIdx] = useState(0);
  const [selectedOption, setSelectedOption] = useState(null);
  const [revealCount, setRevealCount] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [finished, setFinished] = useState(false);
  const [saving, setSaving] = useState(false);
  const [elevationResult, setElevationResult] = useState(null);
  const savedRef = useRef(false);

  const antiCheat = useAntiCheat(!isProjector && !finished && items.length > 0, 0);

  const currentItem = items[idx] || null;
  const markers = useMemo(
    () => (Array.isArray(currentItem?.markers) ? currentItem.markers.filter(Boolean) : []),
    [currentItem]
  );
  const answered = selectedOption !== null;
  const isLast = idx >= items.length - 1;

  const highlightedNodes = useMemo(
    () => highlightMarkers(currentItem?.excerpt || '', markers, revealCount),
    [currentItem?.excerpt, markers, revealCount]
  );

  const finalizeRun = useCallback(
    async (finalCorrect) => {
      setFinished(true);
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
          badge: existing?.badge ?? 'НМТ-Детектор',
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
          sourceTitle: meta.title || 'НМТ-Детектор',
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
      if (answered || !currentItem || finished) return;
      setSelectedOption(optionIndex);
      setRevealCount(Math.max(markers.length, 99));
      if (optionIndex === currentItem.correct) {
        setCorrectCount((c) => c + 1);
      }
    },
    [answered, currentItem, finished, markers.length]
  );

  const handleRevealOneMarker = useCallback(() => {
    if (answered || markers.length === 0) return;
    setRevealCount((c) => Math.min(markers.length, c + 1));
  }, [answered, markers.length]);

  const handleNext = useCallback(() => {
    if (!currentItem) return;
    if (isLast) {
      finalizeRun(correctCount);
      return;
    }
    setIdx((i) => i + 1);
    setSelectedOption(null);
    setRevealCount(0);
  }, [currentItem, isLast, finalizeRun, correctCount]);

  // Гарячі клавіші для Режиму Проєктора 16:9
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
      if (e.key === '1' || e.key === '2' || e.key === '3' || e.key === '4') {
        const optIdx = Number(e.key) - 1;
        if (optIdx < (currentItem?.options || []).length && !answered) {
          e.preventDefault();
          handleSelectOption(optIdx);
        }
        return;
      }
      if (e.code === 'KeyH' || String(e.key || '').toLowerCase() === 'h') {
        if (!answered && revealCount < markers.length) {
          e.preventDefault();
          handleRevealOneMarker();
        }
        return;
      }
      if (e.key === 'ArrowRight' || (e.key === 'Enter' && answered)) {
        e.preventDefault();
        handleNext();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    isProjector,
    finished,
    answered,
    currentItem,
    revealCount,
    markers.length,
    onBack,
    handleSelectOption,
    handleRevealOneMarker,
    handleNext,
  ]);

  if (items.length === 0) {
    return (
      <div className="min-h-screen bg-[#F6F8F7] dark:bg-slate-900 flex items-center justify-center p-4">
        <div className="clio-surface p-6 max-w-md w-full text-center space-y-4">
          <FileSearch size={28} strokeWidth={1.75} className="mx-auto text-slate-400" />
          <p className="text-sm text-slate-600 dark:text-slate-300">
            У цьому наборі ще немає історичних джерел.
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

  const finalGrade12 = calculateGrade12(correctCount, items.length);
  const finalTone = getGradeTone(finalGrade12);
  const progressPct = finished ? 100 : Math.round(((idx + (answered ? 1 : 0)) / items.length) * 100);
  const slideImage = currentItem?.image || currentItem?.image_url || null;

  // Спільний фінальний екран
  if (finished) {
    const finishCard = (
      <div className="clio-surface p-6 sm:p-8 max-w-lg w-full mx-auto text-center space-y-5">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
          <Sparkles size={28} strokeWidth={1.75} />
        </div>

        <div className="space-y-1">
          <h2 className="font-editorial text-2xl font-bold text-slate-900 dark:text-slate-50">
            {isProjector ? 'Детектор завершено!' : 'Розминку пройдено!'}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300">{meta.title}</p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 p-4 space-y-1">
            <div className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Правильних
            </div>
            <div className="text-2xl sm:text-3xl font-extrabold font-mono text-slate-900 dark:text-slate-50">
              {correctCount} / {items.length}
            </div>
          </div>

          <div className={`rounded-2xl border p-4 space-y-1 ${finalTone.badgeCls}`}>
            <div className="text-xs font-medium opacity-85">Оцінка (НУШ)</div>
            <div className="text-2xl sm:text-3xl font-extrabold font-mono">
              {finalGrade12} / 12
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

  // Спільна картка архівної виписки
  const excerptCard = (
    <div className="rounded-2xl border border-amber-200 dark:border-amber-500/30 border-l-4 border-l-amber-500 bg-amber-50/55 dark:bg-slate-800/90 p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-amber-800 dark:text-amber-300">
          <FileSearch size={15} strokeWidth={1.75} />
          <span>Історичне джерело</span>
        </span>
        {currentItem.sourceLabel && (
          <span className="text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-300">
            {currentItem.sourceLabel}
          </span>
        )}
      </div>

      {slideImage && (
        <LessonMedia
          src={slideImage}
          caption={currentItem.imageCaption || null}
          alt={currentItem.sourceLabel || 'Історичне джерело'}
          variant={isProjector ? 'projector' : 'student'}
        />
      )}

      <blockquote
        className={`font-editorial text-slate-900 dark:text-slate-100 leading-relaxed ${
          isProjector ? 'text-[clamp(1.05rem,1.7vw,1.45rem)]' : 'text-base'
        }`}
      >
        «{highlightedNodes}»
      </blockquote>
    </div>
  );

  // Блок варіантів відповідей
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
        if (answered) {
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
            disabled={answered}
            onClick={() => handleSelectOption(i)}
            className={`min-h-[48px] w-full text-left px-4 py-3 rounded-xl border transition flex items-start gap-3 ${cls} ${
              isProjector ? 'text-[clamp(0.95rem,1.3vw,1.15rem)] leading-snug' : 'text-sm sm:text-base leading-snug'
            }`}
          >
            <span className="shrink-0 mt-0.5 w-6 h-6 rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-mono text-xs font-bold flex items-center justify-center">
              {i + 1}
            </span>
            <span className="flex-1">{opt}</span>
            {answered && isCorrectOpt && (
              <CheckCircle2 size={18} strokeWidth={2} className="shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" />
            )}
            {answered && isPicked && !isCorrectOpt && (
              <XCircle size={18} strokeWidth={2} className="shrink-0 text-rose-600 dark:text-rose-400 mt-0.5" />
            )}
          </button>
        );
      })}
    </div>
  );

  // Інсайт після відповіді
  const insightBlock = answered && (
    <div className="rounded-2xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-500/10 p-4 space-y-2.5">
      <div className="flex items-start gap-2.5">
        <Sparkles size={17} strokeWidth={1.75} className="shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" />
        <div className="text-sm text-slate-800 dark:text-slate-100 leading-snug">
          <strong className="text-emerald-800 dark:text-emerald-300">Як впізнати на НМТ: </strong>
          {currentItem.nmtTip}
        </div>
      </div>

      {markers.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pl-6">
          {markers.map((m, i) => (
            <span
              key={i}
              className="px-2 py-0.5 rounded-md bg-amber-400/30 dark:bg-amber-400/20 border border-amber-400/50 text-amber-950 dark:text-amber-200 text-xs font-semibold"
            >
              {m}
            </span>
          ))}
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
              <FileSearch size={14} strokeWidth={1.75} />
              <span>НМТ-Детектор</span>
            </span>
            <h1 className="text-sm sm:text-base font-bold truncate" title={meta.title}>
              {meta.title}
            </h1>
          </div>

          <div className="shrink-0 flex items-center gap-2">
            <span className="text-xs sm:text-sm font-mono font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
              Джерело {idx + 1} із {items.length}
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
          <div className="my-auto w-full max-w-5xl shrink-0 clio-surface p-5 lg:p-6 space-y-4">
            {excerptCard}
            <h2 className="font-editorial text-[clamp(1.05rem,1.6vw,1.35rem)] font-bold text-slate-900 dark:text-slate-50 leading-snug">
              {currentItem.question}
            </h2>
            {optionsBlock}
            {insightBlock}
          </div>
        </main>

        <footer className="shrink-0 px-4 sm:px-6 py-2.5 bg-white/95 dark:bg-slate-800/95 border-t border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={answered || revealCount >= markers.length}
              onClick={handleRevealOneMarker}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-500/15 dark:hover:bg-amber-500/25 border border-amber-300 dark:border-amber-500/40 text-amber-900 dark:text-amber-200 text-xs sm:text-sm font-semibold disabled:opacity-45 transition"
            >
              <Highlighter size={16} strokeWidth={1.75} />
              <span>Підказка: 1 маркер</span>
              <span className="font-mono text-xs opacity-80">
                ({Math.min(revealCount, markers.length)}/{markers.length})
              </span>
            </button>
          </div>

          <span className="hidden md:inline text-xs text-slate-500 dark:text-slate-400">
            Клавіші: 1–4 — відповідь · H — 1 маркер · Enter / → — далі
          </span>

          <button
            type="button"
            onClick={handleNext}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white text-xs sm:text-sm font-semibold transition"
          >
            <span>{isLast ? 'Підсумок' : 'Наступне джерело'}</span>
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
        <div className="max-w-2xl mx-auto px-4 py-3 space-y-2.5">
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

            <span className="text-xs font-mono font-semibold text-slate-600 dark:text-slate-300 shrink-0">
              {idx + 1}/{items.length}
            </span>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] font-medium text-slate-600 dark:text-slate-300">
              <span>Джерело {idx + 1} із {items.length}</span>
              <span>{progressPct}%</span>
            </div>
            <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-600 dark:bg-emerald-500 transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-2xl w-full mx-auto px-4 py-5 space-y-4">
        <div className="clio-surface p-4 sm:p-5 space-y-4">
          {excerptCard}

          <h2 className="font-editorial text-lg font-bold text-slate-900 dark:text-slate-50 leading-snug">
            {currentItem.question}
          </h2>

          {optionsBlock}

          {insightBlock}

          {answered && (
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
