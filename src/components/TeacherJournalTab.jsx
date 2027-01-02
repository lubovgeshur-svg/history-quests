import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Award,
  BarChart3,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Clock,
  Download,
  ExternalLink,
  Filter,
  Gamepad2,
  KeyRound,
  Lock,
  QrCode,
  RefreshCw,
  Scale,
  Search,
  ShieldAlert,
  ShieldCheck,
  Table2,
  Target,
  Trash2,
  UserPlus,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { extractGradeNumber, formatGradeLabel, matchesGrade, shortSubjectTag } from '../lib/clioSession';
import {
  formatDurationUk,
  getGradeTone,
  getHonestyStatus,
  resolveGrade12,
} from '../lib/grading';
import { extractLiveQuestions, TEAM_META } from '../lib/liveGame';
import { WARMUPS_REGISTRY } from '../data/warmupsRegistry';
import ProjectorQrModal from './ProjectorQrModal';
import BulkImportStudentsModal from './BulkImportStudentsModal';
import AssessmentMonitorView from './teacher/AssessmentMonitorView';
import {
  computeLivePlayerMetrics,
  LiveResultsModal,
} from './live/LiveActivityComponents';

const GRADES = [5, 6, 7, 8, 9, 10, 11];
const GRADE_STORAGE_KEY = 'clio_teacher_grade';

const TEACHER_BADGES = [
  'Чудовий прогрес!',
  'Молодець, не здався!',
  'Підійди — розберемо разом',
];

const REFLECTION_META = {
  easy: { dotCls: 'bg-emerald-500', label: 'Легко, можу пояснити другу' },
  practice: { dotCls: 'bg-amber-500', label: 'Зрозумів, але ще потренуюсь' },
  help: { dotCls: 'bg-rose-500', label: 'Потрібна підказка вчителя' },
};

const WORK_FILTER_OPTIONS = [
  { key: 'grading', label: 'Оцінювання' },
  { key: 'assessment', label: 'Контрольні' },
  { key: 'lesson', label: 'Уроки' },
  { key: 'warmup', label: 'Розминки' },
  { key: 'game', label: 'Ігри' },
  { key: 'all', label: 'Усе' },
];

function loadSavedGrade() {
  try {
    const raw = window.localStorage.getItem(GRADE_STORAGE_KEY);
    const num = Number(raw);
    if (GRADES.includes(num)) return num;
  } catch {
    // Ігноруємо помилки localStorage
  }
  return null;
}

function saveSelectedGrade(grade) {
  try {
    window.localStorage.setItem(GRADE_STORAGE_KEY, String(grade));
  } catch {
    // Ігноруємо помилки localStorage
  }
}

function gradeCellClass(grade12) {
  if (grade12 === null || grade12 === undefined) {
    return 'text-slate-400 dark:text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700/50 border-transparent';
  }
  return getGradeTone(grade12).badgeCls;
}

function workTypeBadgeClass(type) {
  if (type === 'assessment') {
    return 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-500/35';
  }
  if (type === 'warmup') {
    return 'bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-200 dark:border-amber-500/30';
  }
  if (type === 'game') {
    return 'bg-violet-50 dark:bg-violet-500/15 text-violet-600 dark:text-violet-400 border-violet-200 dark:border-violet-500/30';
  }
  return 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/30';
}

function workTypeLabel(type) {
  if (type === 'assessment') return 'КР';
  if (type === 'warmup') return 'Розминка';
  if (type === 'game') return 'Гра';
  return 'Урок';
}

function isSyncableWork(work) {
  return work?.type === 'assessment' || work?.type === 'lesson' || work?.type === 'warmup';
}

