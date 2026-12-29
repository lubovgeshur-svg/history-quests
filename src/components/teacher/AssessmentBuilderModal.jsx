import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Clock,
  Minus,
  Plus,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import {
  BLOCK_LIMITS,
  buildDefaultAssessmentTitle,
  countPackPool,
  DEFAULT_ASSESSMENT_CONFIG,
  generateAccessCode,
  summarizeSelectedPacksPool,
  TIME_LIMIT_OPTIONS,
} from '../../utils/assessmentPool';

const BLOCK_ROWS = [
  {
    key: 'chronology',
    gr: 'ГР1',
    title: 'Хронологія (набір із 4 подій)',
    minHint: '4 події на 1 набір',
    max: BLOCK_LIMITS.chronology,
  },
  {
    key: 'matching',
    gr: 'ГР2',
    title: 'Відповідності (набір із 4 пар)',
    minHint: '4 пари на 1 набір',
    max: BLOCK_LIMITS.matching,
  },
  {
    key: 'factcheck',
    gr: 'ГР2',
    title: 'Детектор фактів',
    minHint: '1 твердження',
    max: BLOCK_LIMITS.factcheck,
  },
  {
    key: 'quiz',
    gr: 'ГР3',
    title: 'Аналітичні тести',
    minHint: '1 тестове питання',
    max: BLOCK_LIMITS.quiz,
  },
];

