import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Castle,
  Check,
  CheckCircle2,
  Clock,
  Dices,
  Eye,
  Gamepad2,
  ImagePlus,
  KeyRound,
  Lock,
  Monitor,
  MoreHorizontal,
  Mountain,
  Pencil,
  Plus,
  QrCode,
  SlidersHorizontal,
  Swords,
  Target,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { CLIO_SUBJECTS, formatGradeLabel, generateJoinCode } from '../lib/clioSession';
import { parseAndValidateLessonPack } from '../lib/lessonPack';
import { extractLiveQuestions, generateLivePin } from '../lib/liveGame';
import ProjectorQrModal from './ProjectorQrModal';
import TopicAccessModal from './TopicAccessModal';
import LessonMediaModal from './LessonMediaModal';

const TRACK_LABELS = { basic: 'Базовий', standard: 'Стандарт', pro: 'Профі' };

function shortSubjectTag(subject) {
  const s = String(subject || '').trim();
  if (!s) return '';
  if (s === 'Історія України') return 'Іст. Укр.';
  if (s === 'Всесвітня історія') return 'Всесв.';
  if (s === 'Громадянська освіта') return 'Гром. осв.';
  return s;
}

export default function TeacherClassesTab({ teacherId, onOpenProjector, onStartLive }) {
  const [classes, setClasses] = useState([]);
  const [topicsByClass, setTopicsByClass] = useState({});
  const [studentsByClass, setStudentsByClass] = useState({});
  const [packTopicIds, setPackTopicIds] = useState(() => new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Вибір активного класу та підвкладки
  const [selectedClassId, setSelectedClassId] = useState('');
  const [subTab, setSubTab] = useState('topics'); // 'topics' | 'students'

  // Модалка створення класу
  const [createClassModalOpen, setCreateClassModalOpen] = useState(false);
  const [newClass, setNewClass] = useState({ name: '6 клас', grade: 6, subject: CLIO_SUBJECTS[0] });
  const [creatingClass, setCreatingClass] = useState(false);

  // Редагування 4-значного коду класу
  const [editingCodeClassId, setEditingCodeClassId] = useState(null);
  const [customCodeInput, setCustomCodeInput] = useState('');
  const [savingCode, setSavingCode] = useState(false);

  // Стан для тем, учнів, меню «•••» і модалок
  const [openMenuTopicId, setOpenMenuTopicId] = useState(null);
  const [addingTopicFor, setAddingTopicFor] = useState(null);
  const [topicForm, setTopicForm] = useState({ topic_id: '', title: '', sort_order: 1 });
  const [jsonModalClass, setJsonModalClass] = useState(null);
  const [jsonText, setJsonText] = useState('');
  const [jsonError, setJsonError] = useState('');
  const [uploadingJson, setUploadingJson] = useState(false);
  const [confirmDeleteStudent, setConfirmDeleteStudent] = useState(null);
  const [confirmDeleteTopic, setConfirmDeleteTopic] = useState(null);
  const [accessModalTopic, setAccessModalTopic] = useState(null); // { topic, students }
  const [mediaModalTopic, setMediaModalTopic] = useState(null); // { topicId, title }
  const [liveModalTopic, setLiveModalTopic] = useState(null); // { classId, topicId, title }
  const [startingLive, setStartingLive] = useState(false);
  const [qrClass, setQrClass] = useState(null);

  function flashNotice(text) {
    setNotice(text);
    setTimeout(() => setNotice((prev) => (prev === text ? '' : prev)), 3000);
  }

  async function loadAll() {
    setLoading(true);
    setError('');
    try {
      const { data: clsData, error: clsErr } = await supabase
        .from('clio_classes')
        .select('id, teacher_id, name, grade, subject, join_code')
        .eq('teacher_id', teacherId)
        .order('grade', { ascending: true });

      if (clsErr) throw clsErr;
      const list = clsData || [];
      setClasses(list);
      setSelectedClassId((prev) =>
        prev && list.some((c) => c.id === prev) ? prev : list[0]?.id || ''
      );

      if (list.length === 0) {
        setTopicsByClass({});
        setStudentsByClass({});
        setLoading(false);
        return;
      }

      const ids = list.map((c) => c.id);
      const [tRes, sRes, pRes] = await Promise.all([
        supabase
          .from('clio_topic_access')
          .select('id, class_id, topic_id, title, sort_order, is_unlocked, track_level, target_student_ids')
          .in('class_id', ids)
          .order('sort_order', { ascending: true }),
        supabase
          .from('clio_students')
          .select('id, class_id, display_name, pin_set, pin_locked_until, session_version, elevation_m')
          .in('class_id', ids)
          .order('display_name', { ascending: true }),
        supabase.from('clio_lesson_packs').select('topic_id'),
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
      setPackTopicIds(new Set((pRes.data || []).map((p) => p.topic_id)));
    } catch (e) {
      setError(e.message || 'Не вдалося завантажити класи.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (teacherId) loadAll();
  }, [teacherId]);

  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === 'Escape') {
        setOpenMenuTopicId(null);
        setEditingCodeClassId(null);
        if (createClassModalOpen && !creatingClass) setCreateClassModalOpen(false);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [createClassModalOpen, creatingClass]);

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
      setSubTab('topics');
      setCreateClassModalOpen(false);
      setNewClass({ name: `${newClass.grade} клас`, grade: newClass.grade, subject: newClass.subject });
      flashNotice(`Клас «${formatGradeLabel(data.grade) || data.name}» створено! Код: ${data.join_code}`);
    } catch (e) {
      setError(e.message || 'Не вдалося створити клас.');
    } finally {
      setCreatingClass(false);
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
          setError(`Код ${clean} уже використовується іншим класом. Оберіть інший.`);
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
    } catch (e) {
      setError(e.message || 'Не вдалося оновити код класу.');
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
      flashNotice(`Код класу «${formatGradeLabel(cls.grade) || cls.name}» оновлено: ${nextCode}`);
    } catch (e) {
      setError(e.message || 'Не вдалося змінити код класу.');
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
    if (!jsonModalClass) return;
    setJsonError('');
    const validated = parseAndValidateLessonPack(jsonText);
    if (!validated.ok) {
      setJsonError(validated.error);
      return;
    }
    const { pack } = validated;
    const topicId = String(pack.meta.id).trim();
    const title = String(pack.meta.title).trim();

    setUploadingJson(true);
    try {
      const { error: packErr } = await supabase
        .from('clio_lesson_packs')
        .upsert(
          {
            topic_id: topicId,
            title,
            grade: pack.meta.grade ?? jsonModalClass.grade,
            subject: pack.meta.subject ?? jsonModalClass.subject,
            pack_json: pack,
          },
          { onConflict: 'topic_id' }
        );

      if (packErr) throw packErr;

      // Автоматично додаємо тему в clio_topic_access для цього класу (якщо ще немає)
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

      setPackTopicIds((prev) => new Set([...prev, topicId]));
      setJsonModalClass(null);
      setJsonText('');
      flashNotice(`JSON-урок «${title}» завантажено (тема поки закрита — відкрийте на уроці).`);
    } catch (err) {
      setJsonError(err.message || 'Не вдалося зберегти JSON-урок.');
    } finally {
      setUploadingJson(false);
    }
  }

  async function handleLaunchLiveGame(mode) {
    if (!liveModalTopic) return;
    setStartingLive(true);
    setError('');
    try {
      const { data: packRow } = await supabase
        .from('clio_lesson_packs')
        .select('pack_json')
        .eq('topic_id', liveModalTopic.topicId)
        .maybeSingle();

      const qList = extractLiveQuestions(packRow?.pack_json);
      const bossMaxHp = Math.max(5, qList.length) * 100;

      // Генеруємо унікальний чистий 4-значний PIN серед активних сесій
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
          class_id: liveModalTopic.classId,
          topic_id: liveModalTopic.topicId,
          mode,
          pin_code: String(pinCode).replace(/\D/g, '').trim(),
          status: 'lobby',
          boss_max_hp: bossMaxHp,
          boss_hp: bossMaxHp,
        })
        .select('id, pin_code, status')
        .single();

      if (lErr) throw lErr;
      setLiveModalTopic(null);
      onStartLive?.(liveSession.id);
    } catch (e) {
      setError(e.message || 'Не вдалося запустити живу гру.');
    } finally {
      setStartingLive(false);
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
      flashNotice(`Тему «${data.title}» додано (поки закрита).`);
    } catch (e) {
      setError(e.message || 'Не вдалося додати тему.');
    }
  }

  async function toggleTopicUnlock(topic) {
    const nextVal = !topic.is_unlocked;
    // Оптимістичне оновлення для миттєвого відгуку тумблера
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
      // Відкочуємо стан у разі помилки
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
  }

  async function handleResetPin(student) {
    setError('');
    const nextVersion = Number(student.session_version || 1) + 1;
    const { error: updErr } = await supabase
      .from('clio_students')
      .update({
        pin_hash: null,
        pin_set: false,
        pin_failed_attempts: 0,
        pin_locked_until: null,
        session_version: nextVersion,
      })
      .eq('id', student.id);

    if (updErr) {
      setError(updErr.message);
      return;
    }
    setStudentsByClass((prev) => ({
      ...prev,
      [student.class_id]: (prev[student.class_id] || []).map((s) =>
        s.id === student.id
          ? { ...s, pin_set: false, pin_locked_until: null, session_version: nextVersion }
          : s
      ),
    }));
    flashNotice(`PIN для учня ${student.display_name} скинуто, старі сесії вимкнено — дитина задасть нові 4 цифри.`);
  }

  async function handleDeleteStudent(student) {
    setError('');
    const { error: delErr } = await supabase.from('clio_students').delete().eq('id', student.id);
    if (delErr) {
      setError(delErr.message);
      return;
    }
    setStudentsByClass((prev) => ({
      ...prev,
      [student.class_id]: (prev[student.class_id] || []).filter((s) => s.id !== student.id),
    }));
    setConfirmDeleteStudent(null);
    flashNotice(`Учня ${student.display_name} видалено зі списку.`);
  }

  const input =
    'w-full px-3 py-2 text-sm rounded-xl bg-[#060E0B] text-emerald-50 placeholder:text-emerald-200/40 border border-emerald-500/20 focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400/40 transition';

  return (
    <div className="space-y-4">
      {error && (
        <div
          role="alert"
          className="p-3.5 rounded-2xl text-sm text-rose-200 bg-rose-950/60 border border-rose-500/30 flex items-center justify-between gap-2"
        >
          <span className="inline-flex items-center gap-2">
            <AlertCircle size={16} strokeWidth={1.75} className="text-rose-400 shrink-0" />
            <span>{error}</span>
          </span>
          <button
            type="button"
            aria-label="Закрити помилку"
            onClick={() => setError('')}
            className="text-rose-300 hover:text-rose-100 p-1"
          >
            <X size={15} strokeWidth={1.75} />
          </button>
        </div>
      )}
      {notice && (
        <div className="p-3.5 rounded-2xl text-sm text-emerald-200 bg-emerald-950/60 border border-emerald-500/30 font-medium inline-flex items-center gap-2 w-full">
          <CheckCircle2 size={16} strokeWidth={1.75} className="text-emerald-400 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Верхній рядок: пігулки класів + кнопка «+ Новий клас» */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          {!loading &&
            classes.map((cls) => {
              const label = formatGradeLabel(cls.grade) || cls.name;
              const pillText =
                gradeCounts[cls.grade] > 1 && cls.subject
                  ? `${label} • ${shortSubjectTag(cls.subject)}`
                  : label;
              const active = activeClass?.id === cls.id;
              return (
                <button
                  key={cls.id}
                  type="button"
                  onClick={() => {
                    setSelectedClassId(cls.id);
                    setOpenMenuTopicId(null);
                    setEditingCodeClassId(null);
                    setAddingTopicFor(null);
                    setConfirmDeleteTopic(null);
                    setConfirmDeleteStudent(null);
                  }}
                  className={`px-4 py-2 rounded-full text-xs sm:text-sm font-bold border transition ${
                    active
                      ? 'bg-amber-400 border-amber-300 text-[#060E0B] shadow-sm'
                      : 'bg-[#08130F] border-emerald-500/15 text-emerald-100 hover:border-emerald-500/35 hover:text-white'
                  }`}
                >
                  {pillText}
                </button>
              );
            })}
        </div>

        <button
          type="button"
          onClick={() => {
            setNewClass({ name: '6 клас', grade: 6, subject: CLIO_SUBJECTS[0] });
            setCreateClassModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#060E0B] text-xs sm:text-sm font-bold transition shadow-sm shrink-0"
        >
          <Plus size={16} strokeWidth={2} />
          <span>Новий клас</span>
        </button>
      </div>

      {/* Активний клас */}
      {loading ? (
        <div className="clio-dark-card p-8 text-center text-sm text-emerald-200/75">
          Завантажуємо класи…
        </div>
      ) : !activeClass ? (
        <div className="clio-dark-card p-8 text-center space-y-3">
          <p className="text-sm text-emerald-200/75">
            Поки що немає створених класів. Натисніть «Новий клас», щоб отримати 4-значний код і QR для проєктора.
          </p>
          <button
            type="button"
            onClick={() => setCreateClassModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#060E0B] text-xs font-bold transition"
          >
            <Plus size={15} strokeWidth={2} />
            <span>Новий клас</span>
          </button>
        </div>
      ) : (() => {
        const cls = activeClass;
        const topics = topicsByClass[cls.id] || [];
        const students = studentsByClass[cls.id] || [];
        const classDisplayTitle = formatGradeLabel(cls.grade) || cls.name;
        const isEditingCode = editingCodeClassId === cls.id;

        return (
          <section className="clio-dark-card p-5 space-y-5">
            {/* Компактна шапка обраного класу */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-emerald-500/15">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-editorial text-xl sm:text-2xl font-bold text-white">
                    {classDisplayTitle}
                  </h2>

                  {!isEditingCode ? (
                    <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-amber-400/12 border border-amber-400/30">
                      <span className="text-[11px] font-medium text-amber-200/80">Код:</span>
                      <span className="text-xs font-mono font-extrabold text-amber-300 tracking-wider">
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
                        className="ml-0.5 text-amber-300 hover:text-amber-100 p-0.5 rounded hover:bg-amber-400/15 transition"
                      >
                        <Pencil size={12} strokeWidth={1.75} />
                      </button>
                    </div>
                  ) : (
                    <div className="inline-flex flex-wrap items-center gap-1.5 px-2.5 py-1 rounded-2xl bg-[#08130F] border border-amber-400/40">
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
                        className="w-16 px-2 py-0.5 text-xs font-mono font-bold text-center rounded-lg border border-amber-400/40 bg-[#060E0B] text-amber-300 focus:outline-none focus:ring-1 focus:ring-amber-400"
                        placeholder="0000"
                        aria-label="Новий 4-значний код класу"
                      />
                      <button
                        type="button"
                        disabled={savingCode || customCodeInput.length !== 4}
                        onClick={() => handleSaveCustomCode(cls)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-[#060E0B] text-[11px] font-bold"
                      >
                        <Check size={12} strokeWidth={2} />
                        <span>Зберегти</span>
                      </button>
                      <button
                        type="button"
                        disabled={savingCode}
                        onClick={() => handleRegenerateCode(cls)}
                        title="Згенерувати випадкові 4 цифри"
                        aria-label="Згенерувати випадкові 4 цифри"
                        className="p-1 rounded-lg bg-[#0D1915] border border-emerald-500/20 hover:bg-emerald-500/15 text-amber-300"
                      >
                        <Dices size={14} strokeWidth={1.75} />
                      </button>
                      <button
                        type="button"
                        aria-label="Скасувати"
                        onClick={() => setEditingCodeClassId(null)}
                        className="p-1 rounded-lg text-emerald-200/70 hover:text-white"
                      >
                        <X size={14} strokeWidth={1.75} />
                      </button>
                    </div>
                  )}
                </div>

                <div className="text-xs text-emerald-200/75">{cls.subject}</div>
              </div>

              <button
                type="button"
                onClick={() => setQrClass(cls)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#060E0B] text-xs sm:text-sm font-bold transition shadow-sm"
              >
                <QrCode size={16} strokeWidth={1.75} />
                <span>Показати QR на проєктор</span>
              </button>
            </div>

            {/* 2 підвкладки: Теми (N) / Учні та PIN (N) */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex p-1 rounded-2xl bg-[#08130F] border border-emerald-500/15 gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setSubTab('topics');
                    setOpenMenuTopicId(null);
                  }}
                  className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition ${
                    subTab === 'topics'
                      ? 'bg-emerald-500/20 text-emerald-50 border border-emerald-400/25'
                      : 'text-emerald-200/75 hover:text-emerald-50 border border-transparent'
                  }`}
                >
                  <BookOpen size={15} strokeWidth={1.75} />
                  <span>Теми ({topics.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSubTab('students');
                    setOpenMenuTopicId(null);
                  }}
                  className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition ${
                    subTab === 'students'
                      ? 'bg-emerald-500/20 text-emerald-50 border border-emerald-400/25'
                      : 'text-emerald-200/75 hover:text-emerald-50 border border-transparent'
                  }`}
                >
                  <Users size={15} strokeWidth={1.75} />
                  <span>Учні та PIN ({students.length})</span>
                </button>
              </div>

              {subTab === 'topics' && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setJsonModalClass(cls);
                      setJsonText('');
                      setJsonError('');
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/30 text-emerald-200 text-xs font-bold transition"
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
                          topic_id: `topic-${cls.grade}-${topics.length + 1}`,
                          title: '',
                          sort_order: topics.length + 1,
                        });
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#08130F] hover:bg-emerald-500/10 border border-emerald-500/20 text-emerald-100 text-xs font-bold transition"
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
              )}
            </div>

            {/* Підвкладка 1: Теми */}
            {subTab === 'topics' ? (
              <div className="space-y-3">
                {addingTopicFor === cls.id && (
                  <form
                    onSubmit={(e) => handleAddTopic(e, cls.id)}
                    className="p-4 rounded-2xl bg-[#08130F] border border-amber-400/30 grid sm:grid-cols-6 gap-2.5 items-end"
                  >
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-emerald-200/75 mb-1">
                        Код теми (topic_id)
                      </label>
                      <input
                        required
                        className={input}
                        value={topicForm.topic_id}
                        onChange={(e) => setTopicForm({ ...topicForm, topic_id: e.target.value })}
                        placeholder="topic-6-1"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="block text-[11px] font-semibold text-emerald-200/75 mb-1">
                        Назва теми
                      </label>
                      <input
                        required
                        className={input}
                        value={topicForm.title}
                        onChange={(e) => setTopicForm({ ...topicForm, title: e.target.value })}
                        placeholder="Напр. Первісні люди на території України"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-emerald-200/75 mb-1">
                        Порядок
                      </label>
                      <input
                        type="number"
                        min={1}
                        className={input}
                        value={topicForm.sort_order}
                        onChange={(e) =>
                          setTopicForm({ ...topicForm, sort_order: Number(e.target.value) })
                        }
                      />
                    </div>
                    <div className="sm:col-span-6 flex justify-end">
                      <button
                        type="submit"
                        className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#060E0B] text-xs font-bold transition"
                      >
                        Зберегти тему
                      </button>
                    </div>
                  </form>
                )}

                {topics.length === 0 ? (
                  <p className="text-xs text-emerald-200/60 py-4 text-center">
                    Ще не додано жодної теми. Завантажте JSON-урок або додайте тему вручну.
                  </p>
                ) : (
                  <div className="relative divide-y divide-emerald-500/10 border border-emerald-500/15 rounded-2xl bg-[#08130F]">
                    {openMenuTopicId && (
                      <div
                        className="fixed inset-0 z-20"
                        onClick={() => setOpenMenuTopicId(null)}
                        aria-hidden="true"
                      />
                    )}
                    {topics.map((topic) => {
                      const hasPack = packTopicIds.has(topic.topic_id);
                      const isMenuOpen = openMenuTopicId === topic.id;
                      return (
                        <div
                          key={topic.id}
                          className="px-4 py-3 flex flex-wrap items-center justify-between gap-2.5 hover:bg-emerald-500/5 transition"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-semibold text-emerald-50 truncate">
                              <span className="text-emerald-200/50 mr-1.5 font-mono">{topic.sort_order}.</span>
                              {topic.title}
                            </div>
                            {(topic.track_level && topic.track_level !== 'standard') ||
                            Array.isArray(topic.target_student_ids) ? (
                              <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                {topic.track_level && topic.track_level !== 'standard' && (
                                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-300 border border-sky-500/30 font-semibold">
                                    {TRACK_LABELS[topic.track_level] || topic.track_level}
                                  </span>
                                )}
                                {Array.isArray(topic.target_student_ids) && (
                                  <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-amber-400/15 text-amber-300 border border-amber-400/30 font-semibold">
                                    <Target size={11} strokeWidth={1.75} />
                                    <span>Учнів: {topic.target_student_ids.length}</span>
                                  </span>
                                )}
                              </div>
                            ) : null}
                          </div>

                          {confirmDeleteTopic === topic.id ? (
                            <div className="flex items-center gap-1.5 bg-rose-950/60 border border-rose-500/30 rounded-xl px-2.5 py-1">
                              <span className="text-[11px] font-semibold text-rose-200">
                                Видалити тему?
                              </span>
                              <button
                                type="button"
                                onClick={() => handleDeleteTopic(topic)}
                                className="px-2 py-0.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold"
                              >
                                Так
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteTopic(null)}
                                className="px-2 py-0.5 rounded-lg bg-[#0D1915] border border-emerald-500/20 text-emerald-100 text-[11px] font-semibold"
                              >
                                Ні
                              </button>
                            </div>
                          ) : (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => toggleTopicUnlock(topic)}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition ${
                                  topic.is_unlocked
                                    ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300 hover:bg-emerald-500/25'
                                    : 'bg-[#0D1915] border-emerald-500/15 text-emerald-200/65 hover:text-emerald-100'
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

                              {hasPack && onStartLive && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setLiveModalTopic({
                                      classId: cls.id,
                                      topicId: topic.topic_id,
                                      title: topic.title,
                                    })
                                  }
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/30 text-amber-300 text-xs font-bold transition"
                                >
                                  <Gamepad2 size={14} strokeWidth={1.75} />
                                  <span>Жива гра</span>
                                </button>
                              )}

                              {hasPack && onOpenProjector && (
                                <button
                                  type="button"
                                  onClick={() => onOpenProjector(topic.topic_id)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#060E0B] text-xs font-bold transition"
                                >
                                  <Monitor size={14} strokeWidth={1.75} />
                                  <span>На проєктор (16:9)</span>
                                </button>
                              )}

                              {/* Меню додаткових дій */}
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
                                  className="p-1.5 rounded-xl bg-[#0D1915] hover:bg-emerald-500/15 border border-emerald-500/20 text-emerald-100 transition"
                                >
                                  <MoreHorizontal size={16} strokeWidth={1.75} />
                                </button>

                                {isMenuOpen && (
                                  <div
                                    role="menu"
                                    className="absolute right-0 mt-1.5 w-52 rounded-2xl bg-[#0D1915] border border-emerald-500/25 shadow-2xl z-30 py-1.5"
                                  >
                                    <button
                                      type="button"
                                      role="menuitem"
                                      onClick={() => {
                                        setOpenMenuTopicId(null);
                                        setAccessModalTopic({ topic, students });
                                      }}
                                      className="w-full px-3.5 py-2 text-left text-xs font-semibold text-emerald-100 hover:bg-emerald-500/10 flex items-center gap-2"
                                    >
                                      <SlidersHorizontal size={14} strokeWidth={1.75} className="text-emerald-400" />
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
                                        className="w-full px-3.5 py-2 text-left text-xs font-semibold text-emerald-100 hover:bg-emerald-500/10 flex items-center gap-2"
                                      >
                                        <ImagePlus size={14} strokeWidth={1.75} className="text-amber-400" />
                                        <span>Додати фото</span>
                                      </button>
                                    )}
                                    <div className="my-1 border-t border-emerald-500/15" />
                                    <button
                                      type="button"
                                      role="menuitem"
                                      onClick={() => {
                                        setOpenMenuTopicId(null);
                                        setConfirmDeleteTopic(topic.id);
                                      }}
                                      className="w-full px-3.5 py-2 text-left text-xs font-semibold text-rose-300 hover:bg-rose-950/50 flex items-center gap-2"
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
              </div>
            ) : (
              /* Підвкладка 2: Учні та PIN */
              <div className="space-y-2.5">
                {students.length === 0 ? (
                  <p className="text-xs text-emerald-200/60 py-4 text-center">
                    Учні з’являться тут автоматично, щойно зайдуть за QR-кодом або кодом {cls.join_code}.
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-2xl border border-emerald-500/15 bg-[#08130F]">
                    <div className="divide-y divide-emerald-500/10 min-w-[460px]">
                      {students.map((st) => {
                        const isLocked =
                          st.pin_locked_until &&
                          new Date(st.pin_locked_until).getTime() > Date.now();
                        return (
                          <div
                            key={st.id}
                            className="px-4 py-3 flex items-center justify-between gap-2.5 hover:bg-emerald-500/5 transition"
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-semibold text-emerald-50">
                                {st.display_name}
                              </span>
                              {isLocked ? (
                                <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-rose-950/60 text-rose-300 border border-rose-500/30 font-semibold">
                                  <Lock size={11} strokeWidth={1.75} />
                                  <span>Заблоковано</span>
                                </span>
                              ) : st.pin_set ? (
                                <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-semibold">
                                  <CheckCircle2 size={11} strokeWidth={1.75} />
                                  <span>PIN задано</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-amber-400/15 text-amber-300 border border-amber-400/30 font-semibold">
                                  <Clock size={11} strokeWidth={1.75} />
                                  <span>Очікує PIN</span>
                                </span>
                              )}
                              <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-[#060E0B] border border-emerald-500/20 text-emerald-200 font-mono font-bold">
                                <Mountain size={11} strokeWidth={1.75} className="text-amber-400" />
                                <span>{Number(st.elevation_m ?? 0)} м</span>
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleResetPin(st)}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#0D1915] hover:bg-emerald-500/15 border border-emerald-500/20 text-emerald-100 text-xs font-semibold transition"
                              >
                                <KeyRound size={13} strokeWidth={1.75} className="text-amber-400" />
                                <span>Скинути PIN</span>
                              </button>

                              {confirmDeleteStudent === st.id ? (
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteStudent(st)}
                                    className="px-2.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold"
                                  >
                                    Так
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteStudent(null)}
                                    className="px-2 py-1.5 rounded-xl bg-[#0D1915] border border-emerald-500/20 text-emerald-100 text-xs font-semibold"
                                  >
                                    Ні
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteStudent(st.id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-950/50 hover:bg-rose-900/60 border border-rose-500/30 text-rose-300 text-xs font-semibold transition"
                                >
                                  <Trash2 size={13} strokeWidth={1.75} />
                                  <span>Видалити</span>
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>
        );
      })()}

      {/* Модальне вікно створення нового класу */}
      {createClassModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => !creatingClass && setCreateClassModalOpen(false)}
        >
          <form
            onSubmit={handleCreateClass}
            onClick={(e) => e.stopPropagation()}
            className="clio-dark-card border-emerald-500/25 shadow-2xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-editorial text-lg font-bold text-white">
                Створити новий клас
              </h3>
              <button
                type="button"
                aria-label="Закрити"
                disabled={creatingClass}
                onClick={() => setCreateClassModalOpen(false)}
                className="p-1.5 rounded-xl bg-[#08130F] hover:bg-emerald-500/15 border border-emerald-500/15 text-emerald-200 transition"
              >
                <X size={16} strokeWidth={1.75} />
              </button>
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-emerald-200/75 mb-1">Клас</label>
                  <select
                    className={input}
                    value={newClass.grade}
                    onChange={(e) => {
                      const g = Number(e.target.value);
                      setNewClass({ ...newClass, grade: g, name: `${g} клас` });
                    }}
                  >
                    {[5, 6, 7, 8, 9, 10, 11].map((g) => (
                      <option key={g} value={g} className="bg-[#0D1915]">
                        {g} клас
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-emerald-200/75 mb-1">Предмет</label>
                  <select
                    className={input}
                    value={newClass.subject}
                    onChange={(e) => setNewClass({ ...newClass, subject: e.target.value })}
                  >
                    {CLIO_SUBJECTS.map((subj) => (
                      <option key={subj} value={subj} className="bg-[#0D1915]">
                        {subj}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-emerald-200/75 mb-1">
                  Назва класу
                </label>
                <input
                  type="text"
                  required
                  className={input}
                  value={newClass.name}
                  onChange={(e) => setNewClass({ ...newClass, name: e.target.value })}
                  placeholder="6 клас"
                />
              </div>

              <p className="text-[11px] text-emerald-200/60">
                4-значний цифровий код і QR для проєктора будуть згенеровані автоматично.
              </p>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={creatingClass}
                onClick={() => setCreateClassModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-[#08130F] border border-emerald-500/15 text-xs font-semibold text-emerald-100"
              >
                Скасувати
              </button>
              <button
                type="submit"
                disabled={creatingClass}
                className="px-5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-[#060E0B] text-xs font-bold transition shadow-sm"
              >
                {creatingClass ? 'Створюємо…' : 'Створити клас'}
              </button>
            </div>
          </form>
        </div>
      )}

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

      {liveModalTopic && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => !startingLive && setLiveModalTopic(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="clio-dark-card border-emerald-500/25 shadow-2xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="inline-flex items-center gap-2 font-editorial text-lg font-bold text-white">
                  <Gamepad2 size={19} strokeWidth={1.75} className="text-amber-400" />
                  <span>Оберіть режим живої гри</span>
                </h3>
                <p className="text-xs text-emerald-200/75 mt-0.5">{liveModalTopic.title}</p>
              </div>
              <button
                type="button"
                aria-label="Закрити"
                disabled={startingLive}
                onClick={() => setLiveModalTopic(null)}
                className="p-1.5 rounded-xl bg-[#08130F] hover:bg-emerald-500/15 border border-emerald-500/15 text-emerald-200 transition"
              >
                <X size={16} strokeWidth={1.75} />
              </button>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                disabled={startingLive}
                onClick={() => handleLaunchLiveGame('boss')}
                className="w-full p-4 rounded-2xl border border-amber-400/35 bg-amber-400/10 hover:bg-amber-400/18 text-left space-y-1 transition"
              >
                <div className="inline-flex items-center gap-2 font-editorial text-base font-bold text-amber-300">
                  <Swords size={18} strokeWidth={1.75} />
                  <span>Спільний Бос теми</span>
                </div>
                <p className="text-xs text-emerald-100/80">
                  Увесь клас об’єднується в одну команду й правильними відповідями знімає HP у Боса на проєкторі.
                </p>
              </button>

              <button
                type="button"
                disabled={startingLive}
                onClick={() => handleLaunchLiveGame('tower')}
                className="w-full p-4 rounded-2xl border border-emerald-400/35 bg-emerald-500/10 hover:bg-emerald-500/18 text-left space-y-1 transition"
              >
                <div className="inline-flex items-center gap-2 font-editorial text-base font-bold text-emerald-300">
                  <Castle size={18} strokeWidth={1.75} />
                  <span>Командна вежа</span>
                </div>
                <p className="text-xs text-emerald-100/80">
                  Учні автоматично діляться на 3 команди (червоні, сині, зелені), і кожна правильна відповідь додає поверх їхній вежі.
                </p>
              </button>
            </div>

            {startingLive && (
              <p className="text-xs text-center text-emerald-200/75">Створюємо кімнату живої гри…</p>
            )}
          </div>
        </div>
      )}

      {/* Модальне вікно завантаження JSON-уроку */}
      {jsonModalClass && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleUploadJsonPack}
            className="clio-dark-card border-emerald-500/25 shadow-2xl max-w-xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="inline-flex items-center gap-2 font-editorial text-lg font-bold text-white">
                  <Upload size={18} strokeWidth={1.75} className="text-amber-400" />
                  <span>Завантажити JSON-урок</span>
                </h3>
                <p className="text-xs text-emerald-200/75 mt-0.5">
                  Клас: {jsonModalClass.name} ({jsonModalClass.subject})
                </p>
              </div>
              <button
                type="button"
                aria-label="Закрити"
                onClick={() => setJsonModalClass(null)}
                className="p-1.5 rounded-xl bg-[#08130F] hover:bg-emerald-500/15 border border-emerald-500/15 text-emerald-200 transition"
              >
                <X size={16} strokeWidth={1.75} />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-emerald-200/75">
                Виберіть .json файл із комп’ютера:
              </label>
              <input
                type="file"
                accept=".json,application/json"
                onChange={handleJsonFilePick}
                className="block w-full text-xs text-emerald-200/80 file:mr-3 file:py-2 file:px-3.5 file:rounded-xl file:border file:border-emerald-500/25 file:bg-[#08130F] file:text-emerald-100 file:font-bold hover:file:bg-emerald-950/60"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-emerald-200/75">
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
                placeholder='{"meta":{"id":"hist6-p1","title":"..."},"warmup":{...},...}'
                className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-emerald-500/20 bg-[#060E0B] text-emerald-50 placeholder:text-emerald-200/35 focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400/40"
              />
            </div>

            {jsonError && (
              <div className="flex items-start gap-2 text-xs text-rose-200 bg-rose-950/60 border border-rose-500/30 rounded-xl p-3">
                <AlertCircle size={15} strokeWidth={1.75} className="text-rose-400 shrink-0 mt-0.5" />
                <span>{jsonError}</span>
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setJsonModalClass(null)}
                className="px-4 py-2 rounded-xl bg-[#08130F] border border-emerald-500/15 text-xs font-semibold text-emerald-100"
              >
                Скасувати
              </button>
              <button
                type="submit"
                disabled={uploadingJson}
                className="px-5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-[#060E0B] text-xs font-bold transition"
              >
                {uploadingJson ? 'Зберігаємо…' : 'Зберегти урок у клас'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
