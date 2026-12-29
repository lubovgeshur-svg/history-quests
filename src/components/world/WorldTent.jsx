import { useEffect, useState } from 'react';
import { Check, Mountain, Sparkles, X } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { formatGradeLabel } from '../../lib/clioSession';
import { getGradeTone, resolveGrade12 } from '../../lib/grading';
import { WARMUPS_REGISTRY } from '../../data/warmupsRegistry';
import {
  CHARACTER_CATEGORIES,
  CLIO_CHARACTERS,
  getCharacterById,
} from '../../data/clioCharacters';
import {
  ENABLE_WINTER_2027,
  getWinterBadgeById,
  getWinterBadgeId,
} from '../../config/winterTheme';
import CharacterPin from './CharacterPin';
import WinterWelcomeModal from '../WinterWelcomeModal';

function resolveElevationLogTitle(log, topicMap, questTitleMap) {
  if (log?.source_title) return log.source_title;
  const qid = String(log?.quest_id || '');
  if (!qid) return 'Активність Clio.UA';
  if (topicMap[qid]?.title) return topicMap[qid].title;
  if (questTitleMap[qid]) return questTitleMap[qid];
  if (qid.startsWith('warmup:')) {
    const wid = qid.slice('warmup:'.length);
    const w = WARMUPS_REGISTRY.find((it) => it.id === wid);
    if (w?.title) return w.title;
  }
  if (qid.startsWith('game:')) return 'Жива гра';
  return qid;
}

