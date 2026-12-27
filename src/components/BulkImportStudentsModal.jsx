import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Users, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { parseStudentNamesList } from '../lib/studentImport';

const GRADES = [5, 6, 7, 8, 9, 10, 11];

const PLACEHOLDER_TEXT = [
  'Вставте список із Word, Excel або Мрії (по одному учню на рядок):',
  '1. Іваненко Максим',
  '2. Петренко Софія',
].join('\n');

export default function BulkImportStudentsModal({
  open,
  onClose,
  initialGrade,
  initialClassId,
  classes = [],
  currentStudents = [],
  onImported,
}) {
  const [targetGrade, setTargetGrade] = useState(Number(initialGrade) || 6);
  const [targetClassId, setTargetClassId] = useState(initialClassId || '');
  const [rawText, setRawText] = useState('');
  const [existingNames, setExistingNames] = useState([]);
  const [loadingExisting, setLoadingExisting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const gradeClasses = useMemo(
    () => classes.filter((c) => Number(c.grade) === Number(targetGrade)),
    [classes, targetGrade]
  );

  // Ініціалізуємо стан при відкритті модалки
  useEffect(() => {
    if (!open) return;
    const g = Number(initialGrade) || 6;
    setTargetGrade(g);
    const matching = classes.filter((c) => Number(c.grade) === g);
    const validInitial = matching.some((c) => c.id === initialClassId)
      ? initialClassId
      : matching[0]?.id || '';
    setTargetClassId(validInitial);
    setRawText('');
    setError('');
  }, [open, initialGrade, initialClassId, classes]);

  // Синхронізуємо обраний class_id при зміні паралелі 5–11
  useEffect(() => {
    if (!open) return;
    if (!gradeClasses.some((c) => c.id === targetClassId)) {
      setTargetClassId(gradeClasses[0]?.id || '');
    }
  }, [open, gradeClasses, targetClassId]);

  // Завантажуємо існуючих учнів цільового класу для точної перевірки дублів
  useEffect(() => {
    if (!open || !targetClassId) {
      setExistingNames([]);
      return;
    }

    const localMatch = currentStudents.filter((s) => s.class_id === targetClassId);
    if (localMatch.length > 0) {
      setExistingNames(localMatch.map((s) => s.display_name));
    }

    let cancelled = false;
    (async () => {
      setLoadingExisting(true);
      try {
        const { data, error: fetchErr } = await supabase
          .from('clio_students')
          .select('id, display_name')
          .eq('class_id', targetClassId);
        if (!cancelled && !fetchErr) {
          setExistingNames((data || []).map((s) => s.display_name));
        }
      } catch {
        // Якщо мережа тимчасово недоступна — лишаємо локальний список
      } finally {
        if (!cancelled) setLoadingExisting(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, targetClassId, currentStudents]);

  // Закриття по Escape
  useEffect(() => {
    if (!open) return undefined;
    function onKeyDown(e) {
      if (e.key === 'Escape' && !saving) onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, saving, onClose]);

  const parsed = useMemo(
    () => parseStudentNamesList(rawText, existingNames),
    [rawText, existingNames]
  );

  if (!open) return null;

  async function handleSubmit(e) {
    e.preventDefault();
    if (!targetClassId || parsed.newNames.length === 0 || saving) return;

    setSaving(true);
    setError('');
    try {
      const rows = parsed.newNames.map((displayName) => ({
        class_id: targetClassId,
        display_name: displayName,
        emoji_pin: '',
        pin_set: false,
        pin_failed_attempts: 0,
        pin_locked_until: null,
        session_version: 1,
      }));

      const { data, error: insErr } = await supabase
        .from('clio_students')
        .insert(rows)
        .select('id, class_id, display_name, pin_set, pin_locked_until, session_version, elevation_m');

      if (insErr) throw insErr;

      onImported?.({
        addedStudents: data || [],
        targetGrade: Number(targetGrade),
        targetClassId,
      });
      onClose();
    } catch (err) {
      setError(err.message || 'Не вдалося додати список учнів.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Додати учнів у ${targetGrade} клас`}
      onClick={() => !saving && onClose()}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="clio-surface shadow-xl max-w-lg w-full p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Users size={18} strokeWidth={1.75} />
            </div>
            <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-50 truncate">
              Додати учнів у {targetGrade} клас
            </h3>
          </div>
          <button
            type="button"
            aria-label="Закрити"
            disabled={saving}
            onClick={onClose}
            className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 transition shrink-0"
          >
            <X size={16} strokeWidth={1.75} />
          </button>
        </div>

        {/* Вибір класу (5–11) та предмета, якщо їх декілька */}
        <div className={`grid gap-3 ${gradeClasses.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Клас
            </label>
            <select
              value={targetGrade}
              disabled={saving}
              onChange={(e) => setTargetGrade(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm rounded-xl bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 border border-slate-300 dark:border-slate-600 focus:outline-none focus:border-emerald-600 dark:focus:border-emerald-500 focus:ring-2 focus:ring-emerald-600/20"
            >
              {GRADES.map((g) => (
                <option key={g} value={g}>
                  {g} клас
                </option>
              ))}
            </select>
          </div>

          {gradeClasses.length > 1 && (
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Предмет
              </label>
              <select
                value={targetClassId}
                disabled={saving}
                onChange={(e) => setTargetClassId(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 border border-slate-300 dark:border-slate-600 focus:outline-none focus:border-emerald-600 dark:focus:border-emerald-500 focus:ring-2 focus:ring-emerald-600/20"
              >
                {gradeClasses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.subject}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {!targetClassId && (
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 text-xs text-amber-800 dark:text-amber-300">
            Для {targetGrade} класу ще не створено картку класу. Створіть її у вкладці «Уроки та активності».
          </div>
        )}

        {/* Велике поле вводу списку */}
        <div className="space-y-2">
          <textarea
            rows={8}
            autoFocus
            value={rawText}
            disabled={saving}
            onChange={(e) => {
              setRawText(e.target.value);
              setError('');
            }}
            placeholder={PLACEHOLDER_TEXT}
            className="w-full px-3.5 py-2.5 text-sm leading-relaxed rounded-xl bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 placeholder:text-slate-400 border border-slate-300 dark:border-slate-600 focus:outline-none focus:border-emerald-600 dark:focus:border-emerald-500 focus:ring-2 focus:ring-emerald-600/20 resize-y"
          />

          {/* Живий компактний підсумок */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs min-h-[20px]">
            <span className="font-semibold text-emerald-700 dark:text-emerald-400">
              Нових учнів: <span className="font-mono">{parsed.newNames.length}</span>
            </span>
            {parsed.duplicateNames.length > 0 && (
              <span className="font-medium text-amber-700 dark:text-amber-400">
                Вже є в класі (будуть пропущені):{' '}
                <span className="font-mono">{parsed.duplicateNames.length}</span>
              </span>
            )}
            {loadingExisting && (
              <span className="text-slate-500 dark:text-slate-400">Перевіряємо список…</span>
            )}
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 rounded-xl p-3"
          >
            <AlertCircle size={15} strokeWidth={1.75} className="shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 transition"
          >
            Скасувати
          </button>
          <button
            type="submit"
            disabled={saving || parsed.newNames.length === 0 || !targetClassId}
            className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 disabled:opacity-40 text-white text-xs font-semibold transition"
          >
            {saving ? 'Додаємо…' : `Додати ${parsed.newNames.length} учнів`}
          </button>
        </div>
      </form>
    </div>
  );
}
