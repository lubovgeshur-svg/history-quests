import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  BarChart3,
  BookOpen,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Clock,
  Copy,
  FileCheck2,
  Gamepad2,
  Layers,
  LayoutGrid,
  Monitor,
  Plus,
  QrCode,
  Users,
  X,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { extractGradeNumber, formatGradeLabel } from '../../lib/clioSession';
import { getSubjectTheme } from '../../utils/subjectTheme';
import { ASSESSMENT_STATUS_META } from '../../utils/assessmentPool';
import {
  getTodayDateKey,
  MOOD_META,
  UNDERSTANDING_META,
} from '../../utils/studentCheckins';
import ProjectorQrModal from '../ProjectorQrModal';
import AssessmentMonitorView from './AssessmentMonitorView';

function shortDate(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleDateString('uk-UA', { day: '2-digit', month: '2-digit' });
  } catch {
    return '';
  }
}

function pluralColumnsUk(count) {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return 'неперенесена колонка';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'неперенесені колонки';
  return 'неперенесених колонок';
}

export default function TeacherHomeTab({
  teacherId,
  classes = [],
  activeClass,
  onSelectClass,
  onOpenClassJournal,
  onOpenLessons,
  onNewAssessment,
  onLaunchLiveGame,
  onOpenJournalUnsynced,
  onOpenJournal,
  onRequestCreateClass,
}) {
  // Усі хуки суворо на початку компонента
  const [viewMode, setViewMode] = useState('current');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [overviewLoading, setOverviewLoading] = useState(false);
  const [overviewError, setOverviewError] = useState('');
  const [overviewStats, setOverviewStats] = useState(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [studentCount, setStudentCount] = useState(0);
  const [studentsList, setStudentsList] = useState([]);
  const [checkinsToday, setCheckinsToday] = useState([]);
  const [pulseDetailsOpen, setPulseDetailsOpen] = useState(false);
  const [assessments, setAssessments] = useState([]);
  const [attempts, setAttempts] = useState([]);
  const [topics, setTopics] = useState([]);
  const [progressRows, setProgressRows] = useState([]);
  const [syncedKeys, setSyncedKeys] = useState(() => new Set());

  const [copiedCode, setCopiedCode] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [projectorAssessment, setProjectorAssessment] = useState(null);
  const [monitorAssessment, setMonitorAssessment] = useState(null);

  const copyTimerRef = useRef(null);
  const overviewReqIdRef = useRef(0);

  const showModeSwitcher = Array.isArray(classes) && classes.length > 1;
  const isAllView = viewMode === 'all' && showModeSwitcher;

  const sortedClasses = useMemo(() => {
    const list = Array.isArray(classes) ? [...classes] : [];
    return list.sort((a, b) => {
      const gA = extractGradeNumber(a?.grade) ?? extractGradeNumber(a?.name) ?? 99;
      const gB = extractGradeNumber(b?.grade) ?? extractGradeNumber(b?.name) ?? 99;
      if (gA !== gB) return gA - gB;
      const tA = getSubjectTheme(a);
      const tB = getSubjectTheme(b);
      if (tA.order !== tB.order) return tA.order - tB.order;
      const lblCmp = tA.label.localeCompare(tB.label, 'uk-UA');
      if (lblCmp !== 0) return lblCmp;
      return String(a?.name || '').localeCompare(String(b?.name || ''), 'uk-UA');
    });
  }, [classes]);

  const subjectFilters = useMemo(() => {
    const map = new Map();
    sortedClasses.forEach((cls) => {
      const theme = getSubjectTheme(cls);
      const existing = map.get(theme.key);
      if (existing) {
        existing.count += 1;
        existing.labels.add(theme.label);
      } else {
        map.set(theme.key, {
          key: theme.key,
          theme,
          count: 1,
          labels: new Set([theme.label]),
        });
      }
    });
    return [...map.values()]
      .map((entry) => ({
        key: entry.key,
        theme: entry.theme,
        count: entry.count,
        label: entry.labels.size === 1 ? [...entry.labels][0] : 'Інші',
      }))
      .sort((a, b) => a.theme.order - b.theme.order);
  }, [sortedClasses]);

  const activeSubjectFilter = useMemo(() => {
    if (subjectFilter === 'all') return 'all';
    return subjectFilters.some((f) => f.key === subjectFilter) ? subjectFilter : 'all';
  }, [subjectFilter, subjectFilters]);

  const filteredClasses = useMemo(() => {
    if (activeSubjectFilter === 'all') return sortedClasses;
    return sortedClasses.filter((cls) => getSubjectTheme(cls).key === activeSubjectFilter);
  }, [sortedClasses, activeSubjectFilter]);

  const classIdsKey = useMemo(
    () => sortedClasses.map((c) => c?.id).filter(Boolean).join(','),
    [sortedClasses]
  );

  const loadAllClassesOverview = useCallback(async () => {
    const classIds = classIdsKey ? classIdsKey.split(',').filter(Boolean) : [];
    if (classIds.length === 0) {
      setOverviewStats(null);
      setOverviewError('');
      setOverviewLoading(false);
      return;
    }

    const reqId = overviewReqIdRef.current + 1;
    overviewReqIdRef.current = reqId;
    setOverviewLoading(true);
    setOverviewError('');

    try {
      const todayKey = getTodayDateKey();
      const [stRes, topRes, assRes, liveRes, chkRes] = await Promise.all([
        supabase
          .from('clio_students')
          .select('id, class_id')
          .in('class_id', classIds)
          .then((res) => (res.error ? { data: [] } : res)),
        supabase
          .from('clio_topic_access')
          .select('id, class_id, is_unlocked')
          .in('class_id', classIds)
          .then((res) => (res.error ? { data: [] } : res)),
        supabase
          .from('clio_assessments')
          .select('id, class_id, status')
          .in('class_id', classIds)
          .in('status', ['open', 'paused'])
          .then((res) => (res.error ? { data: [] } : res)),
        supabase
          .from('clio_live_sessions')
          .select('id, class_id, status')
          .in('class_id', classIds)
          .in('status', ['lobby', 'playing'])
          .then((res) => (res.error ? { data: [] } : res)),
        supabase
          .from('clio_student_checkins')
          .select('student_id, class_id')
          .in('class_id', classIds)
          .eq('checkin_date', todayKey)
          .then((res) => (res.error ? { data: [] } : res)),
      ]);

      if (overviewReqIdRef.current !== reqId) return;

      const byClassId = {};
      const pulseSetsByClassId = {};
      classIds.forEach((cid) => {
        byClassId[cid] = {
          studentsCount: 0,
          topicsCount: 0,
          unlockedTopicsCount: 0,
          activeAssessmentsCount: 0,
          activeLiveSessionsCount: 0,
          pulseTodayCount: 0,
        };
        pulseSetsByClassId[cid] = new Set();
      });

      (Array.isArray(stRes?.data) ? stRes.data : []).forEach((row) => {
        if (row?.class_id && byClassId[row.class_id]) {
          byClassId[row.class_id].studentsCount += 1;
        }
      });

      (Array.isArray(topRes?.data) ? topRes.data : []).forEach((row) => {
        if (row?.class_id && byClassId[row.class_id]) {
          byClassId[row.class_id].topicsCount += 1;
          if (row.is_unlocked) byClassId[row.class_id].unlockedTopicsCount += 1;
        }
      });

      (Array.isArray(assRes?.data) ? assRes.data : []).forEach((row) => {
        if (row?.class_id && byClassId[row.class_id]) {
          byClassId[row.class_id].activeAssessmentsCount += 1;
        }
      });

      (Array.isArray(liveRes?.data) ? liveRes.data : []).forEach((row) => {
        if (row?.class_id && byClassId[row.class_id]) {
          byClassId[row.class_id].activeLiveSessionsCount += 1;
        }
      });

      (Array.isArray(chkRes?.data) ? chkRes.data : []).forEach((row) => {
        if (row?.class_id && row?.student_id && pulseSetsByClassId[row.class_id]) {
          pulseSetsByClassId[row.class_id].add(row.student_id);
        }
      });

      let totalStudents = 0;
      let totalActiveLive = 0;
      classIds.forEach((cid) => {
        const entry = byClassId[cid];
        entry.pulseTodayCount = pulseSetsByClassId[cid].size;
        totalStudents += entry.studentsCount;
        totalActiveLive += entry.activeAssessmentsCount + entry.activeLiveSessionsCount;
      });

      setOverviewStats({ byClassId, totalStudents, totalActiveLive });
    } catch (e) {
      if (overviewReqIdRef.current !== reqId) return;
      setOverviewError(e?.message || 'Не вдалося завантажити зведення по класах.');
    } finally {
      if (overviewReqIdRef.current === reqId) {
        setOverviewLoading(false);
      }
    }
  }, [classIdsKey]);

  useEffect(() => {
    if (!isAllView) return undefined;
    loadAllClassesOverview();
    return () => {
      overviewReqIdRef.current += 1;
    };
  }, [isAllView, loadAllClassesOverview]);

  const handleOpenClassFromOverview = useCallback(
    (classId) => {
      onSelectClass?.(classId);
      setViewMode('current');
    },
    [onSelectClass]
  );

  const handleOpenClassJournalFromOverview = useCallback(
    (e, classId) => {
      e.stopPropagation();
      onOpenClassJournal?.(classId);
    },
    [onOpenClassJournal]
  );

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const loadHomeData = useCallback(async () => {
    if (!activeClass?.id) {
      setStudentCount(0);
      setStudentsList([]);
      setCheckinsToday([]);
      setAssessments([]);
      setAttempts([]);
      setTopics([]);
      setProgressRows([]);
      setSyncedKeys(new Set());
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    try {
      const classId = activeClass.id;
      const syncedPromise = teacherId
        ? supabase
            .from('clio_journal_synced')
            .select('column_key')
            .eq('teacher_id', teacherId)
            .eq('class_id', classId)
            .then((res) => (res.error ? { data: [] } : res))
        : Promise.resolve({ data: [] });

      const progressPromise = supabase
        .from('clio_lesson_progress')
        .select('topic_id, grade_12, quiz_score')
        .eq('class_id', classId)
        .then(async (res) => {
          if (!res.error) return res;
          return supabase
            .from('clio_lesson_progress')
            .select('topic_id, quiz_score')
            .eq('class_id', classId)
            .then((fb) => (fb.error ? { data: [] } : fb));
        });

      const todayKey = getTodayDateKey();
      const [stRes, assRes, topRes, progRes, synRes, chkRes] = await Promise.all([
        supabase
          .from('clio_students')
          .select('id, display_name')
          .eq('class_id', classId),
        supabase
          .from('clio_assessments')
          .select('*')
          .eq('class_id', classId)
          .order('created_at', { ascending: false })
          .then((res) => (res.error ? { data: [] } : res)),
        supabase
          .from('clio_topic_access')
          .select('id, topic_id, title, sort_order, is_unlocked')
          .eq('class_id', classId)
          .order('sort_order', { ascending: false }),
        progressPromise,
        syncedPromise,
        supabase
          .from('clio_student_checkins')
          .select('id, student_id, kind, level, note, created_at')
          .eq('class_id', classId)
          .eq('checkin_date', todayKey)
          .order('created_at', { ascending: false })
          .then((res) => (res.error ? { data: [] } : res)),
      ]);

      const stRows = Array.isArray(stRes?.data) ? stRes.data : [];
      const assList = Array.isArray(assRes?.data) ? assRes.data : [];
      setStudentsList(stRows);
      setStudentCount(stRows.length);
      setCheckinsToday(Array.isArray(chkRes?.data) ? chkRes.data : []);
      setAssessments(assList);
      setTopics(Array.isArray(topRes?.data) ? topRes.data : []);
      setProgressRows(Array.isArray(progRes?.data) ? progRes.data : []);

      const nextSynced = new Set();
      (synRes?.data || []).forEach((r) => {
        if (r?.column_key) nextSynced.add(r.column_key);
      });
      setSyncedKeys(nextSynced);

      if (assList.length > 0) {
        const assIds = assList.map((a) => a.id);
        const attRes = await supabase
          .from('clio_assessment_attempts')
          .select('id, assessment_id, status, score_12')
          .in('assessment_id', assIds)
          .then((res) => (res.error ? { data: [] } : res));
        setAttempts(Array.isArray(attRes?.data) ? attRes.data : []);
      } else {
        setAttempts([]);
      }
    } catch (e) {
      setError(e?.message || 'Не вдалося завантажити дані пульта класу.');
    } finally {
      setLoading(false);
    }
  }, [activeClass?.id, teacherId]);

  useEffect(() => {
    setMonitorAssessment(null);
    loadHomeData();
  }, [loadHomeData]);

  useEffect(() => {
    if (!projectorAssessment) return undefined;
    function onKey(e) {
      if (e.key === 'Escape') setProjectorAssessment(null);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [projectorAssessment]);

  const activeAssessment = useMemo(
    () => assessments.find((a) => a.status === 'open' || a.status === 'paused') || null,
    [assessments]
  );

  const activeSubmittedCount = useMemo(() => {
    if (!activeAssessment) return 0;
    return attempts.filter(
      (att) => att.assessment_id === activeAssessment.id && att.status === 'submitted'
    ).length;
  }, [activeAssessment, attempts]);

  // Кількість оцінених колонок (Уроки + Контрольні), ще не позначених в clio_journal_synced
  const unsyncedColumnsCount = useMemo(() => {
    const gradedKeys = new Set();

    assessments.forEach((a) => {
      const hasGraded = attempts.some(
        (att) =>
          att.assessment_id === a.id &&
          att.status === 'submitted' &&
          Number(att.score_12) > 0
      );
      if (hasGraded) gradedKeys.add(`assessment:${a.id}`);
    });

    const gradedTopicIds = new Set();
    progressRows.forEach((r) => {
      const tid = String(r?.topic_id || '');
      if (!tid || tid.startsWith('warmup:')) return;
      const hasScore =
        (r.grade_12 !== null && r.grade_12 !== undefined && Number(r.grade_12) > 0) ||
        (r.quiz_score !== null && r.quiz_score !== undefined);
      if (hasScore) gradedTopicIds.add(tid);
    });

    topics.forEach((t) => {
      if (gradedTopicIds.has(t.topic_id)) {
        gradedKeys.add(`topic:${t.topic_id}`);
      }
    });

    let count = 0;
    gradedKeys.forEach((k) => {
      if (!syncedKeys.has(k)) count += 1;
    });
    return count;
  }, [assessments, attempts, topics, progressRows, syncedKeys]);

  // Пульс класу сьогодні (емоційний ресурс + динаміка + формувальний світлофор)
  const classPulse = useMemo(() => {
    const nameById = {};
    studentsList.forEach((s) => {
      nameById[s.id] = s.display_name || 'Учень';
    });

    const latestByStudent = {};
    checkinsToday.forEach((row) => {
      if (!row?.student_id || !row?.kind) return;
      if (!latestByStudent[row.student_id]) latestByStudent[row.student_id] = {};
      // checkinsToday відсортовано created_at DESC, тому беремо перший запис
      if (!latestByStudent[row.student_id][row.kind]) {
        latestByStudent[row.student_id][row.kind] = row;
      }
    });

    let moodHigh = 0;
    let moodMid = 0;
    let moodLow = 0;
    let improvedCount = 0;
    let declinedCount = 0;
    let updatedCount = 0;
    let greenCount = 0;
    let yellowCount = 0;
    let redCount = 0;
    const attentionRows = [];

    Object.entries(latestByStudent).forEach(([studentId, rec]) => {
      const mIn = rec.mood_in || null;
      const mOut = rec.mood_out || null;
      const curMood = mOut || mIn;

      if (curMood?.level === 'high') moodHigh += 1;
      else if (curMood?.level === 'mid') moodMid += 1;
      else if (curMood?.level === 'low') moodLow += 1;

      if (mIn && mOut) {
        updatedCount += 1;
        const diff = (MOOD_META[mOut.level]?.rank || 0) - (MOOD_META[mIn.level]?.rank || 0);
        if (diff > 0) improvedCount += 1;
        else if (diff < 0) declinedCount += 1;
      }

      const und = rec.understanding || null;
      if (und?.level === 'green') greenCount += 1;
      else if (und?.level === 'yellow') yellowCount += 1;
      else if (und?.level === 'red') redCount += 1;

      const needsAttention =
        und?.level === 'red' || und?.level === 'yellow' || curMood?.level === 'low';
      if (needsAttention) {
        const priority = und?.level === 'red' ? 0 : und?.level === 'yellow' ? 1 : 2;
        attentionRows.push({
          studentId,
          name: nameById[studentId] || 'Учень',
          understanding: und?.level || null,
          mood: curMood?.level || null,
          note: und?.note || '',
          priority,
        });
      }
    });

    attentionRows.sort((a, b) =>
      a.priority !== b.priority ? a.priority - b.priority : a.name.localeCompare(b.name, 'uk-UA')
    );

    const moodTotal = moodHigh + moodMid + moodLow;
    const understandingTotal = greenCount + yellowCount + redCount;

    return {
      moodHigh,
      moodMid,
      moodLow,
      moodTotal,
      improvedCount,
      declinedCount,
      updatedCount,
      greenCount,
      yellowCount,
      redCount,
      understandingTotal,
      attentionRows,
    };
  }, [studentsList, checkinsToday]);

  // Останні 3 матеріали класу (уроки або контрольні)
  const recentMaterials = useMemo(() => {
    const list = [];
    assessments.slice(0, 3).forEach((a) => {
      list.push({
        key: `assessment:${a.id}`,
        kind: 'assessment',
        title: a.title,
        dateLabel: shortDate(a.created_at),
        sortTs: a.created_at ? new Date(a.created_at).getTime() : 0,
        assessment: a,
      });
    });
    topics.slice(0, 3).forEach((t, idx) => {
      list.push({
        key: `topic:${t.topic_id}`,
        kind: 'lesson',
        title: t.title,
        dateLabel: '',
        sortTs: 0,
        sortOrder: Number(t.sort_order ?? topics.length - idx),
      });
    });

    // Чергуємо: спершу нові контрольні, потім останні уроки — максимум 3 картки
    return list.slice(0, 3);
  }, [assessments, topics]);

  const handleCopyClassCode = useCallback(async () => {
    const code = String(activeClass?.join_code || '').trim();
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      try {
        const ta = document.createElement('textarea');
        ta.value = code;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        return;
      }
    }
    setCopiedCode(true);
    if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => setCopiedCode(false), 2000);
  }, [activeClass?.join_code]);

  if (!activeClass) {
    return (
      <div className="clio-surface p-8 text-center space-y-3">
        <div className="mx-auto w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
          <Users size={24} strokeWidth={1.75} />
        </div>
        <h2 className="text-base font-bold text-[#0F172A] dark:text-slate-50">
          Створіть перший клас
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
          Після створення класу тут з’явиться пульт запуску уроків, код входу для учнів і черга оцінок у «Мрію».
        </p>
        <button
          type="button"
          onClick={() => onRequestCreateClass?.()}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition"
        >
          <Plus size={16} strokeWidth={2} />
          <span>Створити клас</span>
        </button>
      </div>
    );
  }

  if (monitorAssessment) {
    return (
      <AssessmentMonitorView
        assessment={monitorAssessment}
        activeClass={activeClass}
        onBack={() => {
          setMonitorAssessment(null);
          loadHomeData();
        }}
        onAssessmentUpdated={(updated) => {
          setAssessments((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
          setMonitorAssessment(updated);
        }}
      />
    );
  }

  const classLabel = formatGradeLabel(activeClass.grade) || activeClass.name;
  const totalActiveLive = overviewStats?.totalActiveLive ?? 0;

  return (
    <div className="space-y-4">
      {showModeSwitcher && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            role="tablist"
            aria-label="Режим головної вкладки"
            className="inline-flex flex-wrap p-1 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 gap-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={!isAllView}
              onClick={() => setViewMode('current')}
              className={`inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition ${
                !isAllView
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-50 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-50'
              }`}
            >
              <LayoutGrid size={15} strokeWidth={1.75} />
              <span>Цей клас</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={isAllView}
              onClick={() => setViewMode('all')}
              className={`inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition ${
                isAllView
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-50 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-50'
              }`}
            >
              <Layers size={15} strokeWidth={1.75} />
              <span>Усі класи</span>
              <span
                className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-bold ${
                  isAllView
                    ? 'bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                    : 'bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                {sortedClasses.length}
              </span>
            </button>
          </div>
        </div>
      )}

      {isAllView ? (
        <div className="space-y-4">
          {overviewError && (
            <div
              role="alert"
              className="p-3.5 rounded-2xl text-sm bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2"
            >
              <span className="inline-flex items-center gap-2">
                <AlertCircle size={16} strokeWidth={1.75} className="shrink-0" />
                <span>{overviewError}</span>
              </span>
              <button type="button" onClick={() => setOverviewError('')} aria-label="Закрити">
                <X size={15} strokeWidth={1.75} />
              </button>
            </div>
          )}

          {/* Компактна верхня смужка (3 показники) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="clio-surface px-4 py-3 flex items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-700/80 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0">
                  <Layers size={17} strokeWidth={1.75} />
                </div>
                <span className="text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300 truncate">
                  Всього класів
                </span>
              </div>
              <span className="font-mono text-xl font-bold text-[#0F172A] dark:text-slate-50 shrink-0">
                {sortedClasses.length}
              </span>
            </div>

            <div className="clio-surface px-4 py-3 flex items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-700/80 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0">
                  <Users size={17} strokeWidth={1.75} />
                </div>
                <span className="text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300 truncate">
                  Всього учнів
                </span>
              </div>
              <span className="font-mono text-xl font-bold text-[#0F172A] dark:text-slate-50 shrink-0">
                {overviewLoading && !overviewStats ? '…' : overviewStats?.totalStudents ?? 0}
              </span>
            </div>

            <div
              className={`rounded-2xl border px-4 py-3 shadow-sm flex items-center justify-between gap-3 ${
                totalActiveLive > 0
                  ? 'border-emerald-300 dark:border-emerald-500/40 bg-emerald-50/70 dark:bg-emerald-500/10'
                  : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700'
              }`}
            >
              <div className="inline-flex items-center gap-2.5 min-w-0">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    totalActiveLive > 0
                      ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                      : 'bg-slate-100 dark:bg-slate-700/80 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Gamepad2 size={17} strokeWidth={1.75} />
                </div>
                <span
                  className={`text-xs sm:text-sm font-medium truncate ${
                    totalActiveLive > 0
                      ? 'text-emerald-800 dark:text-emerald-200'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Активних ігор / КР
                </span>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 font-mono text-xl font-bold shrink-0 ${
                  totalActiveLive > 0
                    ? 'text-emerald-700 dark:text-emerald-300'
                    : 'text-[#0F172A] dark:text-slate-50'
                }`}
              >
                {totalActiveLive > 0 && (
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                )}
                <span>{overviewLoading && !overviewStats ? '…' : totalActiveLive}</span>
              </span>
            </div>
          </div>

          {/* Рядок швидких фільтрів за предметами */}
          <div
            role="group"
            aria-label="Фільтр за предметами"
            className="flex flex-nowrap md:flex-wrap items-center gap-2 overflow-x-auto no-scrollbar pb-0.5"
          >
            <button
              type="button"
              onClick={() => setSubjectFilter('all')}
              className={`shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold transition ${
                activeSubjectFilter === 'all'
                  ? 'bg-slate-900 text-white border-slate-900 dark:bg-slate-100 dark:text-slate-900 dark:border-slate-100 shadow-sm'
                  : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
              }`}
            >
              <span>Усі</span>
              <span className="tabular-nums opacity-80">{sortedClasses.length}</span>
            </button>

            {subjectFilters.map((item) => {
              const isSelected = activeSubjectFilter === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setSubjectFilter(item.key)}
                  className={`shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold transition ${
                    isSelected
                      ? `${item.theme.pillActiveCls} shadow-sm`
                      : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full shrink-0 ${item.theme.dotCls}`} />
                  <span>{item.label}</span>
                  <span className="tabular-nums opacity-75">{item.count}</span>
                </button>
              );
            })}
          </div>

          {/* Сітка карток усіх класів */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredClasses.map((cls) => {
              const isCurrent = cls.id === activeClass?.id;
              const stats = overviewStats?.byClassId?.[cls.id];
              const gradeLabel = formatGradeLabel(cls.grade) || cls.name;
              const theme = getSubjectTheme(cls);
              const SubjectIcon = theme.Icon;
              const gradeNum =
                extractGradeNumber(cls.grade) ??
                extractGradeNumber(cls.name) ??
                (String(cls.name || '').match(/\d+/)?.[0] || '—');
              const studentsCount = stats?.studentsCount ?? 0;
              const topicsCount = stats?.topicsCount ?? 0;
              const unlockedTopicsCount = stats?.unlockedTopicsCount ?? 0;
              const liveCount =
                (stats?.activeAssessmentsCount ?? 0) + (stats?.activeLiveSessionsCount ?? 0);
              const pulseTodayCount = stats?.pulseTodayCount ?? 0;
              const isEmptyClass =
                Boolean(overviewStats) &&
                !overviewLoading &&
                studentsCount === 0 &&
                topicsCount === 0 &&
                liveCount === 0 &&
                !isCurrent;

              return (
                <div
                  key={cls.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => handleOpenClassFromOverview(cls.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleOpenClassFromOverview(cls.id);
                    }
                  }}
                  className={`bg-white dark:bg-slate-800 border-y border-r border-l-4 ${theme.borderLeftCls} rounded-2xl p-4 shadow-sm cursor-pointer flex flex-col justify-between gap-3 min-w-0 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 ${
                    isCurrent
                      ? 'border-y-emerald-400/70 border-r-emerald-400/70 dark:border-y-emerald-500/50 dark:border-r-emerald-500/50 ring-1 ring-emerald-400/70'
                      : 'border-y-slate-200 border-r-slate-200 dark:border-y-slate-700 dark:border-r-slate-700 hover:border-y-slate-300 hover:border-r-slate-300 dark:hover:border-y-slate-600 dark:hover:border-r-slate-600'
                  } ${isEmptyClass ? 'opacity-75 hover:opacity-100 transition-opacity' : 'transition'}`}
                >
                  {/* Сигнал 1: Номер-якір + назва класу + бейдж предмета + код */}
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`shrink-0 w-9 h-9 rounded-xl border font-bold text-base tabular-nums flex items-center justify-center ${theme.gradeAnchorCls}`}
                    >
                      {gradeNum}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                          <h3 className="text-base font-bold text-[#0F172A] dark:text-slate-50 leading-tight truncate">
                            {gradeLabel}
                          </h3>
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-semibold leading-tight shrink-0 ${theme.badgeCls}`}
                          >
                            <SubjectIcon size={12} strokeWidth={1.75} className="shrink-0" />
                            <span>{theme.label}</span>
                          </span>
                        </div>
                        {isCurrent && (
                          <span className="shrink-0 inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/35 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                            Активний
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        Код: {cls.join_code || '—'}
                      </div>
                    </div>
                  </div>

                  {/* Сигнал 2: Учні та теми */}
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs sm:text-sm text-slate-700 dark:text-slate-200">
                    <span className="inline-flex items-center gap-1.5">
                      <Users size={14} strokeWidth={1.75} className="text-slate-500 dark:text-slate-400 shrink-0" />
                      <span className="font-semibold">
                        {overviewLoading && !overviewStats ? '…' : studentsCount}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">учн.</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <BookOpen size={14} strokeWidth={1.75} className="text-slate-500 dark:text-slate-400 shrink-0" />
                      <span className="font-semibold">
                        {overviewLoading && !overviewStats ? '…' : topicsCount}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">тем</span>
                    </span>
                  </div>

                  {/* Сигнал 3: Релевантний статус уваги */}
                  <div className="min-h-[24px] flex flex-wrap items-center gap-1.5">
                    {overviewLoading && !overviewStats ? (
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        Оновлюємо…
                      </span>
                    ) : (
                      <>
                        {liveCount > 0 && (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/35 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                            <span>Live · {liveCount}</span>
                          </span>
                        )}
                        {pulseTodayCount > 0 && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-sky-50 dark:bg-sky-500/15 border border-sky-200 dark:border-sky-500/35 text-[11px] font-semibold text-sky-700 dark:text-sky-300">
                            <Activity size={12} strokeWidth={1.75} />
                            <span>Пульс сьогодні: {pulseTodayCount}</span>
                          </span>
                        )}
                        {liveCount === 0 && pulseTodayCount === 0 && unlockedTopicsCount > 0 && (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-700/80 border border-slate-200 dark:border-slate-600 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                            Відкрито тем: {unlockedTopicsCount}
                          </span>
                        )}
                      </>
                    )}
                  </div>

                  {/* Дії в 1 клік */}
                  <div className="pt-2.5 border-t border-slate-100 dark:border-slate-700/70 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                      <span>Відкрити клас</span>
                      <ArrowRight size={14} strokeWidth={1.75} />
                    </span>

                    <button
                      type="button"
                      onClick={(e) => handleOpenClassJournalFromOverview(e, cls.id)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 hover:border-emerald-400 dark:hover:border-emerald-500/50 text-xs font-semibold text-slate-700 dark:text-slate-200 transition shrink-0"
                    >
                      <ClipboardList size={13} strokeWidth={1.75} />
                      <span>Журнал</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <>
      {error && (
        <div
          role="alert"
          className="p-3.5 rounded-2xl text-sm bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2"
        >
          <span className="inline-flex items-center gap-2">
            <AlertCircle size={16} strokeWidth={1.75} className="shrink-0" />
            <span>{error}</span>
          </span>
          <button type="button" onClick={() => setError('')} aria-label="Закрити">
            <X size={15} strokeWidth={1.75} />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* 1. Блок «Зараз у класі» */}
        {activeAssessment ? (() => {
          const stMeta =
            ASSESSMENT_STATUS_META[activeAssessment.status] || ASSESSMENT_STATUS_META.open;
          return (
            <section className="lg:col-span-12 rounded-3xl border border-emerald-300 dark:border-emerald-500/40 bg-emerald-50/70 dark:bg-emerald-500/10 p-5 sm:p-6 shadow-sm">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                      <span>Зараз у класі</span>
                    </span>
                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-xs font-semibold ${stMeta.badgeCls}`}>
                      {stMeta.label}
                    </span>
                  </div>

                  <h2 className="text-lg sm:text-xl font-bold text-[#0F172A] dark:text-slate-50 leading-snug">
                    {activeAssessment.title}
                  </h2>

                  <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm text-slate-700 dark:text-slate-200">
                    <span>
                      Код допуску:{' '}
                      <strong className="font-mono text-base font-extrabold tracking-widest text-emerald-700 dark:text-emerald-300">
                        {activeAssessment.access_code}
                      </strong>
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-mono font-bold">
                      <FileCheck2 size={15} strokeWidth={1.75} className="text-emerald-600 dark:text-emerald-400" />
                      <span>Здали {activeSubmittedCount} / {studentCount}</span>
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setMonitorAssessment(activeAssessment)}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 text-white text-sm font-semibold transition shadow-sm"
                  >
                    <BarChart3 size={16} strokeWidth={1.75} />
                    <span>Відкрити моніторинг</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setProjectorAssessment(activeAssessment)}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-100 hover:opacity-90 text-white dark:text-slate-900 text-sm font-semibold transition"
                  >
                    <Monitor size={16} strokeWidth={1.75} />
                    <span>Код на проєктор</span>
                  </button>
                </div>
              </div>
            </section>
          );
        })() : (
          <section className="lg:col-span-12 clio-surface p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-[#0F172A] dark:text-slate-50">
                  Зараз у класі · {classLabel}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {activeClass.subject ? `${activeClass.subject} · ` : ''}Швидкий старт уроку в 1 клік
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => onOpenLessons?.()}
                className="min-h-[48px] px-4 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition shadow-sm"
              >
                <BookOpen size={17} strokeWidth={1.75} />
                <span>Відкрити урок</span>
              </button>

              <button
                type="button"
                onClick={() => onNewAssessment?.()}
                className="min-h-[48px] px-4 py-3 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-emerald-400 dark:hover:border-emerald-500/50 text-[#0F172A] dark:text-slate-50 text-sm font-semibold inline-flex items-center justify-center gap-2 transition"
              >
                <FileCheck2 size={17} strokeWidth={1.75} className="text-indigo-600 dark:text-indigo-400" />
                <span>Нова контрольна</span>
              </button>

              <button
                type="button"
                onClick={() => onLaunchLiveGame?.()}
                className="min-h-[48px] px-4 py-3 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-amber-400 dark:hover:border-amber-500/50 text-[#0F172A] dark:text-slate-50 text-sm font-semibold inline-flex items-center justify-center gap-2 transition"
              >
                <Gamepad2 size={17} strokeWidth={1.75} className="text-amber-600 dark:text-amber-400" />
                <span>Запустити живу гру</span>
              </button>
            </div>
          </section>
        )}

        {/* 2. Картка «Вхід для учнів» */}
        <section className="lg:col-span-5 clio-surface p-5 flex flex-col justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Вхід для учнів
            </div>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-[#0F172A] dark:text-slate-50 truncate">
                {classLabel}
                {activeClass.subject ? ` · ${activeClass.subject}` : ''}
              </h3>
              <span className="shrink-0 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <Users size={12} strokeWidth={1.75} />
                <span>{loading ? '…' : studentCount}</span>
              </span>
            </div>
          </div>

          <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 py-4 px-3 text-center">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              Код класу
            </div>
            <div className="font-mono text-4xl sm:text-5xl font-extrabold tracking-[0.22em] pl-[0.22em] text-emerald-700 dark:text-emerald-400 leading-none">
              {activeClass.join_code}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleCopyClassCode}
              className="min-h-[42px] px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 transition"
            >
              {copiedCode ? (
                <>
                  <Check size={14} strokeWidth={2} className="text-emerald-600 dark:text-emerald-400" />
                  <span>Скопійовано</span>
                </>
              ) : (
                <>
                  <Copy size={14} strokeWidth={1.75} />
                  <span>Копіювати код</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setQrOpen(true)}
              className="min-h-[42px] px-3 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 hover:opacity-90 text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition"
            >
              <QrCode size={14} strokeWidth={1.75} />
              <span>QR на проєктор</span>
            </button>
          </div>
        </section>

        {/* 3. Картка «Черга в Мрію» */}
        <section className="lg:col-span-7 clio-surface p-5 flex flex-col justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Черга в Мрію
            </div>
            <h3 className="text-base font-bold text-[#0F172A] dark:text-slate-50">
              Контроль перенесення оцінок
            </h3>
          </div>

          {loading ? (
            <div className="text-sm text-slate-500 dark:text-slate-400 py-4">
              Перевіряємо журнал класу…
            </div>
          ) : unsyncedColumnsCount > 0 ? (
            <div className="rounded-2xl border border-amber-200 dark:border-amber-500/35 bg-amber-50/70 dark:bg-amber-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                  <ClipboardList size={22} strokeWidth={1.75} />
                </div>
                <div>
                  <div className="text-base font-bold text-amber-900 dark:text-amber-200">
                    Є {unsyncedColumnsCount} {pluralColumnsUk(unsyncedColumnsCount)}
                  </div>
                  <div className="text-xs text-amber-800/80 dark:text-amber-300/80">
                    Уроки й контрольні з оцінками, ще не позначені «В Мрії»
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onOpenJournalUnsynced?.()}
                className="shrink-0 min-h-[42px] px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition"
              >
                <span>Відкрити в Журналі</span>
                <ArrowRight size={15} strokeWidth={1.75} />
              </button>
            </div>
          ) : (
            <div className="rounded-2xl border border-emerald-200 dark:border-emerald-500/35 bg-emerald-50/70 dark:bg-emerald-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                  <CheckCheck size={22} strokeWidth={1.75} />
                </div>
                <div>
                  <div className="text-base font-bold text-emerald-900 dark:text-emerald-200">
                    Усі оцінки перенесено в Мрію
                  </div>
                  <div className="text-xs text-emerald-800/80 dark:text-emerald-300/80">
                    Черга синхронізації для цього класу порожня
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onOpenJournal?.()}
                className="shrink-0 min-h-[40px] px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-emerald-200 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition hover:bg-emerald-50 dark:hover:bg-emerald-500/15"
              >
                <span>Переглянути Журнал</span>
              </button>
            </div>
          )}
        </section>

        {/* 4. Картка «Пульс класу сьогодні» */}
        <section className="lg:col-span-12 clio-surface p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <Activity size={17} strokeWidth={1.75} />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-bold text-[#0F172A] dark:text-slate-50 leading-tight">
                  Пульс класу сьогодні
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Приватні відмітки ресурсу та розуміння теми
                </p>
              </div>
            </div>

            {classPulse.moodTotal > 0 && (
              <span className="text-xs font-mono font-semibold text-slate-600 dark:text-slate-300">
                Відмітилися: {classPulse.moodTotal} / {studentCount}
              </span>
            )}
          </div>

          {classPulse.moodTotal === 0 && classPulse.understandingTotal === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-1">
              Учні ще не відмітили свій стан сьогодні
            </p>
          ) : (
            <div className="space-y-3.5">
              {/* Емоційний ресурс */}
              {classPulse.moodTotal > 0 && (
                <div className="space-y-2">
                  <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-slate-100 dark:bg-slate-700">
                    {classPulse.moodHigh > 0 && (
                      <div
                        className="h-full bg-emerald-500 transition-all"
                        style={{ width: `${(classPulse.moodHigh / classPulse.moodTotal) * 100}%` }}
                      />
                    )}
                    {classPulse.moodMid > 0 && (
                      <div
                        className="h-full bg-sky-500 transition-all"
                        style={{ width: `${(classPulse.moodMid / classPulse.moodTotal) * 100}%` }}
                      />
                    )}
                    {classPulse.moodLow > 0 && (
                      <div
                        className="h-full bg-amber-500 transition-all"
                        style={{ width: `${(classPulse.moodLow / classPulse.moodTotal) * 100}%` }}
                      />
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-3 text-slate-600 dark:text-slate-300">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-emerald-500" />
                        <span>У тонусі ({classPulse.moodHigh})</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-sky-500" />
                        <span>Спокійно ({classPulse.moodMid})</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-amber-500" />
                        <span>Без сил ({classPulse.moodLow})</span>
                      </span>
                    </div>

                    {classPulse.updatedCount > 0 && (
                      <span className="inline-flex flex-wrap items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
                        <span>Динаміка:</span>
                        {classPulse.improvedCount > 0 && (
                          <span className="text-emerald-700 dark:text-emerald-400">
                            ↑ {classPulse.improvedCount} покращили стан
                          </span>
                        )}
                        {classPulse.declinedCount > 0 && (
                          <span className="text-amber-700 dark:text-amber-400">
                            ↓ {classPulse.declinedCount} втомилися
                          </span>
                        )}
                        {classPulse.improvedCount === 0 && classPulse.declinedCount === 0 && (
                          <span className="text-slate-500 dark:text-slate-400">без змін</span>
                        )}
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Формувальний «Світлофор теми» */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-700/70">
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                  <span className="px-2.5 py-1 rounded-full border bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300">
                    Впевнено ({classPulse.greenCount})
                  </span>
                  <span className="px-2.5 py-1 rounded-full border bg-amber-50 dark:bg-amber-500/15 border-amber-200 dark:border-amber-500/35 text-amber-800 dark:text-amber-300">
                    Є питання ({classPulse.yellowCount})
                  </span>
                  <span className="px-2.5 py-1 rounded-full border bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/35 text-rose-700 dark:text-rose-300">
                    Потрібна допомога ({classPulse.redCount})
                  </span>
                </div>

                {classPulse.attentionRows.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setPulseDetailsOpen((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                  >
                    <span>Детальніше ({classPulse.attentionRows.length})</span>
                    {pulseDetailsOpen ? (
                      <ChevronUp size={15} strokeWidth={1.75} />
                    ) : (
                      <ChevronDown size={15} strokeWidth={1.75} />
                    )}
                  </button>
                )}
              </div>

              {/* Приватна деталізація для вчителя */}
              {pulseDetailsOpen && classPulse.attentionRows.length > 0 && (
                <div className="space-y-2 pt-1">
                  {classPulse.attentionRows.map((row) => (
                    <div
                      key={row.studentId}
                      className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 px-3.5 py-2.5 space-y-1"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                          {row.name}
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {row.understanding && UNDERSTANDING_META[row.understanding] && row.understanding !== 'green' && (
                            <span className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${UNDERSTANDING_META[row.understanding].pillCls}`}>
                              {UNDERSTANDING_META[row.understanding].label}
                            </span>
                          )}
                          {row.mood === 'low' && (
                            <span className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${MOOD_META.low.pillCls}`}>
                              {MOOD_META.low.label}
                            </span>
                          )}
                        </div>
                      </div>
                      {row.note && (
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                          «{row.note}»
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        {/* 5. Блок «Останні матеріали класу» */}
        <section className="lg:col-span-12 clio-surface p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm sm:text-base font-bold text-[#0F172A] dark:text-slate-50">
              Останні матеріали класу
            </h3>
            <button
              type="button"
              onClick={() => onOpenLessons?.()}
              className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
            >
              Усі матеріали
            </button>
          </div>

          {loading ? (
            <div className="text-sm text-slate-500 dark:text-slate-400 py-2">
              Завантажуємо матеріали…
            </div>
          ) : recentMaterials.length === 0 ? (
            <div className="text-sm text-slate-500 dark:text-slate-400 py-2">
              Для цього класу ще немає доданих уроків або контрольних робіт.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {recentMaterials.map((item) => {
                const isAss = item.kind === 'assessment';
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      if (isAss) setMonitorAssessment(item.assessment);
                      else onOpenLessons?.();
                    }}
                    className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 hover:border-emerald-400 dark:hover:border-emerald-500/50 text-left space-y-2 transition"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-bold ${
                          isAss
                            ? 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-200 dark:border-indigo-500/35 text-indigo-700 dark:text-indigo-300'
                            : 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        {isAss ? 'КР' : 'Урок'}
                      </span>
                      {item.dateLabel && (
                        <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                          {item.dateLabel}
                        </span>
                      )}
                    </div>
                    <div className="text-sm font-bold text-[#0F172A] dark:text-slate-50 leading-snug line-clamp-2">
                      {item.title}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Модалка QR-коду класу */}
      {qrOpen && <ProjectorQrModal cls={activeClass} onClose={() => setQrOpen(false)} />}

      {/* 16:9 модалка коду контрольної на проєктор */}
      {projectorAssessment && (() => {
        const pMeta =
          ASSESSMENT_STATUS_META[projectorAssessment.status] || ASSESSMENT_STATUS_META.open;
        const pTime = Number(projectorAssessment.config?.time_limit_min) || 15;
        return (
          <div
            className="fixed inset-0 z-[100] h-[100dvh] w-full flex flex-col justify-between p-6 sm:p-10 text-[#F1F5F9] overflow-hidden"
            style={{
              background: 'linear-gradient(135deg, #1E2430 0%, #273042 52%, #333D52 100%)',
            }}
            role="dialog"
            aria-modal="true"
            aria-label="Код допуску на проєктор"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold uppercase tracking-widest text-slate-300">
                <FileCheck2 size={18} strokeWidth={1.75} className="text-amber-300" />
                <span>Clio.UA · Контрольна точка</span>
              </div>
              <button
                type="button"
                onClick={() => setProjectorAssessment(null)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-700/70 hover:bg-slate-600/80 border border-slate-500/50 text-sm font-semibold text-[#F1F5F9] transition"
              >
                <span>Закрити (Esc)</span>
                <X size={16} strokeWidth={1.75} />
              </button>
            </div>

            <div className="flex-1 flex flex-col items-center justify-center text-center gap-6">
              <span className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-full border text-sm sm:text-base font-bold ${pMeta.projectorBadgeCls}`}>
                <span>{pMeta.label}</span>
              </span>
              <h2 className="text-2xl sm:text-4xl lg:text-5xl font-bold text-[#F1F5F9] max-w-4xl leading-tight">
                {projectorAssessment.title}
              </h2>
              <div className="px-6 sm:px-12 py-6 sm:py-8 rounded-3xl bg-[#1E2430]/75 border border-slate-500/40 shadow-2xl">
                <div className="text-xs sm:text-sm font-bold uppercase tracking-[0.2em] text-slate-300 mb-3">
                  Код допуску
                </div>
                <div className="text-7xl sm:text-9xl font-mono font-extrabold tracking-[0.25em] text-amber-300 leading-none pl-[0.25em]">
                  {projectorAssessment.access_code}
                </div>
              </div>
              <div className="inline-flex items-center gap-2 text-base sm:text-xl font-semibold text-slate-200">
                <Clock size={22} strokeWidth={1.75} className="text-emerald-300" />
                <span>Ліміт часу: {pTime} хв</span>
              </div>
            </div>

            <div className="text-center text-xs sm:text-sm text-slate-400">
              {classLabel}
              {activeClass.subject ? ` · ${activeClass.subject}` : ''}
            </div>
          </div>
        );
      })()}
        </>
      )}
    </div>
  );
}
