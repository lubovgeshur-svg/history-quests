import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Castle,
  Check,
  CheckCircle2,
  ChevronDown,
  CircleDot,
  Compass,
  Dices,
  ExternalLink,
  Eye,
  FileCheck2,
  Gamepad2,
  ImagePlus,
  Layers,
  Lock,
  Monitor,
  MoreHorizontal,
  Mountain,
  Pencil,
  Plane,
  Plus,
  QrCode,
  Scale,
  SlidersHorizontal,
  Swords,
  Target,
  Trash2,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { CLIO_SUBJECTS, formatGradeLabel, generateJoinCode, matchesGrade, shortSubjectTag } from '../lib/clioSession';
import { parseAndValidateLessonPack } from '../lib/lessonPack';
import { extractLiveQuestions, generateLivePin } from '../lib/liveGame';
import { BUILTIN_LESSON_BY_ID, BUILTIN_LESSON_PACKS } from '../data/builtinLessons';
import ProjectorQrModal from './ProjectorQrModal';
import TopicAccessModal from './TopicAccessModal';
import LessonMediaModal from './LessonMediaModal';
import LessonCoverBanner from './LessonCoverBanner';
import WarmupsSection from './WarmupsSection';
import AssessmentsTab from './teacher/AssessmentsTab';

const TRACK_LABELS = { basic: 'Базовий', standard: 'Стандарт', pro: 'Профі' };

const SUB_TABS = [
  { key: 'topics', label: 'Уроки', Icon: BookOpen },
  { key: 'assessments', label: 'Контрольні', Icon: FileCheck2 },
  { key: 'quests', label: 'Квести', Icon: Compass },
  { key: 'warmups', label: 'Розминки', Icon: Zap },
  { key: 'games', label: 'Живі ігри', Icon: Gamepad2 },
];

const ARCADE_GAMES = [
  {
    key: 'flight',
    title: 'Хроно-Політ',
    desc: 'Швидка реакція на дати та факти у польоті.',
    Icon: Plane,
  },
  {
    key: 'duel',
    title: 'Дуель Бастіонів',
    desc: 'Командний поєдинок 2 сторін на дошці.',
    Icon: Swords,
  },
  {
    key: 'storm',
    title: 'Хроно-Шторм',
    desc: 'Спільна оборона та фінальна хвиля боса.',
    Icon: Zap,
  },
  {
    key: 'expedition',
    title: 'Хроно-Експедиція',
    desc: 'Штурм вершини з трьома маршрутами.',
    Icon: Mountain,
  },
];

function extractPackCover(pack, fallbackPack = null) {
  const candidates = [
    pack?.meta?.cover,
    pack?.meta?.coverImage,
    pack?.meta?.cover_url,
    pack?.meta?.image,
    pack?.cover,
    pack?.coverImage,
    pack?.cover_url,
    pack?.image,
    fallbackPack?.meta?.cover,
    fallbackPack?.meta?.coverImage,
    fallbackPack?.meta?.cover_url,
    fallbackPack?.meta?.image,
    fallbackPack?.cover,
    fallbackPack?.coverImage,
    fallbackPack?.cover_url,
    fallbackPack?.image,
  ];
  for (const val of candidates) {
    if (typeof val === 'string' && val.trim()) return val.trim();
  }
  return null;
}

function TopicCoverThumb({ src, title, sortOrder }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={title || 'Обкладинка уроку'}
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
        draggable={false}
        className="w-24 h-14 sm:w-28 sm:h-16 rounded-lg object-cover object-[50%_20%] shrink-0 border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 block"
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className="w-24 h-14 sm:w-28 sm:h-16 rounded-lg shrink-0 border border-emerald-200/70 dark:border-slate-700 bg-gradient-to-br from-emerald-50 to-slate-100 dark:from-slate-800 dark:to-slate-900 flex flex-col items-center justify-center gap-0.5 text-emerald-700 dark:text-emerald-400"
    >
      <BookOpen size={16} strokeWidth={1.75} />
      <span className="text-[11px] font-bold font-mono text-slate-600 dark:text-slate-300 leading-none">
        {sortOrder ? `#${sortOrder}` : 'Урок'}
      </span>
    </div>
  );
}

