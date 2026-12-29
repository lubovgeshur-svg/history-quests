import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BatteryLow,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Clock,
  Gamepad2,
  HelpCircle,
  KeyRound,
  Lock,
  Moon,
  Mountain,
  Play,
  Send,
  ShieldCheck,
  Sun,
  Sunrise,
  Sunset,
  X,
  Zap,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { extractGradeNumber } from '../../lib/clioSession';
import { getGradeTone, resolveGrade12 } from '../../lib/grading';
import { getBuiltinLessonsForGrade } from '../../data/builtinLessons';
import { WARMUPS_REGISTRY } from '../../data/warmupsRegistry';
import { ASSESSMENT_STATUS_META } from '../../utils/assessmentPool';
import {
  getDailyInsight,
  getTodayDateKey,
  MOOD_META,
  saveStudentCheckin,
  UNDERSTANDING_META,
} from '../../utils/studentCheckins';
import AssessmentPlayer from './AssessmentPlayer';
import StudentAvatar from './StudentAvatar';
import WinterWelcomeModal from '../WinterWelcomeModal';
import {
  ENABLE_WINTER_2027,
  getWinterBadgeById,
  getWinterBadgeId,
  hasSeenWinterWelcome,
  WINTER_BADGES,
  WINTER_HERO_SRC,
} from '../../config/winterTheme';

const WINTER_GOLD_CARD_STYLE = {
  outline: '1.5px dashed rgba(23, 42, 62, 0.28)',
  outlineOffset: '-7px',
};

const WINTER_CTA_STYLE = {
  outline: '1px dashed rgba(255, 255, 255, 0.4)',
  outlineOffset: '-4px',
};

function getTimeSlot(date = new Date()) {
  const h = date.getHours();
  if (h >= 5 && h < 12) return { Icon: Sunrise, label: 'Доброго ранку' };
  if (h >= 12 && h < 18) return { Icon: Sun, label: 'Добрий день' };
  if (h >= 18 && h < 22) return { Icon: Sunset, label: 'Добрий вечір' };
  return { Icon: Moon, label: 'Добрий вечір' };
}

