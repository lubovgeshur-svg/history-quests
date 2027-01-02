import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  Clock,
  Eye,
  FileCheck2,
  Lock,
  Monitor,
  Pause,
  Pencil,
  Play,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { formatGradeLabel, shortSubjectTag } from '../../lib/clioSession';
import { BUILTIN_LESSON_BY_ID, getBuiltinLessonsForGrade } from '../../data/builtinLessons';
import {
  ASSESSMENT_STATUS_META,
  isStandardLessonPack,
} from '../../utils/assessmentPool';
import AssessmentBuilderModal from './AssessmentBuilderModal';
import AssessmentMonitorView from './AssessmentMonitorView';
import AssessmentPreviewModal from './AssessmentPreviewModal';

export default function AssessmentsTab({
  teacherId,
  activeClass,
  openBuilderNonce = 0,
  showAllClasses = false,
  allClasses = [],
  onShowAllClasses = null,
}) {
  const loadSeqRef = useRef(0);
  const [assessments, setAssessments] = useState([]);
  const [availablePacks, setAvailablePacks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [builderOpen, setBuilderOpen] = useState(false);
  const [editingAssessment, setEditingAssessment] = useState(null);
  const [projectorAssessment, setProjectorAssessment] = useState(null);
  const [monitorAssessment, setMonitorAssessment] = useState(null);
  const [previewAssessment, setPreviewAssessment] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [busyId, setBusyId] = useState('');

  function flashNotice(text) {
    setNotice(text);
    window.setTimeout(() => setNotice((prev) => (prev === text ? '' : prev)), 3200);
  }

  const classById = useMemo(() => {
    const map = {};
    (Array.isArray(allClasses) ? allClasses : []).forEach((c) => {
      if (c?.id) map[c.id] = c;
    });
    if (activeClass?.id) map[activeClass.id] = activeClass;
    return map;
  }, [allClasses, activeClass]);

  const loadData = useCallback(async () => {
    const seq = ++loadSeqRef.current;
    if (!activeClass?.id && !showAllClasses) {
      setAssessments([]);
      setAvailablePacks([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    setAssessments([]);
    try {
      const classIdsForAll = (Array.isArray(allClasses) ? allClasses : [])
        .map((c) => c.id)
        .filter(Boolean);
      if (activeClass?.id && !classIdsForAll.includes(activeClass.id)) {
        classIdsForAll.push(activeClass.id);
      }

      const assessmentsQuery = showAllClasses
        ? classIdsForAll.length > 0
          ? supabase
              .from('clio_assessments')
              .select('*')
              .in('class_id', classIdsForAll)
              .order('created_at', { ascending: false })
          : supabase
              .from('clio_assessments')
              .select('*')
              .eq('teacher_id', teacherId)
              .order('created_at', { ascending: false })
        : supabase
            .from('clio_assessments')
            .select('*')
            .eq('class_id', activeClass.id)
            .order('created_at', { ascending: false });

      const topicsQuery = activeClass?.id
        ? supabase
            .from('clio_topic_access')
            .select('topic_id, title')
            .eq('class_id', activeClass.id)
        : Promise.resolve({ data: [], error: null });

      const [aRes, tRes, pRes] = await Promise.all([
        assessmentsQuery,
        topicsQuery,
        supabase
          .from('clio_lesson_packs')
          .select('topic_id, title, grade, subject, pack_json'),
      ]);

      if (seq !== loadSeqRef.current) return;
      if (aRes.error) throw aRes.error;
      setAssessments(aRes.data || []);

      const classTopicIds = new Set((tRes.data || []).map((t) => t.topic_id));
      const classGrade = Number(activeClass?.grade);
      const packMap = new Map();

      // 1. Вбудовані уроки для цього класу
      if (Number.isFinite(classGrade) && classGrade > 0) {
        getBuiltinLessonsForGrade(classGrade).forEach((bp) => {
          if (!isStandardLessonPack(bp)) return;
          packMap.set(bp.meta.id, {
            topicId: bp.meta.id,
            title: bp.meta.title,
            paragraph: bp.meta.paragraph || '',
            grade: Number(bp.meta.grade) || classGrade,
            pack: bp,
          });
        });
      }

      // 2. Уроки з Supabase clio_lesson_packs (прив'язані до класу або відповідної паралелі)
      (pRes.data || []).forEach((row) => {
        const pack = row?.pack_json;
        if (!isStandardLessonPack(pack)) return;
        const rowGrade = Number(pack?.meta?.grade ?? row.grade);
        const belongsToClass =
          classTopicIds.has(row.topic_id) ||
          (Number.isFinite(rowGrade) && Number.isFinite(classGrade) && rowGrade === classGrade);
        if (!belongsToClass) return;
        const bp = BUILTIN_LESSON_BY_ID[row.topic_id];
        packMap.set(row.topic_id, {
          topicId: row.topic_id,
          title: pack?.meta?.title || row.title || row.topic_id,
          paragraph: pack?.meta?.paragraph || bp?.meta?.paragraph || '',
          grade: Number.isFinite(rowGrade) ? rowGrade : classGrade,
          pack,
        });
      });

      const list = [...packMap.values()].sort((a, b) =>
        (a.paragraph || a.title).localeCompare(b.paragraph || b.title, 'uk-UA', { numeric: true })
      );
      setAvailablePacks(list);
    } catch (e) {
      if (seq === loadSeqRef.current) {
        setError(e?.message || 'Не вдалося завантажити контрольні роботи.');
      }
    } finally {
      if (seq === loadSeqRef.current) {
        setLoading(false);
      }
    }
  }, [activeClass?.id, activeClass?.grade, showAllClasses, allClasses, teacherId]);

  useEffect(() => {
    setMonitorAssessment(null);
    setPreviewAssessment(null);
    setProjectorAssessment(null);
    setDeleteTarget(null);
    setBuilderOpen(false);
    setEditingAssessment(null);
  }, [activeClass?.id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Перехід із вкладки «Головна → Нова контрольна»
  useEffect(() => {
    if (openBuilderNonce > 0) {
      setMonitorAssessment(null);
      setPreviewAssessment(null);
      setEditingAssessment(null);
      setBuilderOpen(true);
    }
  }, [openBuilderNonce]);

  // Закриття модалки проєктора або видалення клавішею Esc
  useEffect(() => {
    if (!projectorAssessment && !deleteTarget) return undefined;
    function onKey(e) {
      if (e.key === 'Escape') {
        setProjectorAssessment(null);
        setDeleteTarget(null);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [projectorAssessment, deleteTarget]);

  const packLabelById = useMemo(() => {
    const map = {};
    Object.entries(BUILTIN_LESSON_BY_ID).forEach(([id, bp]) => {
      map[id] = bp?.meta?.paragraph || bp?.meta?.title || id;
    });
    availablePacks.forEach((p) => {
      map[p.topicId] = p.paragraph || p.title || p.topicId;
    });
    return map;
  }, [availablePacks]);

  async function updateAssessmentStatus(assessment, nextStatus) {
    if (!assessment?.id || busyId) return;
    setBusyId(assessment.id);
    setError('');
    try {
      const patch = {
        status: nextStatus,
        paused_at: nextStatus === 'paused' ? new Date().toISOString() : null,
        updated_at: new Date().toISOString(),
      };
      const { data, error: err } = await supabase
        .from('clio_assessments')
        .update(patch)
        .eq('id', assessment.id)
        .select('*')
        .single();
      if (err) throw err;
      setAssessments((prev) => prev.map((a) => (a.id === data.id ? data : a)));
      if (projectorAssessment?.id === data.id) setProjectorAssessment(data);
      const label = ASSESSMENT_STATUS_META[nextStatus]?.label || nextStatus;
      flashNotice(`Статус змінено: ${label}`);
    } catch (e) {
      setError(e?.message || 'Не вдалося оновити статус контрольної.');
    } finally {
      setBusyId('');
    }
  }

  async function toggleShowReview(assessment) {
    if (!assessment?.id || busyId) return;
    setBusyId(assessment.id);
    setError('');
    const nextVal = !assessment.show_review;
    try {
      const { data, error: err } = await supabase
        .from('clio_assessments')
        .update({ show_review: nextVal, updated_at: new Date().toISOString() })
        .eq('id', assessment.id)
        .select('*')
        .single();
      if (err) throw err;
      setAssessments((prev) => prev.map((a) => (a.id === data.id ? data : a)));
      flashNotice(
        nextVal ? 'Розбір відповідей відкрито для учнів.' : 'Розбір відповідей приховано.'
      );
    } catch (e) {
      setError(e?.message || 'Не вдалося змінити налаштування розбору.');
    } finally {
      setBusyId('');
    }
  }

  async function confirmDeleteAssessment() {
    if (!deleteTarget?.id || busyId) return;
    setBusyId(deleteTarget.id);
    setError('');
    try {
      const { error: err } = await supabase
        .from('clio_assessments')
        .delete()
        .eq('id', deleteTarget.id);
      if (err) throw err;
      setAssessments((prev) => prev.filter((a) => a.id !== deleteTarget.id));
      setDeleteTarget(null);
      flashNotice('Контрольну роботу видалено.');
    } catch (e) {
      setError(e?.message || 'Не вдалося видалити контрольну роботу.');
    } finally {
      setBusyId('');
    }
  }

  if (!activeClass) {
    return (
      <div className="clio-surface p-8 text-center text-sm text-slate-600 dark:text-slate-300">
        Спочатку оберіть або створіть клас у верхньому меню праворуч.
      </div>
    );
  }

  if (monitorAssessment) {
    return (
      <AssessmentMonitorView
        assessment={monitorAssessment}
        activeClass={classById[monitorAssessment.class_id] || activeClass}
        onBack={() => {
          setMonitorAssessment(null);
          loadData();
        }}
        onAssessmentUpdated={(updated) => {
          setAssessments((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
          setMonitorAssessment(updated);
        }}
      />
    );
  }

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
          <button type="button" onClick={() => setError('')} aria-label="Закрити">
            <X size={15} strokeWidth={1.75} />
          </button>
        </div>
      )}

      {notice && (
        <div className="p-3.5 rounded-2xl text-sm bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 font-medium flex items-center gap-2">
          <CheckCircle2 size={16} strokeWidth={1.75} className="shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Заголовок і кнопка створення */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-[#0F172A] dark:text-slate-50">
            {showAllClasses
              ? 'Контрольні точки · Усі класи'
              : `Контрольні точки · ${formatGradeLabel(activeClass.grade) || activeClass.name}`}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Підсумкові та рубіжні роботи з автоматичним керуванням доступом
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditingAssessment(null);
            setBuilderOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white text-xs sm:text-sm font-semibold transition shadow-sm"
        >
          <Plus size={16} strokeWidth={2} />
          <span>Створити контрольну</span>
        </button>
      </div>

      {/* Список карток контрольних */}
      {loading ? (
        <div className="clio-surface p-8 text-center text-sm text-slate-600 dark:text-slate-300">
          Завантажуємо контрольні роботи…
        </div>
      ) : assessments.length === 0 ? (
        <div className="clio-surface p-8 text-center space-y-3">
          <div className="mx-auto w-11 h-11 rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <FileCheck2 size={22} strokeWidth={1.75} />
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {showAllClasses
              ? 'Поки що немає контрольних точок. Зберіть першу за 30 секунд із наявних уроків.'
              : 'Для цього класу ще немає контрольних точок. Зберіть першу за 30 секунд із наявних уроків.'}
          </p>
          {!showAllClasses && typeof onShowAllClasses === 'function' && (
            <button
              type="button"
              onClick={onShowAllClasses}
              className="inline-flex items-center justify-center px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-100 text-xs font-semibold transition"
            >
              Показати всі класи
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {assessments.map((a) => {
            const stMeta = ASSESSMENT_STATUS_META[a.status] || ASSESSMENT_STATUS_META.draft;
            const cfg = a.config || {};
            const cnt = cfg.counts || {};
            const timeMin = Number(cfg.time_limit_min) || 15;
            const isBusy = busyId === a.id;

            return (
              <article key={a.id} className="clio-surface p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 space-y-2 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${stMeta.badgeCls}`}
                      >
                        {stMeta.label}
                      </span>
                      {showAllClasses && classById[a.class_id] && (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-600">
                          {formatGradeLabel(classById[a.class_id].grade) || classById[a.class_id].name}
                          {shortSubjectTag(classById[a.class_id].subject)
                            ? ` · ${shortSubjectTag(classById[a.class_id].subject)}`
                            : ''}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300">
                        <Clock size={13} strokeWidth={1.75} />
                        <span>{timeMin} хв</span>
                      </span>
                    </div>

                    <h3 className="text-base sm:text-lg font-bold text-[#0F172A] dark:text-slate-50 leading-snug">
                      {a.title}
                    </h3>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {(Array.isArray(a.pack_ids) ? a.pack_ids : []).map((pid) => (
                        <span
                          key={pid}
                          className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-700/70 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                        >
                          {packLabelById[pid] || pid}
                        </span>
                      ))}
                    </div>

                    <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                      Хрон: {cnt.chronology ?? 0} · Відпов: {cnt.matching ?? 0} · Фейки: {cnt.factcheck ?? 0} · Тести: {cnt.quiz ?? 0}
                    </div>
                  </div>

                  {/* Код допуску */}
                  <div className="px-4 py-2 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-center shrink-0">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Код допуску
                    </div>
                    <div className="font-mono text-2xl font-extrabold tracking-[0.18em] text-emerald-700 dark:text-emerald-400">
                      {a.access_code}
                    </div>
                  </div>
                </div>

                {/* Тумблер розбору відповідей */}
                <label className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 cursor-pointer">
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-semibold text-[#0F172A] dark:text-slate-50">
                      Показати розбір учням
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Учні побачать правильні відповіді лише після увімкнення
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(a.show_review)}
                    disabled={isBusy}
                    onChange={() => toggleShowReview(a)}
                    className="w-5 h-5 accent-emerald-600 rounded shrink-0"
                  />
                </label>

                {/* Кнопки швидкого керування (grid-cols-2 на мобільному без горизонтального скролу) */}
                <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
                  {(a.status === 'draft' || a.status === 'paused' || a.status === 'closed') && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => updateAssessmentStatus(a, 'open')}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold transition"
                    >
                      <Play size={14} strokeWidth={1.75} />
                      <span>Відкрити доступ</span>
                    </button>
                  )}

                  {a.status === 'open' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => updateAssessmentStatus(a, 'paused')}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-semibold transition"
                    >
                      <Pause size={14} strokeWidth={1.75} />
                      <span>Пауза (Тривога)</span>
                    </button>
                  )}

                  {(a.status === 'open' || a.status === 'paused') && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => updateAssessmentStatus(a, 'closed')}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 disabled:opacity-50 text-slate-800 dark:text-slate-100 text-xs font-semibold transition"
                    >
                      <Lock size={14} strokeWidth={1.75} />
                      <span>Завершити</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setMonitorAssessment(a)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/35 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-xs font-semibold transition"
                  >
                    <BarChart3 size={14} strokeWidth={1.75} />
                    <span>Моніторинг і оцінки</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPreviewAssessment(a)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition"
                  >
                    <Eye size={14} strokeWidth={1.75} />
                    <span>Перегляд</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setProjectorAssessment(a)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 hover:opacity-90 text-white dark:text-slate-900 text-xs font-semibold transition"
                  >
                    <Monitor size={14} strokeWidth={1.75} />
                    <span>Код на проєктор</span>
                  </button>

                  {a.status === 'draft' && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingAssessment(a);
                        setBuilderOpen(true);
                      }}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition"
                    >
                      <Pencil size={14} strokeWidth={1.75} />
                      <span>Редагувати</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => setDeleteTarget(a)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-rose-50 dark:hover:bg-rose-500/15 hover:border-rose-200 dark:hover:border-rose-500/30 text-slate-600 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 text-xs font-semibold transition"
                  >
                    <Trash2 size={14} strokeWidth={1.75} />
                    <span>Видалити</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Модалка конструктора */}
      <AssessmentBuilderModal
        open={builderOpen}
        onClose={() => {
          setBuilderOpen(false);
          setEditingAssessment(null);
        }}
        teacherId={teacherId}
        activeClass={activeClass}
        availablePacks={availablePacks}
        initialAssessment={editingAssessment}
        onSaved={(savedRow, meta) => {
          setAssessments((prev) => {
            if (meta?.isEditing) return prev.map((x) => (x.id === savedRow.id ? savedRow : x));
            return [savedRow, ...prev];
          });
          flashNotice(
            meta?.targetStatus === 'open'
              ? 'Контрольну збережено і відкрито для класу!'
              : 'Чернетку контрольної збережено.'
          );
        }}
      />

      {/* Модалка перегляду завдань і ключів (read-only) */}
      <AssessmentPreviewModal
        assessment={previewAssessment}
        onClose={() => setPreviewAssessment(null)}
      />

      {/* Повноекранна модалка «Код на проєктор» (16:9, Soft-Slate #1E2430–#333D52) */}
      {projectorAssessment && (() => {
        const pMeta =
          ASSESSMENT_STATUS_META[projectorAssessment.status] || ASSESSMENT_STATUS_META.draft;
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
              <span
                className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-full border text-sm sm:text-base font-bold ${pMeta.projectorBadgeCls}`}
              >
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
              {(() => {
                const pCls = classById[projectorAssessment.class_id] || activeClass;
                return `${formatGradeLabel(pCls?.grade) || pCls?.name || ''}${pCls?.subject ? ` · ${pCls.subject}` : ''}`;
              })()}
            </div>
          </div>
        );
      })()}

      {/* Модалка підтвердження видалення (без window.confirm) */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => !busyId && setDeleteTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="clio-surface shadow-xl max-w-sm w-full p-5 space-y-4"
          >
            <h3 className="text-base font-bold text-[#0F172A] dark:text-slate-50">
              Видалити контрольну?
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              «{deleteTarget.title}» буде видалено разом із усіма спробами учнів.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={Boolean(busyId)}
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Скасувати
              </button>
              <button
                type="button"
                disabled={Boolean(busyId)}
                onClick={confirmDeleteAssessment}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-semibold"
              >
                {busyId === deleteTarget.id ? 'Видаляємо…' : 'Видалити'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