export default function AssessmentBuilderModal({
  open,
  onClose,
  teacherId,
  activeClass,
  availablePacks = [],
  initialAssessment = null,
  onSaved,
}) {
  const isEditing = Boolean(initialAssessment?.id);

  const [selectedPackIds, setSelectedPackIds] = useState([]);
  const [title, setTitle] = useState('');
  const [titleEdited, setTitleEdited] = useState(false);
  const [timeLimitMin, setTimeLimitMin] = useState(DEFAULT_ASSESSMENT_CONFIG.time_limit_min);
  const [allowBack, setAllowBack] = useState(DEFAULT_ASSESSMENT_CONFIG.allow_back);
  const [counts, setCounts] = useState({ ...DEFAULT_ASSESSMENT_CONFIG.counts });
  const [accessCode, setAccessCode] = useState(() => generateAccessCode());
  const [savingMode, setSavingMode] = useState(''); // '' | 'draft' | 'open'
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    setSavingMode('');

    if (initialAssessment) {
      const cfg = initialAssessment.config || {};
      const cnt = cfg.counts || {};
      setSelectedPackIds(Array.isArray(initialAssessment.pack_ids) ? initialAssessment.pack_ids : []);
      setTitle(initialAssessment.title || '');
      setTitleEdited(true);
      setTimeLimitMin(Number(cfg.time_limit_min) || DEFAULT_ASSESSMENT_CONFIG.time_limit_min);
      setAllowBack(Boolean(cfg.allow_back));
      setCounts({
        chronology: Number(cnt.chronology ?? DEFAULT_ASSESSMENT_CONFIG.counts.chronology),
        matching: Number(cnt.matching ?? DEFAULT_ASSESSMENT_CONFIG.counts.matching),
        factcheck: Number(cnt.factcheck ?? DEFAULT_ASSESSMENT_CONFIG.counts.factcheck),
        quiz: Number(cnt.quiz ?? DEFAULT_ASSESSMENT_CONFIG.counts.quiz),
      });
      setAccessCode(String(initialAssessment.access_code || generateAccessCode()));
    } else {
      const initialIds = availablePacks.slice(0, 3).map((p) => p.topicId);
      setSelectedPackIds(initialIds);
      const initialSelected = availablePacks.filter((p) => initialIds.includes(p.topicId));
      setTitle(buildDefaultAssessmentTitle(initialSelected));
      setTitleEdited(false);
      setTimeLimitMin(DEFAULT_ASSESSMENT_CONFIG.time_limit_min);
      setAllowBack(DEFAULT_ASSESSMENT_CONFIG.allow_back);
      setCounts({ ...DEFAULT_ASSESSMENT_CONFIG.counts });
      setAccessCode(generateAccessCode());
    }
  }, [open, initialAssessment, availablePacks]);

  useEffect(() => {
    if (!open) return undefined;
    function onKey(e) {
      if (e.key === 'Escape' && !savingMode) onClose?.();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, savingMode, onClose]);

  const selectedPacks = useMemo(
    () => availablePacks.filter((p) => selectedPackIds.includes(p.topicId)),
    [availablePacks, selectedPackIds]
  );

  // Автопідстановка назви за обраними уроками, поки вчитель не змінив її вручну
  useEffect(() => {
    if (!open || titleEdited) return;
    setTitle(buildDefaultAssessmentTitle(selectedPacks));
  }, [open, titleEdited, selectedPacks]);

  const poolSummary = useMemo(
    () => summarizeSelectedPacksPool(selectedPacks, counts),
    [selectedPacks, counts]
  );

  const maxByKey = {
    chronology: poolSummary.maxChronology,
    matching: poolSummary.maxMatching,
    factcheck: poolSummary.maxFactcheck,
    quiz: poolSummary.maxQuiz,
  };

  function togglePack(topicId) {
    setError('');
    setSelectedPackIds((prev) =>
      prev.includes(topicId) ? prev.filter((id) => id !== topicId) : [...prev, topicId]
    );
  }

  function stepCount(key, delta) {
    setCounts((prev) => {
      const next = Math.max(0, Math.min(BLOCK_LIMITS[key], Number(prev[key] ?? 0) + delta));
      return { ...prev, [key]: next };
    });
  }

  async function handleSave(targetStatus) {
    if (!activeClass?.id || savingMode) return;
    const cleanTitle = String(title || '').trim() || buildDefaultAssessmentTitle(selectedPacks);
    if (selectedPackIds.length === 0) {
      setError('Оберіть щонайменше один урок для контрольної роботи.');
      return;
    }
    if (poolSummary.totalSelectedQuestions === 0) {
      setError('Додайте щонайменше одне завдання в будь-який блок.');
      return;
    }

    setSavingMode(targetStatus);
    setError('');
    try {
      const { data: userData } = await supabase.auth.getUser();
      const resolvedTeacherId = userData?.user?.id || teacherId;
      if (!resolvedTeacherId) {
        throw new Error('Не вдалося визначити обліковий запис учителя.');
      }

      const cleanCode = String(accessCode || '').replace(/\D/g, '').slice(0, 4);
      const finalCode = cleanCode.length === 4 ? cleanCode : generateAccessCode();

      const payload = {
        teacher_id: resolvedTeacherId,
        class_id: activeClass.id,
        title: cleanTitle,
        pack_ids: selectedPackIds,
        access_code: finalCode,
        status: targetStatus,
        config: {
          time_limit_min: Number(timeLimitMin) || 15,
          allow_back: Boolean(allowBack),
          counts: {
            chronology: Number(counts.chronology) || 0,
            matching: Number(counts.matching) || 0,
            factcheck: Number(counts.factcheck) || 0,
            quiz: Number(counts.quiz) || 0,
          },
        },
        paused_at: targetStatus === 'paused' ? new Date().toISOString() : null,
        updated_at: new Date().toISOString(),
      };

      const query = isEditing
        ? supabase
            .from('clio_assessments')
            .update(payload)
            .eq('id', initialAssessment.id)
            .select('*')
            .single()
        : supabase
            .from('clio_assessments')
            .insert({ ...payload, show_review: false })
            .select('*')
            .single();

      const { data, error: dbErr } = await query;
      if (dbErr) throw dbErr;
      onSaved?.(data, { isEditing, targetStatus });
      onClose?.();
    } catch (e) {
      setError(e?.message || 'Не вдалося зберегти контрольну роботу.');
    } finally {
      setSavingMode('');
    }
  }

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={isEditing ? 'Редагувати контрольну' : 'Створити контрольну'}
      onClick={() => !savingMode && onClose?.()}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[90vh] rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#0F172A] dark:text-slate-50 shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Шапка */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold truncate">
              {isEditing ? 'Редагувати контрольну точку' : 'Нова контрольна точка'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {activeClass?.grade ? `${activeClass.grade} клас` : activeClass?.name || ''}
              {activeClass?.subject ? ` · ${activeClass.subject}` : ''}
            </p>
          </div>
          <button
            type="button"
            disabled={Boolean(savingMode)}
            onClick={onClose}
            aria-label="Закрити"
            className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 flex items-center justify-center transition"
          >
            <X size={16} strokeWidth={1.75} />
          </button>
        </div>

        {/* Тіло форми */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-xs sm:text-sm text-rose-700 dark:text-rose-300 flex items-start gap-2">
              <AlertTriangle size={16} strokeWidth={1.75} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* 1. Назва роботи + код допуску */}
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-3 items-end">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Назва роботи
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setTitleEdited(true);
                }}
                placeholder="Підсумкова робота (3 уроки)"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 text-[#0F172A] dark:text-slate-50 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>

            <div className="flex items-center gap-2">
              <div className="px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Код допуску
                </div>
                <div className="font-mono text-lg font-extrabold tracking-[0.2em] text-emerald-700 dark:text-emerald-400 leading-tight">
                  {accessCode}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAccessCode(generateAccessCode())}
                title="Оновити код"
                className="inline-flex items-center gap-1.5 px-3 py-3 rounded-xl bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-xs font-semibold text-slate-700 dark:text-slate-200 transition"
              >
                <RefreshCw size={15} strokeWidth={1.75} />
                <span className="hidden sm:inline">Оновити код</span>
              </button>
            </div>
          </div>

          {/* 2. Вибір уроків-джерел */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                Джерела завдань (обрано: {selectedPackIds.length})
              </label>
              {availablePacks.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setSelectedPackIds(
                      selectedPackIds.length === availablePacks.length
                        ? []
                        : availablePacks.map((p) => p.topicId)
                    )
                  }
                  className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
                >
                  {selectedPackIds.length === availablePacks.length ? 'Зняти всі' : 'Обрати всі'}
                </button>
              )}
            </div>

            {availablePacks.length === 0 ? (
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300">
                Для цього класу ще не знайдено JSON-уроків. Завантажте уроки у підвкладці «Уроки».
              </div>
            ) : (
              <div className="max-h-52 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-700 border border-slate-200 dark:border-slate-700 rounded-xl bg-slate-50/40 dark:bg-slate-900/40">
                {availablePacks.map((entry) => {
                  const checked = selectedPackIds.includes(entry.topicId);
                  const p = countPackPool(entry.pack);
                  return (
                    <button
                      key={entry.topicId}
                      type="button"
                      onClick={() => togglePack(entry.topicId)}
                      className={`w-full px-3.5 py-2.5 text-left flex items-start gap-3 transition ${
                        checked
                          ? 'bg-emerald-50/80 dark:bg-emerald-500/10'
                          : 'hover:bg-slate-100/70 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <span
                        className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition ${
                          checked
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600'
                        }`}
                      >
                        {checked && <Check size={13} strokeWidth={2.5} />}
                      </span>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="text-sm font-semibold text-[#0F172A] dark:text-slate-50 leading-snug">
                          {entry.paragraph ? (
                            <span className="text-emerald-700 dark:text-emerald-400 mr-1.5">
                              {entry.paragraph}
                            </span>
                          ) : null}
                          {entry.title}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                          Хронологія ({p.chronologyItems}) · Картки ({p.flashcardsCount}) · Фейки ({p.factcheckCount}) · Тести ({p.quizCount})
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Живий індикатор сумарного пулу */}
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  Сумарний пул обраних уроків:
                </span>
                <span className="font-mono text-slate-600 dark:text-slate-300">
                  Подій: {poolSummary.totalChronologyItems} · Пар: {poolSummary.totalMatchingPairs} · Фейків: {poolSummary.totalFactcheck} · Тестів: {poolSummary.totalQuiz}
                </span>
              </div>
              {poolSummary.warnings.length > 0 && (
                <div className="space-y-1 pt-1 border-t border-slate-200 dark:border-slate-700">
                  {poolSummary.warnings.map((w, idx) => (
                    <div
                      key={idx}
                      className="flex items-start gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-300"
                    >
                      <AlertTriangle size={13} strokeWidth={1.75} className="shrink-0 mt-0.5" />
                      <span>{w}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* 3. Ліміт часу */}
          <div className="space-y-2">
            <label className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              <Clock size={14} strokeWidth={1.75} />
              <span>Ліміт часу</span>
            </label>
            <div className="flex flex-wrap gap-2">
              {TIME_LIMIT_OPTIONS.map((min) => {
                const active = Number(timeLimitMin) === min;
                return (
                  <button
                    key={min}
                    type="button"
                    onClick={() => setTimeLimitMin(min)}
                    className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold border transition ${
                      active
                        ? 'bg-emerald-600 border-emerald-600 text-white shadow-sm'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-emerald-400'
                    }`}
                  >
                    {min} хв
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4. Кількість завдань по блоках */}
          <div className="space-y-2">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Кількість завдань (всього: {poolSummary.totalSelectedQuestions})
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {BLOCK_ROWS.map((b) => {
                const val = Number(counts[b.key] ?? 0);
                const availMax = maxByKey[b.key] ?? 0;
                const overPool = val > availMax;
                return (
                  <div
                    key={b.key}
                    className={`p-3 rounded-xl border flex items-center justify-between gap-2 ${
                      overPool
                        ? 'bg-amber-50/70 dark:bg-amber-500/10 border-amber-300 dark:border-amber-500/40'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                          {b.gr}
                        </span>
                        <span className="text-xs font-bold text-[#0F172A] dark:text-slate-50 truncate">
                          {b.title}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Доступно в пулі: {availMax} · {b.minHint}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => stepCount(b.key, -1)}
                        disabled={val <= 0}
                        aria-label={`Зменшити ${b.title}`}
                        className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 disabled:opacity-35 flex items-center justify-center"
                      >
                        <Minus size={14} strokeWidth={2} />
                      </button>
                      <span className="w-7 text-center font-mono text-sm font-extrabold tabular-nums">
                        {val}
                      </span>
                      <button
                        type="button"
                        onClick={() => stepCount(b.key, 1)}
                        disabled={val >= b.max}
                        aria-label={`Збільшити ${b.title}`}
                        className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 disabled:opacity-35 flex items-center justify-center"
                      >
                        <Plus size={14} strokeWidth={2} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 5. Перемикач заборони повернення */}
          <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 cursor-pointer">
            <div className="flex items-start gap-2.5">
              <ShieldCheck size={18} strokeWidth={1.75} className="text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-semibold text-[#0F172A] dark:text-slate-50">
                  Заборонити повернення до попередніх питань
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Підвищує академічну доброчесність під час контрольної
                </div>
              </div>
            </div>
            <input
              type="checkbox"
              checked={!allowBack}
              onChange={(e) => setAllowBack(!e.target.checked)}
              className="w-5 h-5 accent-emerald-600 rounded shrink-0"
            />
          </label>
        </div>

        {/* Підвал із кнопками збереження */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 flex flex-wrap items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            disabled={Boolean(savingMode)}
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 transition"
          >
            Скасувати
          </button>
          <button
            type="button"
            disabled={Boolean(savingMode)}
            onClick={() => handleSave('draft')}
            className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-700 hover:opacity-90 disabled:opacity-50 text-white text-xs sm:text-sm font-semibold transition"
          >
            {savingMode === 'draft' ? 'Збереження…' : 'Зберегти чернетку'}
          </button>
          <button
            type="button"
            disabled={Boolean(savingMode)}
            onClick={() => handleSave('open')}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs sm:text-sm font-semibold transition"
          >
            {savingMode === 'open' ? 'Відкриваємо…' : 'Зберегти і відкрити'}
          </button>
        </div>
      </div>
    </div>
  );
}
