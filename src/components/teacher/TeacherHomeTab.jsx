import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  BookOpen,
  Check,
  CheckCheck,
  ClipboardList,
  Clock,
  Copy,
  FileCheck2,
  Gamepad2,
  Monitor,
  Plus,
  QrCode,
  Users,
  X,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { formatGradeLabel } from '../../lib/clioSession';
import { ASSESSMENT_STATUS_META } from '../../utils/assessmentPool';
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
  activeClass,
  onOpenLessons,
  onNewAssessment,
  onLaunchLiveGame,
  onOpenJournalUnsynced,
  onOpenJournal,
  onRequestCreateClass,
}) {
  // Усі хуки суворо на початку компонента
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [studentCount, setStudentCount] = useState(0);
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

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const loadHomeData = useCallback(async () => {
    if (!activeClass?.id) {
      setStudentCount(0);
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

      const [stRes, assRes, topRes, progRes, synRes] = await Promise.all([
        supabase
          .from('clio_students')
          .select('id', { count: 'exact', head: true })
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
      ]);

      const assList = Array.isArray(assRes?.data) ? assRes.data : [];
      setStudentCount(typeof stRes?.count === 'number' ? stRes.count : 0);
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

        {/* 4. Блок «Останні матеріали класу» */}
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
    </div>
  );
}
