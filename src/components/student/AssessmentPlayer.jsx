import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  Loader2,
  PauseCircle,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldAlert,
  WifiOff,
  XCircle,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import LessonMedia from '../LessonMedia';
import {
  buildAssessmentVariant,
  clearLocalAttemptCache,
  fetchPacksByIds,
  gradeAssessment,
  isQuestionAnswered,
  loadLocalAttemptCache,
  saveLocalAttemptCache,
} from '../../utils/assessmentEngine';

const QUIZ_LETTERS = ['А', 'Б', 'В', 'Г'];
const AWAY_THRESHOLD_MS = 2500;
const POLL_INTERVAL_MS = 12000;

const BLOCK_LABELS = {
  chronology: 'ГР1 · Хронологія',
  matching: 'ГР2 · Відповідність',
  factcheck: 'ГР2 · Детектор фактів',
  quiz: 'ГР3 · Аналітичний тест',
};

function formatClock(totalSeconds) {
  const safe = Math.max(0, Math.floor(totalSeconds || 0));
  const mm = Math.floor(safe / 60);
  const ss = safe % 60;
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

function normalizeAnticheatFlags(raw) {
  const base = raw && typeof raw === 'object' ? raw : {};
  return {
    tab_switches: Number.isFinite(Number(base.tab_switches)) ? Number(base.tab_switches) : 0,
    away_seconds: Number.isFinite(Number(base.away_seconds)) ? Number(base.away_seconds) : 0,
    split_screen: Boolean(base.split_screen),
    events: Array.isArray(base.events) ? base.events.slice(-50) : [],
  };
}

function countAnsweredItems(answersObj) {
  if (!answersObj || typeof answersObj !== 'object') return 0;
  return Object.values(answersObj).filter((v) => {
    if (Array.isArray(v)) return v.length > 0;
    if (v && typeof v === 'object') return Object.keys(v).length > 0;
    return v !== undefined && v !== null;
  }).length;
}

function hasItemMedia(media) {
  if (!media || typeof media !== 'object') return false;
  return Boolean(
    media.image ||
      media.image_url ||
      (Array.isArray(media.images) && media.images.length > 0) ||
      media.sourceText
  );
}

function QuestionMediaBlock({ media, alt, maxHeight = null, onLightboxChange }) {
  if (!hasItemMedia(media)) return null;

  const list = [];
  const seen = new Set();
  const primary = media.image || media.image_url || '';
  if (primary) {
    seen.add(primary);
    list.push({ src: primary, caption: media.imageCaption || null });
  }
  if (Array.isArray(media.images)) {
    media.images.forEach((img) => {
      const src = typeof img === 'string' ? img : img?.src;
      if (src && !seen.has(src)) {
        seen.add(src);
        list.push({ src, caption: (typeof img === 'object' ? img?.caption : null) || null });
      }
    });
  }

  return (
    <div className="space-y-3" onClick={(e) => e.stopPropagation()}>
      {media.sourceText && (
        <div className="border-l-4 border-emerald-500 bg-slate-50 dark:bg-slate-900/60 px-3.5 py-2.5 rounded-r-xl space-y-1.5">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
            <FileText size={13} strokeWidth={1.75} />
            <span>Історичне джерело</span>
          </div>
          <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200 whitespace-normal break-words">
            {media.sourceText}
          </p>
        </div>
      )}

      {list.map((img, i) => (
        <LessonMedia
          key={`${img.src.slice(0, 48)}_${i}`}
          src={img.src}
          caption={img.caption}
          alt={alt}
          variant="student"
          maxHeight={maxHeight}
          onLightboxChange={onLightboxChange}
        />
      ))}
    </div>
  );
}

export default function AssessmentPlayer({
  assessment,
  attempt,
  studentSession,
  onSubmitted,
  onExit,
}) {
  // Усі хуки суворо на початку компонента (до будь-якого return)
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [variant, setVariant] = useState(null);
  const [answers, setAnswers] = useState({});
  const [currentIndex, setCurrentIndex] = useState(0);
  const [examStatus, setExamStatus] = useState(assessment?.status || 'open');
  const [remainingSec, setRemainingSec] = useState(
    Math.max(60, Number(assessment?.config?.time_limit_min || 15) * 60)
  );
  const [matchSelectedLeft, setMatchSelectedLeft] = useState(null);
  const [matchSelectedRight, setMatchSelectedRight] = useState(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [anticheatNotice, setAnticheatNotice] = useState(false);

  const answersRef = useRef({});
  const currentIndexRef = useRef(0);
  const examStatusRef = useRef(assessment?.status || 'open');
  const variantRef = useRef(null);
  const submittedOnceRef = useRef(false);
  const pausedMsRef = useRef(0);
  const pauseStartRef = useRef(null);
  const leftAtRef = useRef(null);
  const anticheatRef = useRef(normalizeAnticheatFlags(attempt?.anticheat_flags));
  const noticeTimerRef = useRef(null);
  const saveTimerRef = useRef(null);
  const mountedRef = useRef(true);
  const lightboxOpenRef = useRef(false);

  const handleLightboxChange = useCallback((isOpen) => {
    lightboxOpenRef.current = Boolean(isOpen);
  }, []);

  const timeLimitSec = useMemo(
    () => Math.max(60, Number(assessment?.config?.time_limit_min || 15) * 60),
    [assessment?.config?.time_limit_min]
  );

  const startedAtMs = useMemo(() => {
    const parsed = attempt?.started_at ? Date.parse(attempt.started_at) : NaN;
    return Number.isFinite(parsed) ? parsed : Date.now();
  }, [attempt?.started_at]);

  const allowBack = Boolean(assessment?.config?.allow_back);
  const totalQuestions = variant?.questions?.length || 0;
  const currentQuestion = variant?.questions?.[currentIndex] || null;
  const currentAnswer = currentQuestion ? answers[currentQuestion.id] : undefined;

  const answeredCount = useMemo(() => {
    if (!variant?.questions) return 0;
    return variant.questions.reduce(
      (acc, q) => (isQuestionAnswered(q, answers[q.id]) ? acc + 1 : acc),
      0
    );
  }, [variant, answers]);

  const persistProgressRemote = useCallback(
    async (nextIndex, nextAnswers) => {
      if (!attempt?.id || submittedOnceRef.current) return;
      try {
        await supabase
          .from('clio_assessment_attempts')
          .update({
            current_index: nextIndex,
            answers: nextAnswers,
            updated_at: new Date().toISOString(),
          })
          .eq('id', attempt.id);
      } catch {
        // Локальний кеш уже збережено
      }
    },
    [attempt?.id]
  );

  const persistAnticheatRemote = useCallback(async () => {
    if (!attempt?.id || submittedOnceRef.current) return;
    try {
      await supabase
        .from('clio_assessment_attempts')
        .update({
          anticheat_flags: anticheatRef.current,
          updated_at: new Date().toISOString(),
        })
        .eq('id', attempt.id);
    } catch {
      // Не блокуємо роботу при короткій втраті мережі
    }
  }, [attempt?.id]);

  const scheduleAutosave = useCallback(
    (nextIndex, nextAnswers) => {
      saveLocalAttemptCache(assessment.id, studentSession.studentId, {
        answers: nextAnswers,
        currentIndex: nextIndex,
        pausedMs: pausedMsRef.current,
      });
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(() => {
        persistProgressRemote(nextIndex, nextAnswers);
      }, 450);
    },
    [assessment.id, studentSession.studentId, persistProgressRemote]
  );

  const handleSubmit = useCallback(
    async () => {
      if (submittedOnceRef.current || submitting) return;
      const activeVariant = variantRef.current;
      if (!activeVariant) return;

      submittedOnceRef.current = true;
      setSubmitting(true);
      setSubmitError('');
      setConfirmOpen(false);

      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }

      const finalAnswers = answersRef.current || {};
      const graded = gradeAssessment(activeVariant, finalAnswers);
      const nowIso = new Date().toISOString();

      const payload = {
        status: 'submitted',
        current_index: currentIndexRef.current,
        answers: finalAnswers,
        score_raw: graded.scoreRaw,
        score_max: graded.scoreMax,
        score_12: graded.score12,
        gr1_pct: graded.gr1Pct,
        gr2_pct: graded.gr2Pct,
        gr3_pct: graded.gr3Pct,
        anticheat_flags: anticheatRef.current,
        submitted_at: nowIso,
        updated_at: nowIso,
      };

      try {
        const { data, error } = await supabase
          .from('clio_assessment_attempts')
          .update(payload)
          .eq('id', attempt.id)
          .select('*')
          .single();

        if (error) throw error;

        clearLocalAttemptCache(assessment.id, studentSession.studentId);
        if (mountedRef.current) {
          onSubmitted?.(data || { ...attempt, ...payload });
        }
      } catch {
        // Офлайн-стійкість: дозволяємо повторити відправку
        submittedOnceRef.current = false;
        saveLocalAttemptCache(assessment.id, studentSession.studentId, {
          answers: finalAnswers,
          currentIndex: currentIndexRef.current,
          pausedMs: pausedMsRef.current,
        });
        if (mountedRef.current) {
          setSubmitError('Немає зв\'язку. Відповіді збережено на пристрої');
          setSubmitting(false);
        }
      }
    },
    [attempt, assessment.id, studentSession.studentId, onSubmitted, submitting]
  );

  const showAnticheatBanner = useCallback(() => {
    setAnticheatNotice(true);
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) setAnticheatNotice(false);
    }, 6000);
  }, []);

  // Контроль монтування/розмонтування та очищення таймерів
  useEffect(() => {
    mountedRef.current = true;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      mountedRef.current = false;
      document.body.style.overflow = prevOverflow;
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, []);

  // Завантаження пакетів і відновлення стану спроби
  useEffect(() => {
    let active = true;
    async function init() {
      setLoading(true);
      setLoadError('');
      try {
        const packs = await fetchPacksByIds(supabase, assessment?.pack_ids || []);
        const built = buildAssessmentVariant(packs, assessment?.config || {}, attempt?.seed);
        if (!active) return;

        if (!built.questions.length) {
          setLoadError('У цій контрольній поки немає доступних завдань. Зверніться до вчителя.');
          setLoading(false);
          return;
        }

        const cached = loadLocalAttemptCache(assessment.id, studentSession.studentId);
        const remoteAnswers = attempt?.answers && typeof attempt.answers === 'object' ? attempt.answers : {};
        const remoteUpdatedAt = attempt?.updated_at ? Date.parse(attempt.updated_at) : 0;

        const useCache =
          cached &&
          (countAnsweredItems(cached.answers) > countAnsweredItems(remoteAnswers) ||
            (cached.updatedAt > remoteUpdatedAt && countAnsweredItems(cached.answers) >= countAnsweredItems(remoteAnswers)));

        const initialAnswers = useCache ? cached.answers : remoteAnswers;
        const rawIdx = useCache ? cached.currentIndex : Number(attempt?.current_index || 0);
        const clampedIdx = Math.max(0, Math.min(built.questions.length - 1, Number.isFinite(rawIdx) ? rawIdx : 0));

        if (cached?.pausedMs) {
          pausedMsRef.current = cached.pausedMs;
        }
        if (assessment?.status === 'paused') {
          pauseStartRef.current = Date.now();
        }

        variantRef.current = built;
        answersRef.current = initialAnswers;
        currentIndexRef.current = clampedIdx;
        anticheatRef.current = normalizeAnticheatFlags(attempt?.anticheat_flags);

        setVariant(built);
        setAnswers(initialAnswers);
        setCurrentIndex(clampedIdx);
        setLoading(false);
      } catch (e) {
        if (!active) return;
        setLoadError(e?.message || 'Не вдалося завантажити завдання.');
        setLoading(false);
      }
    }
    init();
    return () => {
      active = false;
    };
  }, [assessment?.id, assessment?.pack_ids, assessment?.config, assessment?.status, attempt?.seed, attempt?.answers, attempt?.current_index, attempt?.updated_at, attempt?.anticheat_flags, studentSession.studentId]);

  // Синхронізація статусу (Пауза: Тривога / Закрито) через Realtime + polling 12 с
  useEffect(() => {
    const applyStatus = (nextStatus) => {
      if (!nextStatus || !mountedRef.current) return;
      const prev = examStatusRef.current;
      if (nextStatus === prev) return;

      if (nextStatus === 'paused' && prev !== 'paused') {
        pauseStartRef.current = Date.now();
        leftAtRef.current = null;
      } else if (nextStatus === 'open' && prev === 'paused' && pauseStartRef.current) {
        pausedMsRef.current += Date.now() - pauseStartRef.current;
        pauseStartRef.current = null;
        saveLocalAttemptCache(assessment.id, studentSession.studentId, {
          answers: answersRef.current,
          currentIndex: currentIndexRef.current,
          pausedMs: pausedMsRef.current,
        });
      }

      examStatusRef.current = nextStatus;
      setExamStatus(nextStatus);

      if (nextStatus === 'closed' && !submittedOnceRef.current && variantRef.current) {
        handleSubmit();
      }
    };

    const channel = supabase
      .channel(`clio_assessment_${assessment.id}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'clio_assessments',
          filter: `id=eq.${assessment.id}`,
        },
        (payload) => {
          const st = payload?.new?.status;
          if (st) applyStatus(st);
        }
      )
      .subscribe();

    const pollId = window.setInterval(async () => {
      try {
        const { data } = await supabase
          .from('clio_assessments')
          .select('status')
          .eq('id', assessment.id)
          .maybeSingle();
        if (data?.status) applyStatus(data.status);
      } catch {
        // Ігноруємо разові мережеві збої
      }
    }, POLL_INTERVAL_MS);

    return () => {
      window.clearInterval(pollId);
      supabase.removeChannel(channel);
    };
  }, [assessment.id, studentSession.studentId, handleSubmit]);

  // Таймер зворотного відліку
  useEffect(() => {
    if (loading || !variant) return undefined;

    const tick = () => {
      if (submittedOnceRef.current) return;
      if (examStatusRef.current === 'paused') return;
      const elapsedSec = Math.max(0, Math.floor((Date.now() - startedAtMs - pausedMsRef.current) / 1000));
      const left = Math.max(0, timeLimitSec - elapsedSec);
      setRemainingSec(left);
      if (left <= 0 && !submittedOnceRef.current) {
        handleSubmit();
      }
    };

    tick();
    const intervalId = window.setInterval(tick, 1000);
    return () => window.clearInterval(intervalId);
  }, [loading, variant, startedAtMs, timeLimitSec, handleSubmit]);

  // Антисписування 2.2: виходи з вкладки (debounce 2.5 с) та split-screen
  useEffect(() => {
    if (loading || !variant) return undefined;

    const recordReturn = () => {
      if (lightboxOpenRef.current) {
        leftAtRef.current = null;
        return;
      }
      const leftAt = leftAtRef.current;
      if (!leftAt) return;
      leftAtRef.current = null;
      if (examStatusRef.current !== 'open' || submittedOnceRef.current) return;

      const awayMs = Date.now() - leftAt;
      if (awayMs < AWAY_THRESHOLD_MS) return;

      const awaySec = Math.max(1, Math.round(awayMs / 1000));
      const cur = anticheatRef.current;
      anticheatRef.current = {
        ...cur,
        tab_switches: cur.tab_switches + 1,
        away_seconds: cur.away_seconds + awaySec,
        events: [
          ...cur.events,
          { at: new Date().toISOString(), away_sec: awaySec },
        ].slice(-50),
      };
      persistAnticheatRemote();
      showAnticheatBanner();
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (examStatusRef.current === 'open' && !submittedOnceRef.current && !leftAtRef.current) {
          leftAtRef.current = Date.now();
        }
      } else {
        recordReturn();
      }
    };

    const onBlur = () => {
      if (lightboxOpenRef.current) return;
      if (examStatusRef.current === 'open' && !submittedOnceRef.current && !leftAtRef.current) {
        leftAtRef.current = Date.now();
      }
    };

    const onFocus = () => {
      recordReturn();
    };

    const checkSplitScreen = () => {
      if (examStatusRef.current !== 'open' || submittedOnceRef.current) return;
      const availW = window.screen?.availWidth || 0;
      const availH = window.screen?.availHeight || 0;
      const activeTag = String(document.activeElement?.tagName || '').toLowerCase();
      const inputFocused = activeTag === 'input' || activeTag === 'textarea';

      const desktopNarrow = availW >= 900 && window.innerWidth / availW < 0.72;
      const shortWindow = !inputFocused && availH >= 500 && window.outerHeight / availH < 0.75;

      if ((desktopNarrow || shortWindow) && !anticheatRef.current.split_screen) {
        anticheatRef.current = {
          ...anticheatRef.current,
          split_screen: true,
        };
        persistAnticheatRemote();
      }
    };

    checkSplitScreen();
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);
    window.addEventListener('resize', checkSplitScreen);

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('resize', checkSplitScreen);
    };
  }, [loading, variant, persistAnticheatRemote, showAnticheatBanner]);

  // Скидання тимчасового вибору пари при зміні питання
  useEffect(() => {
    setMatchSelectedLeft(null);
    setMatchSelectedRight(null);
  }, [currentIndex]);

  const updateAnswer = useCallback(
    (questionId, value) => {
      setAnswers((prev) => {
        const next = { ...prev, [questionId]: value };
        answersRef.current = next;
        scheduleAutosave(currentIndexRef.current, next);
        return next;
      });
    },
    [scheduleAutosave]
  );

  const goToIndex = useCallback(
    (nextIdx) => {
      if (!variantRef.current) return;
      const maxIdx = variantRef.current.questions.length - 1;
      const clamped = Math.max(0, Math.min(maxIdx, nextIdx));
      currentIndexRef.current = clamped;
      setCurrentIndex(clamped);
      scheduleAutosave(clamped, answersRef.current);
    },
    [scheduleAutosave]
  );

  const preventCheatAction = useCallback((e) => {
    e.preventDefault();
  }, []);

  /* ===== Обробники завдань ===== */

  const handleChronologyTap = (itemId) => {
    if (!currentQuestion) return;
    const arr = Array.isArray(currentAnswer) ? currentAnswer : [];
    const pos = arr.indexOf(itemId);
    if (pos !== -1) {
      updateAnswer(
        currentQuestion.id,
        arr.filter((id) => id !== itemId)
      );
    } else if (arr.length < currentQuestion.correctOrder.length) {
      updateAnswer(currentQuestion.id, [...arr, itemId]);
    }
  };

  const handleMatchLeftTap = (leftId) => {
    if (!currentQuestion) return;
    const map = currentAnswer && typeof currentAnswer === 'object' ? { ...currentAnswer } : {};
    if (map[leftId]) {
      delete map[leftId];
      updateAnswer(currentQuestion.id, map);
      setMatchSelectedLeft(null);
      return;
    }
    if (matchSelectedRight) {
      Object.keys(map).forEach((k) => {
        if (map[k] === matchSelectedRight) delete map[k];
      });
      map[leftId] = matchSelectedRight;
      updateAnswer(currentQuestion.id, map);
      setMatchSelectedLeft(null);
      setMatchSelectedRight(null);
      return;
    }
    setMatchSelectedLeft((prev) => (prev === leftId ? null : leftId));
  };

  const handleMatchRightTap = (rightId) => {
    if (!currentQuestion) return;
    const map = currentAnswer && typeof currentAnswer === 'object' ? { ...currentAnswer } : {};
    const linkedLeft = Object.keys(map).find((k) => map[k] === rightId);
    if (linkedLeft) {
      delete map[linkedLeft];
      updateAnswer(currentQuestion.id, map);
      setMatchSelectedRight(null);
      return;
    }
    if (matchSelectedLeft) {
      map[matchSelectedLeft] = rightId;
      updateAnswer(currentQuestion.id, map);
      setMatchSelectedLeft(null);
      setMatchSelectedRight(null);
      return;
    }
    setMatchSelectedRight((prev) => (prev === rightId ? null : rightId));
  };

  const isLastQuestion = totalQuestions > 0 && currentIndex === totalQuestions - 1;
  const isTimeCritical = remainingSec <= 120;
  const progressPct = totalQuestions > 0 ? Math.round(((currentIndex + 1) / totalQuestions) * 100) : 0;

  const playerContent = (
    <div
      onContextMenu={preventCheatAction}
      onCopy={preventCheatAction}
      onCut={preventCheatAction}
      onPaste={preventCheatAction}
      className="fixed inset-0 z-[100] h-[100dvh] w-full flex flex-col overflow-hidden bg-[#F6F8F7] dark:bg-[#0F172A] text-[#0F172A] dark:text-slate-50 select-none"
    >
      {/* Липка верхня панель іспиту */}
      <header className="shrink-0 bg-white dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 pt-[env(safe-area-inset-top)]">
        <div className="px-4 py-3">
          <div className="max-w-2xl mx-auto flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-50 truncate">
                {assessment?.title || 'Контрольна робота'}
              </h1>
              {totalQuestions > 0 && (
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Питання {currentIndex + 1} / {totalQuestions}
                </div>
              )}
            </div>

            <div
              aria-label="Залишилося часу"
              className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border font-mono text-sm font-bold tabular-nums transition ${
                isTimeCritical
                  ? 'bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/35 text-rose-600 dark:text-rose-400'
                  : 'bg-slate-100 dark:bg-slate-700/70 border-slate-200 dark:border-slate-600 text-slate-800 dark:text-slate-100'
              }`}
            >
              <Clock size={15} strokeWidth={1.75} />
              <span>{formatClock(remainingSec)}</span>
            </div>
          </div>

          {/* Тонкий індикатор прогресу */}
          {totalQuestions > 0 && (
            <div className="max-w-2xl mx-auto mt-2.5 h-1.5 w-full rounded-full bg-slate-200/80 dark:bg-slate-700 overflow-hidden">
              <div
                className="h-full bg-emerald-600 dark:bg-emerald-500 transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          )}
        </div>
      </header>

      {/* Сповіщення антисписування */}
      {anticheatNotice && (
        <div
          role="status"
          className="shrink-0 bg-amber-50 dark:bg-amber-950/70 border-b border-amber-200 dark:border-amber-500/40 px-4 py-2"
        >
          <div className="max-w-2xl mx-auto flex items-center gap-2 text-xs sm:text-sm font-medium text-amber-800 dark:text-amber-200">
            <ShieldAlert size={16} strokeWidth={1.75} className="shrink-0" />
            <span>Зафіксовано вихід зі сторінки іспиту</span>
          </div>
        </div>
      )}

      {/* Помилка мережі при здачі */}
      {submitError && (
        <div
          role="alert"
          className="shrink-0 bg-rose-50 dark:bg-rose-950/70 border-b border-rose-200 dark:border-rose-500/40 px-4 py-2.5"
        >
          <div className="max-w-2xl mx-auto flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-medium text-rose-700 dark:text-rose-200">
              <WifiOff size={16} strokeWidth={1.75} className="shrink-0" />
              <span>{submitError}</span>
            </div>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition disabled:opacity-60"
            >
              <RefreshCw size={13} strokeWidth={1.75} className={submitting ? 'animate-spin' : ''} />
              <span>Відправити ще раз</span>
            </button>
          </div>
        </div>
      )}

      {/* Основна область питання */}
      <main className="flex-1 min-h-0 overflow-y-auto px-4 py-4 sm:py-6">
        <div className="max-w-2xl mx-auto">
          {loading ? (
            <div className="clio-surface p-10 text-center space-y-3">
              <Loader2 size={24} strokeWidth={1.75} className="mx-auto animate-spin text-emerald-600 dark:text-emerald-400" />
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                Готуємо ваш індивідуальний варіант…
              </p>
            </div>
          ) : loadError ? (
            <div className="clio-surface p-8 text-center space-y-4">
              <AlertTriangle size={28} strokeWidth={1.75} className="mx-auto text-amber-600 dark:text-amber-400" />
              <p className="text-sm sm:text-base font-medium text-slate-700 dark:text-slate-200">
                {loadError}
              </p>
              <button
                type="button"
                onClick={() => onExit?.()}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition"
              >
                Повернутися
              </button>
            </div>
          ) : currentQuestion ? (
            <div className="clio-surface p-5 sm:p-6 space-y-5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {BLOCK_LABELS[currentQuestion.block] || currentQuestion.gr}
                </span>
                <span className="text-xs font-mono font-semibold text-slate-500 dark:text-slate-400">
                  {currentQuestion.maxPoints} б.
                </span>
              </div>

              {/* Блок 1: Хронологія (tap-to-order) */}
              {currentQuestion.block === 'chronology' && (
                <div className="space-y-4">
                  <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-50 leading-snug">
                    {currentQuestion.prompt}
                  </h2>

                  <div className="space-y-2.5">
                    {currentQuestion.items.map((item) => {
                      const arr = Array.isArray(currentAnswer) ? currentAnswer : [];
                      const orderPos = arr.indexOf(item.id);
                      const isPicked = orderPos !== -1;
                      const itemHasMedia = hasItemMedia(item);
                      const cardCls = `w-full min-h-[56px] p-3.5 rounded-2xl border text-left transition cursor-pointer ${
                        isPicked
                          ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-500 dark:border-emerald-400 text-slate-900 dark:text-slate-50'
                          : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-500 text-slate-800 dark:text-slate-100'
                      }`;

                      if (itemHasMedia) {
                        return (
                          <div
                            key={item.id}
                            role="button"
                            tabIndex={0}
                            onClick={() => handleChronologyTap(item.id)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                handleChronologyTap(item.id);
                              }
                            }}
                            className={`${cardCls} space-y-3`}
                          >
                            <div className="flex items-start gap-3">
                              <span
                                className={`shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-xs font-mono font-bold border ${
                                  isPicked
                                    ? 'bg-emerald-600 dark:bg-emerald-500 border-emerald-600 dark:border-emerald-500 text-white'
                                    : 'bg-slate-100 dark:bg-slate-700 border-slate-300 dark:border-slate-600 text-slate-400 dark:text-slate-400'
                                }`}
                              >
                                {isPicked ? orderPos + 1 : '·'}
                              </span>
                              <span className="text-sm sm:text-base leading-snug whitespace-normal break-words pt-0.5">
                                {item.text}
                              </span>
                            </div>
                            <QuestionMediaBlock
                              media={item}
                              alt={item.text}
                              maxHeight="max-h-32 sm:max-h-36"
                              onLightboxChange={handleLightboxChange}
                            />
                          </div>
                        );
                      }

                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleChronologyTap(item.id)}
                          className={`${cardCls} flex items-start gap-3`}
                        >
                          <span
                            className={`shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-xs font-mono font-bold border ${
                              isPicked
                                ? 'bg-emerald-600 dark:bg-emerald-500 border-emerald-600 dark:border-emerald-500 text-white'
                                : 'bg-slate-100 dark:bg-slate-700 border-slate-300 dark:border-slate-600 text-slate-400 dark:text-slate-400'
                            }`}
                          >
                            {isPicked ? orderPos + 1 : '·'}
                          </span>
                          <span className="text-sm sm:text-base leading-snug whitespace-normal break-words pt-0.5">
                            {item.text}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {Array.isArray(currentAnswer) && currentAnswer.length > 0 && (
                    <button
                      type="button"
                      onClick={() => updateAnswer(currentQuestion.id, [])}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition"
                    >
                      <RotateCcw size={14} strokeWidth={1.75} />
                      <span>Скинути порядок</span>
                    </button>
                  )}
                </div>
              )}

              {/* Блок 2: Відповідності (tap-to-pair) */}
              {currentQuestion.block === 'matching' && (() => {
                const pairMap = currentAnswer && typeof currentAnswer === 'object' ? currentAnswer : {};
                const orderedLeftKeys = currentQuestion.leftItems
                  .map((l) => l.id)
                  .filter((id) => Boolean(pairMap[id]));
                const pairNumberByLeft = {};
                const pairNumberByRight = {};
                orderedLeftKeys.forEach((lId, idx) => {
                  const num = idx + 1;
                  pairNumberByLeft[lId] = num;
                  pairNumberByRight[pairMap[lId]] = num;
                });

                return (
                  <div className="space-y-4">
                    <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-50 leading-snug">
                      {currentQuestion.prompt}
                    </h2>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                          Термін / дата
                        </div>
                        {currentQuestion.leftItems.map((left) => {
                          const pNum = pairNumberByLeft[left.id];
                          const selected = matchSelectedLeft === left.id;
                          const leftHasMedia = hasItemMedia(left);
                          const leftCls = `w-full min-h-[52px] p-3 rounded-2xl border text-left transition cursor-pointer ${
                            selected
                              ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-500 text-slate-900 dark:text-slate-50 ring-2 ring-amber-400/40'
                              : pNum
                                ? 'bg-emerald-50/80 dark:bg-emerald-500/12 border-emerald-400 dark:border-emerald-500/50 text-slate-900 dark:text-slate-50'
                                : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-500 text-slate-800 dark:text-slate-100'
                          }`;

                          if (leftHasMedia) {
                            return (
                              <div
                                key={left.id}
                                role="button"
                                tabIndex={0}
                                onClick={() => handleMatchLeftTap(left.id)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    handleMatchLeftTap(left.id);
                                  }
                                }}
                                className={`${leftCls} space-y-2.5`}
                              >
                                <div className="flex items-start gap-2.5">
                                  <span
                                    className={`shrink-0 w-6 h-6 rounded-full flex items-center justify-center text-xs font-mono font-bold ${
                                      pNum
                                        ? 'bg-emerald-600 dark:bg-emerald-500 text-white'
                                        : selected
                                          ? 'bg-amber-500 text-white'
                                          : 'bg-slate-100 dark:bg-slate-700 text-slate-400'
                                    }`}
                                  >
                                    {pNum || '·'}
                                  </span>
                                  <span className="text-sm leading-snug whitespace-normal break-words">
                                    {left.text}
                                  </span>
                                </div>
                                <QuestionMediaBlock
                                  media={left}
                                  alt={left.text}
                                  maxHeight="max-h-28 sm:max-h-32"
                                  onLightboxChange={handleLightboxChange}
                                />
                              </div>
                            );
                          }

                          return (
                            <button
                              key={left.id}
                              type="button"
                              onClick={() => handleMatchLeftTap(left.id)}
                              className={`${leftCls} flex items-start gap-2.5`}
                            >
                              <span
                                className={`shrink-0 w-6 h-6 rounded-full flex items-center justify-center text-xs font-mono font-bold ${
                                  pNum
                                    ? 'bg-emerald-600 dark:bg-emerald-500 text-white'
                                    : selected
                                      ? 'bg-amber-500 text-white'
                                      : 'bg-slate-100 dark:bg-slate-700 text-slate-400'
                                }`}
                              >
                                {pNum || '·'}
                              </span>
                              <span className="text-sm leading-snug whitespace-normal break-words">
                                {left.text}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      <div className="space-y-2">
                        <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                          Відповідник
                        </div>
                        {currentQuestion.rightItems.map((right) => {
                          const pNum = pairNumberByRight[right.id];
                          const selected = matchSelectedRight === right.id;
                          return (
                            <button
                              key={right.id}
                              type="button"
                              onClick={() => handleMatchRightTap(right.id)}
                              className={`w-full min-h-[52px] p-3 rounded-2xl border text-left flex items-start gap-2.5 transition ${
                                selected
                                  ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-500 text-slate-900 dark:text-slate-50 ring-2 ring-amber-400/40'
                                  : pNum
                                    ? 'bg-emerald-50/80 dark:bg-emerald-500/12 border-emerald-400 dark:border-emerald-500/50 text-slate-900 dark:text-slate-50'
                                    : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-500 text-slate-800 dark:text-slate-100'
                              }`}
                            >
                              <span
                                className={`shrink-0 w-6 h-6 rounded-full flex items-center justify-center text-xs font-mono font-bold ${
                                  pNum
                                    ? 'bg-emerald-600 dark:bg-emerald-500 text-white'
                                    : selected
                                      ? 'bg-amber-500 text-white'
                                      : 'bg-slate-100 dark:bg-slate-700 text-slate-400'
                                }`}
                              >
                                {pNum || '·'}
                              </span>
                              <span className="text-sm leading-snug whitespace-normal break-words">
                                {right.text}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {orderedLeftKeys.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setMatchSelectedLeft(null);
                          setMatchSelectedRight(null);
                          updateAnswer(currentQuestion.id, {});
                        }}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition"
                      >
                        <RotateCcw size={14} strokeWidth={1.75} />
                        <span>Скинути пари</span>
                      </button>
                    )}
                  </div>
                );
              })()}

              {/* Блок 3: Детектор фактів */}
              {currentQuestion.block === 'factcheck' && (
                <div className="space-y-5">
                  <p className="text-base sm:text-lg font-semibold text-slate-900 dark:text-slate-50 leading-relaxed whitespace-normal break-words">
                    {currentQuestion.statement}
                  </p>

                  <QuestionMediaBlock
                    media={currentQuestion}
                    alt="Ілюстрація до твердження"
                    onLightboxChange={handleLightboxChange}
                  />

                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => updateAnswer(currentQuestion.id, true)}
                      className={`min-h-[60px] rounded-2xl border px-4 py-3 flex items-center justify-center gap-2 text-sm sm:text-base font-bold transition ${
                        currentAnswer === true
                          ? 'bg-emerald-600 dark:bg-emerald-500 border-emerald-600 dark:border-emerald-500 text-white'
                          : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-emerald-400 text-slate-800 dark:text-slate-100'
                      }`}
                    >
                      <CheckCircle2 size={18} strokeWidth={1.75} />
                      <span>Правда</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => updateAnswer(currentQuestion.id, false)}
                      className={`min-h-[60px] rounded-2xl border px-4 py-3 flex items-center justify-center gap-2 text-sm sm:text-base font-bold transition ${
                        currentAnswer === false
                          ? 'bg-rose-600 dark:bg-rose-500 border-rose-600 dark:border-rose-500 text-white'
                          : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-rose-400 text-slate-800 dark:text-slate-100'
                      }`}
                    >
                      <XCircle size={18} strokeWidth={1.75} />
                      <span>Фейк</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Блок 4: Аналітичний тест */}
              {currentQuestion.block === 'quiz' && (
                <div className="space-y-4">
                  <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-50 leading-relaxed whitespace-normal break-words">
                    {currentQuestion.question}
                  </h2>

                  <QuestionMediaBlock
                    media={currentQuestion}
                    alt="Ілюстрація до запитання"
                    onLightboxChange={handleLightboxChange}
                  />

                  <div className="space-y-2.5">
                    {currentQuestion.options.map((opt, idx) => {
                      const selected = currentAnswer === idx;
                      return (
                        <button
                          key={`${currentQuestion.id}_opt_${idx}`}
                          type="button"
                          onClick={() => updateAnswer(currentQuestion.id, idx)}
                          className={`w-full min-h-[54px] p-3.5 rounded-2xl border text-left flex items-start gap-3 transition ${
                            selected
                              ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-600 dark:border-emerald-400 text-slate-900 dark:text-slate-50'
                              : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-500 text-slate-800 dark:text-slate-100'
                          }`}
                        >
                          <span
                            className={`shrink-0 w-7 h-7 rounded-xl flex items-center justify-center text-xs font-bold ${
                              selected
                                ? 'bg-emerald-600 dark:bg-emerald-500 text-white'
                                : 'bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                            }`}
                          >
                            {QUIZ_LETTERS[idx] || idx + 1}
                          </span>
                          <span className="text-sm sm:text-base leading-snug whitespace-normal break-words pt-0.5">
                            {opt}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </div>
      </main>

      {/* Нижня панель навігації під великий палець */}
      {!loading && !loadError && totalQuestions > 0 && (
        <footer className="shrink-0 border-t border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <div className="max-w-2xl mx-auto flex items-center justify-between gap-3">
            {allowBack ? (
              <button
                type="button"
                onClick={() => goToIndex(currentIndex - 1)}
                disabled={currentIndex === 0 || submitting}
                className="min-h-[46px] px-4 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700 text-slate-700 dark:text-slate-100 text-sm font-semibold inline-flex items-center gap-1.5 transition disabled:opacity-40"
              >
                <ChevronLeft size={16} strokeWidth={1.75} />
                <span>Назад</span>
              </button>
            ) : (
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Відповідей: {answeredCount} / {totalQuestions}
              </div>
            )}

            {isLastQuestion ? (
              <button
                type="button"
                onClick={() => setConfirmOpen(true)}
                disabled={submitting}
                className="min-h-[46px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white text-sm font-semibold inline-flex items-center gap-2 transition disabled:opacity-60"
              >
                {submitting ? (
                  <Loader2 size={16} strokeWidth={1.75} className="animate-spin" />
                ) : (
                  <Send size={16} strokeWidth={1.75} />
                )}
                <span>Завершити і здати</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => goToIndex(currentIndex + 1)}
                disabled={submitting}
                className="min-h-[46px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white text-sm font-semibold inline-flex items-center gap-1.5 transition disabled:opacity-60"
              >
                <span>Далі</span>
                <ChevronRight size={16} strokeWidth={1.75} />
              </button>
            )}
          </div>
        </footer>
      )}

      {/* Оверлей паузи (Тривога) */}
      {examStatus === 'paused' && (
        <div className="fixed inset-0 z-[110] bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-800 border border-amber-200 dark:border-amber-500/40 p-6 sm:p-7 text-center space-y-3 shadow-xl">
            <div className="mx-auto w-14 h-14 rounded-2xl bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <PauseCircle size={30} strokeWidth={1.75} />
            </div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-50">
              Роботу поставлено на паузу вчителем
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Таймер зупинено, усі відповіді збережено. Дочекайтесь відновлення роботи.
            </p>
          </div>
        </div>
      )}

      {/* Модалка підтвердження здачі (без window.confirm) */}
      {confirmOpen && (
        <div className="fixed inset-0 z-[115] bg-slate-900/55 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-6 space-y-4 shadow-xl">
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-50">
              Здати контрольну роботу?
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {answeredCount} з {totalQuestions} відповідей надано. Після здачі змінити відповіді буде неможливо.
            </p>
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700 text-slate-700 dark:text-slate-100 text-sm font-semibold transition"
              >
                Повернутись
              </button>
              <button
                type="button"
                onClick={handleSubmit}
                disabled={submitting}
                className="min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 text-white text-sm font-semibold transition disabled:opacity-60"
              >
                {submitting ? 'Надсилаємо…' : 'Здати роботу'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(playerContent, document.body) : playerContent;
}