function csvEscape(value) {
  const str = String(value ?? '');
  if (/[",\r\n;]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function normalizePersonName(name) {
  return String(name || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function shortDate(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleDateString('uk-UA', { day: '2-digit', month: '2-digit' });
  } catch {
    return '';
  }
}

function normalizeSubject(subject) {
  return String(subject || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function canonicalSubject(subject) {
  const norm = normalizeSubject(subject);
  if (!norm) return '';
  if (norm === 'діс' || norm === 'досліджуємо історію і суспільство') return 'діс';
  if (norm === 'іст. укр.' || norm === 'історія україни') return 'історія україни';
  if (norm === 'всесв.' || norm === 'всесвітня історія') return 'всесвітня історія';
  if (norm === 'гром. осв.' || norm === 'громадянська освіта') return 'громадянська освіта';
  if (norm === 'правозн.' || norm === 'правознавство') return 'правознавство';
  if (norm === 'історія') return 'історія';
  return norm;
}

function isHistorySubject(subject) {
  const canon = canonicalSubject(subject);
  if (!canon) return false;
  return canon.includes('істор') || canon === 'діс';
}

function matchesClassSubject(itemSubject, classSubject) {
  const cls = canonicalSubject(classSubject);
  const item = canonicalSubject(itemSubject);
  if (!cls) return true;
  if (!item) return isHistorySubject(cls);
  if (item === cls) return true;
  if (cls === 'історія') return isHistorySubject(item);
  if (item === 'історія') return isHistorySubject(cls);
  return false;
}

function formatClassFullLabel(cls, fallbackGrade) {
  const gradePart =
    formatGradeLabel(cls?.grade) || cls?.name || (fallbackGrade ? `${fallbackGrade} клас` : '');
  const subjPart = String(cls?.subject || '').trim();
  if (gradePart && subjPart) return `${gradePart} · ${subjPart}`;
  return gradePart || subjPart || '';
}

export default function TeacherJournalTab({
  teacherId,
  quests = [],
  globalClass = null,
  classesRefreshKey = 0,
  openUnsyncedNonce = 0,
}) {
  const isGloballyControlled = Boolean(globalClass?.id);
  const globalClassIdRef = useRef(globalClass?.id || '');
  globalClassIdRef.current = globalClass?.id || '';
  const loadSeqRef = useRef(0);
  const [classes, setClasses] = useState([]);
  const [selectedGrade, setSelectedGrade] = useState(() =>
    globalClass?.grade ? Number(globalClass.grade) : (loadSavedGrade() ?? 6)
  );
  const [selectedClassId, setSelectedClassId] = useState(() => globalClass?.id || '');
  const effectiveGrade = isGloballyControlled
    ? (Number(globalClass.grade) || extractGradeNumber(globalClass.name) || selectedGrade)
    : selectedGrade;
  const [workFilter, setWorkFilter] = useState('grading'); // 'grading' | 'assessment' | 'lesson' | 'warmup' | 'game' | 'all'
  const [searchQuery, setSearchQuery] = useState('');

  const [students, setStudents] = useState([]);
  const [topics, setTopics] = useState([]);
  const [progressMap, setProgressMap] = useState({}); // `${studentId}::${topicId}` -> row
  const [gaps, setGaps] = useState([]);
  const [gapsOpen, setGapsOpen] = useState(false);
  const [liveSessions, setLiveSessions] = useState([]);
  const [livePlayersBySession, setLivePlayersBySession] = useState({});
  const [packTitleByTopic, setPackTitleByTopic] = useState({});
  const [packQuestionCountByTopic, setPackQuestionCountByTopic] = useState({});
  const [activeLiveModalSession, setActiveLiveModalSession] = useState(null);
  const [attempts, setAttempts] = useState([]);

  const [loadingClasses, setLoadingClasses] = useState(true);
  const [loadingData, setLoadingData] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // UI стани карток та модалок
  const [expandedStudentId, setExpandedStudentId] = useState(null);
  const [activeCell, setActiveCell] = useState(null);
  const [savingBadge, setSavingBadge] = useState(false);
  const [resetPinTarget, setResetPinTarget] = useState(null);
  const [resettingPin, setResettingPin] = useState(false);
  const [deleteStudentTarget, setDeleteStudentTarget] = useState(null);
  const [deletingStudent, setDeletingStudent] = useState(false);
  const [addStudentOpen, setAddStudentOpen] = useState(false);
  const [newStudentName, setNewStudentName] = useState('');
  const [newStudentClassId, setNewStudentClassId] = useState('');
  const [addingStudent, setAddingStudent] = useState(false);
  const [bulkImportOpen, setBulkImportOpen] = useState(false);
  const [qrClass, setQrClass] = useState(null);

  // Контрольні роботи та позначки «В Мрії» у загальній матриці Журналу
  const [classAssessments, setClassAssessments] = useState([]);
  const [assessmentAttemptsMap, setAssessmentAttemptsMap] = useState({});
  const [syncedSet, setSyncedSet] = useState(() => new Set());
  const [syncingKey, setSyncingKey] = useState('');
  const [onlyUnsynced, setOnlyUnsynced] = useState(false);
  const [monitorAssessment, setMonitorAssessment] = useState(null);

  function flashNotice(text) {
    setNotice(text);
    setTimeout(() => setNotice((prev) => (prev === text ? '' : prev)), 3200);
  }

  // Завантажити класи вчителя та назви JSON-пакетів
  useEffect(() => {
    let active = true;
    (async () => {
      setLoadingClasses(true);
      setError('');
      try {
        const [clsRes, packRes] = await Promise.all([
          supabase
            .from('clio_classes')
            .select('id, teacher_id, name, grade, subject, join_code')
            .eq('teacher_id', teacherId)
            .order('grade', { ascending: true }),
          supabase.from('clio_lesson_packs').select('topic_id, title, pack_json'),
        ]);
        if (clsRes.error) throw clsRes.error;
        if (!active) return;

        const list = clsRes.data || [];
        setClasses(list);

        const pMap = {};
        const qCountMap = {};
        (packRes.data || []).forEach((p) => {
          pMap[p.topic_id] = p.title;
          if (p.pack_json) {
            const qs = extractLiveQuestions(p.pack_json);
            qCountMap[p.topic_id] = Array.isArray(qs) ? qs.length : 0;
          }
        });
        setPackTitleByTopic(pMap);
        setPackQuestionCountByTopic(qCountMap);

        if (!globalClassIdRef.current) {
          const saved = loadSavedGrade();
          if (saved) {
            setSelectedGrade(saved);
          } else if (list.length > 0 && GRADES.includes(Number(list[0].grade))) {
            setSelectedGrade(Number(list[0].grade));
          }
        }
      } catch (e) {
        if (active) setError(e.message || 'Не вдалося завантажити класи.');
      } finally {
        if (active) setLoadingClasses(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [teacherId, classesRefreshKey]);

  // Синхронізація з глобальним перемикачем класу у верхній панелі кабінету
  useEffect(() => {
    if (!globalClass?.id) return;
    const g = Number(globalClass.grade);
    if (Number.isFinite(g)) setSelectedGrade(g);
    setSelectedClassId(globalClass.id);
    setExpandedStudentId(null);
  }, [globalClass?.id, globalClass?.grade]);

  const gradeClasses = useMemo(
    () => classes.filter((c) => Number(c.grade) === Number(selectedGrade)),
    [classes, selectedGrade]
  );

  const classesByGradeCount = useMemo(() => {
    const map = {};
    classes.forEach((c) => {
      const g = Number(c.grade);
      map[g] = (map[g] || 0) + 1;
    });
    return map;
  }, [classes]);

  const gradeClassesKey = gradeClasses.map((c) => c.id).join(',');

  // Скидаємо вибір предмета при зміні паралелі (лише якщо немає глобального класу)
  useEffect(() => {
    if (globalClass?.id) {
      setSelectedClassId(globalClass.id);
      return;
    }
    if (gradeClasses.length > 0) {
      setSelectedClassId((prev) =>
        gradeClasses.some((c) => c.id === prev) ? prev : gradeClasses[0].id
      );
    } else {
      setSelectedClassId('');
    }
    setExpandedStudentId(null);
    setGapsOpen(false);
  }, [selectedGrade, globalClass?.id, gradeClassesKey]);

  const activeClass = useMemo(() => {
    if (isGloballyControlled) {
      return classes.find((c) => c.id === globalClass.id) || globalClass;
    }
    if (gradeClasses.length === 0) return null;
    return gradeClasses.find((c) => c.id === selectedClassId) || gradeClasses[0];
  }, [isGloballyControlled, globalClass, classes, gradeClasses, selectedClassId]);

  const activeClasses = useMemo(() => (activeClass ? [activeClass] : []), [activeClass]);
  const activeClassId = activeClass?.id || '';
  const activeClassLabel = useMemo(
    () => formatClassFullLabel(activeClass, effectiveGrade),
    [activeClass, effectiveGrade]
  );

  // Скидаємо відкритий моніторинг КР, модалки та розгорнуті картки при зміні класу
  useEffect(() => {
    setMonitorAssessment(null);
    setActiveCell(null);
    setActiveLiveModalSession(null);
    setExpandedStudentId(null);
    setGapsOpen(false);
  }, [activeClassId]);

  // Перехід із вкладки «Головна → Черга в Мрію»
  useEffect(() => {
    if (openUnsyncedNonce > 0) {
      setWorkFilter('grading');
      setOnlyUnsynced(true);
      setMonitorAssessment(null);
    }
  }, [openUnsyncedNonce]);

  async function loadGradeData() {
    const seq = ++loadSeqRef.current;
    setLoadingData(true);
    setError('');
    // Одразу очищаємо дані попереднього класу, щоб не було миготіння
    setStudents([]);
    setTopics([]);
    setProgressMap({});
    setGaps([]);
    setLiveSessions([]);
    setLivePlayersBySession({});
    setClassAssessments([]);
    setAssessmentAttemptsMap({});
    setAttempts([]);
    setSyncedSet(new Set());
    try {
      if (!activeClassId) {
        return;
      }

      // Паралельно завантажуємо спроби квестів (фільтруємо далі строго за class_id / предметом)
      const attemptsPromise = supabase
        .from('attempts')
        .select(
          'id, student_id, quest_id, score_gr1, score_gr2, score_gr3, grade12, duration_sec, tab_switches, details, created_at, profiles(full_name, class_name), quests(title, grade, subject)'
        )
        .order('created_at', { ascending: false })
        .limit(250);

      const syncedPromise = teacherId
        ? supabase
            .from('clio_journal_synced')
            .select('class_id, column_key, synced_at')
            .eq('teacher_id', teacherId)
            .eq('class_id', activeClassId)
            .then((res) => (res.error ? { data: [] } : res))
        : Promise.resolve({ data: [] });

      const [sRes, tRes, gRes, lRes, aRes, caRes, synRes] = await Promise.all([
        supabase
          .from('clio_students')
          .select('id, class_id, display_name, pin_set, pin_locked_until, session_version, elevation_m')
          .eq('class_id', activeClassId)
          .order('display_name', { ascending: true }),
        supabase
          .from('clio_topic_access')
          .select('id, class_id, topic_id, title, sort_order')
          .eq('class_id', activeClassId)
          .order('sort_order', { ascending: true }),
        supabase
          .from('clio_question_stats')
          .select('id, class_id, topic_id, station, question_id, question_text, attempts, mistakes')
          .eq('class_id', activeClassId),
        supabase
          .from('clio_live_sessions')
          .select('id, class_id, topic_id, mode, pin_code, status, created_at')
          .eq('class_id', activeClassId)
          .order('created_at', { ascending: false })
          .limit(20),
        attemptsPromise,
        supabase
          .from('clio_assessments')
          .select('*')
          .eq('class_id', activeClassId)
          .order('created_at', { ascending: false })
          .then((res) => (res.error ? { data: [] } : res)),
        syncedPromise,
      ]);

      if (seq !== loadSeqRef.current) return;
      if (sRes.error) throw sRes.error;
      if (tRes.error) throw tRes.error;
      if (aRes.error) throw aRes.error;

      const stList = sRes.data || [];
      const tpList = tRes.data || [];
      const sessionList = lRes.data || [];
      const assList = Array.isArray(caRes?.data) ? caRes.data : [];

      setStudents(stList);
      setTopics(tpList);
      setLiveSessions(sessionList);
      setClassAssessments(assList);
      setAttempts(aRes.data || []);

      const nextSynced = new Set();
      (synRes?.data || []).forEach((row) => {
        if (row?.class_id && row?.column_key) {
          nextSynced.add(`${row.class_id}::${row.column_key}`);
        }
      });
      setSyncedSet(nextSynced);

      // Топ-3 прогалини за часткою/кількістю помилок
      const sortedGaps = (gRes.data || [])
        .filter((g) => (g.mistakes || 0) > 0 && (g.attempts || 0) > 0)
        .sort((a, b) => {
          const rateDiff = b.mistakes / b.attempts - a.mistakes / a.attempts;
          return rateDiff !== 0 ? rateDiff : b.mistakes - a.mistakes;
        })
        .slice(0, 3);
      setGaps(sortedGaps);

      // Прогрес JSON-уроків із graceful fallback (якщо нові колонки ще не додано SQL-міграцією)
      const extraPromises = [];
      if (stList.length > 0) {
        const studentIds = stList.map((s) => s.id);
        extraPromises.push(
          supabase
            .from('clio_lesson_progress')
            .select(
              'class_id, student_id, topic_id, completed_stations, quiz_score, grade_12, tab_switches, duration_sec, reflection, badge, teacher_badge'
            )
            .in('student_id', studentIds)
            .then(async (res) => {
              if (!res.error) return res;
              return supabase
                .from('clio_lesson_progress')
                .select(
                  'class_id, student_id, topic_id, completed_stations, quiz_score, reflection, badge, teacher_badge'
                )
                .in('student_id', studentIds);
            })
        );
      } else {
        extraPromises.push(Promise.resolve({ data: [], error: null }));
      }

      if (sessionList.length > 0) {
        const sIds = sessionList.map((s) => s.id);
        extraPromises.push(
          supabase
            .from('clio_live_players')
            .select('id, session_id, student_id, display_name, team, correct_count, answered_count, score, last_active_at')
            .in('session_id', sIds)
            .then(async (res) => {
              if (!res.error) return res;
              return supabase
                .from('clio_live_players')
                .select('id, session_id, student_id, display_name, team, correct_count')
                .in('session_id', sIds);
            })
        );
      } else {
        extraPromises.push(Promise.resolve({ data: [], error: null }));
      }

      if (assList.length > 0) {
        const assIds = assList.map((a) => a.id);
        extraPromises.push(
          supabase
            .from('clio_assessment_attempts')
            .select(
              'id, assessment_id, student_id, status, score_raw, score_max, score_12, gr1_pct, gr2_pct, gr3_pct, anticheat_flags, submitted_at'
            )
            .in('assessment_id', assIds)
            .in('status', ['submitted', 'in_progress'])
            .then((res) => (res.error ? { data: [] } : res))
        );
      } else {
        extraPromises.push(Promise.resolve({ data: [], error: null }));
      }

      const [pRes, lpRes, aaRes] = await Promise.all(extraPromises);
      if (seq !== loadSeqRef.current) return;
      if (pRes.error) throw pRes.error;

      const pMap = {};
      (pRes.data || []).forEach((row) => {
        if (row?.class_id && row.class_id !== activeClassId) return;
        pMap[`${row.student_id}::${row.topic_id}`] = row;
      });
      setProgressMap(pMap);

      const lpMap = {};
      (lpRes.data || []).forEach((row) => {
        if (!lpMap[row.session_id]) lpMap[row.session_id] = [];
        lpMap[row.session_id].push(row);
      });
      setLivePlayersBySession(lpMap);

      const aaMap = {};
      (aaRes?.data || []).forEach((row) => {
        if (row?.student_id && row?.assessment_id) {
          aaMap[`${row.student_id}::${row.assessment_id}`] = row;
        }
      });
      setAssessmentAttemptsMap(aaMap);
    } catch (e) {
      if (seq === loadSeqRef.current) {
        setError(e.message || 'Не вдалося завантажити дані журналу.');
      }
    } finally {
      if (seq === loadSeqRef.current) {
        setLoadingData(false);
      }
    }
  }

  useEffect(() => {
    if (!loadingClasses) loadGradeData();
  }, [loadingClasses, effectiveGrade, activeClassId]);

  // Спроби класичних квестів строго для обраного класу та предмета
  const gradeAttempts = useMemo(() => {
    if (!activeClass) return [];
    return attempts.filter((a) => {
      const explicitClassId = a.class_id || a.details?.class_id || null;
      if (explicitClassId) {
        return explicitClassId === activeClass.id;
      }
      const gradeOk =
        matchesGrade(a.quests, effectiveGrade) || matchesGrade(a.profiles, effectiveGrade);
      if (!gradeOk) return false;
      const qObj = quests.find((q) => q.id === a.quest_id);
      const questSubject = a.quests?.subject ?? qObj?.subject ?? '';
      return matchesClassSubject(questSubject, activeClass.subject);
    });
  }, [attempts, activeClass, effectiveGrade, quests]);

  // Доступні розминки строго для обраного класу та предмета
  const gradeWarmups = useMemo(
    () =>
      WARMUPS_REGISTRY.filter(
        (w) => matchesGrade(w, effectiveGrade) && matchesClassSubject(w.subject, activeClass?.subject)
      ),
    [effectiveGrade, activeClass?.subject]
  );

  // Уніфікований список колонок робіт (Уроки + Квести + Ігри)
  const allWorks = useMemo(() => {
    const list = [];
    const seenTopicIds = new Set();

    // 0. Контрольні роботи (clio_assessments)
    classAssessments.forEach((a) => {
      list.push({
        key: `assessment:${a.id}`,
        kind: 'assessment',
        type: 'assessment',
        assessmentId: a.id,
        assessment: a,
        classId: a.class_id,
        title: a.title,
        shortTitle: a.title,
        dateLabel: shortDate(a.created_at),
        sortOrder: 0,
        createdAt: a.created_at || null,
      });
    });

    // 1. Теми з clio_topic_access (JSON-уроки), зберігаємо найновіші спочатку (за sort_order DESC)
    topics.forEach((t) => {
      if (seenTopicIds.has(t.topic_id)) return;
      seenTopicIds.add(t.topic_id);
      list.push({
        key: `topic:${t.topic_id}`,
        kind: 'topic',
        type: 'lesson',
        topicId: t.topic_id,
        classId: t.class_id,
        title: t.title,
        shortTitle: t.title,
        sortOrder: Number(t.sort_order ?? 0),
        createdAt: null,
      });
    });

    // 1b. Оцінені розминки (warmup:*) із clio_lesson_progress
    Object.values(progressMap).forEach((row) => {
      const tid = String(row?.topic_id || '');
      if (!tid.startsWith('warmup:') || seenTopicIds.has(tid)) return;
      seenTopicIds.add(tid);
      const rawId = tid.slice('warmup:'.length);
      const regEntry = WARMUPS_REGISTRY.find((w) => w.id === rawId);
      const title = packTitleByTopic[rawId] || regEntry?.title || rawId;
      list.push({
        key: `topic:${tid}`,
        kind: 'topic',
        type: 'warmup',
        topicId: tid,
        classId: row.class_id,
        title,
        shortTitle: title,
        sortOrder: 0,
        createdAt: null,
      });
    });

    // 2. Класичні квести з attempts цього класу
    const questMap = new Map();
    gradeAttempts.forEach((a) => {
      if (!a.quest_id) return;
      const existing = questMap.get(a.quest_id);
      if (!existing) {
        const qObj = quests.find((q) => q.id === a.quest_id);
        questMap.set(a.quest_id, {
          key: `quest:${a.quest_id}`,
          kind: 'quest',
          type: 'lesson',
          questId: a.quest_id,
          classId: activeClasses[0]?.id || null,
          title: a.quests?.title || qObj?.title || 'Квест',
          shortTitle: a.quests?.title || qObj?.title || 'Квест',
          sortOrder: 0,
          createdAt: a.created_at || null,
        });
      } else if (a.created_at && (!existing.createdAt || a.created_at > existing.createdAt)) {
        existing.createdAt = a.created_at;
      }
    });
    questMap.forEach((qWork) => list.push(qWork));

    // 3. Живі ігри (сесії, де є хоча б один гравець або статус finished/playing)
    liveSessions.forEach((s) => {
      const players = livePlayersBySession[s.id] || [];
      if (players.length === 0 && s.status === 'lobby') return;
      const baseTitle = packTitleByTopic[s.topic_id] || s.topic_id || 'Жива гра';
      const dateStr = shortDate(s.created_at);
      const modeShort = s.mode === 'boss' ? 'Бос' : 'Вежа';
      list.push({
        key: `game:${s.id}`,
        kind: 'game',
        type: 'game',
        sessionId: s.id,
        mode: s.mode,
        status: s.status,
        createdAt: s.created_at || null,
        title: `${modeShort}: ${baseTitle}${dateStr ? ` (${dateStr})` : ''}`,
        shortTitle: `${modeShort} ${dateStr || ''}`.trim(),
        sortOrder: 0,
      });
    });

    // Сортування: найновіші роботи — зліва (одразу біля колонки «Середній»)
    list.sort((a, b) => {
      const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      if (a.kind === 'topic' && b.kind === 'topic') {
        return b.sortOrder - a.sortOrder;
      }
      if (ta !== tb) return tb - ta;
      return b.sortOrder - a.sortOrder;
    });

    return list;
  }, [classAssessments, topics, progressMap, gradeAttempts, quests, activeClasses, liveSessions, livePlayersBySession, packTitleByTopic]);

  function resolveSyncClassId(work) {
    return work?.classId || activeClasses[0]?.id || null;
  }

  function isWorkSynced(work) {
    if (!isSyncableWork(work)) return false;
    const cid = resolveSyncClassId(work);
    return Boolean(cid && syncedSet.has(`${cid}::${work.key}`));
  }

  async function toggleWorkSynced(work) {
    const cid = resolveSyncClassId(work);
    if (!teacherId || !cid || !isSyncableWork(work)) return;
    const syncId = `${cid}::${work.key}`;
    if (syncingKey === syncId) return;

    const currentlySynced = syncedSet.has(syncId);
    setSyncingKey(syncId);
    setError('');

    // Оптимістичне оновлення UI
    setSyncedSet((prev) => {
      const next = new Set(prev);
      if (currentlySynced) next.delete(syncId);
      else next.add(syncId);
      return next;
    });

    try {
      if (currentlySynced) {
        const { error: delErr } = await supabase
          .from('clio_journal_synced')
          .delete()
          .eq('teacher_id', teacherId)
          .eq('class_id', cid)
          .eq('column_key', work.key);
        if (delErr) throw delErr;
        flashNotice('Позначку «В Мрії» знято.');
      } else {
        const payload = {
          teacher_id: teacherId,
          class_id: cid,
          column_key: work.key,
          synced_at: new Date().toISOString(),
        };
        const { error: upsErr } = await supabase
          .from('clio_journal_synced')
          .upsert(payload, { onConflict: 'teacher_id,class_id,column_key' });
        if (upsErr) {
          const { error: insErr } = await supabase
            .from('clio_journal_synced')
            .insert(payload);
          if (insErr) throw insErr;
        }
        flashNotice('Позначено «В Мрії».');
      }
    } catch (e) {
      // Відкат при помилці
      setSyncedSet((prev) => {
        const next = new Set(prev);
        if (currentlySynced) next.add(syncId);
        else next.delete(syncId);
        return next;
      });
      setError(e?.message || 'Не вдалося оновити статус «В Мрії».');
    } finally {
      setSyncingKey('');
    }
  }

  const baseFilteredWorks = useMemo(() => {
    if (workFilter === 'grading') {
      return allWorks.filter((w) => w.type === 'assessment' || w.type === 'lesson');
    }
    if (workFilter === 'all') return allWorks;
    return allWorks.filter((w) => w.type === workFilter);
  }, [allWorks, workFilter]);

  const unsyncedCount = useMemo(() => {
    return baseFilteredWorks.filter((w) => isSyncableWork(w) && !isWorkSynced(w)).length;
  }, [baseFilteredWorks, syncedSet, activeClasses]);

  const visibleWorks = useMemo(() => {
    if (!onlyUnsynced) return baseFilteredWorks;
    return baseFilteredWorks.filter((w) => !isWorkSynced(w));
  }, [baseFilteredWorks, onlyUnsynced, syncedSet, activeClasses]);

  // Мапа найкращих спроб квестів по імені учня або id
  const questAttemptLookup = useMemo(() => {
    const byNameAndQuest = new Map();
    const byIdAndQuest = new Map();

    gradeAttempts.forEach((a) => {
      const qKey = `${a.quest_id}`;
      const normName = normalizePersonName(a.profiles?.full_name);

      if (a.student_id) {
        const k = `${a.student_id}::${qKey}`;
        const prev = byIdAndQuest.get(k);
        if (!prev || Number(a.grade12 ?? 0) > Number(prev.grade12 ?? 0)) {
          byIdAndQuest.set(k, a);
        }
      }
      if (normName) {
        const k = `${normName}::${qKey}`;
        const prev = byNameAndQuest.get(k);
        if (!prev || Number(a.grade12 ?? 0) > Number(prev.grade12 ?? 0)) {
          byNameAndQuest.set(k, a);
        }
      }
    });

    return { byIdAndQuest, byNameAndQuest };
  }, [gradeAttempts]);

  // Об'єднаний алфавітний список учнів (clio_students + учні лише зі старих attempts)
  const allRows = useMemo(() => {
    const rows = [];
    const matchedAttemptStudents = new Set();

    students.forEach((st) => {
      rows.push({
        rowKey: `clio:${st.id}`,
        source: 'clio',
        student: st,
        displayName: st.display_name,
        normName: normalizePersonName(st.display_name),
        classId: st.class_id,
      });
      matchedAttemptStudents.add(normalizePersonName(st.display_name));
    });

    // Додаємо учнів, які проходили класичні квести через старий Auth, якщо їх немає в clio_students
    const extraById = new Map();
    gradeAttempts.forEach((a) => {
      const name = a.profiles?.full_name || 'Без імені';
      const norm = normalizePersonName(name);
      if (matchedAttemptStudents.has(norm)) return;
      if (!extraById.has(a.student_id || norm)) {
        extraById.set(a.student_id || norm, {
          rowKey: `auth:${a.student_id || norm}`,
          source: 'auth',
          student: null,
          authStudentId: a.student_id,
          displayName: name,
          normName: norm,
          classId: null,
        });
      }
    });

    extraById.forEach((r) => rows.push(r));

    return rows.sort((a, b) => a.displayName.localeCompare(b.displayName, 'uk-UA'));
  }, [students, gradeAttempts]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return allRows;
    return allRows.filter((r) => r.displayName.toLowerCase().includes(q));
  }, [allRows, searchQuery]);

  function getCellData(row, work) {
    if (work.kind === 'assessment') {
      if (!row.student) return null;
      const att = assessmentAttemptsMap[`${row.student.id}::${work.assessmentId}`];
      if (!att) return null;
      const flags =
        att.anticheat_flags && typeof att.anticheat_flags === 'object' ? att.anticheat_flags : {};
      const tabSwitches = Number(flags.tab_switches || 0);
      const awaySeconds = Number(flags.away_seconds || 0);
      const splitScreen = Boolean(flags.split_screen);
      const isRisk = tabSwitches >= 3 || splitScreen;
      const isWarning = !isRisk && tabSwitches >= 1;
      const isSubmitted = att.status === 'submitted';
      const numScore = Number(att.score_12);
      const grade12 = isSubmitted && Number.isFinite(numScore) && numScore > 0 ? numScore : null;
      return {
        kind: 'assessment',
        status: att.status,
        grade12,
        scoreRaw: att.score_raw,
        scoreMax: att.score_max,
        gr1Pct: att.gr1_pct,
        gr2Pct: att.gr2_pct,
        gr3Pct: att.gr3_pct,
        tabSwitches,
        awaySeconds,
        splitScreen,
        isRisk,
        isWarning,
        attempt: att,
        displayValue: grade12 !== null ? String(grade12) : att.status === 'in_progress' ? '…' : '—',
      };
    }

    if (work.kind === 'topic') {
      if (!row.student) return null;
      const prog = progressMap[`${row.student.id}::${work.topicId}`];
      if (!prog) return null;
      const hasScore = prog.quiz_score !== null && prog.quiz_score !== undefined;
      const grade12 = resolveGrade12(prog);
      const tabSwitches = prog.tab_switches ?? null;
      const durationSec = prog.duration_sec ?? null;
      const honesty = getHonestyStatus(tabSwitches, durationSec, 0, grade12);
      return {
        kind: 'topic',
        grade12,
        pct: hasScore ? Number(prog.quiz_score) : null,
        tabSwitches,
        durationSec,
        honesty,
        prog,
        displayValue: grade12 !== null ? String(grade12) : '…',
      };
    }

    if (work.kind === 'quest') {
      let attempt = null;
      if (row.authStudentId) {
        attempt = questAttemptLookup.byIdAndQuest.get(`${row.authStudentId}::${work.questId}`);
      }
      if (!attempt && row.normName) {
        attempt = questAttemptLookup.byNameAndQuest.get(`${row.normName}::${work.questId}`);
      }
      if (!attempt) return null;
      const g = resolveGrade12(attempt);
      const tabSwitches = attempt.tab_switches ?? null;
      const durationSec = attempt.duration_sec ?? null;
      const honesty = getHonestyStatus(tabSwitches, durationSec, 0, g);
      return {
        kind: 'quest',
        grade12: g,
        tabSwitches,
        durationSec,
        honesty,
        attempt,
        displayValue: g !== null ? String(g) : '—',
      };
    }

    if (work.kind === 'game') {
      const players = livePlayersBySession[work.sessionId] || [];
      let pl = null;
      if (row.student) {
        pl = players.find((p) => p.student_id === row.student.id);
      }
      if (!pl && row.normName) {
        pl = players.find((p) => normalizePersonName(p.display_name) === row.normName);
      }
      if (!pl) return null;
      return {
        kind: 'game',
        correctCount: Number(pl.correct_count ?? 0),
        team: pl.team,
        player: pl,
        displayValue: String(Number(pl.correct_count ?? 0)),
      };
    }
    return null;
  }

  function getStudentAverage(row) {
    const grades = [];
    allWorks.forEach((w) => {
      if (w.type !== 'assessment' && w.type !== 'lesson') return;
      const cell = getCellData(row, w);
      const val = Number(cell?.grade12);
      if (cell && cell.grade12 !== null && cell.grade12 !== undefined && Number.isFinite(val) && val > 0) {
        grades.push(val);
      }
    });
    if (grades.length === 0) return null;
    return grades.reduce((a, b) => a + b, 0) / grades.length;
  }

  // 3 аналітичні метрики класу
  const analytics = useMemo(() => {
    const gradingWorks = allWorks.filter((w) => w.type === 'assessment' || w.type === 'lesson');
    const topicWorks = gradingWorks.filter((w) => w.kind === 'topic');
    const latestTopic =
      topicWorks.length > 0
        ? topicWorks.reduce((best, cur) => (cur.sortOrder > best.sortOrder ? cur : best), topicWorks[0])
        : gradingWorks[0] || null;

    let doneLatest = 0;
    const totalStudents = allRows.length;
    if (latestTopic && totalStudents > 0) {
      allRows.forEach((r) => {
        const cell = getCellData(r, latestTopic);
        if (cell && (cell.grade12 !== null || cell.prog || cell.status === 'submitted')) {
          doneLatest += 1;
        }
      });
    }

    const allGrades = [];
    const topicAvgs = [];
    gradingWorks.forEach((w) => {
      const wGrades = [];
      allRows.forEach((r) => {
        const cell = getCellData(r, w);
        const val = Number(cell?.grade12);
        if (cell && cell.grade12 !== null && cell.grade12 !== undefined && Number.isFinite(val) && val > 0) {
          allGrades.push(val);
          wGrades.push(val);
        }
      });
      if (wGrades.length > 0) {
        topicAvgs.push({
          title: w.title,
          avg: wGrades.reduce((a, b) => a + b, 0) / wGrades.length,
        });
      }
    });

    const classAvg =
      allGrades.length > 0
        ? (allGrades.reduce((a, b) => a + b, 0) / allGrades.length).toFixed(1)
        : null;

    const lowestTopic =
      topicAvgs.length > 0
        ? topicAvgs.reduce((min, cur) => (cur.avg < min.avg ? cur : min), topicAvgs[0])
        : null;

    return {
      latestTopicTitle: latestTopic?.title || '',
      doneLatest,
      totalStudents,
      classAvg,
      lowestTopic,
    };
  }, [allWorks, allRows, progressMap, questAttemptLookup, assessmentAttemptsMap]);

  function handleSelectGrade(g) {
    setSelectedGrade(g);
    saveSelectedGrade(g);
  }

  function handleExportCsv() {
    const header = [
      'Учень',
      'Клас',
      'PIN',
      'Середній бал (1-12)',
      ...visibleWorks.map((w) => `[${workTypeLabel(w.type)}] ${w.title}`),
    ];

    const lines = [header.map(csvEscape).join(';')];
    filteredRows.forEach((row) => {
      const avg = getStudentAverage(row);
      const pinLabel =
        row.source !== 'clio'
          ? 'Google/Email'
          : row.student?.pin_set
          ? 'Задано'
          : 'Очікує';
      const vals = [
        row.displayName,
        activeClassLabel || `${effectiveGrade} клас`,
        pinLabel,
        avg !== null ? avg.toFixed(1).replace('.', ',') : '',
        ...visibleWorks.map((w) => {
          const cell = getCellData(row, w);
          if (!cell) return '';
          if (cell.kind === 'game') return `${cell.correctCount} б.`;
          if (cell.grade12 !== null && cell.grade12 !== undefined) return String(cell.grade12);
          return '';
        }),
      ];
      lines.push(vals.map(csvEscape).join(';'));
    });

    const csv = '\uFEFF' + lines.join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `clio-journal-${effectiveGrade}-klas.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    flashNotice(`CSV для ${activeClassLabel || `${effectiveGrade} класу`} завантажено.`);
  }

  async function confirmResetPin() {
    if (!resetPinTarget) return;
    setResettingPin(true);
    setError('');
    const nextVersion = Number(resetPinTarget.session_version || 1) + 1;
    const { error: updErr } = await supabase
      .from('clio_students')
      .update({
        pin_hash: null,
        pin_set: false,
        pin_failed_attempts: 0,
        pin_locked_until: null,
        session_version: nextVersion,
      })
      .eq('id', resetPinTarget.id);

    setResettingPin(false);
    if (updErr) {
      setError(updErr.message);
      return;
    }

    setStudents((prev) =>
      prev.map((s) =>
        s.id === resetPinTarget.id
          ? { ...s, pin_set: false, pin_locked_until: null, session_version: nextVersion }
          : s
      )
    );
    flashNotice(`PIN для учня ${resetPinTarget.display_name} скинуто.`);
    setResetPinTarget(null);
  }

  async function confirmDeleteStudent() {
    if (!deleteStudentTarget) return;
    setDeletingStudent(true);
    setError('');
    const { error: delErr } = await supabase
      .from('clio_students')
      .delete()
      .eq('id', deleteStudentTarget.id);

    setDeletingStudent(false);
    if (delErr) {
      setError(delErr.message);
      return;
    }

    setStudents((prev) => prev.filter((s) => s.id !== deleteStudentTarget.id));
    flashNotice(`Учня ${deleteStudentTarget.display_name} видалено.`);
    setDeleteStudentTarget(null);
  }

  async function handleAddStudent(e) {
    e.preventDefault();
    const cleanName = newStudentName.trim();
    const targetClassId = newStudentClassId || activeClasses[0]?.id;
    if (!cleanName || !targetClassId) return;

    setAddingStudent(true);
    setError('');
    try {
      const { data, error: insErr } = await supabase
        .from('clio_students')
        .insert({
          class_id: targetClassId,
          display_name: cleanName,
          emoji_pin: '',
          pin_set: false,
          pin_failed_attempts: 0,
          pin_locked_until: null,
          session_version: 1,
        })
        .select('id, class_id, display_name, pin_set, pin_locked_until, session_version, elevation_m')
        .single();

      if (insErr) throw insErr;
      setStudents((prev) =>
        [...prev, data].sort((a, b) => a.display_name.localeCompare(b.display_name, 'uk-UA'))
      );
      setNewStudentName('');
      setAddStudentOpen(false);
      flashNotice(`Учня ${data.display_name} додано.`);
    } catch (err) {
      setError(err.message || 'Не вдалося додати учня.');
    } finally {
      setAddingStudent(false);
    }
  }

  function handleBulkImported({ addedStudents, targetGrade, targetClassId }) {
    const count = addedStudents.length;
    if (Number(targetGrade) === Number(effectiveGrade)) {
      if (activeClassId === targetClassId && count > 0) {
        setStudents((prev) =>
          [...prev, ...addedStudents].sort((a, b) =>
            a.display_name.localeCompare(b.display_name, 'uk-UA')
          )
        );
      } else if (count > 0) {
        setSelectedClassId(targetClassId);
      }
    } else {
      handleSelectGrade(targetGrade);
    }
    flashNotice(`Додано ${count} учнів у ${targetGrade} клас`);
  }

  async function sendTeacherBadge(badgeText) {
    if (!activeCell || activeCell.work.kind !== 'topic' || !activeCell.row.student) return;
    setSavingBadge(true);
    setError('');
    const { row, work, cell } = activeCell;
    const prog = cell?.prog || null;
    const payload = {
      class_id: work.classId || row.classId,
      student_id: row.student.id,
      topic_id: work.topicId,
      completed_stations: prog?.completed_stations || [],
      quiz_score: prog?.quiz_score ?? null,
      reflection: prog?.reflection ?? null,
      badge: prog?.badge ?? null,
      teacher_badge: badgeText,
    };

    const { data, error: err } = await supabase
      .from('clio_lesson_progress')
      .upsert(payload, { onConflict: 'student_id,topic_id' })
      .select('class_id, student_id, topic_id, completed_stations, quiz_score, reflection, badge, teacher_badge')
      .single();

    setSavingBadge(false);
    if (err) {
      setError(err.message);
      return;
    }

    const key = `${row.student.id}::${work.topicId}`;
    const mergedProg = { ...(prog || {}), ...data };
    setProgressMap((prev) => ({ ...prev, [key]: mergedProg }));
    const nextG12 = resolveGrade12(mergedProg);
    setActiveCell({
      ...activeCell,
      cell: {
        ...cell,
        kind: 'topic',
        prog: mergedProg,
        grade12: nextG12,
        pct:
          mergedProg.quiz_score !== null && mergedProg.quiz_score !== undefined
            ? Number(mergedProg.quiz_score)
            : null,
        tabSwitches: mergedProg.tab_switches ?? null,
        durationSec: mergedProg.duration_sec ?? null,
        honesty: getHonestyStatus(
          mergedProg.tab_switches ?? null,
          mergedProg.duration_sec ?? null,
          0,
          nextG12
        ),
      },
    });
    flashNotice(`Відгук надіслано учню ${row.displayName}.`);
  }

  const singleSelectedClass = activeClasses.length === 1 ? activeClasses[0] : null;

  if (monitorAssessment) {
    return (
      <AssessmentMonitorView
        assessment={monitorAssessment}
        activeClass={
          activeClasses.find((c) => c.id === monitorAssessment.class_id) || singleSelectedClass
        }
        onBack={() => {
          setMonitorAssessment(null);
          loadGradeData();
        }}
        onAssessmentUpdated={(updated) => {
          setClassAssessments((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
          setMonitorAssessment(updated);
        }}
      />
    );
  }

  return (
    <div className="space-y-4">
      {/* Повідомлення про помилку / успіх */}
      {error && (
        <div
          role="alert"
          className="p-3.5 rounded-2xl text-sm bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2"
        >
          <span className="inline-flex items-center gap-2">
            <AlertCircle size={16} strokeWidth={1.75} className="shrink-0" />
            <span>{error}</span>
          </span>
          <button
            type="button"
            aria-label="Закрити помилку"
            onClick={() => setError('')}
            className="p-1 rounded-lg hover:bg-rose-100 dark:hover:bg-rose-500/20"
          >
            <X size={15} strokeWidth={1.75} />
          </button>
        </div>
      )}

      {notice && (
        <div className="p-3.5 rounded-2xl text-sm bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-400 font-medium flex items-center gap-2">
          <CheckCircle2 size={16} strokeWidth={1.75} className="shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Компактна панель обраного класу (без дубльованого ряду з 7–13 кнопок) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {isGloballyControlled ? (
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-50 truncate">
              {formatGradeLabel(globalClass.grade) || globalClass.name}
              {globalClass.subject ? ` · ${globalClass.subject}` : ''}
            </h2>
          </div>
        ) : (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 max-w-full">
            {GRADES.map((g) => {
              const active = Number(selectedGrade) === g;
              const hasClass = Boolean(classesByGradeCount[g]);
              return (
                <button
                  key={g}
                  type="button"
                  onClick={() => handleSelectGrade(g)}
                  className={`relative px-3.5 py-2 rounded-xl text-sm font-semibold border transition shrink-0 ${
                    active
                      ? 'bg-emerald-600 dark:bg-emerald-500 border-emerald-600 dark:border-emerald-500 text-white shadow-sm'
                      : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  <span>{g}</span>
                  {hasClass && !active && (
                    <span
                      className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-emerald-500"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {singleSelectedClass && (
            <button
              type="button"
              onClick={() => setQrClass(singleSelectedClass)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 transition"
            >
              <QrCode size={15} strokeWidth={1.75} className="text-emerald-600 dark:text-emerald-400" />
              <span>Код: <span className="font-mono">{singleSelectedClass.join_code}</span></span>
            </button>
          )}
          <button
            type="button"
            onClick={loadGradeData}
            disabled={loadingData}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 transition disabled:opacity-50"
          >
            <RefreshCw size={14} strokeWidth={1.75} className={loadingData ? 'animate-spin' : ''} />
            <span>Оновити</span>
          </button>
        </div>
      </div>

      {/* Якщо у класу кілька предметів (тільки без глобального вибору класу) */}
      {!isGloballyControlled && gradeClasses.length > 1 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {gradeClasses.map((c) => {
            const active = activeClassId === c.id;
            const isLaw = c.subject === 'Правознавство';
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedClassId(c.id)}
                className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold border transition ${
                  active
                    ? isLaw
                      ? 'bg-indigo-600 dark:bg-indigo-500 text-white border-indigo-600 dark:border-indigo-500'
                      : 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100'
                    : isLaw
                    ? 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-200 dark:border-indigo-500/30 text-indigo-700 dark:text-indigo-300'
                    : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {isLaw && <Scale size={12} strokeWidth={1.75} />}
                <span>{shortSubjectTag(c.subject) || c.subject}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* 3 картки аналітики класу */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="clio-surface p-4 space-y-1">
          <div className="text-xs font-medium text-slate-600 dark:text-slate-300">Охоплення</div>
          <div className="text-2xl font-extrabold font-mono text-slate-900 dark:text-slate-50">
            {analytics.totalStudents > 0
              ? `${analytics.doneLatest} / ${analytics.totalStudents}`
              : '0 / 0'}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 truncate" title={analytics.latestTopicTitle}>
            {analytics.latestTopicTitle || 'Ще немає робіт'}
          </div>
        </div>

        <div className="clio-surface p-4 space-y-1">
          <div className="text-xs font-medium text-slate-600 dark:text-slate-300">Середній бал класу</div>
          <div className="text-2xl font-extrabold font-mono text-emerald-600 dark:text-emerald-400">
            {analytics.classAvg ? `${analytics.classAvg} / 12` : '— / 12'}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
            {activeClassLabel || `${effectiveGrade} клас`}
          </div>
        </div>

        <div className="clio-surface p-4 space-y-1">
          <div className="text-xs font-medium text-slate-600 dark:text-slate-300">Потребує уваги</div>
          <div
            className="text-base font-bold text-slate-900 dark:text-slate-50 truncate pt-1"
            title={analytics.lowestTopic?.title || ''}
          >
            {analytics.lowestTopic ? analytics.lowestTopic.title : '—'}
          </div>
          <div className="text-xs text-amber-600 dark:text-amber-400 font-medium">
            {analytics.lowestTopic ? `Сер. бал: ${analytics.lowestTopic.avg.toFixed(1)} / 12` : 'Немає оцінок'}
          </div>
        </div>
      </div>

      {/* Компактний згортаний блок Топ-3 прогалини класу */}
      {gaps.length > 0 && (
        <div className="clio-surface overflow-hidden">
          <button
            type="button"
            onClick={() => setGapsOpen((v) => !v)}
            className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-slate-50 dark:hover:bg-slate-700/40 transition"
          >
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-50">
              <Target size={16} strokeWidth={1.75} className="text-rose-600 dark:text-rose-400" />
              <span>Топ-3 прогалини класу ({gaps.length})</span>
            </span>
            {gapsOpen ? (
              <ChevronUp size={16} strokeWidth={1.75} className="text-slate-500 dark:text-slate-400" />
            ) : (
              <ChevronDown size={16} strokeWidth={1.75} className="text-slate-500 dark:text-slate-400" />
            )}
          </button>
          {gapsOpen && (
            <div className="px-4 pb-4 grid sm:grid-cols-3 gap-3 border-t border-slate-200 dark:border-slate-700 pt-3">
              {gaps.map((g, idx) => {
                const pct = Math.round((g.mistakes / Math.max(1, g.attempts)) * 100);
                return (
                  <div
                    key={g.id}
                    className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/25 space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-rose-700 dark:text-rose-400">
                        #{idx + 1} · {g.station || 'Станція'}
                      </span>
                      <span className="font-mono font-bold text-rose-700 dark:text-rose-300">
                        {pct}%
                      </span>
                    </div>
                    <p className="text-xs font-medium text-slate-800 dark:text-slate-100 line-clamp-3">
                      {g.question_text || g.question_id}
                    </p>
                    <div className="text-[11px] text-slate-600 dark:text-slate-400">
                      Помилок: {g.mistakes} із {g.attempts} спроб
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Панель фільтрів і дій */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 gap-1 overflow-x-auto whitespace-nowrap max-w-full">
            {WORK_FILTER_OPTIONS.map((opt) => {
              const active = workFilter === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setWorkFilter(opt.key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition shrink-0 whitespace-nowrap ${
                    active
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-50 shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-50'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setOnlyUnsynced((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition whitespace-nowrap shrink-0 ${
              onlyUnsynced
                ? 'bg-emerald-600 dark:bg-emerald-500 border-emerald-600 dark:border-emerald-500 text-white shadow-sm'
                : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-600'
            }`}
          >
            {onlyUnsynced ? (
              <CheckCheck size={14} strokeWidth={1.75} />
            ) : (
              <Filter size={14} strokeWidth={1.75} />
            )}
            <span>Лише не перенесені в Мрію</span>
            <span
              className={`px-1.5 py-0.5 rounded-full font-mono text-[10px] font-bold leading-none ${
                onlyUnsynced
                  ? 'bg-white/25 text-white'
                  : 'bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
              }`}
            >
              {unsyncedCount}
            </span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[180px] sm:flex-none">
            <Search
              size={15}
              strokeWidth={1.75}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Пошук учня…"
              className="w-full sm:w-52 pl-9 pr-3 py-2 text-xs rounded-xl bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 placeholder:text-slate-400 border border-slate-300 dark:border-slate-600 focus:outline-none focus:border-emerald-600 dark:focus:border-emerald-500 focus:ring-2 focus:ring-emerald-600/20"
            />
          </div>

          {activeClasses.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setNewStudentClassId(activeClasses[0].id);
                setNewStudentName('');
                setAddStudentOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 transition"
            >
              <UserPlus size={14} strokeWidth={1.75} />
              <span>Учень</span>
            </button>
          )}

          {classes.length > 0 && (
            <button
              type="button"
              onClick={() => setBulkImportOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 transition"
            >
              <Users size={14} strokeWidth={1.75} />
              <span>Додати списком</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredRows.length === 0 || (workFilter === 'warmup' && visibleWorks.length === 0)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white text-xs font-semibold transition disabled:opacity-40"
          >
            <Download size={14} strokeWidth={1.75} />
            <span>Експорт CSV</span>
          </button>
        </div>
      </div>

      {/* Стан завантаження або фільтр "Розминки" */}
      {loadingClasses || loadingData ? (
        <div className="clio-surface p-8 text-center text-sm text-slate-600 dark:text-slate-300">
          Завантажуємо журнал {activeClassLabel || `${effectiveGrade} класу`}…
        </div>
      ) : workFilter === 'warmup' && visibleWorks.length === 0 ? (
        <div className="clio-surface p-6 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-50">
            <Zap size={17} strokeWidth={1.75} className="text-amber-600 dark:text-amber-400" />
            <span>Розминки для {effectiveGrade} класу</span>
          </div>
          {gradeWarmups.length === 0 ? (
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Для {effectiveGrade} класу ще немає розминок або оцінок за розминки.
            </p>
          ) : (
            <div className="space-y-2">
              {gradeWarmups.map((w) => (
                <div
                  key={w.id}
                  className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/25 flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                      {w.title}
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-300">
                      {w.paragraph} · {w.duration}
                    </div>
                  </div>
                  <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-white dark:bg-slate-800 border border-amber-200 dark:border-amber-500/30 text-amber-700 dark:text-amber-400">
                    Формувальна активність (без оцінки)
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : filteredRows.length === 0 ? (
        searchQuery.trim() ? (
          <div className="clio-surface p-8 text-center space-y-2">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
              Учнів за цим запитом не знайдено.
            </p>
          </div>
        ) : activeClass ? (
          <div className="clio-surface p-8 text-center space-y-4">
            <div className="mx-auto w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-700/60 border border-slate-200 dark:border-slate-600 text-slate-500 dark:text-slate-300 flex items-center justify-center">
              <Users size={22} strokeWidth={1.75} />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-bold text-slate-900 dark:text-slate-50">
                У журналі «{activeClassLabel}» ще немає учнів
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Додайте учнів вручну або поділіться кодом класу
                {activeClass.join_code ? ` (${activeClass.join_code})` : ''}, щоб вони приєдналися.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setNewStudentClassId(activeClass.id);
                  setNewStudentName('');
                  setAddStudentOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white text-xs font-semibold transition"
              >
                <UserPlus size={14} strokeWidth={1.75} />
                <span>Додати учня</span>
              </button>
              <button
                type="button"
                onClick={() => setBulkImportOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 transition"
              >
                <Users size={14} strokeWidth={1.75} />
                <span>Додати списком</span>
              </button>
              {activeClass.join_code && (
                <button
                  type="button"
                  onClick={() => setQrClass(activeClass)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 transition"
                >
                  <QrCode size={14} strokeWidth={1.75} className="text-emerald-600 dark:text-emerald-400" />
                  <span>Код класу</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="clio-surface p-8 text-center space-y-2">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
              У {effectiveGrade} класі поки що немає учнів або збережених робіт.
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Створіть {effectiveGrade} клас у вкладці «Уроки та активності».
            </p>
          </div>
        )
      ) : onlyUnsynced && baseFilteredWorks.length > 0 && visibleWorks.length === 0 ? (
        <div className="clio-surface p-8 text-center space-y-3">
          <div className="mx-auto w-11 h-11 rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/35 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <CheckCheck size={22} strokeWidth={1.75} />
          </div>
          <p className="text-sm font-bold text-slate-900 dark:text-slate-50">
            Усі оцінки вже перенесено в Мрію
          </p>
          <button
            type="button"
            onClick={() => setOnlyUnsynced(false)}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 text-white text-xs font-semibold transition"
          >
            Показати всі колонки
          </button>
        </div>
      ) : (
        <>
          {/* Легенда типів робіт */}
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-300 px-1">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-indigo-600 dark:bg-indigo-400" />
              КР (1–12)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 dark:bg-emerald-400" />
              Урок (1–12)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-600 dark:bg-amber-400" />
              Розминка
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-violet-600 dark:bg-violet-400" />
              Гра (відповіді)
            </span>
          </div>

          {/* ДЕСКТОПНА МАТРИЦЯ (>= 768px) */}
          <div className="hidden md:block clio-surface overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse text-left">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                    <th className="py-2.5 px-3 sticky left-0 z-20 bg-slate-50 dark:bg-slate-900 border-r border-slate-200 dark:border-slate-700 w-[185px] min-w-[185px] max-w-[185px] font-semibold">
                      Учень ({filteredRows.length})
                    </th>
                    <th className="py-2.5 px-1.5 sticky left-[185px] z-20 bg-slate-50 dark:bg-slate-900 border-r border-slate-200 dark:border-slate-700 shadow-[4px_0_8px_-4px_rgba(15,23,42,0.16)] text-center font-semibold w-[72px] min-w-[72px] max-w-[72px]">
                      Середній
                    </th>
                    {visibleWorks.map((w) => {
                      const isAss = w.kind === 'assessment';
                      const syncable = isSyncableWork(w);
                      const isSynced = syncable && isWorkSynced(w);
                      const dotCls = isAss
                        ? 'bg-indigo-500'
                        : w.type === 'warmup'
                        ? 'bg-amber-500'
                        : w.type === 'game'
                        ? 'bg-violet-500'
                        : 'bg-emerald-500';
                      const textCls = isAss
                        ? 'text-indigo-700 dark:text-indigo-300'
                        : w.type === 'warmup'
                        ? 'text-amber-600 dark:text-amber-400'
                        : w.type === 'game'
                        ? 'text-violet-600 dark:text-violet-400'
                        : 'text-emerald-600 dark:text-emerald-400';
                      return (
                        <th
                          key={w.key}
                          className={`w-[98px] min-w-[98px] max-w-[108px] px-1.5 py-2 text-center align-top font-semibold transition-opacity ${
                            isAss ? 'bg-indigo-50/45 dark:bg-indigo-500/10' : ''
                          } ${isSynced ? 'opacity-55' : ''}`}
                          title={isAss ? 'Відкрити детальну аналітику КР' : w.title}
                        >
                          <div className="flex flex-col items-center gap-1.5">
                            {isAss ? (
                              <button
                                type="button"
                                onClick={() => setMonitorAssessment(w.assessment)}
                                title="Відкрити детальну аналітику КР"
                                className="group flex flex-col items-center gap-1 w-full rounded-lg p-0.5 hover:bg-indigo-100/70 dark:hover:bg-indigo-500/20 transition"
                              >
                                <span
                                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] leading-none font-bold border bg-indigo-50 dark:bg-indigo-500/20 border-indigo-200 dark:border-indigo-500/40 ${textCls}`}
                                >
                                  <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotCls}`} />
                                  <span>КР</span>
                                  <ExternalLink size={9} strokeWidth={2} className="shrink-0 opacity-75 group-hover:opacity-100" />
                                </span>
                                <span className="text-[11px] leading-tight line-clamp-2 whitespace-normal break-words text-slate-800 dark:text-slate-100 group-hover:text-indigo-700 dark:group-hover:text-indigo-300">
                                  {w.shortTitle}
                                </span>
                                {w.dateLabel && (
                                  <span className="text-[10px] font-mono font-normal text-slate-500 dark:text-slate-400">
                                    {w.dateLabel}
                                  </span>
                                )}
                              </button>
                            ) : (
                              <div className="flex flex-col items-center gap-1">
                                <span
                                  className={`inline-flex items-center gap-1 text-[10px] leading-none font-bold ${textCls}`}
                                >
                                  <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotCls}`} />
                                  <span>{workTypeLabel(w.type)}</span>
                                </span>
                                <span className="text-[11px] leading-tight line-clamp-2 whitespace-normal break-words text-slate-800 dark:text-slate-100">
                                  {w.shortTitle}
                                </span>
                              </div>
                            )}

                            {syncable && (
                              <button
                                type="button"
                                disabled={syncingKey === `${resolveSyncClassId(w)}::${w.key}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleWorkSynced(w);
                                }}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-semibold transition whitespace-nowrap disabled:opacity-50 ${
                                  isSynced
                                    ? 'bg-emerald-50 dark:bg-emerald-500/20 border-emerald-300 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                                    : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-600 text-slate-500 dark:text-slate-300 hover:border-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300'
                                }`}
                              >
                                {isSynced ? (
                                  <>
                                    <CheckCheck size={10} strokeWidth={2} />
                                    <span>В Мрії</span>
                                  </>
                                ) : (
                                  <>
                                    <Circle size={9} strokeWidth={2} />
                                    <span>В Мрію</span>
                                  </>
                                )}
                              </button>
                            )}
                          </div>
                        </th>
                      );
                    })}
                    <th aria-hidden="true" className="p-0" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                  {filteredRows.map((row) => {
                    const avg = getStudentAverage(row);
                    const st = row.student;
                    const isLocked =
                      st?.pin_locked_until &&
                      new Date(st.pin_locked_until).getTime() > Date.now();

                    return (
                      <tr
                        key={row.rowKey}
                        className="group hover:bg-emerald-50/50 dark:hover:bg-slate-800/60 transition"
                      >
                        <td className="py-2 px-3 sticky left-0 z-10 bg-white dark:bg-slate-900 group-hover:bg-emerald-50 dark:group-hover:bg-slate-800 border-r border-slate-200 dark:border-slate-700 w-[185px] min-w-[185px] max-w-[185px] transition">
                          <div className="flex items-center justify-between gap-1.5">
                            <div className="min-w-0">
                              <div className="text-[13px] font-semibold text-slate-900 dark:text-slate-50 truncate">
                                {row.displayName}
                              </div>
                              <div className="flex items-center gap-1 mt-0.5">
                                {row.source === 'clio' ? (
                                  isLocked ? (
                                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-rose-600 dark:text-rose-400">
                                      <Lock size={10} strokeWidth={1.75} />
                                      Блок PIN
                                    </span>
                                  ) : st.pin_set ? (
                                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                                      <ShieldCheck size={10} strokeWidth={1.75} />
                                      PIN
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                                      <Clock size={10} strokeWidth={1.75} />
                                      Очікує
                                    </span>
                                  )
                                ) : (
                                  <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                                    Акаунт
                                  </span>
                                )}
                              </div>
                            </div>

                            {row.source === 'clio' && st && (
                              <div className="flex items-center gap-0.5 shrink-0">
                                <button
                                  type="button"
                                  title="Скинути PIN"
                                  aria-label={`Скинути PIN для ${row.displayName}`}
                                  onClick={() => setResetPinTarget(st)}
                                  className="p-1 rounded-lg bg-slate-100 dark:bg-slate-700 hover:bg-amber-100 dark:hover:bg-amber-500/20 text-slate-600 dark:text-slate-300 hover:text-amber-700 dark:hover:text-amber-400 transition"
                                >
                                  <KeyRound size={12} strokeWidth={1.75} />
                                </button>
                                <button
                                  type="button"
                                  title="Видалити учня"
                                  aria-label={`Видалити ${row.displayName}`}
                                  onClick={() => setDeleteStudentTarget(st)}
                                  className="p-1 rounded-lg bg-slate-100 dark:bg-slate-700 hover:bg-rose-100 dark:hover:bg-rose-500/20 text-slate-500 dark:text-slate-400 hover:text-rose-700 dark:hover:text-rose-400 transition"
                                >
                                  <Trash2 size={12} strokeWidth={1.75} />
                                </button>
                              </div>
                            )}
                          </div>
                        </td>

                        <td className="py-1.5 px-1.5 sticky left-[185px] z-10 bg-white dark:bg-slate-900 group-hover:bg-emerald-50 dark:group-hover:bg-slate-800 border-r border-slate-200 dark:border-slate-700 shadow-[4px_0_8px_-4px_rgba(15,23,42,0.16)] text-center w-[72px] min-w-[72px] max-w-[72px] transition">
                          {avg !== null ? (
                            <span
                              className={`w-12 h-8 mx-auto flex items-center justify-center rounded-lg border font-mono text-sm font-semibold ${
                                getGradeTone(Math.round(avg)).badgeCls
                              }`}
                            >
                              {avg.toFixed(1)}
                            </span>
                          ) : (
                            <span className="text-slate-400 dark:text-slate-500 font-mono text-sm">—</span>
                          )}
                        </td>

                        {visibleWorks.map((w) => {
                          const cell = getCellData(row, w);
                          const isSynced = isSyncableWork(w) && isWorkSynced(w);
                          const isAss = w.kind === 'assessment';
                          if (!cell) {
                            return (
                              <td
                                key={w.key}
                                className={`w-[98px] min-w-[98px] max-w-[108px] px-1.5 py-1.5 text-center transition-opacity ${
                                  isAss ? 'bg-indigo-50/25 dark:bg-indigo-500/5' : ''
                                } ${isSynced ? 'opacity-55' : ''}`}
                              >
                                {w.kind === 'topic' && row.student ? (
                                  <button
                                    type="button"
                                    onClick={() => setActiveCell({ row, work: w, cell: null })}
                                    className="w-12 h-8 mx-auto flex items-center justify-center rounded-lg border border-transparent hover:border-slate-200 dark:hover:border-slate-600 text-slate-400 dark:text-slate-500 text-sm transition"
                                    title="Немає результату"
                                  >
                                    —
                                  </button>
                                ) : (
                                  <span className="w-12 h-8 mx-auto flex items-center justify-center text-slate-300 dark:text-slate-600 text-sm">
                                    —
                                  </span>
                                )}
                              </td>
                            );
                          }

                          const needsHelp = cell.prog?.reflection === 'help';
                          const hasBadge = Boolean(cell.prog?.teacher_badge);
                          const honesty = cell.honesty;
                          const honestyTooltip = honesty ? ` · ${honesty.label}` : '';

                          return (
                            <td
                              key={w.key}
                              className={`w-[98px] min-w-[98px] max-w-[108px] px-1.5 py-1.5 text-center transition-opacity ${
                                isAss ? 'bg-indigo-50/25 dark:bg-indigo-500/5' : ''
                              } ${isSynced ? 'opacity-55' : ''}`}
                            >
                              <button
                                type="button"
                                title={`${w.title}: ${cell.displayValue}${honestyTooltip}`}
                                onClick={() => setActiveCell({ row, work: w, cell })}
                                className={`relative w-12 h-8 mx-auto flex items-center justify-center gap-0.5 rounded-lg border font-mono text-sm font-semibold transition hover:opacity-90 ${
                                  cell.kind === 'game'
                                    ? 'bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-400 border-violet-200 dark:border-violet-500/30'
                                    : gradeCellClass(cell.grade12)
                                }`}
                              >
                                <span>{cell.displayValue}</span>
                                {cell.kind === 'assessment' && cell.isRisk && (
                                  <ShieldAlert
                                    size={11}
                                    strokeWidth={2}
                                    aria-label="Ризик списування"
                                    className="absolute -top-1 -right-1 text-rose-600 dark:text-rose-400 bg-white dark:bg-slate-900 rounded-full"
                                  />
                                )}
                                {cell.kind === 'assessment' && cell.isWarning && (
                                  <AlertTriangle
                                    size={11}
                                    strokeWidth={2}
                                    aria-label="Увага: перемикання вкладки"
                                    className="absolute -top-1 -right-1 text-amber-600 dark:text-amber-400 bg-white dark:bg-slate-900 rounded-full"
                                  />
                                )}
                                {honesty?.status === 'flagged' && (
                                  <span
                                    className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0"
                                    aria-label={honesty.label}
                                  />
                                )}
                                {honesty?.status === 'warning' && (
                                  <span
                                    className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0"
                                    aria-label={honesty.label}
                                  />
                                )}
                                {honesty?.status === 'clean' && (
                                  <span
                                    className="w-1 h-1 rounded-full bg-emerald-500 shrink-0"
                                    aria-label={honesty.label}
                                  />
                                )}
                                {needsHelp && (
                                  <span
                                    className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-rose-500 ring-1 ring-white dark:ring-slate-800"
                                    title="Потрібна підказка"
                                  />
                                )}
                                {hasBadge && (
                                  <Award
                                    size={10}
                                    strokeWidth={2}
                                    className="absolute -bottom-0.5 -right-0.5 text-amber-500 bg-white dark:bg-slate-800 rounded-full"
                                  />
                                )}
                              </button>
                            </td>
                          );
                        })}
                        <td aria-hidden="true" className="p-0" />
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* МОБІЛЬНІ РОЗГОРТАНІ КАРТКИ (< 768px) */}
          <div className="md:hidden space-y-2.5">
            {filteredRows.map((row) => {
              const avg = getStudentAverage(row);
              const isOpen = expandedStudentId === row.rowKey;
              const st = row.student;
              const isLocked =
                st?.pin_locked_until &&
                new Date(st.pin_locked_until).getTime() > Date.now();

              return (
                <div key={row.rowKey} className="clio-surface overflow-hidden">
                  <div className="p-3.5 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setExpandedStudentId(isOpen ? null : row.rowKey)}
                      className="flex-1 min-w-0 text-left flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-slate-900 dark:text-slate-50 truncate">
                          {row.displayName}
                        </div>
                        <div className="flex items-center gap-2 mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {row.source === 'clio' ? (
                            isLocked ? (
                              <span className="text-rose-600 dark:text-rose-400 font-semibold">
                                Блок PIN
                              </span>
                            ) : st.pin_set ? (
                              <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                                PIN задано
                              </span>
                            ) : (
                              <span className="text-amber-600 dark:text-amber-400 font-semibold">
                                Очікує PIN
                              </span>
                            )
                          ) : (
                            <span>Акаунт</span>
                          )}
                          <span>·</span>
                          <span
                            className={`font-mono font-bold ${
                              avg !== null
                                ? getGradeTone(Math.round(avg)).textCls
                                : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            Середній: {avg !== null ? `${avg.toFixed(1)} / 12` : '—'}
                          </span>
                        </div>
                      </div>
                      {isOpen ? (
                        <ChevronUp size={17} strokeWidth={1.75} className="text-slate-400 shrink-0" />
                      ) : (
                        <ChevronDown size={17} strokeWidth={1.75} className="text-slate-400 shrink-0" />
                      )}
                    </button>

                    {row.source === 'clio' && st && (
                      <button
                        type="button"
                        aria-label={`Скинути PIN для ${row.displayName}`}
                        onClick={() => setResetPinTarget(st)}
                        className="p-2 rounded-xl bg-slate-100 dark:bg-slate-700 text-amber-600 dark:text-amber-400 shrink-0"
                      >
                        <KeyRound size={15} strokeWidth={1.75} />
                      </button>
                    )}
                  </div>

                  {isOpen && (
                    <div className="px-3.5 pb-3.5 pt-2 border-t border-slate-200 dark:border-slate-700 space-y-2">
                      {visibleWorks.length === 0 ? (
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Немає робіт для обраного фільтра.
                        </p>
                      ) : (
                        visibleWorks.map((w) => {
                          const cell = getCellData(row, w);
                          const isSynced = isSyncableWork(w) && isWorkSynced(w);
                          return (
                            <button
                              key={w.key}
                              type="button"
                              onClick={() => {
                                if (cell || (w.kind === 'topic' && row.student)) {
                                  setActiveCell({ row, work: w, cell });
                                } else if (w.kind === 'assessment') {
                                  setMonitorAssessment(w.assessment);
                                }
                              }}
                              className={`w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 text-left ${
                                isSynced ? 'opacity-60' : ''
                              }`}
                            >
                              <div className="min-w-0 flex items-center gap-2">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${workTypeBadgeClass(
                                    w.type
                                  )}`}
                                >
                                  {workTypeLabel(w.type)}
                                </span>
                                <span className="text-xs font-medium text-slate-800 dark:text-slate-100 truncate">
                                  {w.title}
                                </span>
                                {isSynced && (
                                  <CheckCheck size={12} strokeWidth={2} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                                )}
                              </div>
                              <span
                                className={`relative px-2 py-0.5 rounded-lg border font-mono text-xs font-bold shrink-0 ${
                                  cell?.kind === 'game'
                                    ? 'bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-400 border-violet-200 dark:border-violet-500/30'
                                    : gradeCellClass(cell?.grade12)
                                }`}
                              >
                                {cell ? cell.displayValue : '—'}
                              </span>
                            </button>
                          );
                        })
                      )}

                      {row.source === 'clio' && st && (
                        <div className="flex items-center justify-end gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => setResetPinTarget(st)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
                          >
                            <KeyRound size={13} strokeWidth={1.75} />
                            <span>Скинути PIN</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteStudentTarget(st)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-xs font-semibold text-rose-700 dark:text-rose-400"
                          >
                            <Trash2 size={13} strokeWidth={1.75} />
                            <span>Видалити</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Останні живі ігри (збережена історія з індивідуальними результатами усіх учасників) */}
      {liveSessions.length > 0 && (
        <div className="clio-surface p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-50">
              <Gamepad2 size={17} strokeWidth={1.75} className="text-emerald-600 dark:text-emerald-400" />
              <span>Останні живі ігри</span>
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Сесій: {liveSessions.length}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {liveSessions.slice(0, 6).map((s) => {
              const sPlayers = livePlayersBySession[s.id] || [];
              const qCount = packQuestionCountByTopic[s.topic_id] || 0;
              const activePlayers = sPlayers.filter((p) => {
                const m = computeLivePlayerMetrics(p, { totalQuestions: qCount });
                return m.answered > 0;
              }).length;
              const title = packTitleByTopic[s.topic_id] || s.topic_id || 'Жива гра';
              const dateStr = s.created_at ? new Date(s.created_at).toLocaleDateString('uk-UA') : '';

              return (
                <div
                  key={s.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 p-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-sm font-bold text-slate-900 dark:text-slate-50 truncate">
                      {title}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {s.mode === 'boss' ? 'Бос теми' : 'Командна вежа'}
                      {dateStr ? ` · ${dateStr}` : ''}
                      {` · Активні: ${activePlayers}/${sPlayers.length}`}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveLiveModalSession(s)}
                    className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition"
                  >
                    <Table2 size={14} strokeWidth={1.75} />
                    <span>Результати</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Модалка повної таблиці результатів обраної живої гри */}
      <LiveResultsModal
        open={Boolean(activeLiveModalSession)}
        onClose={() => setActiveLiveModalSession(null)}
        title={
          activeLiveModalSession
            ? packTitleByTopic[activeLiveModalSession.topic_id] ||
              activeLiveModalSession.topic_id ||
              'Жива гра'
            : 'Жива гра'
        }
        mode={activeLiveModalSession?.mode || 'boss'}
        createdAt={activeLiveModalSession?.created_at || null}
        players={activeLiveModalSession ? livePlayersBySession[activeLiveModalSession.id] || [] : []}
        totalQuestions={
          activeLiveModalSession ? packQuestionCountByTopic[activeLiveModalSession.topic_id] || 0 : 0
        }
        theme="light"
      />

      {/* Модалка деталей оцінки + бейдж підтримки */}
      {activeCell && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setActiveCell(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="clio-surface shadow-xl max-w-sm w-full p-5 space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <span
                  className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border mb-1 ${workTypeBadgeClass(
                    activeCell.work.type
                  )}`}
                >
                  {workTypeLabel(activeCell.work.type)}
                </span>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">
                  {activeCell.row.displayName}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                  {activeCell.work.title}
                </p>
              </div>
              <button
                type="button"
                aria-label="Закрити"
                onClick={() => setActiveCell(null)}
                className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
              >
                <X size={16} strokeWidth={1.75} />
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 text-xs space-y-1.5 text-slate-700 dark:text-slate-200">
              {activeCell.work.kind === 'assessment' && activeCell.cell && (
                <>
                  <div>
                    <strong className="text-slate-500 dark:text-slate-400">Оцінка (1–12):</strong>{' '}
                    <span className="font-mono font-bold">
                      {activeCell.cell.grade12 !== null ? `${activeCell.cell.grade12} / 12` : 'у процесі'}
                    </span>
                  </div>
                  {activeCell.cell.scoreMax > 0 && (
                    <div>
                      <strong className="text-slate-500 dark:text-slate-400">Бали:</strong>{' '}
                      <span className="font-mono font-bold">
                        {activeCell.cell.scoreRaw ?? 0} / {activeCell.cell.scoreMax}
                      </span>
                    </div>
                  )}
                  {activeCell.cell.status === 'submitted' && (
                    <div>
                      <strong className="text-slate-500 dark:text-slate-400">ГР1 / ГР2 / ГР3:</strong>{' '}
                      <span className="font-mono font-semibold">
                        {activeCell.cell.gr1Pct !== null && activeCell.cell.gr1Pct !== undefined ? `${activeCell.cell.gr1Pct}%` : '—'} /{' '}
                        {activeCell.cell.gr2Pct !== null && activeCell.cell.gr2Pct !== undefined ? `${activeCell.cell.gr2Pct}%` : '—'} /{' '}
                        {activeCell.cell.gr3Pct !== null && activeCell.cell.gr3Pct !== undefined ? `${activeCell.cell.gr3Pct}%` : '—'}
                      </span>
                    </div>
                  )}
                  <div>
                    <strong className="text-slate-500 dark:text-slate-400">Чесність:</strong>{' '}
                    <span className={activeCell.cell.isRisk ? 'text-rose-600 dark:text-rose-400 font-semibold' : activeCell.cell.isWarning ? 'text-amber-600 dark:text-amber-400 font-semibold' : 'text-emerald-600 dark:text-emerald-400 font-semibold'}>
                      {activeCell.cell.isRisk
                        ? `Ризик (${activeCell.cell.tabSwitches} вих. · ${activeCell.cell.awaySeconds}с${activeCell.cell.splitScreen ? ' · split-screen' : ''})`
                        : activeCell.cell.isWarning
                        ? `Увага (${activeCell.cell.tabSwitches} вих. · ${activeCell.cell.awaySeconds}с)`
                        : 'Чисто'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const ass = activeCell.work.assessment;
                      setActiveCell(null);
                      setMonitorAssessment(ass);
                    }}
                    className="mt-2 w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition"
                  >
                    <BarChart3 size={14} strokeWidth={1.75} />
                    <span>Відкрити моніторинг КР</span>
                  </button>
                </>
              )}

              {activeCell.work.kind === 'topic' && (
                <>
                  <div>
                    <strong className="text-slate-500 dark:text-slate-400">Оцінка (1–12):</strong>{' '}
                    <span className="font-mono font-bold">
                      {activeCell.cell?.grade12 !== null && activeCell.cell?.grade12 !== undefined
                        ? `${activeCell.cell.grade12} / 12`
                        : 'ще не завершено'}
                    </span>
                  </div>
                  {activeCell.cell?.pct !== null && activeCell.cell?.pct !== undefined && (
                    <div>
                      <strong className="text-slate-500 dark:text-slate-400">Точність:</strong>{' '}
                      <span className="font-mono font-bold">{activeCell.cell.pct}%</span>
                    </div>
                  )}
                  <div>
                    <strong className="text-slate-500 dark:text-slate-400">Пройдено станцій:</strong>{' '}
                    {Array.isArray(activeCell.cell?.prog?.completed_stations)
                      ? `${activeCell.cell.prog.completed_stations.length} / 4`
                      : '0 / 4'}
                  </div>
                  {activeCell.cell?.prog?.reflection &&
                    REFLECTION_META[activeCell.cell.prog.reflection] && (
                      <div className="flex items-center gap-1.5">
                        <strong className="text-slate-500 dark:text-slate-400">Рефлексія:</strong>
                        <span
                          className={`w-2 h-2 rounded-full ${
                            REFLECTION_META[activeCell.cell.prog.reflection].dotCls
                          }`}
                        />
                        <span>{REFLECTION_META[activeCell.cell.prog.reflection].label}</span>
                      </div>
                    )}
                  {activeCell.cell?.prog?.teacher_badge && (
                    <div className="inline-flex items-center gap-1.5 text-amber-600 dark:text-amber-400 font-semibold pt-1">
                      <Award size={13} strokeWidth={1.75} />
                      <span>Надіслано: {activeCell.cell.prog.teacher_badge}</span>
                    </div>
                  )}
                </>
              )}

              {activeCell.work.kind === 'quest' && activeCell.cell?.attempt && (
                <>
                  <div>
                    <strong className="text-slate-500 dark:text-slate-400">Оцінка:</strong>{' '}
                    <span className="font-mono font-bold">{activeCell.cell.grade12 ?? activeCell.cell.attempt.grade12} / 12</span>
                  </div>
                  <div>
                    <strong className="text-slate-500 dark:text-slate-400">ГР1 / ГР2 / ГР3:</strong>{' '}
                    <span className="font-mono">
                      {activeCell.cell.attempt.score_gr1 ?? '—'} /{' '}
                      {activeCell.cell.attempt.score_gr2 ?? '—'} /{' '}
                      {activeCell.cell.attempt.score_gr3 ?? '—'}
                    </span>
                  </div>
                  <div>
                    <strong className="text-slate-500 dark:text-slate-400">Дата:</strong>{' '}
                    {new Date(activeCell.cell.attempt.created_at).toLocaleString('uk-UA')}
                  </div>
                </>
              )}

              {activeCell.work.kind === 'game' && activeCell.cell && (() => {
                const gm = computeLivePlayerMetrics(activeCell.cell.player, {
                  totalQuestions:
                    packQuestionCountByTopic[
                      liveSessions.find((x) => x.id === activeCell.work.sessionId)?.topic_id
                    ] || 0,
                });
                const liveSessionObj = liveSessions.find((x) => x.id === activeCell.work.sessionId);
                return (
                  <>
                    <div className="inline-flex items-center gap-1.5">
                      <Gamepad2 size={14} strokeWidth={1.75} className="text-violet-600 dark:text-violet-400" />
                      <span>
                        Режим: {activeCell.work.mode === 'boss' ? 'Спільний Бос теми' : 'Командна вежа'}
                      </span>
                    </div>
                    <div>
                      <strong className="text-slate-500 dark:text-slate-400">Відповідей:</strong>{' '}
                      <span className="font-mono font-bold">
                        {gm.totalQuestions > 0 ? `${gm.answered} / ${gm.totalQuestions}` : gm.answered}
                      </span>
                    </div>
                    <div>
                      <strong className="text-slate-500 dark:text-slate-400">Правильних / Точність:</strong>{' '}
                      <span className="font-mono font-bold">
                        {gm.correct} ({gm.accuracy}%)
                      </span>
                    </div>
                    <div>
                      <strong className="text-slate-500 dark:text-slate-400">Бали:</strong>{' '}
                      <span className="font-mono font-bold">{gm.score}</span>
                      {gm.grade12 !== null && (
                        <span className="ml-1.5 text-slate-500 dark:text-slate-400">
                          (орієнтовно {gm.grade12}/12)
                        </span>
                      )}
                    </div>
                    <div>
                      <strong className="text-slate-500 dark:text-slate-400">Статус:</strong>{' '}
                      <span className="font-semibold">{gm.finalStatus.label}</span>
                    </div>
                    <div>
                      <strong className="text-slate-500 dark:text-slate-400">Команда:</strong>{' '}
                      {TEAM_META[activeCell.cell.team]?.label || 'Спільна команда'}
                    </div>
                    {activeCell.work.createdAt && (
                      <div>
                        <strong className="text-slate-500 dark:text-slate-400">Дата:</strong>{' '}
                        {new Date(activeCell.work.createdAt).toLocaleString('uk-UA')}
                      </div>
                    )}
                    {liveSessionObj && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveCell(null);
                          setActiveLiveModalSession(liveSessionObj);
                        }}
                        className="mt-2 w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition"
                      >
                        <Table2 size={14} strokeWidth={1.75} />
                        <span>Вся таблиця гри</span>
                      </button>
                    )}
                  </>
                );
              })()}
            </div>

            {/* Блок «Чесність проходження» (Антисписування 2.1) */}
            {(activeCell.work.kind === 'topic' || activeCell.work.kind === 'quest') &&
              activeCell.cell?.honesty && (
                <div
                  className={`p-3.5 rounded-xl border text-xs space-y-1.5 ${activeCell.cell.honesty.badgeCls}`}
                >
                  <div className="flex items-center justify-between gap-2 font-bold">
                    <span className="inline-flex items-center gap-1.5">
                      {activeCell.cell.honesty.status === 'flagged' ? (
                        <ShieldAlert size={15} strokeWidth={1.75} />
                      ) : activeCell.cell.honesty.status === 'warning' ? (
                        <AlertTriangle size={15} strokeWidth={1.75} />
                      ) : (
                        <ShieldCheck size={15} strokeWidth={1.75} />
                      )}
                      <span>Чесність проходження</span>
                    </span>
                    <span>{activeCell.cell.honesty.label}</span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 font-medium opacity-90">
                    <span>
                      Виходів із вкладки:{' '}
                      <strong className="font-mono">
                        {activeCell.cell.tabSwitches ?? 0}
                      </strong>
                    </span>
                    <span>
                      Час проходження:{' '}
                      <strong className="font-mono">
                        {formatDurationUk(activeCell.cell.durationSec)}
                      </strong>
                    </span>
                  </div>
                </div>
              )}

            {activeCell.work.kind === 'topic' && activeCell.row.student && (
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Бейдж підтримки (1 клік):
                </div>
                {TEACHER_BADGES.map((b) => {
                  const selected = activeCell.cell?.prog?.teacher_badge === b;
                  return (
                    <button
                      key={b}
                      type="button"
                      disabled={savingBadge}
                      onClick={() => sendTeacherBadge(b)}
                      className={`w-full px-3.5 py-2.5 rounded-xl border text-left text-xs font-semibold inline-flex items-center gap-2 transition ${
                        selected
                          ? 'bg-emerald-600 dark:bg-emerald-500 text-white border-emerald-600 dark:border-emerald-500'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:border-emerald-400'
                      }`}
                    >
                      <Award size={14} strokeWidth={1.75} />
                      <span>{b}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Модалка підтвердження скидання PIN */}
      {resetPinTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => !resettingPin && setResetPinTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="clio-surface shadow-xl max-w-sm w-full p-5 space-y-4"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 flex items-center justify-center shrink-0">
                <KeyRound size={18} strokeWidth={1.75} className="text-amber-600 dark:text-amber-400" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">
                  Скинути PIN?
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                  Учень <strong>{resetPinTarget.display_name}</strong> вийде зі старих сесій і задасть нові 4 цифри під час наступного входу.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={resettingPin}
                onClick={() => setResetPinTarget(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Скасувати
              </button>
              <button
                type="button"
                disabled={resettingPin}
                onClick={confirmResetPin}
                className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold disabled:opacity-50"
              >
                {resettingPin ? 'Скидаємо…' : 'Скинути PIN'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Модалка підтвердження видалення учня */}
      {deleteStudentTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => !deletingStudent && setDeleteStudentTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="clio-surface shadow-xl max-w-sm w-full p-5 space-y-4"
          >
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">
                Видалити учня?
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                Ви дійсно хочете видалити <strong>{deleteStudentTarget.display_name}</strong> зі списку класу?
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={deletingStudent}
                onClick={() => setDeleteStudentTarget(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Скасувати
              </button>
              <button
                type="button"
                disabled={deletingStudent}
                onClick={confirmDeleteStudent}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold disabled:opacity-50"
              >
                {deletingStudent ? 'Видаляємо…' : 'Видалити'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Модалка додавання учня */}
      {addStudentOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => !addingStudent && setAddStudentOpen(false)}
        >
          <form
            onSubmit={handleAddStudent}
            onClick={(e) => e.stopPropagation()}
            className="clio-surface shadow-xl max-w-sm w-full p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">
                Додати учня
              </h3>
              <button
                type="button"
                aria-label="Закрити"
                disabled={addingStudent}
                onClick={() => setAddStudentOpen(false)}
                className="p-1 rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
              >
                <X size={16} strokeWidth={1.75} />
              </button>
            </div>

            {activeClasses.length > 1 && (
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Клас / предмет
                </label>
                <select
                  value={newStudentClassId}
                  onChange={(e) => setNewStudentClassId(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 border border-slate-300 dark:border-slate-600"
                >
                  {activeClasses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {formatGradeLabel(c.grade) || c.name} · {c.subject}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Ім’я та прізвище учня
              </label>
              <input
                type="text"
                required
                autoFocus
                value={newStudentName}
                onChange={(e) => setNewStudentName(e.target.value)}
                placeholder="Напр. Олена Коваленко"
                className="w-full px-3 py-2 text-sm rounded-xl bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 placeholder:text-slate-400 border border-slate-300 dark:border-slate-600 focus:outline-none focus:border-emerald-600 dark:focus:border-emerald-500 focus:ring-2 focus:ring-emerald-600/20"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={addingStudent}
                onClick={() => setAddStudentOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Скасувати
              </button>
              <button
                type="submit"
                disabled={addingStudent}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 text-white text-xs font-semibold disabled:opacity-50"
              >
                {addingStudent ? 'Додаємо…' : 'Додати'}
              </button>
            </div>
          </form>
        </div>
      )}

      <BulkImportStudentsModal
        open={bulkImportOpen}
        onClose={() => setBulkImportOpen(false)}
        initialGrade={effectiveGrade}
        initialClassId={activeClasses[0]?.id || ''}
        classes={classes}
        currentStudents={students}
        onImported={handleBulkImported}
      />

      {qrClass && <ProjectorQrModal cls={qrClass} onClose={() => setQrClass(null)} />}
    </div>
  );
}