export default function TeacherActivitiesTab({
  teacherId,
  quests = [],
  subTab: controlledSubTab,
  onChangeSubTab,
  externalClasses = null,
  selectedClassId: controlledClassId,
  onSelectClassId,
  onClassesUpdated,
  openNewAssessmentNonce = 0,
  onRequestCreateClass,
  onLaunchArcade,
  onToggleQuest,
  onOpenQuest,
  onEditQuest,
  onCreateQuest,
  onOpenProjector,
  onStartLive,
  onOpenWarmup,
  onOpenWarmupProjector,
}) {
  const [internalSubTab, setInternalSubTab] = useState('topics');
  const subTab = controlledSubTab || internalSubTab;
  const setSubTab = (nextKey) => {
    if (typeof onChangeSubTab === 'function') onChangeSubTab(nextKey);
    else setInternalSubTab(nextKey);
  };

  const [classes, setClasses] = useState(() => externalClasses || []);
  const [topicsByClass, setTopicsByClass] = useState({});
  const [studentsByClass, setStudentsByClass] = useState({});
  const [packTopicIds, setPackTopicIds] = useState(() => new Set());
  const [packTitleByTopic, setPackTitleByTopic] = useState({});
  const [packMetaByTopic, setPackMetaByTopic] = useState({});
  const [addingBuiltinId, setAddingBuiltinId] = useState('');
  const [activeSessions, setActiveSessions] = useState([]);

  const [internalSelectedClassId, setInternalSelectedClassId] = useState('');
  const selectedClassId =
    controlledClassId !== undefined ? controlledClassId : internalSelectedClassId;
  const setSelectedClassId = (nextId) => {
    if (typeof onSelectClassId === 'function') onSelectClassId(nextId);
    else setInternalSelectedClassId(nextId);
  };
  const isGloballyControlled = controlledClassId !== undefined;
  const [showAllClasses, setShowAllClasses] = useState(false);
  const [showAllReadyLessons, setShowAllReadyLessons] = useState(false);
  const [otherRoomsOpen, setOtherRoomsOpen] = useState(false);
  const [warmupsRefreshKey, setWarmupsRefreshKey] = useState(0);
  const [jsonModalMode, setJsonModalMode] = useState('lesson'); // 'lesson' | 'warmup'

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Модалка створення класу
  const [createClassModalOpen, setCreateClassModalOpen] = useState(false);
  const [newClass, setNewClass] = useState({ name: '6 клас', grade: 6, subject: CLIO_SUBJECTS[0] });
  const [creatingClass, setCreatingClass] = useState(false);

  // Безпечне видалення класу
  const [deleteClassTarget, setDeleteClassTarget] = useState(null);
  const [deletingClass, setDeletingClass] = useState(false);
  const [deleteClassError, setDeleteClassError] = useState('');

  // Редагування коду класу
  const [editingCodeClassId, setEditingCodeClassId] = useState(null);
  const [customCodeInput, setCustomCodeInput] = useState('');
  const [savingCode, setSavingCode] = useState(false);

  // Теми, меню, модалки
  const [openMenuTopicId, setOpenMenuTopicId] = useState(null);
  const [addingTopicFor, setAddingTopicFor] = useState(null);
  const [topicForm, setTopicForm] = useState({ topic_id: '', title: '', sort_order: 1 });
  const [confirmDeleteTopic, setConfirmDeleteTopic] = useState(null);

  const [jsonModalClass, setJsonModalClass] = useState(null);
  const [jsonText, setJsonText] = useState('');
  const [jsonError, setJsonError] = useState('');
  const [uploadingJson, setUploadingJson] = useState(false);

  const [accessModalTopic, setAccessModalTopic] = useState(null);
  const [mediaModalTopic, setMediaModalTopic] = useState(null);
  const [qrClass, setQrClass] = useState(null);
  const [startingLiveKey, setStartingLiveKey] = useState(null);

  function flashNotice(text) {
    setNotice(text);
    setTimeout(() => setNotice((prev) => (prev === text ? '' : prev)), 3200);
  }

  async function loadAll() {
    setLoading(true);
    setError('');
    try {
      const [clsRes, packRes, liveRes] = await Promise.all([
        supabase
          .from('clio_classes')
          .select('id, teacher_id, name, grade, subject, join_code')
          .eq('teacher_id', teacherId)
          .order('grade', { ascending: true }),
        supabase.from('clio_lesson_packs').select('topic_id, title, pack_json'),
        supabase
          .from('clio_live_sessions')
          .select('id, class_id, topic_id, mode, pin_code, status, created_at')
          .eq('teacher_id', teacherId)
          .in('status', ['lobby', 'playing'])
          .order('created_at', { ascending: false })
          .limit(10),
      ]);

      if (clsRes.error) throw clsRes.error;
      const list = clsRes.data || [];
      setClasses(list);
      if (typeof onSelectClassId !== 'function') {
        setInternalSelectedClassId((prev) =>
          prev && list.some((c) => c.id === prev) ? prev : list[0]?.id || ''
        );
      }

      const pSet = new Set();
      const pMap = {};
      const mMap = {};
      Object.entries(BUILTIN_LESSON_BY_ID).forEach(([id, bp]) => {
        mMap[id] = {
          cover: extractPackCover(bp),
          paragraph: bp?.meta?.paragraph || '',
          grade: bp?.meta?.grade ?? null,
          subject: bp?.meta?.subject || '',
        };
      });
      (packRes.data || []).forEach((p) => {
        pSet.add(p.topic_id);
        pMap[p.topic_id] = p.title;
        const bp = BUILTIN_LESSON_BY_ID[p.topic_id];
        mMap[p.topic_id] = {
          cover: extractPackCover(p.pack_json, bp),
          paragraph: p.pack_json?.meta?.paragraph || bp?.meta?.paragraph || '',
          grade: p.pack_json?.meta?.grade ?? bp?.meta?.grade ?? null,
          subject: p.pack_json?.meta?.subject || bp?.meta?.subject || '',
        };
      });
      setPackTopicIds(pSet);
      setPackTitleByTopic(pMap);
      setPackMetaByTopic(mMap);
      setActiveSessions(liveRes.data || []);

      if (list.length === 0) {
        setTopicsByClass({});
        setStudentsByClass({});
        setLoading(false);
        return;
      }

      const ids = list.map((c) => c.id);
      const [tRes, sRes] = await Promise.all([
        supabase
          .from('clio_topic_access')
          .select('id, class_id, topic_id, title, sort_order, is_unlocked, track_level, target_student_ids')
          .in('class_id', ids)
          .order('sort_order', { ascending: true }),
        supabase
          .from('clio_students')
          .select('id, class_id, display_name')
          .in('class_id', ids)
          .order('display_name', { ascending: true }),
      ]);

      if (tRes.error) throw tRes.error;
      if (sRes.error) throw sRes.error;

      const tMap = {};
      (tRes.data || []).forEach((t) => {
        if (!tMap[t.class_id]) tMap[t.class_id] = [];
        tMap[t.class_id].push(t);
      });
      const sMap = {};
      (sRes.data || []).forEach((s) => {
        if (!sMap[s.class_id]) sMap[s.class_id] = [];
        sMap[s.class_id].push(s);
      });

      setTopicsByClass(tMap);
      setStudentsByClass(sMap);
    } catch (e) {
      setError(e.message || 'Не вдалося завантажити уроки та активності.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (teacherId) loadAll();
  }, [teacherId]);

  // Синхронізація, коли вчитель створює клас із глобального випадаючого списку
  useEffect(() => {
    if (!Array.isArray(externalClasses)) return;
    setClasses(externalClasses);
    if (externalClasses.length > 0 && externalClasses.length !== classes.length) {
      loadAll();
    }
  }, [externalClasses?.length]);

  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === 'Escape') {
        setOpenMenuTopicId(null);
        setEditingCodeClassId(null);
        if (createClassModalOpen && !creatingClass) setCreateClassModalOpen(false);
        if (deleteClassTarget && !deletingClass) setDeleteClassTarget(null);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [createClassModalOpen, creatingClass, deleteClassTarget, deletingClass]);

  const gradeCounts = useMemo(() => {
    const counts = {};
    classes.forEach((c) => {
      counts[c.grade] = (counts[c.grade] || 0) + 1;
    });
    return counts;
  }, [classes]);

  const activeClass = useMemo(
    () => classes.find((c) => c.id === selectedClassId) || classes[0] || null,
    [classes, selectedClassId]
  );

  // При зміні активного класу в шапці автоматично скидаємо «Усі класи» та згортаємо «Інші класи»
  useEffect(() => {
    setShowAllClasses(false);
    setShowAllReadyLessons(false);
    setOtherRoomsOpen(false);
  }, [activeClass?.id]);

  const classById = useMemo(() => {
    const map = {};
    classes.forEach((c) => {
      if (c?.id) map[c.id] = c;
    });
    return map;
  }, [classes]);

  const filteredQuests = useMemo(() => {
    if (showAllClasses || !activeClass) return quests;
    return quests.filter((q) => matchesGrade(q, activeClass.grade));
  }, [quests, showAllClasses, activeClass]);

  const { currentClassSessions, otherClassSessions } = useMemo(() => {
    if (!activeClass) {
      return { currentClassSessions: activeSessions, otherClassSessions: [] };
    }
    const cur = [];
    const oth = [];
    activeSessions.forEach((s) => {
      const isCurrent =
        s.class_id === activeClass.id ||
        (!s.class_id && matchesGrade(packMetaByTopic[s.topic_id] || s, activeClass.grade));
      if (isCurrent) cur.push(s);
      else oth.push(s);
    });
    return { currentClassSessions: cur, otherClassSessions: oth };
  }, [activeSessions, activeClass, packMetaByTopic]);

  async function generateUniqueCode(grade) {
    for (let i = 0; i < 10; i++) {
      const candidate = generateJoinCode(grade);
      const { data } = await supabase
        .from('clio_classes')
        .select('id')
        .eq('join_code', candidate)
        .maybeSingle();
      if (!data) return candidate;
    }
    return generateJoinCode(grade);
  }

  async function handleCreateClass(e) {
    e.preventDefault();
    const cleanName = newClass.name.trim();
    if (!cleanName) return;
    setCreatingClass(true);
    setError('');
    try {
      const joinCode = await generateUniqueCode(newClass.grade);
      const { data, error: insErr } = await supabase
        .from('clio_classes')
        .insert({
          teacher_id: teacherId,
          name: cleanName,
          grade: Number(newClass.grade),
          subject: newClass.subject,
          join_code: joinCode,
        })
        .select('id, teacher_id, name, grade, subject, join_code')
        .single();

      if (insErr) throw insErr;
      setClasses((prev) => [...prev, data].sort((a, b) => a.grade - b.grade));
      setSelectedClassId(data.id);
      setCreateClassModalOpen(false);
      setNewClass({ name: `${newClass.grade} клас`, grade: newClass.grade, subject: newClass.subject });
      flashNotice(`Клас «${formatGradeLabel(data.grade) || data.name}» створено! Код: ${data.join_code}`);
    } catch (err) {
      setError(err.message || 'Не вдалося створити клас.');
    } finally {
      setCreatingClass(false);
    }
  }

  async function handleOpenBuiltinForClass(cls, builtinPack) {
    if (!cls?.id || !builtinPack?.meta?.id || addingBuiltinId) return;
    const topicId = builtinPack.meta.id;
    setAddingBuiltinId(topicId);
    setError('');
    try {
      await supabase.from('clio_lesson_packs').upsert(
        {
          topic_id: topicId,
          title: builtinPack.meta.title,
          grade: Number(builtinPack.meta.grade) || Number(cls.grade),
          subject: builtinPack.meta.subject || cls.subject,
          pack_json: builtinPack,
        },
        { onConflict: 'topic_id' }
      );

      const existingTopics = topicsByClass[cls.id] || [];
      const nextOrder = existingTopics.length + 1;
      const { data: insertedTopic, error: tErr } = await supabase
        .from('clio_topic_access')
        .insert({
          class_id: cls.id,
          topic_id: topicId,
          title: builtinPack.meta.title,
          sort_order: nextOrder,
          is_unlocked: true,
          track_level: 'standard',
        })
        .select('id, class_id, topic_id, title, sort_order, is_unlocked, track_level, target_student_ids')
        .single();

      if (tErr) throw tErr;

      setPackTopicIds((prev) => new Set([...prev, topicId]));
      setPackTitleByTopic((prev) => ({ ...prev, [topicId]: builtinPack.meta.title }));
      setPackMetaByTopic((prev) => ({
        ...prev,
        [topicId]: {
          cover: builtinPack.meta.cover || null,
          paragraph: builtinPack.meta.paragraph || '',
          grade: builtinPack.meta.grade ?? null,
          subject: builtinPack.meta.subject || '',
        },
      }));
      setTopicsByClass((prev) => ({
        ...prev,
        [cls.id]: [...(prev[cls.id] || []), insertedTopic],
      }));
      flashNotice(`Урок «${builtinPack.meta.paragraph || ''} ${builtinPack.meta.title}» відкрито для класу!`);
    } catch (err) {
      setError(err?.message || 'Не вдалося відкрити вбудований урок для класу.');
    } finally {
      setAddingBuiltinId('');
    }
  }

  async function handleDeleteClass() {
    if (!deleteClassTarget || deletingClass) return;
    const cls = deleteClassTarget;
    setDeletingClass(true);
    setDeleteClassError('');

    try {
      // 1. Збираємо залежні ID учнів та живих сесій для FK-безпечного очищення
      const [stRes, sessRes] = await Promise.all([
        supabase.from('clio_students').select('id').eq('class_id', cls.id),
        supabase.from('clio_live_sessions').select('id').eq('class_id', cls.id),
      ]);
      const studentIds = (stRes.data || []).map((s) => s.id);
      const sessionIds = (sessRes.data || []).map((s) => s.id);

      // 2. Видаляємо дочірні записи у безпечному порядку
      if (sessionIds.length > 0) {
        await supabase.from('clio_live_players').delete().in('session_id', sessionIds);
      }
      if (studentIds.length > 0) {
        await supabase.from('clio_live_players').delete().in('student_id', studentIds);
        await supabase.from('clio_elevation_log').delete().in('student_id', studentIds);
        await supabase.from('clio_lesson_progress').delete().in('student_id', studentIds);
      }
      await supabase.from('clio_live_sessions').delete().eq('class_id', cls.id);
      await supabase.from('clio_question_stats').delete().eq('class_id', cls.id);
      await supabase.from('clio_lesson_progress').delete().eq('class_id', cls.id);
      await supabase.from('clio_topic_access').delete().eq('class_id', cls.id);
      await supabase.from('clio_students').delete().eq('class_id', cls.id);

      // 3. Видаляємо сам клас із перевіркою RLS
      const { data: deletedRows, error: delErr } = await supabase
        .from('clio_classes')
        .delete()
        .eq('id', cls.id)
        .eq('teacher_id', teacherId)
        .select('id');

      if (delErr) throw delErr;
      if (!deletedRows || deletedRows.length === 0) {
        throw new Error(
          'Клас не було видалено. Ймовірно, у Supabase відсутня RLS-політика DELETE для clio_classes.'
        );
      }

      // 4. Миттєво оновлюємо локальний стан без перезавантаження
      const remaining = classes.filter((c) => c.id !== cls.id);
      setClasses(remaining);
      onClassesUpdated?.(remaining);
      setTopicsByClass((prev) => {
        const next = { ...prev };
        delete next[cls.id];
        return next;
      });
      setStudentsByClass((prev) => {
        const next = { ...prev };
        delete next[cls.id];
        return next;
      });
      setActiveSessions((prev) => prev.filter((s) => s.class_id !== cls.id));
      if (selectedClassId === cls.id) {
        setSelectedClassId(remaining[0]?.id || '');
      }

      const label = `${formatGradeLabel(cls.grade) || cls.name} · ${cls.subject}`;
      setDeleteClassTarget(null);
      flashNotice(`Клас «${label}» видалено.`);
    } catch (err) {
      setDeleteClassError(err.message || 'Не вдалося видалити клас.');
    } finally {
      setDeletingClass(false);
    }
  }

  async function handleSaveCustomCode(cls) {
    const clean = String(customCodeInput || '').replace(/\D/g, '').trim();
    if (clean.length !== 4) {
      setError('Код класу має складатися рівно з 4 цифр.');
      return;
    }
    setSavingCode(true);
    setError('');
    try {
      if (clean !== cls.join_code) {
        const { data: clash } = await supabase
          .from('clio_classes')
          .select('id')
          .eq('join_code', clean)
          .neq('id', cls.id)
          .maybeSingle();
        if (clash) {
          setError(`Код ${clean} уже використовується іншим класом.`);
          return;
        }
      }
      const { error: updErr } = await supabase
        .from('clio_classes')
        .update({ join_code: clean })
        .eq('id', cls.id);

      if (updErr) throw updErr;
      setClasses((prev) => prev.map((c) => (c.id === cls.id ? { ...c, join_code: clean } : c)));
      setEditingCodeClassId(null);
      flashNotice(`Код класу оновлено: ${clean}`);
    } catch (err) {
      setError(err.message || 'Не вдалося оновити код класу.');
    } finally {
      setSavingCode(false);
    }
  }

  async function handleRegenerateCode(cls) {
    setSavingCode(true);
    setError('');
    try {
      const nextCode = await generateUniqueCode(cls.grade);
      const { error: updErr } = await supabase
        .from('clio_classes')
        .update({ join_code: nextCode })
        .eq('id', cls.id);

      if (updErr) throw updErr;
      setClasses((prev) => prev.map((c) => (c.id === cls.id ? { ...c, join_code: nextCode } : c)));
      setCustomCodeInput(nextCode);
      setEditingCodeClassId(null);
      flashNotice(`Код класу оновлено: ${nextCode}`);
    } catch (err) {
      setError(err.message || 'Не вдалося змінити код класу.');
    } finally {
      setSavingCode(false);
    }
  }

  async function handleJsonFilePick(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const content = await file.text();
      setJsonText(content);
      setJsonError('');
    } catch {
      setJsonError('Не вдалося прочитати файл.');
    }
  }

  async function handleUploadJsonPack(e) {
    e.preventDefault();
    if (!jsonModalClass && jsonModalMode !== 'warmup') return;
    setJsonError('');
    const validated = parseAndValidateLessonPack(jsonText);
    if (!validated.ok) {
      setJsonError(validated.error);
      return;
    }
    const { pack } = validated;
    const topicId = String(pack.meta.id).trim();
    const title = String(pack.meta.title).trim();
    const isInteractiveWarmup =
      pack.meta.type === 'marker_detector' ||
      pack.meta.type === 'visual_sniper' ||
      pack.meta.type === 'logic_pairs';

    setUploadingJson(true);
    try {
      const { error: packErr } = await supabase
        .from('clio_lesson_packs')
        .upsert(
          {
            topic_id: topicId,
            title,
            grade: pack.meta.grade ?? jsonModalClass?.grade ?? 11,
            subject: pack.meta.subject ?? jsonModalClass?.subject ?? 'Історія України',
            pack_json: pack,
          },
          { onConflict: 'topic_id' }
        );
      if (packErr) throw packErr;

      setPackTopicIds((prev) => new Set([...prev, topicId]));
      setPackTitleByTopic((prev) => ({ ...prev, [topicId]: title }));
      setPackMetaByTopic((prev) => {
        const bp = BUILTIN_LESSON_BY_ID[topicId];
        return {
          ...prev,
          [topicId]: {
            cover: extractPackCover(pack, bp),
            paragraph: pack.meta?.paragraph || bp?.meta?.paragraph || '',
            grade: pack.meta?.grade ?? bp?.meta?.grade ?? null,
            subject: pack.meta?.subject || bp?.meta?.subject || '',
          },
        };
      });

      if (isInteractiveWarmup) {
        setWarmupsRefreshKey((k) => k + 1);
        setJsonModalClass(null);
        setJsonModalMode('lesson');
        setJsonText('');
        const kindLabel =
          pack.meta.type === 'visual_sniper'
            ? 'НМТ-Снайпер'
            : pack.meta.type === 'logic_pairs'
              ? 'Логічні пари 4×4'
              : 'НМТ-Детектор';
        flashNotice(`Розминку «${title}» (${kindLabel}) збережено у розділі «Розминки».`);
        return;
      }

      const existingTopics = topicsByClass[jsonModalClass.id] || [];
      const alreadyExists = existingTopics.some((t) => t.topic_id === topicId);
      if (!alreadyExists) {
        const { data: addedTopic, error: topicErr } = await supabase
          .from('clio_topic_access')
          .insert({
            class_id: jsonModalClass.id,
            topic_id: topicId,
            title,
            sort_order: existingTopics.length + 1,
            is_unlocked: false,
          })
          .select('id, class_id, topic_id, title, sort_order, is_unlocked')
          .single();

        if (topicErr) throw topicErr;
        setTopicsByClass((prev) => ({
          ...prev,
          [jsonModalClass.id]: [...(prev[jsonModalClass.id] || []), addedTopic].sort(
            (a, b) => a.sort_order - b.sort_order
          ),
        }));
      }

      setJsonModalClass(null);
      setJsonModalMode('lesson');
      setJsonText('');
      flashNotice(`JSON-урок «${title}» завантажено (тема поки закрита).`);
    } catch (err) {
      setJsonError(err.message || 'Не вдалося зберегти JSON-пакет.');
    } finally {
      setUploadingJson(false);
    }
  }

  async function handleAddTopic(e, classId) {
    e.preventDefault();
    if (!topicForm.topic_id.trim() || !topicForm.title.trim()) return;
    setError('');
    try {
      const { data, error: insErr } = await supabase
        .from('clio_topic_access')
        .insert({
          class_id: classId,
          topic_id: topicForm.topic_id.trim(),
          title: topicForm.title.trim(),
          sort_order: Number(topicForm.sort_order) || 1,
          is_unlocked: false,
        })
        .select('id, class_id, topic_id, title, sort_order, is_unlocked')
        .single();

      if (insErr) throw insErr;
      setTopicsByClass((prev) => ({
        ...prev,
        [classId]: [...(prev[classId] || []), data].sort((a, b) => a.sort_order - b.sort_order),
      }));
      setAddingTopicFor(null);
      setTopicForm({ topic_id: '', title: '', sort_order: 1 });
      flashNotice(`Тему «${data.title}» додано.`);
    } catch (err) {
      setError(err.message || 'Не вдалося додати тему.');
    }
  }

  async function toggleTopicUnlock(topic) {
    const nextVal = !topic.is_unlocked;
    setTopicsByClass((prev) => ({
      ...prev,
      [topic.class_id]: (prev[topic.class_id] || []).map((t) =>
        t.id === topic.id ? { ...t, is_unlocked: nextVal } : t
      ),
    }));

    const { error: updErr } = await supabase
      .from('clio_topic_access')
      .update({ is_unlocked: nextVal })
      .eq('id', topic.id);

    if (updErr) {
      setTopicsByClass((prev) => ({
        ...prev,
        [topic.class_id]: (prev[topic.class_id] || []).map((t) =>
          t.id === topic.id ? { ...t, is_unlocked: !nextVal } : t
        ),
      }));
      setError(updErr.message);
    }
  }

  async function handleDeleteTopic(topic) {
    setError('');
    const { error: delErr } = await supabase.from('clio_topic_access').delete().eq('id', topic.id);
    if (delErr) {
      setError(delErr.message);
      return;
    }
    setTopicsByClass((prev) => ({
      ...prev,
      [topic.class_id]: (prev[topic.class_id] || []).filter((t) => t.id !== topic.id),
    }));
    setConfirmDeleteTopic(null);
    flashNotice(`Тему «${topic.title}» видалено.`);
  }

  async function handleLaunchLiveGame(cls, topic, mode) {
    const key = `${topic.topic_id}:${mode}`;
    setStartingLiveKey(key);
    setError('');
    try {
      const { data: packRow } = await supabase
        .from('clio_lesson_packs')
        .select('pack_json')
        .eq('topic_id', topic.topic_id)
        .maybeSingle();

      const qList = extractLiveQuestions(packRow?.pack_json);
      const bossMaxHp = Math.max(5, qList.length) * 100;

      let pinCode = generateLivePin();
      for (let i = 0; i < 8; i++) {
        const candidate = generateLivePin();
        const { data: clash } = await supabase
          .from('clio_live_sessions')
          .select('id')
          .eq('pin_code', candidate)
          .in('status', ['lobby', 'playing'])
          .limit(1)
          .maybeSingle();
        if (!clash) {
          pinCode = candidate;
          break;
        }
      }

      const { data: liveSession, error: lErr } = await supabase
        .from('clio_live_sessions')
        .insert({
          teacher_id: teacherId,
          class_id: cls.id,
          topic_id: topic.topic_id,
          mode,
          pin_code: String(pinCode).replace(/\D/g, '').trim(),
          status: 'lobby',
          boss_max_hp: bossMaxHp,
          boss_hp: bossMaxHp,
        })
        .select('id, class_id, topic_id, mode, pin_code, status, created_at')
        .single();

      if (lErr) throw lErr;
      setActiveSessions((prev) => [liveSession, ...prev]);
      onStartLive?.(liveSession.id);
    } catch (err) {
      setError(err.message || 'Не вдалося запустити живу гру.');
    } finally {
      setStartingLiveKey(null);
    }
  }

  const inputCls =
    'w-full px-3 py-2 text-sm rounded-xl bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 placeholder:text-slate-400 border border-slate-300 dark:border-slate-600 focus:outline-none focus:border-emerald-600 dark:focus:border-emerald-500 focus:ring-2 focus:ring-emerald-600/20 transition';

  const activeTopics = activeClass ? topicsByClass[activeClass.id] || [] : [];
  const activeStudents = activeClass ? studentsByClass[activeClass.id] || [] : [];
  const packTopicsForActiveClass = activeTopics.filter((t) => packTopicIds.has(t.topic_id));

  return (
    <div className="space-y-4">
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

      {/* 5 спокійних підвкладок + компактний перемикач «Усі класи» для Контрольних / Квестів / Розминок */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex flex-wrap p-1 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 gap-1">
          {SUB_TABS.map(({ key, label, Icon }) => {
            const active = subTab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setSubTab(key);
                  setOpenMenuTopicId(null);
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition ${
                  active
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-50 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-50'
                }`}
              >
                <Icon
                  size={15}
                  strokeWidth={1.75}
                  className={active ? 'text-emerald-600 dark:text-emerald-400' : ''}
                />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {(subTab === 'assessments' || subTab === 'quests' || subTab === 'warmups') && activeClass && (
          <button
            type="button"
            aria-pressed={showAllClasses}
            onClick={() => setShowAllClasses((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition ${
              showAllClasses
                ? 'bg-slate-900 dark:bg-slate-100 border-slate-900 dark:border-slate-100 text-white dark:text-slate-900 shadow-sm'
                : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-50'
            }`}
          >
            <Layers size={14} strokeWidth={1.75} />
            <span>Усі класи</span>
          </button>
        )}
      </div>

      {/* ПІДВКЛАДКА 1: УРОКИ (теми обраного в шапці класу) */}
      {(subTab === 'topics' || subTab === 'lessons') && (
        <div className="space-y-4">
          {/* Картка обраного класу та його тем */}
          {loading ? (
            <div className="clio-surface p-8 text-center text-sm text-slate-600 dark:text-slate-300">
              Завантажуємо уроки…
            </div>
          ) : !activeClass ? (
            <div className="clio-surface p-8 text-center space-y-3">
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Поки що немає створених класів. Створіть перший клас у меню вгорі праворуч, щоб отримати 4-значний код і QR.
              </p>
              <button
                type="button"
                onClick={() =>
                  typeof onRequestCreateClass === 'function'
                    ? onRequestCreateClass()
                    : setCreateClassModalOpen(true)
                }
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 text-white text-xs font-semibold transition"
              >
                <Plus size={15} strokeWidth={2} />
                <span>Новий клас</span>
              </button>
            </div>
          ) : (() => {
            const cls = activeClass;
            const classDisplayTitle = formatGradeLabel(cls.grade) || cls.name;
            const isEditingCode = editingCodeClassId === cls.id;

            return (
              <section className="clio-surface p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-700">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-50">
                        {classDisplayTitle}
                      </h2>

                      {!isEditingCode ? (
                        <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            Код:
                          </span>
                          <span className="text-xs font-mono font-bold text-emerald-700 dark:text-emerald-400 tracking-wider">
                            {cls.join_code}
                          </span>
                          <button
                            type="button"
                            title="Редагувати 4-значний код"
                            aria-label="Редагувати 4-значний код"
                            onClick={() => {
                              setEditingCodeClassId(cls.id);
                              setCustomCodeInput(String(cls.join_code || ''));
                            }}
                            className="p-0.5 rounded text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 transition"
                          >
                            <Pencil size={12} strokeWidth={1.75} />
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex flex-wrap items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-600">
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={4}
                            value={customCodeInput}
                            onChange={(e) =>
                              setCustomCodeInput(e.target.value.replace(/\D/g, '').slice(0, 4))
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleSaveCustomCode(cls);
                              }
                            }}
                            className="w-16 px-2 py-0.5 text-xs font-mono font-bold text-center rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50"
                            placeholder="0000"
                            aria-label="Новий 4-значний код класу"
                          />
                          <button
                            type="button"
                            disabled={savingCode || customCodeInput.length !== 4}
                            onClick={() => handleSaveCustomCode(cls)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-[11px] font-semibold"
                          >
                            <Check size={12} strokeWidth={2} />
                            <span>Зберегти</span>
                          </button>
                          <button
                            type="button"
                            disabled={savingCode}
                            onClick={() => handleRegenerateCode(cls)}
                            title="Випадкові 4 цифри"
                            aria-label="Випадкові 4 цифри"
                            className="p-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                          >
                            <Dices size={14} strokeWidth={1.75} />
                          </button>
                          <button
                            type="button"
                            aria-label="Скасувати"
                            onClick={() => setEditingCodeClassId(null)}
                            className="p-1 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
                          >
                            <X size={14} strokeWidth={1.75} />
                          </button>
                        </div>
                      )}
                    </div>
                    <div className="pt-0.5">
                      {cls.subject === 'Правознавство' ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-500/30">
                          <Scale size={13} strokeWidth={1.75} />
                          <span>{cls.subject}</span>
                        </span>
                      ) : (
                        <span className="text-xs text-slate-600 dark:text-slate-300">
                          {cls.subject}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setQrClass(cls)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-900 dark:text-slate-50 text-xs font-semibold transition"
                    >
                      <QrCode size={15} strokeWidth={1.75} />
                      <span>Показати QR</span>
                    </button>
                    <button
                      type="button"
                      title="Видалити клас"
                      aria-label={`Видалити клас ${classDisplayTitle} ${cls.subject}`}
                      onClick={() => {
                        setDeleteClassError('');
                        setDeleteClassTarget(cls);
                      }}
                      className="p-2 rounded-xl text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 border border-transparent hover:border-rose-200 dark:hover:border-rose-500/30 transition"
                    >
                      <Trash2 size={16} strokeWidth={1.75} />
                    </button>
                  </div>
                </div>

                {/* Кнопки додавання тем */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm font-bold text-slate-900 dark:text-slate-50">
                    Теми уроку ({activeTopics.length})
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setJsonModalMode('lesson');
                        setJsonModalClass(cls);
                        setJsonText('');
                        setJsonError('');
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white text-xs font-semibold transition"
                    >
                      <Upload size={14} strokeWidth={1.75} />
                      <span>Завантажити JSON-урок</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (addingTopicFor === cls.id) {
                          setAddingTopicFor(null);
                        } else {
                          setAddingTopicFor(cls.id);
                          setTopicForm({
                            topic_id: `topic-${cls.grade}-${activeTopics.length + 1}`,
                            title: '',
                            sort_order: activeTopics.length + 1,
                          });
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition"
                    >
                      {addingTopicFor === cls.id ? (
                        <>
                          <X size={14} strokeWidth={1.75} />
                          <span>Скасувати</span>
                        </>
                      ) : (
                        <>
                          <Plus size={14} strokeWidth={2} />
                          <span>Додати тему</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {addingTopicFor === cls.id && (
                  <form
                    onSubmit={(e) => handleAddTopic(e, cls.id)}
                    className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 grid sm:grid-cols-6 gap-2.5 items-end"
                  >
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Код теми (topic_id)
                      </label>
                      <input
                        required
                        className={inputCls}
                        value={topicForm.topic_id}
                        onChange={(e) => setTopicForm({ ...topicForm, topic_id: e.target.value })}
                        placeholder="topic-6-1"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Назва теми
                      </label>
                      <input
                        required
                        className={inputCls}
                        value={topicForm.title}
                        onChange={(e) => setTopicForm({ ...topicForm, title: e.target.value })}
                        placeholder="Напр. Первісні люди на території України"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Порядок
                      </label>
                      <input
                        type="number"
                        min={1}
                        className={inputCls}
                        value={topicForm.sort_order}
                        onChange={(e) =>
                          setTopicForm({ ...topicForm, sort_order: Number(e.target.value) })
                        }
                      />
                    </div>
                    <div className="sm:col-span-6 flex justify-end">
                      <button
                        type="submit"
                        className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition"
                      >
                        Зберегти тему
                      </button>
                    </div>
                  </form>
                )}

                {activeTopics.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                    Ще не додано жодної теми. Завантажте JSON-урок або додайте тему вручну.
                  </p>
                ) : (
                  <div className="relative divide-y divide-slate-200 dark:divide-slate-700 border border-slate-200 dark:border-slate-700 rounded-xl bg-slate-50/40 dark:bg-slate-900/40">
                    {openMenuTopicId && (
                      <div
                        className="fixed inset-0 z-20"
                        onClick={() => setOpenMenuTopicId(null)}
                        aria-hidden="true"
                      />
                    )}
                    {activeTopics.map((topic) => {
                      const hasPack = packTopicIds.has(topic.topic_id) || Boolean(BUILTIN_LESSON_BY_ID[topic.topic_id]);
                      const topicMeta = packMetaByTopic[topic.topic_id] || {};
                      const coverSrc = topicMeta.cover || null;
                      const isMenuOpen = openMenuTopicId === topic.id;
                      return (
                        <div
                          key={topic.id}
                          className="px-3 sm:px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <TopicCoverThumb
                              src={coverSrc}
                              title={topic.title}
                              sortOrder={topic.sort_order}
                            />
                            <div className="min-w-0 flex-1">
                              <div className="text-sm font-semibold text-slate-900 dark:text-slate-50 leading-snug line-clamp-2 sm:truncate">
                                <span className="text-slate-400 mr-1.5 font-mono">
                                  {topic.sort_order}.
                                </span>
                                {topic.title}
                              </div>
                              {(topicMeta.paragraph ||
                                (topic.track_level && topic.track_level !== 'standard') ||
                                Array.isArray(topic.target_student_ids)) && (
                                <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                  {topicMeta.paragraph && (
                                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/30 font-semibold">
                                      {topicMeta.paragraph}
                                    </span>
                                  )}
                                  {topic.track_level && topic.track_level !== 'standard' && (
                                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-500/30 font-semibold">
                                      {TRACK_LABELS[topic.track_level] || topic.track_level}
                                    </span>
                                  )}
                                  {Array.isArray(topic.target_student_ids) && (
                                    <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-500/30 font-semibold">
                                      <Target size={11} strokeWidth={1.75} />
                                      <span>Учнів: {topic.target_student_ids.length}</span>
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>

                          {confirmDeleteTopic === topic.id ? (
                            <div className="shrink-0 flex items-center gap-1.5 bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 rounded-xl px-2.5 py-1">
                              <span className="text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                                Видалити?
                              </span>
                              <button
                                type="button"
                                onClick={() => handleDeleteTopic(topic)}
                                className="px-2 py-0.5 rounded-lg bg-rose-600 text-white text-[11px] font-bold"
                              >
                                Так
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteTopic(null)}
                                className="px-2 py-0.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-semibold"
                              >
                                Ні
                              </button>
                            </div>
                          ) : (
                            <div className="shrink-0 flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => toggleTopicUnlock(topic)}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                                  topic.is_unlocked
                                    ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-400'
                                    : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                                }`}
                              >
                                {topic.is_unlocked ? (
                                  <>
                                    <Eye size={13} strokeWidth={1.75} />
                                    <span>Відкрито</span>
                                  </>
                                ) : (
                                  <>
                                    <Lock size={13} strokeWidth={1.75} />
                                    <span>Закрито</span>
                                  </>
                                )}
                              </button>

                              {hasPack && onOpenProjector && (
                                <button
                                  type="button"
                                  onClick={() => onOpenProjector(topic.topic_id)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-slate-100 hover:opacity-90 text-white dark:text-slate-900 text-xs font-semibold transition"
                                >
                                  <Monitor size={14} strokeWidth={1.75} />
                                  <span>Проєктор</span>
                                </button>
                              )}

                              <div className="relative">
                                <button
                                  type="button"
                                  aria-haspopup="menu"
                                  aria-expanded={isMenuOpen}
                                  title="Ще дії"
                                  aria-label="Ще дії"
                                  onClick={() =>
                                    setOpenMenuTopicId((prev) =>
                                      prev === topic.id ? null : topic.id
                                    )
                                  }
                                  className="p-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition"
                                >
                                  <MoreHorizontal size={16} strokeWidth={1.75} />
                                </button>

                                {isMenuOpen && (
                                  <div
                                    role="menu"
                                    className="absolute right-0 mt-1.5 w-52 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-lg z-30 py-1.5"
                                  >
                                    <button
                                      type="button"
                                      role="menuitem"
                                      onClick={() => {
                                        setOpenMenuTopicId(null);
                                        setAccessModalTopic({ topic, students: activeStudents });
                                      }}
                                      className="w-full px-3.5 py-2 text-left text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 flex items-center gap-2"
                                    >
                                      <SlidersHorizontal size={14} strokeWidth={1.75} className="text-emerald-600 dark:text-emerald-400" />
                                      <span>Налаштувати доступ</span>
                                    </button>
                                    {hasPack && (
                                      <button
                                        type="button"
                                        role="menuitem"
                                        onClick={() => {
                                          setOpenMenuTopicId(null);
                                          setMediaModalTopic({
                                            topicId: topic.topic_id,
                                            title: topic.title,
                                          });
                                        }}
                                        className="w-full px-3.5 py-2 text-left text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 flex items-center gap-2"
                                      >
                                        <ImagePlus size={14} strokeWidth={1.75} className="text-amber-600 dark:text-amber-400" />
                                        <span>Додати фото</span>
                                      </button>
                                    )}
                                    <div className="my-1 border-t border-slate-200 dark:border-slate-700" />
                                    <button
                                      type="button"
                                      role="menuitem"
                                      onClick={() => {
                                        setOpenMenuTopicId(null);
                                        setConfirmDeleteTopic(topic.id);
                                      }}
                                      className="w-full px-3.5 py-2 text-left text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 flex items-center gap-2"
                                    >
                                      <Trash2 size={14} strokeWidth={1.75} />
                                      <span>Видалити тему</span>
                                    </button>
                                  </div>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Готові інтерактивні уроки (відфільтровані за поточним класом без дублів із темами) */}
                {BUILTIN_LESSON_PACKS.length > 0 && (() => {
                  const activeIds = new Set(activeTopics.map((t) => t.topic_id));
                  const availableBuiltins = BUILTIN_LESSON_PACKS.filter(
                    (bp) => bp?.meta?.id && !activeIds.has(bp.meta.id)
                  );
                  const visibleBuiltins = showAllReadyLessons
                    ? availableBuiltins
                    : availableBuiltins.filter((bp) => matchesGrade(bp, cls.grade));

                  return (
                    <div className="pt-3 border-t border-slate-200 dark:border-slate-700 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="inline-flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-50">
                          <BookOpen
                            size={15}
                            strokeWidth={1.75}
                            className="text-emerald-600 dark:text-emerald-400"
                          />
                          <span>Готові інтерактивні уроки ({visibleBuiltins.length})</span>
                        </div>
                        <button
                          type="button"
                          aria-pressed={showAllReadyLessons}
                          onClick={() => setShowAllReadyLessons((v) => !v)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition ${
                            showAllReadyLessons
                              ? 'bg-slate-900 dark:bg-slate-100 border-slate-900 dark:border-slate-100 text-white dark:text-slate-900 shadow-sm'
                              : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-50'
                          }`}
                        >
                          <Layers size={14} strokeWidth={1.75} />
                          <span>Усі класи</span>
                        </button>
                      </div>

                      {visibleBuiltins.length === 0 ? (
                        <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
                          {availableBuiltins.length === 0
                            ? 'Усі готові інтерактивні уроки вже додані до тем цього класу.'
                            : `Для ${formatGradeLabel(cls.grade) || cls.name} поки немає нових готових уроків. Увімкніть «Усі класи», щоб переглянути інші.`}
                        </p>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                          {visibleBuiltins.map((bp) => {
                            const bpCover = extractPackCover(bp);
                            const isSameGrade = matchesGrade(bp, cls.grade);
                            return (
                              <div
                                key={bp.meta.id}
                                className="group rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 overflow-hidden shadow-sm flex flex-col"
                              >
                                {bpCover && (
                                  <LessonCoverBanner
                                    src={bpCover}
                                    title={bp.meta.title}
                                    paragraph={bp.meta.paragraph}
                                    grade={bp.meta.grade}
                                    variant="card"
                                  />
                                )}
                                <div className="p-3.5 flex flex-col justify-between gap-3 flex-1">
                                  <div className="space-y-1.5">
                                    {(bp.meta.paragraph || bp.meta.grade) && (
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        {bp.meta.paragraph && (
                                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30">
                                            {bp.meta.paragraph}
                                          </span>
                                        )}
                                        {bp.meta.grade && (
                                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                                            {bp.meta.grade} клас
                                          </span>
                                        )}
                                      </div>
                                    )}
                                    <div className="text-sm font-bold text-slate-900 dark:text-slate-50 leading-snug">
                                      {bp.meta.title}
                                    </div>
                                    <div className="text-xs text-slate-500 dark:text-slate-400">
                                      {bp.meta.subject}
                                    </div>
                                  </div>
                                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                                    <button
                                      type="button"
                                      onClick={() => onOpenProjector?.(bp.meta.id)}
                                      className="flex-1 min-w-[160px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white text-xs font-semibold transition"
                                    >
                                      <Monitor size={14} strokeWidth={1.75} />
                                      <span>Запустити на проєкторі</span>
                                    </button>
                                    {isSameGrade && (
                                      <button
                                        type="button"
                                        disabled={addingBuiltinId === bp.meta.id}
                                        onClick={() => handleOpenBuiltinForClass(cls, bp)}
                                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-600 disabled:opacity-50 text-slate-700 dark:text-slate-100 text-xs font-semibold transition"
                                      >
                                        <Eye size={14} strokeWidth={1.75} />
                                        <span>
                                          {addingBuiltinId === bp.meta.id ? 'Додаємо…' : 'Відкрити класу'}
                                        </span>
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </section>
            );
          })()}
        </div>
      )}

      {/* ПІДВКЛАДКА 2: КОНТРОЛЬНІ ТОЧКИ */}
      {subTab === 'assessments' && (
        <AssessmentsTab
          teacherId={teacherId}
          activeClass={activeClass}
          openBuilderNonce={openNewAssessmentNonce}
          showAllClasses={showAllClasses}
          allClasses={classes}
          onShowAllClasses={() => setShowAllClasses(true)}
        />
      )}

      {/* ПІДВКЛАДКА 3: КВЕСТИ */}
      {subTab === 'quests' && (
          <section className="clio-surface p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
                  Квести ·{' '}
                  {showAllClasses || !activeClass
                    ? 'Усі класи'
                    : formatGradeLabel(activeClass.grade) || activeClass.name}{' '}
                  ({filteredQuests.length})
                </h2>
              </div>
              <button
                type="button"
                onClick={onCreateQuest}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 text-white text-xs font-semibold transition"
              >
                <Plus size={15} strokeWidth={2} />
                <span>Новий квест</span>
              </button>
            </div>

            {filteredQuests.length === 0 ? (
              <div className="py-6 text-center space-y-3">
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  {!showAllClasses && activeClass
                    ? `Для ${formatGradeLabel(activeClass.grade) || activeClass.name} ще немає квестів.`
                    : 'Поки що немає створених квестів.'}
                </p>
                {!showAllClasses && activeClass && (
                  <button
                    type="button"
                    onClick={() => setShowAllClasses(true)}
                    className="inline-flex items-center justify-center px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-100 text-xs font-semibold transition"
                  >
                    Показати всі класи
                  </button>
                )}
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-700">
                {filteredQuests.map((q) => (
                  <div
                    key={q.id}
                    className="py-3 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <div className="text-sm font-bold text-slate-900 dark:text-slate-50">
                        {q.title}
                      </div>
                      <div className="text-xs text-slate-600 dark:text-slate-300">
                        {q.grade} клас · {q.subject}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onToggleQuest(q)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                          q.is_active
                            ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-400'
                            : 'bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        <CircleDot size={12} strokeWidth={2} />
                        <span>{q.is_active ? 'Активний' : 'Чернетка'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onEditQuest(q)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition"
                      >
                        <Pencil size={13} strokeWidth={1.75} />
                        <span>Редагувати</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenQuest(q)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-900 dark:text-slate-50 text-xs font-semibold transition"
                      >
                        <ExternalLink size={13} strokeWidth={1.75} />
                        <span>Відкрити</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
      )}

      {/* ПІДВКЛАДКА 4: РОЗМИНКИ */}
      {subTab === 'warmups' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm font-bold text-slate-900 dark:text-slate-50">
              Розминки ·{' '}
              {showAllClasses || !activeClass
                ? 'Усі класи'
                : formatGradeLabel(activeClass.grade) || activeClass.name}
            </div>
            <button
              type="button"
              onClick={() => {
                setJsonModalMode('warmup');
                setJsonModalClass(activeClass || null);
                setJsonText('');
                setJsonError('');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 dark:bg-amber-500 dark:hover:bg-amber-400 text-white text-xs font-semibold transition"
            >
              <Upload size={14} strokeWidth={1.75} />
              <span>Завантажити JSON-розминку</span>
            </button>
          </div>
          <WarmupsSection
            grade={showAllClasses || !activeClass ? null : activeClass.grade}
            refreshKey={warmupsRefreshKey}
            onOpenWarmup={onOpenWarmup}
            onOpenWarmupProjector={onOpenWarmupProjector}
            emptyText={
              !showAllClasses && activeClass
                ? `Для ${formatGradeLabel(activeClass.grade) || activeClass.name} ще немає розминок.`
                : 'Поки що немає доступних розминок.'
            }
            emptyActionLabel={!showAllClasses && activeClass ? 'Показати всі класи' : null}
            onEmptyAction={!showAllClasses && activeClass ? () => setShowAllClasses(true) : null}
          />
        </div>
      )}

      {/* ПІДВКЛАДКА 4: ЖИВІ ІГРИ (4 аркадні ігри + командні Live-кімнати) */}
      {subTab === 'games' && (
        <div className="space-y-4">
          {/* Охайна сітка 4 світлих карток аркад для проєктора */}
          <section className="space-y-3">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-50">
              Ігри для класу на проєкторі
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {ARCADE_GAMES.map(({ key, title, desc, Icon }) => (
                <div
                  key={key}
                  className="rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-sm p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2.5">
                    <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                      <Icon size={18} strokeWidth={1.75} />
                    </div>
                    <div className="space-y-1">
                      <div className="text-sm font-bold text-slate-900 dark:text-slate-50">
                        {title}
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-snug">
                        {desc}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onLaunchArcade?.(key)}
                    className="w-full px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white text-xs font-semibold transition"
                  >
                    Запустити
                  </button>
                </div>
              ))}
            </div>
          </section>

          {/* Активні кімнати: спочатку тільки поточний клас, інші — у згорнутому спойлері */}
          {(currentClassSessions.length > 0 || otherClassSessions.length > 0) && (
            <section className="clio-surface p-5 space-y-3 border-violet-200 dark:border-violet-500/30">
              {currentClassSessions.length > 0 && (
                <>
                  <h2 className="inline-flex items-center gap-2 text-base font-bold text-slate-900 dark:text-slate-50">
                    <Gamepad2 size={18} strokeWidth={1.75} className="text-violet-600 dark:text-violet-400" />
                    <span>Активні кімнати ({currentClassSessions.length})</span>
                  </h2>
                  <div className="space-y-2">
                    {currentClassSessions.map((s) => (
                      <div
                        key={s.id}
                        className="p-3.5 rounded-xl bg-violet-50 dark:bg-violet-500/10 border border-violet-200 dark:border-violet-500/30 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div>
                          <div className="text-sm font-bold text-slate-900 dark:text-slate-50">
                            {packTitleByTopic[s.topic_id] || s.topic_id}
                          </div>
                          <div className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                            {s.mode === 'boss' ? 'Спільний Бос теми' : 'Командна вежа'} · PIN:{' '}
                            <span className="font-mono font-bold text-violet-700 dark:text-violet-400">
                              {s.pin_code}
                            </span>{' '}
                            · {s.status === 'playing' ? 'Йде гра' : 'Лобі'}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onStartLive?.(s.id)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold transition"
                        >
                          <ExternalLink size={14} strokeWidth={1.75} />
                          <span>Відкрити екран гри</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {otherClassSessions.length > 0 && (
                <div className={currentClassSessions.length > 0 ? 'pt-1 border-t border-slate-200 dark:border-slate-700' : ''}>
                  <button
                    type="button"
                    aria-expanded={otherRoomsOpen}
                    onClick={() => setOtherRoomsOpen((v) => !v)}
                    className="w-full py-2 flex items-center justify-between gap-2 text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-50 transition"
                  >
                    <span>Інші класи ({otherClassSessions.length} активних)</span>
                    <ChevronDown
                      size={15}
                      strokeWidth={1.75}
                      className={`transition-transform ${otherRoomsOpen ? 'rotate-180' : ''}`}
                    />
                  </button>

                  {otherRoomsOpen && (
                    <div className="space-y-2 pt-2">
                      {otherClassSessions.map((s) => {
                        const roomCls = classById[s.class_id];
                        const roomClassLabel = roomCls
                          ? `${formatGradeLabel(roomCls.grade) || roomCls.name}${shortSubjectTag(roomCls.subject) ? ` · ${shortSubjectTag(roomCls.subject)}` : ''}`
                          : null;
                        return (
                          <div
                            key={s.id}
                            className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3"
                          >
                            <div className="space-y-0.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-bold text-slate-900 dark:text-slate-50">
                                  {packTitleByTopic[s.topic_id] || s.topic_id}
                                </span>
                                {roomClassLabel && (
                                  <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                                    {roomClassLabel}
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-slate-600 dark:text-slate-300">
                                {s.mode === 'boss' ? 'Спільний Бос теми' : 'Командна вежа'} · PIN:{' '}
                                <span className="font-mono font-bold text-violet-700 dark:text-violet-400">
                                  {s.pin_code}
                                </span>{' '}
                                · {s.status === 'playing' ? 'Йде гра' : 'Лобі'}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => onStartLive?.(s.id)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 hover:opacity-90 text-white dark:text-slate-900 text-xs font-semibold transition"
                            >
                              <ExternalLink size={14} strokeWidth={1.75} />
                              <span>Відкрити екран гри</span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {/* Вибір теми для командної гри обраного класу */}
          <section className="clio-surface p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
                Жива гра зі смартфонами учнів
              </h2>
              {!isGloballyControlled && (
                <div className="flex flex-wrap gap-1.5">
                  {classes.map((cls) => {
                    const active = activeClass?.id === cls.id;
                    return (
                      <button
                        key={cls.id}
                        type="button"
                        onClick={() => setSelectedClassId(cls.id)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                          active
                            ? 'bg-emerald-600 dark:bg-emerald-500 border-emerald-600 dark:border-emerald-500 text-white'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {formatGradeLabel(cls.grade) || cls.name}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {!activeClass ? (
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Спочатку створіть клас у підвкладці «Уроки».
              </p>
            ) : packTopicsForActiveClass.length === 0 ? (
              <p className="text-sm text-slate-600 dark:text-slate-300">
                У {formatGradeLabel(activeClass.grade) || activeClass.name} ще немає тем із JSON-уроком. Завантажте JSON-урок у підвкладці «Уроки», щоб запускати ігри.
              </p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-700 border border-slate-200 dark:border-slate-700 rounded-xl">
                {packTopicsForActiveClass.map((topic) => (
                  <div
                    key={topic.id}
                    className="p-4 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 dark:text-slate-50">
                        {topic.sort_order}. {topic.title}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {activeClass.subject}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={startingLiveKey !== null}
                        onClick={() => handleLaunchLiveGame(activeClass, topic, 'boss')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-50 dark:bg-amber-500/15 hover:bg-amber-100 dark:hover:bg-amber-500/25 border border-amber-200 dark:border-amber-500/30 text-amber-700 dark:text-amber-400 text-xs font-semibold transition disabled:opacity-50"
                      >
                        <Swords size={14} strokeWidth={1.75} />
                        <span>
                          {startingLiveKey === `${topic.topic_id}:boss`
                            ? 'Запускаємо…'
                            : 'Спільний Бос'}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={startingLiveKey !== null}
                        onClick={() => handleLaunchLiveGame(activeClass, topic, 'tower')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 dark:bg-violet-500 text-white text-xs font-semibold transition disabled:opacity-50"
                      >
                        <Castle size={14} strokeWidth={1.75} />
                        <span>
                          {startingLiveKey === `${topic.topic_id}:tower`
                            ? 'Запускаємо…'
                            : 'Командна вежа'}
                        </span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Модалка створення нового класу */}
      {createClassModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => !creatingClass && setCreateClassModalOpen(false)}
        >
          <form
            onSubmit={handleCreateClass}
            onClick={(e) => e.stopPropagation()}
            className="clio-surface shadow-xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-50">
                Створити новий клас
              </h3>
              <button
                type="button"
                aria-label="Закрити"
                disabled={creatingClass}
                onClick={() => setCreateClassModalOpen(false)}
                className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
              >
                <X size={16} strokeWidth={1.75} />
              </button>
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Клас
                  </label>
                  <select
                    className={inputCls}
                    value={newClass.grade}
                    onChange={(e) => {
                      const g = Number(e.target.value);
                      setNewClass({ ...newClass, grade: g, name: `${g} клас` });
                    }}
                  >
                    {[5, 6, 7, 8, 9, 10, 11].map((g) => (
                      <option key={g} value={g}>
                        {g} клас
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Предмет
                  </label>
                  <select
                    className={inputCls}
                    value={newClass.subject}
                    onChange={(e) => setNewClass({ ...newClass, subject: e.target.value })}
                  >
                    {CLIO_SUBJECTS.map((subj) => (
                      <option key={subj} value={subj}>
                        {subj}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Назва класу
                </label>
                <input
                  type="text"
                  required
                  className={inputCls}
                  value={newClass.name}
                  onChange={(e) => setNewClass({ ...newClass, name: e.target.value })}
                  placeholder="6 клас"
                />
              </div>

              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                4-значний цифровий код і QR для проєктора будуть згенеровані автоматично.
              </p>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={creatingClass}
                onClick={() => setCreateClassModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Скасувати
              </button>
              <button
                type="submit"
                disabled={creatingClass}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold transition"
              >
                {creatingClass ? 'Створюємо…' : 'Створити клас'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Модалка завантаження JSON-уроку або НМТ-розминки (marker_detector) */}
      {(jsonModalClass || jsonModalMode === 'warmup') && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleUploadJsonPack}
            className="clio-surface shadow-xl max-w-xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="inline-flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-slate-50">
                  <Upload
                    size={18}
                    strokeWidth={1.75}
                    className={
                      jsonModalMode === 'warmup'
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }
                  />
                  <span>
                    {jsonModalMode === 'warmup'
                      ? 'Завантажити JSON-розминку (НМТ)'
                      : 'Завантажити JSON-урок'}
                  </span>
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                  {jsonModalMode === 'warmup'
                    ? 'Формати marker_detector, visual_sniper або logic_pairs: клас (5–11) та предмет беруться автоматично з meta.'
                    : `Клас: ${formatGradeLabel(jsonModalClass.grade) || jsonModalClass.name} (${jsonModalClass.subject})`}
                </p>
              </div>
              <button
                type="button"
                aria-label="Закрити"
                onClick={() => {
                  setJsonModalClass(null);
                  setJsonModalMode('lesson');
                }}
                className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
              >
                <X size={16} strokeWidth={1.75} />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Виберіть .json файл із комп’ютера:
              </label>
              <input
                type="file"
                accept=".json,application/json"
                onChange={handleJsonFilePick}
                className="block w-full text-xs text-slate-600 dark:text-slate-300 file:mr-3 file:py-2 file:px-3.5 file:rounded-xl file:border file:border-slate-300 dark:file:border-slate-600 file:bg-slate-100 dark:file:bg-slate-700 file:text-slate-800 dark:file:text-slate-100 file:font-semibold"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Або вставте JSON-текст пакета:
              </label>
              <textarea
                rows={8}
                required
                value={jsonText}
                onChange={(e) => {
                  setJsonText(e.target.value);
                  setJsonError('');
                }}
                placeholder={
                  jsonModalMode === 'warmup'
                    ? '{"meta":{"id":"...","type":"marker_detector" | "visual_sniper" | "logic_pairs","grade":11,"title":"..."},...}'
                    : '{"meta":{"id":"hist6-p1","title":"..."},"warmup":{...},...}'
                }
                className={`${inputCls} font-mono text-xs`}
              />
            </div>

            {jsonError && (
              <div className="flex items-start gap-2 text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 rounded-xl p-3">
                <AlertCircle size={15} strokeWidth={1.75} className="shrink-0 mt-0.5" />
                <span>{jsonError}</span>
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setJsonModalClass(null);
                  setJsonModalMode('lesson');
                }}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Скасувати
              </button>
              <button
                type="submit"
                disabled={uploadingJson}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold transition"
              >
                {uploadingJson
                  ? 'Зберігаємо…'
                  : jsonModalMode === 'warmup'
                    ? 'Зберегти розминку'
                    : 'Зберегти урок у клас'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Модалка підтвердження безпечного видалення класу */}
      {deleteClassTarget && (() => {
        const studentCount = (studentsByClass[deleteClassTarget.id] || []).length;
        const label = `${formatGradeLabel(deleteClassTarget.grade) || deleteClassTarget.name} · ${deleteClassTarget.subject}`;
        return (
          <div
            className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label={`Видалити «${label}»`}
            onClick={() => !deletingClass && setDeleteClassTarget(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="clio-surface shadow-xl max-w-md w-full p-6 space-y-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 flex items-center justify-center shrink-0">
                    <Trash2 size={18} strokeWidth={1.75} className="text-rose-600 dark:text-rose-400" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">
                      Видалити «{label}»?
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                      {studentCount > 0
                        ? `У цьому класі є ${studentCount} учнів. Разом із класом буде видалено їхні прив'язки та дані цього класу.`
                        : 'Клас порожній, його можна безпечно видалити.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Закрити"
                  disabled={deletingClass}
                  onClick={() => setDeleteClassTarget(null)}
                  className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 shrink-0"
                >
                  <X size={16} strokeWidth={1.75} />
                </button>
              </div>

              {deleteClassError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 rounded-xl p-3"
                >
                  <AlertCircle size={15} strokeWidth={1.75} className="shrink-0 mt-0.5" />
                  <span>{deleteClassError}</span>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={deletingClass}
                  onClick={() => setDeleteClassTarget(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 transition"
                >
                  Скасувати
                </button>
                <button
                  type="button"
                  disabled={deletingClass}
                  onClick={handleDeleteClass}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-semibold transition"
                >
                  {deletingClass ? 'Видаляємо…' : 'Видалити клас'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {qrClass && <ProjectorQrModal cls={qrClass} onClose={() => setQrClass(null)} />}

      {accessModalTopic && (
        <TopicAccessModal
          topic={accessModalTopic.topic}
          students={accessModalTopic.students}
          onSaved={(updated) => {
            setTopicsByClass((prev) => ({
              ...prev,
              [updated.class_id]: (prev[updated.class_id] || []).map((t) =>
                t.id === updated.id ? updated : t
              ),
            }));
            setAccessModalTopic(null);
            flashNotice(`Налаштування доступу для «${updated.title}» збережено.`);
          }}
          onClose={() => setAccessModalTopic(null)}
        />
      )}

      {mediaModalTopic && (
        <LessonMediaModal
          topicId={mediaModalTopic.topicId}
          topicTitle={mediaModalTopic.title}
          onClose={() => setMediaModalTopic(null)}
        />
      )}
    </div>
  );
}
