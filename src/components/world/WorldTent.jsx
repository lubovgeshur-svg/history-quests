import { useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { formatGradeLabel } from '../../lib/clioSession';
import {
  CHARACTER_CATEGORIES,
  CLIO_CHARACTERS,
  getCharacterById,
} from '../../data/clioCharacters';
import CharacterPin from './CharacterPin';

export default function WorldTent({
  currentStudent,
  progressList = [],
  topics = [],
  onAvatarUpdated,
  onOpenLesson,
}) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [savingId, setSavingId] = useState(null);
  const [error, setError] = useState('');

  const activeChar = getCharacterById(currentStudent?.avatar_id);
  const gradeLabel = formatGradeLabel(currentStudent?.grade);

  const topicMap = {};
  topics.forEach((t) => {
    topicMap[t.topic_id] = t;
  });

  useEffect(() => {
    if (!pickerOpen) return undefined;
    function onKeyDown(e) {
      if (e.key === 'Escape') setPickerOpen(false);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pickerOpen]);

  async function selectAvatar(charId) {
    if (!currentStudent?.id || savingId) return;
    setSavingId(charId);
    setError('');
    try {
      const { error: updErr } = await supabase
        .from('clio_students')
        .update({ avatar_id: charId })
        .eq('id', currentStudent.id);

      if (updErr) throw updErr;
      onAvatarUpdated(charId);
      setPickerOpen(false);
    } catch (e) {
      setError(e.message || 'Не вдалося зберегти фігурку.');
    } finally {
      setSavingId(null);
    }
  }

  return (
    <div className="space-y-4 max-w-2xl mx-auto">
      {/* Блок 1: Персонаж (без фонового фото під текстом — 100% читабельність) */}
      <section className="clio-surface p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <div className="w-16 h-16 rounded-2xl bg-slate-100 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 flex items-center justify-center shrink-0">
            <CharacterPin
              avatarId={activeChar.id}
              displayName={currentStudent?.display_name || 'Учень'}
              grade={null}
              isCurrentUser={false}
              size="md"
              hideLabel
            />
          </div>
          <div className="min-w-0 space-y-0.5">
            <h1 className="font-editorial text-xl font-bold text-slate-900 dark:text-slate-50 truncate">
              {currentStudent?.display_name}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 truncate">
              {gradeLabel ? `${gradeLabel} · ` : ''}{activeChar.name}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setError('');
            setPickerOpen(true);
          }}
          className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-900 dark:text-slate-50 text-sm font-semibold transition shrink-0"
        >
          Змінити фігурку
        </button>
      </section>

      {error && (
        <div
          role="alert"
          className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-500/40 text-sm text-rose-700 dark:text-rose-200"
        >
          {error}
        </div>
      )}

      {/* Блок 2: Мої показники (рівно 2 чіткі картки поруч) */}
      <section className="grid grid-cols-2 gap-3">
        <div className="clio-surface p-5 space-y-1">
          <div className="text-xs font-medium text-slate-600 dark:text-slate-300">
            Висота
          </div>
          <div className="text-3xl font-extrabold font-mono text-amber-600 dark:text-amber-400">
            {Number(currentStudent?.elevation_m ?? 0).toLocaleString('uk-UA')} м
          </div>
        </div>

        <div className="clio-surface p-5 space-y-1">
          <div className="text-xs font-medium text-slate-600 dark:text-slate-300">
            Серія
          </div>
          <div className="text-3xl font-extrabold font-mono text-slate-900 dark:text-slate-50">
            {currentStudent?.streak_days ?? 0} дн.
          </div>
        </div>
      </section>

      {/* Блок 3: Пройдені теми */}
      <section className="clio-surface p-5 space-y-3">
        <h2 className="font-editorial text-lg font-bold text-slate-900 dark:text-slate-50">
          Пройдені теми
        </h2>

        {progressList.length === 0 ? (
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Тут з’являться твої пройдені уроки та результати.
          </p>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-700">
            {progressList.map((prog) => {
              const t = topicMap[prog.topic_id];
              const score =
                prog.quiz_score !== null && prog.quiz_score !== undefined
                  ? Number(prog.quiz_score)
                  : null;
              const canRematch = score !== null && score < 80 && Boolean(onOpenLesson);
              return (
                <div
                  key={prog.topic_id}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-50 truncate">
                      {t?.title || prog.topic_id}
                    </div>
                    {score !== null && (
                      <div className="text-xs font-mono font-bold text-slate-600 dark:text-slate-300">
                        {score}%
                      </div>
                    )}
                  </div>

                  {canRematch && (
                    <button
                      type="button"
                      onClick={() => onOpenLesson(prog.topic_id, t?.track_level || 'standard', { rematch: true })}
                      className="shrink-0 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white text-xs font-semibold transition"
                    >
                      Реванш
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Модалка вибору з 16 фігурок (відкривається лише за кліком) */}
      {pickerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Вибір фігурки"
          onClick={() => !savingId && setPickerOpen(false)}
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50 rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl max-w-2xl w-full p-5 sm:p-6 space-y-5 max-h-[85vh] flex flex-col"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-editorial text-lg font-bold text-slate-900 dark:text-slate-50">
                Обери фігурку
              </h2>
              <button
                type="button"
                aria-label="Закрити"
                disabled={Boolean(savingId)}
                onClick={() => setPickerOpen(false)}
                className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 flex items-center justify-center transition"
              >
                <X size={18} strokeWidth={1.75} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-5 pr-1">
              {CHARACTER_CATEGORIES.map((category) => {
                const chars = CLIO_CHARACTERS.filter((c) => c.category === category);
                return (
                  <div key={category} className="space-y-2.5">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      {category}
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      {chars.map((char) => {
                        const isSelected = activeChar.id === char.id;
                        return (
                          <button
                            key={char.id}
                            type="button"
                            disabled={Boolean(savingId)}
                            onClick={() => selectAvatar(char.id)}
                            className={`p-3 rounded-xl border text-center flex flex-col items-center gap-2 transition ${
                              isSelected
                                ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-500 dark:border-amber-400'
                                : 'bg-slate-50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-500'
                            }`}
                          >
                            <CharacterPin
                              avatarId={char.id}
                              displayName={char.name}
                              grade={null}
                              isCurrentUser={false}
                              size="md"
                              hideLabel
                            />
                            <div className="text-xs font-semibold text-slate-900 dark:text-slate-50 leading-tight">
                              {char.name}
                            </div>
                            {isSelected && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 dark:text-amber-300">
                                <Check size={12} strokeWidth={2.25} />
                                <span>Обрано</span>
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