export default function WorldTent({
  currentStudent,
  progressList = [],
  topics = [],
  liveGameHistory = [],
  elevationLogs = [],
  questTitleMap = {},
  onAvatarUpdated,
  onOpenLesson,
}) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [savingId, setSavingId] = useState(null);
  const [error, setError] = useState('');
  const [winterBadgeId, setWinterBadgeId] = useState(() =>
    getWinterBadgeId(currentStudent?.id)
  );
  const [winterModalOpen, setWinterModalOpen] = useState(false);

  const activeChar = getCharacterById(currentStudent?.avatar_id);
  const gradeLabel = formatGradeLabel(currentStudent?.grade);
  const winterBadge = ENABLE_WINTER_2027 ? getWinterBadgeById(winterBadgeId) : null;

  useEffect(() => {
    setWinterBadgeId(getWinterBadgeId(currentStudent?.id));
  }, [currentStudent?.id]);

  const topicMap = {};
  topics.forEach((t) => {
    topicMap[t.topic_id] = t;
  });

  const gradedLessons = progressList
    .map((p) => ({ ...p, grade12: resolveGrade12(p) }))
    .filter((p) => p.grade12 !== null);

  const avgGrade =
    gradedLessons.length > 0
      ? gradedLessons.reduce((sum, p) => sum + p.grade12, 0) / gradedLessons.length
      : null;
  const avgTone = getGradeTone(avgGrade !== null ? Math.round(avgGrade) : null);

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

      {/* Сезонна картка «Зимова нашивка» */}
      {ENABLE_WINTER_2027 && winterBadge && (
        <section className="clio-surface p-4 flex items-center justify-between gap-3.5">
          <div className="flex items-center gap-3.5 min-w-0">
            <img
              src={winterBadge.src}
              alt={winterBadge.label}
              className="w-16 h-16 object-contain shrink-0 select-none"
            />
            <div className="min-w-0 space-y-0.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Зимова нашивка
              </div>
              <div className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-50 truncate">
                {winterBadge.label}
              </div>
              <div className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-400">
                <Sparkles size={13} strokeWidth={1.75} className="shrink-0" />
                <span>Першопроходець зими 2027</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setWinterModalOpen(true)}
            className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-900 dark:text-slate-50 text-xs sm:text-sm font-semibold transition shrink-0"
          >
            Змінити
          </button>

          <WinterWelcomeModal
            open={winterModalOpen}
            studentId={currentStudent?.id}
            studentName={currentStudent?.display_name || ''}
            initialBadgeId={winterBadgeId}
            onSaved={(nextId) => setWinterBadgeId(nextId)}
            onClose={() => setWinterModalOpen(false)}
          />
        </section>
      )}

      {error && (
        <div
          role="alert"
          className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-500/40 text-sm text-rose-700 dark:text-rose-200"
        >
          {error}
        </div>
      )}

      {/* Блок 2: Мої показники (Висота, Серія, Середній бал) */}
      <section className="grid grid-cols-3 gap-2.5 sm:gap-3">
        <div className="clio-surface p-3.5 sm:p-5 space-y-1">
          <div className="text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-300">
            Висота
          </div>
          <div className="text-xl sm:text-3xl font-extrabold font-mono text-amber-600 dark:text-amber-400 leading-tight">
            {Number(currentStudent?.elevation_m ?? 0).toLocaleString('uk-UA')} м
          </div>
        </div>

        <div className="clio-surface p-3.5 sm:p-5 space-y-1">
          <div className="text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-300">
            Серія
          </div>
          <div className="text-xl sm:text-3xl font-extrabold font-mono text-slate-900 dark:text-slate-50 leading-tight">
            {currentStudent?.streak_days ?? 0} дн.
          </div>
        </div>

        <div className="clio-surface p-3.5 sm:p-5 space-y-1">
          <div className="text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-300">
            Середній бал
          </div>
          <div
            className={`text-xl sm:text-3xl font-extrabold font-mono leading-tight ${
              avgGrade !== null ? avgTone.textCls : 'text-slate-400 dark:text-slate-500'
            }`}
          >
            {avgGrade !== null ? `${avgGrade.toFixed(1)} / 12` : '—'}
          </div>
        </div>
      </section>

      {/* Блок 3: Мій табель */}
      <section className="clio-surface p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-editorial text-lg font-bold text-slate-900 dark:text-slate-50">
            Мій табель
          </h2>
          {avgGrade !== null && (
            <span className={`px-2.5 py-0.5 rounded-full border text-xs font-semibold ${avgTone.badgeCls}`}>
              {avgTone.label}
            </span>
          )}
        </div>

        {progressList.length === 0 && liveGameHistory.length === 0 ? (
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Тут з’являться твої оцінки 1–12 за пройдені уроки та ігри.
          </p>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-700">
            {progressList.map((prog) => {
              const isWarmup = String(prog.topic_id || '').startsWith('warmup:');
              const warmupRawId = isWarmup ? String(prog.topic_id).slice('warmup:'.length) : '';
              const warmupEntry = isWarmup ? WARMUPS_REGISTRY.find((w) => w.id === warmupRawId) : null;
              const t = topicMap[prog.topic_id];
              const itemTitle = isWarmup ? (warmupEntry?.title || warmupRawId) : (t?.title || prog.topic_id);
              const g12 = resolveGrade12(prog);
              const tone = getGradeTone(g12);
              const canRematch = !isWarmup && g12 !== null && g12 < 10 && Boolean(onOpenLesson);
              return (
                <div
                  key={prog.topic_id}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-full border text-[10px] font-bold shrink-0 ${
                          isWarmup
                            ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-500/30'
                            : 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/30'
                        }`}
                      >
                        {isWarmup ? 'Розминка' : 'Урок'}
                      </span>
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-50 truncate">
                        {itemTitle}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {g12 !== null ? (
                      <span className={`px-2.5 py-1 rounded-lg border font-mono text-xs font-bold ${tone.badgeCls}`}>
                        {g12}/12
                      </span>
                    ) : (
                      <span className="text-xs text-slate-400 dark:text-slate-500 font-mono">—</span>
                    )}
                    {canRematch && (
                      <button
                        type="button"
                        onClick={() => onOpenLesson(prog.topic_id, t?.track_level || 'standard', { rematch: true })}
                        className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white text-xs font-semibold transition"
                      >
                        Реванш
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {liveGameHistory.map((game) => {
              const t = topicMap[game.topicId];
              const gameTitle = t?.title || (game.mode === 'boss' ? 'Спільний Бос теми' : 'Командна вежа');
              return (
                <div
                  key={`game-${game.id}`}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded-full border text-[10px] font-bold bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-400 border-violet-200 dark:border-violet-500/30 shrink-0">
                      Гра
                    </span>
                    <span className="text-sm font-semibold text-slate-900 dark:text-slate-50 truncate">
                      {gameTitle}
                    </span>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg border font-mono text-xs font-bold bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-400 border-violet-200 dark:border-violet-500/30 shrink-0">
                    {game.correctCount} відп.
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Блок 4: Останні сходження (реальні записи з clio_elevation_log) */}
      <section className="clio-surface p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Mountain size={18} strokeWidth={1.75} className="text-emerald-600 dark:text-emerald-400" />
          <h2 className="font-editorial text-lg font-bold text-slate-900 dark:text-slate-50">
            Останні сходження
          </h2>
        </div>

        {elevationLogs.length === 0 ? (
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Тут з’являться твої останні підйоми на гору Clio.UA.
          </p>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-700">
            {elevationLogs.slice(0, 5).map((log) => {
              const title = resolveElevationLogTitle(log, topicMap, questTitleMap);
              const meters = Math.max(0, Number(log.meters_awarded ?? 0));
              const dateText = log.created_at
                ? new Date(log.created_at).toLocaleDateString('uk-UA', {
                    day: '2-digit',
                    month: '2-digit',
                  })
                : '';
              return (
                <div
                  key={log.id}
                  className="py-2.5 flex items-center justify-between gap-3 text-sm"
                >
                  <div className="min-w-0 truncate text-slate-800 dark:text-slate-100">
                    <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                      +{meters} м
                    </span>
                    <span className="mx-1.5 text-slate-400">·</span>
                    <span className="font-medium">{title}</span>
                  </div>
                  {dateText && (
                    <span className="text-xs font-mono text-slate-500 dark:text-slate-400 shrink-0">
                      {dateText}
                    </span>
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