export default function StudentHomeTab({
  studentSession,
  onOpenLearn,
  onOpenProgress,
  onOpenProfile,
  onOpenLesson,
}) {
  // Усі хуки суворо на початку компонента
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [elevationM, setElevationM] = useState(Number(studentSession?.elevationM || 0));
  const [avatarId, setAvatarId] = useState(
    studentSession?.avatarId || studentSession?.avatar_id || null
  );
  const [assessments, setAssessments] = useState([]);
  const [attemptsByAssessment, setAttemptsByAssessment] = useState({});
  const [topics, setTopics] = useState([]);
  const [packIds, setPackIds] = useState(() => new Set());
  const [progressByTopic, setProgressByTopic] = useState({});
  const [activeLiveCount, setActiveLiveCount] = useState(0);

  const [codeModalItem, setCodeModalItem] = useState(null);
  const [codeInput, setCodeInput] = useState('');
  const [codeError, setCodeError] = useState('');
  const [starting, setStarting] = useState(false);
  const [activeExam, setActiveExam] = useState(null); // { assessment, attempt }
  const [winterModalOpen, setWinterModalOpen] = useState(false);
  const [winterBadgeId, setWinterBadgeId] = useState(() =>
    getWinterBadgeId(studentSession?.studentId)
  );

  // Стан щоденного чек-іну та формувального «Світлофора розуміння»
  const [moodIn, setMoodIn] = useState(null);
  const [moodOut, setMoodOut] = useState(null);
  const [moodUpdating, setMoodUpdating] = useState(false);
  const [savingMood, setSavingMood] = useState(false);
  const [understanding, setUnderstanding] = useState(null);
  const [understandingEditing, setUnderstandingEditing] = useState(false);
  const [draftUnderstanding, setDraftUnderstanding] = useState(null); // 'yellow' | 'red' | null
  const [understandingNote, setUnderstandingNote] = useState('');
  const [savingUnderstanding, setSavingUnderstanding] = useState(false);

  const todayKey = useMemo(() => getTodayDateKey(), []);
  const timeSlot = useMemo(() => getTimeSlot(), []);
  const dailyInsight = useMemo(() => getDailyInsight(todayKey), [todayKey]);

  const studentGrade = extractGradeNumber(studentSession?.grade || studentSession?.className);

  const loadHomeData = useCallback(async () => {
    if (!studentSession?.classId || !studentSession?.studentId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    try {
      const progressPromise = supabase
        .from('clio_lesson_progress')
        .select('topic_id, quiz_score, grade_12, completed_stations, updated_at')
        .eq('student_id', studentSession.studentId)
        .then(async (res) => {
          if (!res.error) return res;
          return supabase
            .from('clio_lesson_progress')
            .select('topic_id, quiz_score, completed_stations')
            .eq('student_id', studentSession.studentId);
        });

      const [stRes, assRes, tRes, pRes, prRes, liveRes, chkRes] = await Promise.all([
        supabase
          .from('clio_students')
          .select('elevation_m, avatar_id')
          .eq('id', studentSession.studentId)
          .maybeSingle(),
        supabase
          .from('clio_assessments')
          .select('id, class_id, title, pack_ids, access_code, status, show_review, config, paused_at, created_at')
          .eq('class_id', studentSession.classId)
          .in('status', ['open', 'paused', 'closed'])
          .order('created_at', { ascending: false })
          .then((res) => (res.error ? { data: [] } : res)),
        supabase
          .from('clio_topic_access')
          .select('id, class_id, topic_id, title, sort_order, is_unlocked, track_level, target_student_ids')
          .eq('class_id', studentSession.classId)
          .order('sort_order', { ascending: true }),
        supabase.from('clio_lesson_packs').select('topic_id'),
        progressPromise,
        supabase
          .from('clio_live_sessions')
          .select('id', { count: 'exact', head: true })
          .eq('class_id', studentSession.classId)
          .in('status', ['lobby', 'playing']),
        supabase
          .from('clio_student_checkins')
          .select('id, kind, level, note, created_at')
          .eq('student_id', studentSession.studentId)
          .eq('checkin_date', todayKey)
          .order('created_at', { ascending: false })
          .then((res) => (res.error ? { data: [] } : res)),
      ]);

      const checkins = Array.isArray(chkRes?.data) ? chkRes.data : [];
      setMoodIn(checkins.find((c) => c.kind === 'mood_in') || null);
      setMoodOut(checkins.find((c) => c.kind === 'mood_out') || null);
      setUnderstanding(checkins.find((c) => c.kind === 'understanding') || null);

      if (typeof stRes?.data?.elevation_m === 'number') {
        setElevationM(stRes.data.elevation_m);
      }
      if (stRes?.data?.avatar_id) {
        setAvatarId(stRes.data.avatar_id);
      }

      const assRows = Array.isArray(assRes?.data) ? assRes.data : [];
      setAssessments(assRows);

      if (assRows.length > 0) {
        const assIds = assRows.map((a) => a.id);
        const attRes = await supabase
          .from('clio_assessment_attempts')
          .select('*')
          .eq('student_id', studentSession.studentId)
          .in('assessment_id', assIds)
          .then((res) => (res.error ? { data: [] } : res));

        const attMap = {};
        (attRes?.data || []).forEach((a) => {
          attMap[a.assessment_id] = a;
        });
        setAttemptsByAssessment(attMap);
      } else {
        setAttemptsByAssessment({});
      }

      const visibleTopics = (tRes?.data || []).filter(
        (t) =>
          t.target_student_ids === null ||
          !Array.isArray(t.target_student_ids) ||
          t.target_student_ids.includes(studentSession.studentId)
      );

      const fetchedPackIds = new Set((pRes?.data || []).map((p) => p.topic_id));
      const existingTopicIds = new Set(visibleTopics.map((t) => t.topic_id));
      const builtinForGrade = getBuiltinLessonsForGrade(studentGrade).filter(
        (bp) => bp?.meta?.id && !existingTopicIds.has(bp.meta.id)
      );

      builtinForGrade.forEach((bp) => fetchedPackIds.add(bp.meta.id));
      const mergedTopics = [
        ...visibleTopics,
        ...builtinForGrade.map((bp, idx) => ({
          id: `builtin:${bp.meta.id}`,
          topic_id: bp.meta.id,
          title: bp.meta.title,
          sort_order: 1000 + idx,
          is_unlocked: true,
          track_level: 'standard',
          isBuiltin: true,
        })),
      ];

      const prMap = {};
      (prRes?.data || []).forEach((r) => {
        prMap[r.topic_id] = r;
      });

      setTopics(mergedTopics);
      setPackIds(fetchedPackIds);
      setProgressByTopic(prMap);
      setActiveLiveCount(typeof liveRes?.count === 'number' ? liveRes.count : 0);
    } catch (e) {
      setError(e?.message || 'Не вдалося завантажити головний екран.');
    } finally {
      setLoading(false);
    }
  }, [studentSession?.classId, studentSession?.studentId, studentGrade, todayKey]);

  useEffect(() => {
    loadHomeData();
  }, [loadHomeData]);

  useEffect(() => {
    setWinterBadgeId(getWinterBadgeId(studentSession?.studentId));
  }, [studentSession?.studentId]);

  // Показ сезонного екрана «Зима 2027» лише один раз на Головній учня
  useEffect(() => {
    if (!ENABLE_WINTER_2027) return;
    if (!studentSession?.studentId || activeExam || codeModalItem) return;
    if (!hasSeenWinterWelcome(studentSession.studentId)) {
      setWinterModalOpen(true);
    }
  }, [studentSession?.studentId, activeExam, codeModalItem]);

  // Пріоритет 1: відкрита або поставлена на паузу контрольна, яку учень ще не здав
  const urgentAssessment = useMemo(() => {
    return (
      assessments.find(
        (a) =>
          (a.status === 'open' || a.status === 'paused') &&
          attemptsByAssessment[a.id]?.status !== 'submitted'
      ) || null
    );
  }, [assessments, attemptsByAssessment]);

  const urgentAttempt = urgentAssessment ? attemptsByAssessment[urgentAssessment.id] || null : null;

  // Пріоритет 2: останній доступний урок класу (бажано ще без фінальної оцінки)
  const unlockedTopics = useMemo(
    () => topics.filter((t) => t.is_unlocked),
    [topics]
  );

  const currentLesson = useMemo(() => {
    if (unlockedTopics.length === 0) return null;
    const ungraded = unlockedTopics.filter((t) => resolveGrade12(progressByTopic[t.topic_id]) === null);
    if (ungraded.length > 0) return ungraded[ungraded.length - 1];
    return unlockedTopics[unlockedTopics.length - 1];
  }, [unlockedTopics, progressByTopic]);

  const warmupsCount = useMemo(
    () => WARMUPS_REGISTRY.filter((w) => Number(w.grade) === Number(studentGrade)).length,
    [studentGrade]
  );

  const visibleAssessmentsCount = useMemo(
    () =>
      assessments.filter(
        (a) => a.status === 'open' || a.status === 'paused' || Boolean(attemptsByAssessment[a.id])
      ).length,
    [assessments, attemptsByAssessment]
  );

  // Останній результат (серед зданих контрольних та оцінених уроків)
  const latestResult = useMemo(() => {
    const candidates = [];

    assessments.forEach((a) => {
      const att = attemptsByAssessment[a.id];
      const g = Number(att?.score_12);
      if (att?.status === 'submitted' && Number.isFinite(g) && g > 0) {
        candidates.push({
          title: a.title,
          grade12: g,
          kindLabel: 'Контрольна',
          ts: att.submitted_at ? Date.parse(att.submitted_at) : 0,
        });
      }
    });

    const titleByTopicId = {};
    topics.forEach((t) => {
      titleByTopicId[t.topic_id] = t.title;
    });

    Object.entries(progressByTopic).forEach(([tid, prog]) => {
      if (String(tid).startsWith('warmup:')) return;
      const g = resolveGrade12(prog);
      if (g !== null && g > 0) {
        candidates.push({
          title: titleByTopicId[tid] || tid,
          grade12: g,
          kindLabel: 'Урок',
          ts: prog?.updated_at ? Date.parse(prog.updated_at) : 0,
        });
      }
    });

    if (candidates.length === 0) return null;
    candidates.sort((a, b) => b.ts - a.ts);
    return candidates[0];
  }, [assessments, attemptsByAssessment, topics, progressByTopic]);

  const startAssessmentWithCode = useCallback(
    async (rawCode) => {
      if (!codeModalItem || starting) return;
      const clean = String(rawCode ?? '').replace(/\D/g, '').trim();
      const expected = String(codeModalItem.access_code ?? '').trim();

      if (clean.length < 4) {
        setCodeError('Введіть 4 цифри коду допуску.');
        return;
      }
      if (clean !== expected) {
        setCodeError('Невірний код допуску.');
        return;
      }

      setStarting(true);
      setCodeError('');
      try {
        const seed = `${codeModalItem.id}:${studentSession.studentId}`;
        const insertPayload = {
          assessment_id: codeModalItem.id,
          student_id: studentSession.studentId,
          seed,
          status: 'in_progress',
          current_index: 0,
          answers: {},
          anticheat_flags: {
            tab_switches: 0,
            away_seconds: 0,
            split_screen: false,
            events: [],
          },
        };

        let attemptRow = null;
        const { data, error: insErr } = await supabase
          .from('clio_assessment_attempts')
          .insert(insertPayload)
          .select('*')
          .single();

        if (insErr) {
          const { data: existing, error: fetchErr } = await supabase
            .from('clio_assessment_attempts')
            .select('*')
            .eq('assessment_id', codeModalItem.id)
            .eq('student_id', studentSession.studentId)
            .maybeSingle();
          if (fetchErr || !existing) throw insErr;
          attemptRow = existing;
        } else {
          attemptRow = data;
        }

        const chosenAssessment = codeModalItem;
        setAttemptsByAssessment((prev) => ({
          ...prev,
          [chosenAssessment.id]: attemptRow,
        }));
        setCodeModalItem(null);
        setCodeInput('');
        setActiveExam({ assessment: chosenAssessment, attempt: attemptRow });
      } catch (e) {
        setCodeError(e?.message || 'Не вдалося розпочати контрольну.');
      } finally {
        setStarting(false);
      }
    },
    [codeModalItem, starting, studentSession?.studentId]
  );

  const handleSelectMood = useCallback(
    async (level) => {
      if (savingMood || !studentSession?.classId || !studentSession?.studentId) return;
      const isOutput = Boolean(moodIn && moodUpdating);
      const kind = isOutput ? 'mood_out' : 'mood_in';
      const existingId = isOutput ? moodOut?.id || null : moodIn?.id || null;

      setSavingMood(true);
      setError('');
      try {
        const saved = await saveStudentCheckin(supabase, {
          classId: studentSession.classId,
          studentId: studentSession.studentId,
          checkinDate: todayKey,
          kind,
          level,
          note: null,
          existingId,
        });
        if (isOutput) {
          setMoodOut(saved);
        } else {
          setMoodIn(saved);
        }
        setMoodUpdating(false);
      } catch (e) {
        setError(e?.message || 'Не вдалося зберегти стан.');
      } finally {
        setSavingMood(false);
      }
    },
    [savingMood, studentSession?.classId, studentSession?.studentId, moodIn, moodOut, moodUpdating, todayKey]
  );

  const handleSaveUnderstanding = useCallback(
    async (level, noteText = null) => {
      if (savingUnderstanding || !studentSession?.classId || !studentSession?.studentId) return;
      setSavingUnderstanding(true);
      setError('');
      try {
        const saved = await saveStudentCheckin(supabase, {
          classId: studentSession.classId,
          studentId: studentSession.studentId,
          checkinDate: todayKey,
          kind: 'understanding',
          level,
          note: noteText,
          existingId: understanding?.id || null,
        });
        setUnderstanding(saved);
        setDraftUnderstanding(null);
        setUnderstandingEditing(false);
        setUnderstandingNote(saved?.note || '');
      } catch (e) {
        setError(e?.message || 'Не вдалося зберегти сигнал розуміння.');
      } finally {
        setSavingUnderstanding(false);
      }
    },
    [savingUnderstanding, studentSession?.classId, studentSession?.studentId, todayKey, understanding?.id]
  );

  const handleCodeChange = (e) => {
    const val = e.target.value.replace(/\D/g, '').slice(0, 4);
    setCodeInput(val);
    setCodeError('');
    if (val.length === 4) startAssessmentWithCode(val);
  };

  if (activeExam) {
    return (
      <AssessmentPlayer
        assessment={activeExam.assessment}
        attempt={activeExam.attempt}
        studentSession={studentSession}
        onSubmitted={(updatedAttempt) => {
          if (updatedAttempt?.assessment_id) {
            setAttemptsByAssessment((prev) => ({
              ...prev,
              [updatedAttempt.assessment_id]: updatedAttempt,
            }));
          }
          setActiveExam(null);
          loadHomeData();
        }}
        onExit={() => {
          setActiveExam(null);
          loadHomeData();
        }}
      />
    );
  }

  const firstName = String(studentSession?.displayName || 'Учень').trim();
  const moodInLabel = moodIn ? MOOD_META[moodIn.level]?.label || '' : '';
  const moodOutLabel = moodOut ? MOOD_META[moodOut.level]?.label || '' : '';
  const understandingMeta = understanding ? UNDERSTANDING_META[understanding.level] || null : null;
  const TimeIcon = timeSlot.Icon;
  const isWinter = Boolean(ENABLE_WINTER_2027);
  const activeWinterBadge = isWinter
    ? getWinterBadgeById(winterBadgeId) || WINTER_BADGES[0]
    : null;
  const winterCardCls =
    'rounded-2xl bg-[#2B4663]/90 border border-[#F5F1E6]/12 text-[#F5F1E6] shadow-sm';

  return (
    <div className="max-w-lg mx-auto space-y-3 pb-4">
      {/* 1. Шапка привітання */}
      {isWinter ? (
        <section className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2 sm:gap-4 pt-1">
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#F4C569]">
                <TimeIcon className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                <span>{timeSlot.label}</span>
              </span>

              {activeWinterBadge && (
                <button
                  type="button"
                  aria-label="Змінити зимову нашивку"
                  onClick={() => setWinterModalOpen(true)}
                  className="shrink-0 w-8 h-8 rounded-lg flex items-center justify-center hover:scale-105 active:scale-95 transition-transform focus:outline-none focus:ring-2 focus:ring-[#F4C569]"
                >
                  <img
                    src={activeWinterBadge.src}
                    alt={activeWinterBadge.label}
                    className="w-8 h-8 object-contain select-none"
                  />
                </button>
              )}

              <button
                type="button"
                onClick={() => onOpenProgress?.()}
                className="shrink-0 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#1B2F44]/80 border border-[#F4C569]/30 text-xs font-mono font-bold text-[#F4C569]"
              >
                <Mountain size={12} strokeWidth={1.75} />
                <span>{elevationM} м</span>
              </button>
            </div>

            <h1 className="text-xl sm:text-2xl font-bold text-[#F5F1E6] leading-tight break-words">
              {timeSlot.label}, {firstName}
            </h1>

            <p className="text-xs sm:text-sm text-[#CBD5E1] leading-relaxed">
              {dailyInsight}
            </p>
          </div>

          <img
            src={WINTER_HERO_SRC}
            alt="Зимова фортеця Clio.UA"
            className="mx-auto sm:mx-0 h-24 sm:h-28 sm:w-32 shrink-0 object-contain drop-shadow-[0_8px_16px_rgba(0,0,0,0.35)] select-none"
          />
        </section>
      ) : (
        <section className="rounded-2xl p-4 sm:p-5 bg-gradient-to-br from-emerald-50/80 via-white to-amber-50/40 border border-emerald-200/70 shadow-sm dark:from-emerald-950/35 dark:via-slate-800/90 dark:to-slate-800/75 dark:border-emerald-500/20">
          <div className="flex items-center gap-3.5 sm:gap-4">
            <StudentAvatar
              avatarId={avatarId}
              displayName={firstName}
              onClick={() => onOpenProfile?.()}
              ariaLabel="Відкрити профіль"
            />

            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  <TimeIcon className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" strokeWidth={1.75} />
                  <span>{timeSlot.label}</span>
                </span>

                <button
                  type="button"
                  onClick={() => onOpenProgress?.()}
                  className="shrink-0 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/35 text-xs font-mono font-bold text-amber-700 dark:text-amber-300"
                >
                  <Mountain size={12} strokeWidth={1.75} />
                  <span>{elevationM} м</span>
                </button>
              </div>

              <h1 className="mt-0.5 text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 leading-tight break-words">
                {firstName}
              </h1>
            </div>
          </div>

          <p className="mt-3 pt-3 border-t border-emerald-100/80 dark:border-slate-700/70 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {dailyInsight}
          </p>
        </section>
      )}

      {/* 2. Картка «Мій стан сьогодні» (вхідний → вихідний чек-ін) */}
      {!loading && (
        moodIn && !moodUpdating ? (
          <div
            className={`px-3.5 py-2.5 flex items-center justify-between gap-2 ${
              isWinter ? winterCardCls : 'clio-surface'
            }`}
          >
            <div
              className={`min-w-0 text-xs truncate ${
                isWinter ? 'text-[#CBD5E1]' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {moodOut ? (
                <>
                  <span>Стан: </span>
                  <strong className={isWinter ? 'text-[#F5F1E6]' : 'text-slate-900 dark:text-slate-50'}>
                    {moodInLabel}
                  </strong>
                  <span> → </span>
                  <strong className={isWinter ? 'text-[#F4C569]' : 'text-emerald-700 dark:text-emerald-400'}>
                    {moodOutLabel}
                  </strong>
                </>
              ) : (
                <>
                  <span>Стан на початку: </span>
                  <strong className={isWinter ? 'text-[#F5F1E6]' : 'text-slate-900 dark:text-slate-50'}>
                    {moodInLabel}
                  </strong>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={() => setMoodUpdating(true)}
              className={`shrink-0 text-xs font-semibold hover:underline ${
                isWinter ? 'text-[#F4C569]' : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              Оновити стан
            </button>
          </div>
        ) : (
          <section className={`p-3 space-y-2 ${isWinter ? winterCardCls : 'clio-surface'}`}>
            <div className="flex items-center justify-between gap-2">
              <span
                className={`text-xs font-semibold ${
                  isWinter ? 'text-[#F5F1E6]' : 'text-slate-700 dark:text-slate-200'
                }`}
              >
                {moodUpdating ? 'Як ти зараз?' : 'Мій стан сьогодні'}
              </span>
              {moodUpdating && (
                <button
                  type="button"
                  onClick={() => setMoodUpdating(false)}
                  className={`text-xs ${
                    isWinter
                      ? 'text-[#CBD5E1] hover:text-[#F5F1E6]'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  Скасувати
                </button>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={savingMood}
                onClick={() => handleSelectMood('high')}
                className={`min-h-[40px] px-2 py-2 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1 transition disabled:opacity-50 ${
                  isWinter
                    ? 'border-[#F5F1E6]/15 bg-[#1E354D]/80 hover:bg-[#335375] text-[#F5F1E6]'
                    : 'border-emerald-200 dark:border-emerald-500/35 bg-emerald-50/70 dark:bg-emerald-500/10 hover:bg-emerald-100/80 dark:hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                }`}
              >
                <Zap size={14} strokeWidth={1.75} className={`shrink-0 ${isWinter ? 'text-[#F4C569]' : ''}`} />
                <span className="truncate">У тонусі</span>
              </button>

              <button
                type="button"
                disabled={savingMood}
                onClick={() => handleSelectMood('mid')}
                className={`min-h-[40px] px-2 py-2 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1 transition disabled:opacity-50 ${
                  isWinter
                    ? 'border-[#F5F1E6]/15 bg-[#1E354D]/80 hover:bg-[#335375] text-[#F5F1E6]'
                    : 'border-sky-200 dark:border-sky-500/35 bg-sky-50/70 dark:bg-sky-500/10 hover:bg-sky-100/80 dark:hover:bg-sky-500/20 text-sky-700 dark:text-sky-300'
                }`}
              >
                <Sun size={14} strokeWidth={1.75} className={`shrink-0 ${isWinter ? 'text-sky-300' : ''}`} />
                <span className="truncate">Спокійно</span>
              </button>

              <button
                type="button"
                disabled={savingMood}
                onClick={() => handleSelectMood('low')}
                className={`min-h-[40px] px-2 py-2 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1 transition disabled:opacity-50 ${
                  isWinter
                    ? 'border-[#F5F1E6]/15 bg-[#1E354D]/80 hover:bg-[#335375] text-[#F5F1E6]'
                    : 'border-amber-200 dark:border-amber-500/35 bg-amber-50/70 dark:bg-amber-500/10 hover:bg-amber-100/80 dark:hover:bg-amber-500/20 text-amber-800 dark:text-amber-300'
                }`}
              >
                <BatteryLow size={14} strokeWidth={1.75} className={`shrink-0 ${isWinter ? 'text-[#CBD5E1]' : ''}`} />
                <span className="truncate">Без сил</span>
              </button>
            </div>

            <div
              className={`inline-flex items-center gap-1 text-[11px] ${
                isWinter ? 'text-[#CBD5E1]/75' : 'text-slate-400 dark:text-slate-500'
              }`}
            >
              <Lock size={11} strokeWidth={1.75} />
              <span>Бачить лише вчитель</span>
            </div>
          </section>
        )
      )}

      {error && (
        <div
          role="alert"
          className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-500/40 text-xs sm:text-sm text-rose-700 dark:text-rose-200 flex items-center gap-2"
        >
          <AlertCircle size={15} strokeWidth={1.75} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* 2. Головна картка «Прямо зараз» */}
      {loading ? (
        <div
          className={`p-6 text-center text-sm ${
            isWinter ? `${winterCardCls} text-[#CBD5E1]` : 'clio-surface text-slate-500 dark:text-slate-400'
          }`}
        >
          Завантажуємо завдання…
        </div>
      ) : urgentAssessment ? (() => {
        const isPaused = urgentAssessment.status === 'paused';
        const isInProgress = urgentAttempt?.status === 'in_progress';
        const stMeta = ASSESSMENT_STATUS_META[urgentAssessment.status] || ASSESSMENT_STATUS_META.open;
        const timeMin = Number(urgentAssessment.config?.time_limit_min || 15);

        return (
          <section
            style={isWinter ? WINTER_GOLD_CARD_STYLE : undefined}
            className={
              isWinter
                ? 'rounded-2xl bg-[#F4C569] text-[#172A3E] p-5 space-y-3.5 shadow-lg'
                : `rounded-3xl border-2 p-5 space-y-4 shadow-sm ${
                    isPaused
                      ? 'bg-amber-50/80 dark:bg-amber-500/10 border-amber-400 dark:border-amber-500/50'
                      : 'bg-emerald-50/80 dark:bg-emerald-500/10 border-emerald-500 dark:border-emerald-400/60'
                  }`
            }
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider ${
                  isWinter
                    ? 'text-[#172A3E]'
                    : isPaused
                      ? 'text-amber-800 dark:text-amber-300'
                      : 'text-emerald-800 dark:text-emerald-300'
                }`}
              >
                <ShieldCheck size={16} strokeWidth={1.75} />
                <span>Прямо зараз · Контрольна</span>
              </span>
              <span
                className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${
                  isWinter ? 'bg-[#172A3E]/12 text-[#172A3E] border-[#172A3E]/20' : stMeta.badgeCls
                }`}
              >
                {stMeta.label}
              </span>
            </div>

            <div className="space-y-1">
              <h2
                className={`text-lg font-bold leading-snug ${
                  isWinter ? 'text-[#172A3E]' : 'text-[#0F172A] dark:text-slate-50'
                }`}
              >
                {urgentAssessment.title}
              </h2>
              <div
                className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                  isWinter ? 'text-[#172A3E]/80' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Clock size={13} strokeWidth={1.75} />
                <span>Ліміт часу: {timeMin} хв</span>
              </div>
            </div>

            {isInProgress ? (
              <button
                type="button"
                style={isWinter ? WINTER_CTA_STYLE : undefined}
                onClick={() => setActiveExam({ assessment: urgentAssessment, attempt: urgentAttempt })}
                className={`w-full min-h-[48px] text-white text-sm sm:text-base font-bold inline-flex items-center justify-center gap-2 transition shadow-md ${
                  isWinter
                    ? 'rounded-xl bg-[#A64432] hover:bg-[#8E3727]'
                    : 'rounded-2xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500'
                }`}
              >
                <Play size={17} strokeWidth={2} />
                <span>Продовжити контрольну</span>
              </button>
            ) : isPaused ? (
              <div
                className={`text-xs font-semibold text-center py-2 ${
                  isWinter ? 'text-[#172A3E]' : 'text-amber-800 dark:text-amber-200'
                }`}
              >
                Роботу тимчасово поставлено на паузу вчителем.
              </div>
            ) : (
              <button
                type="button"
                style={isWinter ? WINTER_CTA_STYLE : undefined}
                onClick={() => {
                  setCodeModalItem(urgentAssessment);
                  setCodeInput('');
                  setCodeError('');
                }}
                className={`w-full min-h-[48px] text-white text-sm sm:text-base font-bold inline-flex items-center justify-center gap-2 transition shadow-md ${
                  isWinter
                    ? 'rounded-xl bg-[#A64432] hover:bg-[#8E3727]'
                    : 'rounded-2xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500'
                }`}
              >
                <KeyRound size={17} strokeWidth={1.75} />
                <span>Ввести код і почати</span>
              </button>
            )}
          </section>
        );
      })() : currentLesson ? (() => {
        const prog = progressByTopic[currentLesson.topic_id];
        const g12 = resolveGrade12(prog);
        const stationsDone = Array.isArray(prog?.completed_stations)
          ? prog.completed_stations.length
          : 0;
        const progressLabel =
          g12 !== null
            ? `Оцінка: ${g12} / 12`
            : stationsDone > 0
              ? `Станцій пройдено: ${stationsDone} / 4`
              : 'Нова тема';

        return (
          <section
            style={isWinter ? WINTER_GOLD_CARD_STYLE : undefined}
            className={
              isWinter
                ? 'rounded-2xl bg-[#F4C569] text-[#172A3E] p-5 space-y-3.5 shadow-lg'
                : 'clio-surface p-5 space-y-4'
            }
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider ${
                  isWinter ? 'text-[#172A3E]' : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                <BookOpen size={15} strokeWidth={1.75} />
                <span>Прямо зараз · Урок</span>
              </span>
              <span
                className={`text-xs font-semibold ${
                  isWinter ? 'text-[#172A3E]/80' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {progressLabel}
              </span>
            </div>

            <h2
              className={`text-lg font-bold leading-snug ${
                isWinter ? 'text-[#172A3E]' : 'text-[#0F172A] dark:text-slate-50'
              }`}
            >
              {currentLesson.title}
            </h2>

            <button
              type="button"
              style={isWinter ? WINTER_CTA_STYLE : undefined}
              onClick={() => {
                if (packIds.has(currentLesson.topic_id) && onOpenLesson) {
                  onOpenLesson(currentLesson.topic_id, currentLesson.track_level || 'standard');
                } else {
                  onOpenLearn?.('lessons');
                }
              }}
              className={`w-full min-h-[48px] text-white text-sm sm:text-base font-bold inline-flex items-center justify-center gap-2 transition shadow-md ${
                isWinter
                  ? 'rounded-xl bg-[#A64432] hover:bg-[#8E3727]'
                  : 'rounded-2xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500'
              }`}
            >
              <Play size={17} strokeWidth={2} />
              <span>Продовжити урок</span>
            </button>
          </section>
        );
      })() : (
        <section
          className={`p-5 text-center space-y-2 ${isWinter ? winterCardCls : 'clio-surface'}`}
        >
          <div
            className={`text-sm font-semibold ${
              isWinter ? 'text-[#F5F1E6]' : 'text-slate-700 dark:text-slate-200'
            }`}
          >
            Наразі нових завдань немає
          </div>
          <p className={`text-xs ${isWinter ? 'text-[#CBD5E1]' : 'text-slate-500 dark:text-slate-400'}`}>
            Можна потренуватися в розминках або іграх нижче.
          </p>
        </section>
      )}

      {/* 3. Формувальний «Світлофор розуміння» */}
      {!loading && (
        understanding && !understandingEditing ? (
          <div
            className={`px-3.5 py-2.5 flex items-center justify-between gap-2 ${
              isWinter ? winterCardCls : 'clio-surface'
            }`}
          >
            <div className="min-w-0 flex items-center gap-2">
              <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${understandingMeta?.dotCls || 'bg-slate-400'}`} />
              <div
                className={`min-w-0 text-xs truncate ${
                  isWinter ? 'text-[#CBD5E1]' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <span>Тема: </span>
                <strong className={isWinter ? 'text-[#F5F1E6]' : 'text-slate-900 dark:text-slate-50'}>
                  {understandingMeta?.label || '—'}
                </strong>
                {understanding.note && (
                  <span className={isWinter ? 'text-[#CBD5E1]/80' : 'text-slate-500 dark:text-slate-400'}>
                    {' '}· {understanding.note}
                  </span>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setDraftUnderstanding(
                  understanding.level === 'yellow' || understanding.level === 'red'
                    ? understanding.level
                    : null
                );
                setUnderstandingNote(understanding.note || '');
                setUnderstandingEditing(true);
              }}
              className={`shrink-0 text-xs font-semibold hover:underline ${
                isWinter ? 'text-[#F4C569]' : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              Змінити
            </button>
          </div>
        ) : (
          <section className={`p-3.5 space-y-2.5 ${isWinter ? winterCardCls : 'clio-surface'}`}>
            <div className="flex items-center justify-between gap-2">
              <h3
                className={`text-xs sm:text-sm font-bold ${
                  isWinter ? 'text-[#F5F1E6]' : 'text-[#0F172A] dark:text-slate-50'
                }`}
              >
                Як тобі поточна тема?
              </h3>
              {understandingEditing && (
                <button
                  type="button"
                  onClick={() => {
                    setUnderstandingEditing(false);
                    setDraftUnderstanding(null);
                  }}
                  className={`text-xs ${isWinter ? 'text-[#CBD5E1]' : 'text-slate-500 dark:text-slate-400'}`}
                >
                  Скасувати
                </button>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={savingUnderstanding}
                onClick={() => handleSaveUnderstanding('green', null)}
                className={`min-h-[46px] px-1.5 py-2 rounded-xl border text-[11px] sm:text-xs font-semibold leading-tight text-center flex flex-col sm:flex-row items-center justify-center gap-1 transition disabled:opacity-50 ${
                  isWinter
                    ? 'border-[#F5F1E6]/15 bg-[#1E354D]/80 hover:bg-[#335375] text-[#F5F1E6]'
                    : 'border-emerald-200 dark:border-emerald-500/35 bg-emerald-50/70 dark:bg-emerald-500/10 hover:bg-emerald-100/80 text-emerald-700 dark:text-emerald-300'
                }`}
              >
                <CheckCircle2 size={14} strokeWidth={1.75} className={`shrink-0 ${isWinter ? 'text-emerald-300' : ''}`} />
                <span>Впевнено</span>
              </button>

              <button
                type="button"
                disabled={savingUnderstanding}
                onClick={() => setDraftUnderstanding('yellow')}
                className={`min-h-[46px] px-1.5 py-2 rounded-xl border text-[11px] sm:text-xs font-semibold leading-tight text-center flex flex-col sm:flex-row items-center justify-center gap-1 transition disabled:opacity-50 ${
                  isWinter
                    ? draftUnderstanding === 'yellow'
                      ? 'bg-[#F4C569] border-[#F4C569] text-[#172A3E]'
                      : 'border-[#F5F1E6]/15 bg-[#1E354D]/80 hover:bg-[#335375] text-[#F5F1E6]'
                    : draftUnderstanding === 'yellow'
                      ? 'bg-amber-500 border-amber-500 text-white'
                      : 'border-amber-200 dark:border-amber-500/35 bg-amber-50/70 dark:bg-amber-500/10 hover:bg-amber-100/80 text-amber-800 dark:text-amber-300'
                }`}
              >
                <HelpCircle
                  size={14}
                  strokeWidth={1.75}
                  className={`shrink-0 ${
                    isWinter ? (draftUnderstanding === 'yellow' ? 'text-[#172A3E]' : 'text-[#F4C569]') : ''
                  }`}
                />
                <span>Є питання</span>
              </button>

              <button
                type="button"
                disabled={savingUnderstanding}
                onClick={() => setDraftUnderstanding('red')}
                className={`min-h-[46px] px-1.5 py-2 rounded-xl border text-[11px] sm:text-xs font-semibold leading-tight text-center flex flex-col sm:flex-row items-center justify-center gap-1 transition disabled:opacity-50 ${
                  isWinter
                    ? draftUnderstanding === 'red'
                      ? 'bg-[#F4C569] border-[#F4C569] text-[#172A3E]'
                      : 'border-[#F5F1E6]/15 bg-[#1E354D]/80 hover:bg-[#335375] text-[#F5F1E6]'
                    : draftUnderstanding === 'red'
                      ? 'bg-rose-600 border-rose-600 text-white'
                      : 'border-rose-200 dark:border-rose-500/35 bg-rose-50/70 dark:bg-rose-500/10 hover:bg-rose-100/80 text-rose-700 dark:text-rose-300'
                }`}
              >
                <AlertCircle
                  size={14}
                  strokeWidth={1.75}
                  className={`shrink-0 ${
                    isWinter ? (draftUnderstanding === 'red' ? 'text-[#172A3E]' : 'text-rose-300') : ''
                  }`}
                />
                <span>Потрібна допомога</span>
              </button>
            </div>

            {draftUnderstanding && (
              <div className="flex items-center gap-2 pt-0.5">
                <input
                  type="text"
                  maxLength={140}
                  value={understandingNote}
                  onChange={(e) => setUnderstandingNote(e.target.value)}
                  placeholder="Що саме варто пояснити ще раз? (необов’язково)"
                  className={`flex-1 min-w-0 px-3 py-2 rounded-xl border text-xs focus:outline-none focus:ring-2 ${
                    isWinter
                      ? 'border-[#F5F1E6]/20 bg-[#1B2F44]/85 text-[#F5F1E6] placeholder:text-[#CBD5E1]/60 focus:ring-[#F4C569]/40'
                      : 'border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-50 placeholder:text-slate-400 focus:ring-emerald-500/40'
                  }`}
                />
                <button
                  type="button"
                  disabled={savingUnderstanding}
                  onClick={() => handleSaveUnderstanding(draftUnderstanding, understandingNote)}
                  className={`shrink-0 min-h-[36px] px-3 rounded-xl text-white text-xs font-semibold inline-flex items-center gap-1 transition disabled:opacity-50 ${
                    isWinter
                      ? 'bg-[#A64432] hover:bg-[#8E3727]'
                      : 'bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500'
                  }`}
                >
                  <Send size={13} strokeWidth={1.75} />
                  <span>Надіслати</span>
                </button>
              </div>
            )}
          </section>
        )
      )}

      {/* 4. Швидка навігація (2x2) */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => onOpenLearn?.('lessons')}
          className={`p-4 text-left space-y-2 transition ${
            isWinter
              ? `${winterCardCls} hover:border-[#F4C569]/50`
              : 'clio-surface hover:border-emerald-400 dark:hover:border-emerald-500/50'
          }`}
        >
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center ${
              isWinter
                ? 'bg-[#1B2F44]/80 text-[#F4C569]'
                : 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
            }`}
          >
            <BookOpen size={18} strokeWidth={1.75} />
          </div>
          <div>
            <div className={`text-sm font-bold ${isWinter ? 'text-[#F5F1E6]' : 'text-[#0F172A] dark:text-slate-50'}`}>
              Уроки
            </div>
            <div className={`text-xs ${isWinter ? 'text-[#CBD5E1]' : 'text-slate-500 dark:text-slate-400'}`}>
              {loading ? '…' : `${unlockedTopics.length} тем`}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onOpenLearn?.('warmups')}
          className={`p-4 text-left space-y-2 transition ${
            isWinter
              ? `${winterCardCls} hover:border-[#F4C569]/50`
              : 'clio-surface hover:border-amber-400 dark:hover:border-amber-500/50'
          }`}
        >
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center ${
              isWinter
                ? 'bg-[#1B2F44]/80 text-[#F4C569]'
                : 'bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400'
            }`}
          >
            <Zap size={18} strokeWidth={1.75} />
          </div>
          <div>
            <div className={`text-sm font-bold ${isWinter ? 'text-[#F5F1E6]' : 'text-[#0F172A] dark:text-slate-50'}`}>
              Розминки
            </div>
            <div className={`text-xs ${isWinter ? 'text-[#CBD5E1]' : 'text-slate-500 dark:text-slate-400'}`}>
              {`${warmupsCount} вправ`}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onOpenLearn?.('games')}
          className={`p-4 text-left space-y-2 transition ${
            isWinter
              ? `${winterCardCls} hover:border-[#F4C569]/50`
              : 'clio-surface hover:border-violet-400 dark:hover:border-violet-500/50'
          }`}
        >
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center ${
              isWinter
                ? 'bg-[#1B2F44]/80 text-[#F4C569]'
                : 'bg-violet-50 dark:bg-violet-500/15 text-violet-600 dark:text-violet-400'
            }`}
          >
            <Gamepad2 size={18} strokeWidth={1.75} />
          </div>
          <div>
            <div className={`text-sm font-bold ${isWinter ? 'text-[#F5F1E6]' : 'text-[#0F172A] dark:text-slate-50'}`}>
              Ігри
            </div>
            <div className={`text-xs ${isWinter ? 'text-[#CBD5E1]' : 'text-slate-500 dark:text-slate-400'}`}>
              {activeLiveCount > 0 ? `${activeLiveCount} живих` : '3 аркади'}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onOpenLearn?.('assessments')}
          className={`p-4 text-left space-y-2 transition ${
            isWinter
              ? `${winterCardCls} hover:border-[#F4C569]/50`
              : 'clio-surface hover:border-indigo-400 dark:hover:border-indigo-500/50'
          }`}
        >
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center ${
              isWinter
                ? 'bg-[#1B2F44]/80 text-[#F4C569]'
                : 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
            }`}
          >
            <ShieldCheck size={18} strokeWidth={1.75} />
          </div>
          <div>
            <div className={`text-sm font-bold ${isWinter ? 'text-[#F5F1E6]' : 'text-[#0F172A] dark:text-slate-50'}`}>
              Контрольні
            </div>
            <div className={`text-xs ${isWinter ? 'text-[#CBD5E1]' : 'text-slate-500 dark:text-slate-400'}`}>
              {loading ? '…' : `${visibleAssessmentsCount} робіт`}
            </div>
          </div>
        </button>
      </div>

      {/* 5. Компактний рядок «Останній результат» */}
      {latestResult && (() => {
        const tone = getGradeTone(latestResult.grade12);
        return (
          <button
            type="button"
            onClick={() => onOpenProgress?.()}
            className={`w-full px-4 py-3 flex items-center justify-between gap-3 text-left transition ${
              isWinter
                ? `${winterCardCls} hover:border-[#F4C569]/50`
                : 'clio-surface hover:border-emerald-400 dark:hover:border-emerald-500/50'
            }`}
          >
            <div className="min-w-0 space-y-0.5">
              <div
                className={`text-[11px] font-semibold uppercase tracking-wide ${
                  isWinter ? 'text-[#CBD5E1]' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Останній результат · {latestResult.kindLabel}
              </div>
              <div
                className={`text-sm font-bold truncate ${
                  isWinter ? 'text-[#F5F1E6]' : 'text-[#0F172A] dark:text-slate-50'
                }`}
              >
                {latestResult.title}
              </div>
            </div>
            <div className="shrink-0 flex items-center gap-2">
              <span
                className={`px-2.5 py-1 rounded-xl border font-mono text-sm font-bold whitespace-nowrap ${
                  isWinter
                    ? 'bg-[#1B2F44]/85 border-[#F4C569]/40 text-[#F4C569]'
                    : tone.badgeCls
                }`}
              >
                {latestResult.grade12} / 12
              </span>
              <ChevronRight size={16} strokeWidth={1.75} className={isWinter ? 'text-[#CBD5E1]' : 'text-slate-400'} />
            </div>
          </button>
        );
      })()}

      {/* Модалка введення 4-значного коду допуску прямо з Головної */}
      {codeModalItem && (
        <div className="fixed inset-0 z-[90] bg-slate-900/55 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <KeyRound size={18} strokeWidth={1.75} />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
                    Код допуску
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1">
                    {codeModalItem.title}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCodeModalItem(null);
                  setCodeInput('');
                  setCodeError('');
                }}
                aria-label="Закрити"
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 flex items-center justify-center transition"
              >
                <X size={18} strokeWidth={1.75} />
              </button>
            </div>

            <div className="space-y-2">
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={4}
                value={codeInput}
                onChange={handleCodeChange}
                placeholder="0000"
                autoFocus
                className="w-full h-14 text-center font-mono text-2xl font-bold tracking-[0.45em] rounded-2xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-50 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              {codeError && (
                <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400 text-center">
                  {codeError}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() => startAssessmentWithCode(codeInput)}
              disabled={starting || codeInput.length < 4}
              className="w-full min-h-[46px] rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 text-white text-sm font-semibold transition disabled:opacity-50"
            >
              {starting ? 'Перевіряємо…' : 'Почати контрольну'}
            </button>
          </div>
        </div>
      )}
      {/* Сезонне вікно першого знайомства «Зима 2027» */}
      {ENABLE_WINTER_2027 && (
        <WinterWelcomeModal
          open={winterModalOpen && !activeExam && !codeModalItem}
          studentId={studentSession?.studentId}
          studentName={firstName}
          initialBadgeId={winterBadgeId || activeWinterBadge?.id || 'owl'}
          onSaved={(nextId) => setWinterBadgeId(nextId)}
          onClose={() => setWinterModalOpen(false)}
        />
      )}
    </div>
  );
}
