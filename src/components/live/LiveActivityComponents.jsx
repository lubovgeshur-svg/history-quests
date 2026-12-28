import { useMemo, useState } from 'react';
import {
  Activity,
  ArrowUpDown,
  Check,
  Clock,
  Copy,
  Table2,
  Users,
  X,
} from 'lucide-react';
import { calculateGrade12 } from '../../lib/grading';
import { TEAM_META } from '../../lib/liveGame';

/** Коректне українське відмінювання для кількості відповідей */
export function formatAnswersUk(count) {
  const n = Math.max(0, Math.floor(Number(count) || 0));
  const mod100 = n % 100;
  const mod10 = n % 10;
  if (mod100 >= 11 && mod100 <= 14) return `${n} відповідей`;
  if (mod10 === 1) return `${n} відповідь`;
  if (mod10 >= 2 && mod10 <= 4) return `${n} відповіді`;
  return `${n} відповідей`;
}

function formatTimeAgoUk(timestampMs, nowMs) {
  if (!timestampMs || !Number.isFinite(timestampMs)) return 'ще не було дій';
  const diffSec = Math.max(0, Math.floor((nowMs - timestampMs) / 1000));
  if (diffSec < 6) return 'щойно';
  if (diffSec < 60) return `${diffSec} с тому`;
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min} хв тому`;
  return `${Math.floor(min / 60)} год тому`;
}

/**
 * Обчислює персональні метрики гравця з graceful fallback для старих записів
 * (якщо answered_count / score / last_active_at ще не додано у БД).
 */
export function computeLivePlayerMetrics(
  player,
  { totalQuestions = 0, nowMs = Date.now(), localLastActiveMs = null } = {}
) {
  const correct = Math.max(0, Number(player?.correct_count ?? 0) || 0);
  const hasAnsweredCol = player?.answered_count !== null && player?.answered_count !== undefined;
  const answered = hasAnsweredCol
    ? Math.max(correct, Number(player.answered_count) || 0)
    : correct;
  const hasScoreCol = player?.score !== null && player?.score !== undefined;
  const score = hasScoreCol ? Math.max(0, Number(player.score) || 0) : correct * 100;
  const accuracy = answered > 0 ? Math.min(100, Math.round((correct / answered) * 100)) : 0;
  const safeTotal = Math.max(0, Number(totalQuestions) || 0);
  const grade12 = safeTotal > 0 && answered > 0 ? calculateGrade12(correct, safeTotal) : null;

  const dbActiveMs = player?.last_active_at ? new Date(player.last_active_at).getTime() : null;
  const validDbMs = dbActiveMs && Number.isFinite(dbActiveMs) ? dbActiveMs : null;
  const validLocalMs = localLastActiveMs && Number.isFinite(localLastActiveMs) ? localLastActiveMs : null;
  const lastActiveMs = Math.max(validDbMs || 0, validLocalMs || 0) || null;

  // Статус під час гри (Радар активності)
  let liveStatus;
  if (answered === 0) {
    liveStatus = { key: 'inactive', label: 'Не відповідає', tone: 'slate', sortOrder: 2 };
  } else if (lastActiveMs && nowMs - lastActiveMs > 30000) {
    liveStatus = { key: 'idle', label: 'Пауза', tone: 'amber', sortOrder: 1 };
  } else {
    liveStatus = { key: 'active', label: 'Активний', tone: 'emerald', sortOrder: 0 };
  }

  // Підсумковий статус після завершення гри
  let finalStatus;
  if (answered === 0) {
    finalStatus = { key: 'none', label: 'Без участі', tone: 'slate', sortOrder: 2 };
  } else if (safeTotal > 0 ? answered / safeTotal >= 0.6 : answered >= 3) {
    finalStatus = { key: 'active', label: 'Працював активно', tone: 'emerald', sortOrder: 0 };
  } else {
    finalStatus = { key: 'partial', label: 'Частково', tone: 'amber', sortOrder: 1 };
  }

  return {
    answered,
    correct,
    score,
    accuracy,
    grade12,
    totalQuestions: safeTotal,
    lastActiveMs,
    liveStatus,
    finalStatus,
  };
}

const DARK_TONE_BADGE = {
  emerald: 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200',
  amber: 'bg-amber-500/20 border-amber-400/45 text-amber-200',
  slate: 'bg-slate-600/35 border-slate-500/50 text-slate-200',
};

const LIGHT_TONE_BADGE = {
  emerald: 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/35 text-emerald-800 dark:text-emerald-300',
  amber: 'bg-amber-50 dark:bg-amber-500/15 border-amber-200 dark:border-amber-500/35 text-amber-800 dark:text-amber-300',
  slate: 'bg-slate-100 dark:bg-slate-700/70 border-slate-200 dark:border-slate-600 text-slate-600 dark:text-slate-300',
};

const TONE_DOT = {
  emerald: 'bg-emerald-400',
  amber: 'bg-amber-400',
  slate: 'bg-slate-400',
};

/**
 * Бокова панель / модалка «Радар активності» для екрана вчителя під час живої гри.
 * Палітра Soft Slate (#1E2430 / #1E293B, текст #F1F5F9).
 */
export function LiveActivityRadarPanel({
  open,
  onClose,
  players = [],
  totalQuestions = 0,
  nowMs = Date.now(),
  localActivityMap = {},
  mode = 'boss',
}) {
  const [sortBy, setSortBy] = useState('activity'); // 'activity' | 'inactive_first'

  const rows = useMemo(() => {
    const mapped = (Array.isArray(players) ? players : []).map((p) => {
      const metrics = computeLivePlayerMetrics(p, {
        totalQuestions,
        nowMs,
        localLastActiveMs: localActivityMap?.[p.id] || null,
      });
      return { player: p, metrics };
    });

    mapped.sort((a, b) => {
      if (sortBy === 'inactive_first') {
        if (a.metrics.liveStatus.sortOrder !== b.metrics.liveStatus.sortOrder) {
          return b.metrics.liveStatus.sortOrder - a.metrics.liveStatus.sortOrder;
        }
        return a.metrics.answered - b.metrics.answered;
      }
      if (a.metrics.liveStatus.sortOrder !== b.metrics.liveStatus.sortOrder) {
        return a.metrics.liveStatus.sortOrder - b.metrics.liveStatus.sortOrder;
      }
      return b.metrics.score - a.metrics.score || b.metrics.answered - a.metrics.answered;
    });

    return mapped;
  }, [players, totalQuestions, nowMs, localActivityMap, sortBy]);

  const counts = useMemo(() => {
    let active = 0;
    let idle = 0;
    let inactive = 0;
    rows.forEach(({ metrics }) => {
      if (metrics.liveStatus.key === 'active') active += 1;
      else if (metrics.liveStatus.key === 'idle') idle += 1;
      else inactive += 1;
    });
    return { active, idle, inactive };
  }, [rows]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[65] bg-slate-900/55 backdrop-blur-[2px] flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Радар активності учнів"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md h-full bg-[#1E2430] border-l border-slate-700/80 text-[#F1F5F9] shadow-2xl flex flex-col"
      >
        <div className="p-4 sm:p-5 border-b border-slate-700/80 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 flex items-center justify-center shrink-0">
              <Activity size={18} strokeWidth={1.75} />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-[#F1F5F9] truncate">Радар активності</h2>
              <p className="text-xs text-slate-300">
                Підключено учнів: {rows.length}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрити панель"
            className="w-9 h-9 rounded-xl bg-[#1E293B] border border-slate-600/70 hover:bg-slate-700 text-[#F1F5F9] flex items-center justify-center transition"
          >
            <X size={16} strokeWidth={1.75} />
          </button>
        </div>

        {/* Підсумкові статуси */}
        <div className="p-4 border-b border-slate-700/70 space-y-3 shrink-0">
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-emerald-500/15 border border-emerald-400/35 px-2.5 py-2">
              <div className="font-mono text-lg font-extrabold text-emerald-300 tabular-nums">
                {counts.active}
              </div>
              <div className="text-[11px] font-semibold text-emerald-200">Активний</div>
            </div>
            <div className="rounded-xl bg-amber-500/15 border border-amber-400/35 px-2.5 py-2">
              <div className="font-mono text-lg font-extrabold text-amber-300 tabular-nums">
                {counts.idle}
              </div>
              <div className="text-[11px] font-semibold text-amber-200">Пауза</div>
            </div>
            <div className="rounded-xl bg-slate-700/40 border border-slate-500/50 px-2.5 py-2">
              <div className="font-mono text-lg font-extrabold text-slate-200 tabular-nums">
                {counts.inactive}
              </div>
              <div className="text-[11px] font-semibold text-slate-300">Не відповідає</div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#1E293B] border border-slate-700/80">
            <button
              type="button"
              onClick={() => setSortBy('activity')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                sortBy === 'activity'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              За активністю
            </button>
            <button
              type="button"
              onClick={() => setSortBy('inactive_first')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                sortBy === 'inactive_first'
                  ? 'bg-amber-600 text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Неактивні зверху
            </button>
          </div>
        </div>

        {/* Список учнів */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {rows.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-400">
              Поки що жоден учень не підключився до гри.
            </div>
          ) : (
            rows.map(({ player, metrics }) => {
              const tm = mode === 'tower' && player?.team ? TEAM_META[player.team] : null;
              return (
                <div
                  key={player.id}
                  className="rounded-xl bg-[#1E293B] border border-slate-700/70 p-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-2.5 h-2.5 rounded-full shrink-0 ${TONE_DOT[metrics.liveStatus.tone]}`}
                      />
                      <span className="text-sm font-bold text-[#F1F5F9] truncate">
                        {player?.display_name || 'Гравець'}
                      </span>
                      {tm && (
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${tm.bg}`}
                          title={tm.label}
                        />
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-300">
                      <span className="font-mono tabular-nums">
                        {metrics.totalQuestions > 0
                          ? `${metrics.answered} / ${metrics.totalQuestions} відп.`
                          : formatAnswersUk(metrics.answered)}
                      </span>
                      <span className="font-mono tabular-nums">
                        {metrics.accuracy}% точн.
                      </span>
                      <span className="inline-flex items-center gap-1 text-slate-400">
                        <Clock size={11} strokeWidth={1.75} />
                        <span>{formatTimeAgoUk(metrics.lastActiveMs, nowMs)}</span>
                      </span>
                    </div>
                  </div>

                  <div className="shrink-0 flex flex-col items-end gap-1">
                    <span
                      className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${DARK_TONE_BADGE[metrics.liveStatus.tone]}`}
                    >
                      {metrics.liveStatus.label}
                    </span>
                    <span className="font-mono text-xs font-bold text-amber-300 tabular-nums">
                      {metrics.score} б.
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Модальне вікно «Індивідуальні результати» після завершення гри або в Журналі учителя.
 * Підтримує theme="dark" (Soft Slate поверх проєктора) та theme="light" (Clio.UA у кабінеті).
 */
export function LiveResultsModal({
  open,
  onClose,
  title = 'Жива гра',
  mode = 'boss',
  createdAt = null,
  players = [],
  totalQuestions = 0,
  theme = 'light',
}) {
  const [sortBy, setSortBy] = useState('score_desc'); // 'score_desc' | 'answers_asc' | 'answers_desc'
  const [copied, setCopied] = useState(false);

  const isDark = theme === 'dark';

  const rows = useMemo(() => {
    const mapped = (Array.isArray(players) ? players : []).map((p) => ({
      player: p,
      metrics: computeLivePlayerMetrics(p, { totalQuestions }),
    }));

    mapped.sort((a, b) => {
      if (sortBy === 'answers_asc') {
        if (a.metrics.answered !== b.metrics.answered) return a.metrics.answered - b.metrics.answered;
        return a.metrics.score - b.metrics.score;
      }
      if (sortBy === 'answers_desc') {
        if (b.metrics.answered !== a.metrics.answered) return b.metrics.answered - a.metrics.answered;
        return b.metrics.score - a.metrics.score;
      }
      if (b.metrics.score !== a.metrics.score) return b.metrics.score - a.metrics.score;
      return b.metrics.answered - a.metrics.answered;
    });

    return mapped;
  }, [players, totalQuestions, sortBy]);

  const summary = useMemo(() => {
    const total = rows.length;
    const active = rows.filter((r) => r.metrics.finalStatus.key === 'active').length;
    const partial = rows.filter((r) => r.metrics.finalStatus.key === 'partial').length;
    const none = rows.filter((r) => r.metrics.finalStatus.key === 'none').length;
    return { total, active, partial, none };
  }, [rows]);

  async function handleCopyTable() {
    const header = ['Учень', 'Відповідей', 'Точність (%)', 'Бали', 'Оцінка (1-12)', 'Статус'].join('\t');
    const body = rows
      .map(({ player, metrics }) => {
        const answersText =
          metrics.totalQuestions > 0
            ? `${metrics.answered} / ${metrics.totalQuestions}`
            : String(metrics.answered);
        const gradeText = metrics.grade12 !== null ? String(metrics.grade12) : '—';
        return [
          player?.display_name || 'Гравець',
          answersText,
          `${metrics.accuracy}%`,
          String(metrics.score),
          gradeText,
          metrics.finalStatus.label,
        ].join('\t');
      })
      .join('\n');

    try {
      await navigator.clipboard.writeText(`${header}\n${body}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // Ігноруємо помилку буфера обміну
    }
  }

  if (!open) return null;

  const panelCls = isDark
    ? 'bg-[#1E2430] border-slate-700/80 text-[#F1F5F9]'
    : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-[#0F172A] dark:text-slate-50';
  const subTextCls = isDark ? 'text-slate-300' : 'text-slate-600 dark:text-slate-300';
  const borderCls = isDark ? 'border-slate-700/80' : 'border-slate-200 dark:border-slate-700';
  const headCls = isDark
    ? 'bg-[#1E293B] text-slate-300'
    : 'bg-slate-50 dark:bg-slate-900/70 text-slate-600 dark:text-slate-300';
  const rowHoverCls = isDark ? 'hover:bg-[#1E293B]/80' : 'hover:bg-slate-50 dark:hover:bg-slate-700/40';
  const badgePalette = isDark ? DARK_TONE_BADGE : LIGHT_TONE_BADGE;

  const formattedDate = createdAt ? new Date(createdAt).toLocaleString('uk-UA') : '';

  return (
    <div
      className="fixed inset-0 z-[70] bg-slate-900/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Індивідуальні результати учнів"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-4xl max-h-[88vh] rounded-2xl border shadow-2xl flex flex-col overflow-hidden ${panelCls}`}
      >
        {/* Шапка */}
        <div className={`px-5 py-4 border-b flex flex-wrap items-start justify-between gap-3 shrink-0 ${borderCls}`}>
          <div className="min-w-0 space-y-0.5">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-500">
              <Table2 size={15} strokeWidth={1.75} />
              <span>Індивідуальні результати</span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold truncate">{title}</h2>
            <p className={`text-xs ${subTextCls}`}>
              {mode === 'boss' ? 'Спільний Бос теми' : 'Командна вежа'}
              {formattedDate ? ` · ${formattedDate}` : ''}
              {` · Учасників: ${summary.total}`}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyTable}
              disabled={rows.length === 0}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition disabled:opacity-45 ${
                copied
                  ? 'bg-emerald-600 text-white'
                  : isDark
                    ? 'bg-amber-600 hover:bg-amber-500 text-white'
                    : 'bg-emerald-600 hover:bg-emerald-700 text-white'
              }`}
            >
              {copied ? <Check size={15} strokeWidth={1.75} /> : <Copy size={15} strokeWidth={1.75} />}
              <span>{copied ? 'Скопійовано!' : 'Скопіювати таблицю'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Закрити"
              className={`w-9 h-9 rounded-xl border flex items-center justify-center transition ${
                isDark
                  ? 'bg-[#1E293B] border-slate-600 hover:bg-slate-700 text-[#F1F5F9]'
                  : 'bg-slate-100 dark:bg-slate-700 border-slate-200 dark:border-slate-600 hover:bg-slate-200 dark:hover:bg-slate-600'
              }`}
            >
              <X size={16} strokeWidth={1.75} />
            </button>
          </div>
        </div>

        {/* Підсумок + сортування */}
        <div className={`px-5 py-3 border-b flex flex-wrap items-center justify-between gap-3 shrink-0 ${borderCls}`}>
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border ${badgePalette.emerald}`}>
              <span>Працював активно: {summary.active}</span>
            </span>
            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border ${badgePalette.amber}`}>
              <span>Частково: {summary.partial}</span>
            </span>
            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border ${badgePalette.slate}`}>
              <span>Без участі: {summary.none}</span>
            </span>
          </div>

          <div className="inline-flex flex-wrap items-center gap-1.5">
            <span className={`inline-flex items-center gap-1 text-xs ${subTextCls}`}>
              <ArrowUpDown size={13} strokeWidth={1.75} />
              <span>Сортування:</span>
            </span>
            {[
              { id: 'score_desc', label: 'За балами' },
              { id: 'answers_asc', label: 'Неактивні зверху' },
              { id: 'answers_desc', label: 'Більше відповідей' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSortBy(opt.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition ${
                  sortBy === opt.id
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : isDark
                      ? 'bg-[#1E293B] border-slate-600 text-slate-200 hover:bg-slate-700'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Таблиця результатів */}
        <div className="flex-1 overflow-auto">
          {rows.length === 0 ? (
            <div className={`py-14 text-center text-sm space-y-2 ${subTextCls}`}>
              <Users size={24} strokeWidth={1.75} className="mx-auto opacity-60" />
              <div>У цій сесії ще немає збережених учасників.</div>
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-sm">
              <thead className={`sticky top-0 z-10 text-xs uppercase tracking-wider ${headCls}`}>
                <tr className={`border-b ${borderCls}`}>
                  <th className="py-3 px-4 font-bold">Учень</th>
                  <th className="py-3 px-3 font-bold text-center">Відповідей</th>
                  <th className="py-3 px-3 font-bold text-center">Точність</th>
                  <th className="py-3 px-3 font-bold text-center">Бали</th>
                  <th className="py-3 px-4 font-bold text-right">Статус</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ player, metrics }) => (
                  <tr key={player.id} className={`border-b last:border-b-0 transition ${borderCls} ${rowHoverCls}`}>
                    <td className="py-3 px-4 font-semibold">
                      {player?.display_name || 'Гравець'}
                    </td>
                    <td className="py-3 px-3 text-center font-mono tabular-nums font-semibold">
                      {metrics.totalQuestions > 0
                        ? `${metrics.answered} / ${metrics.totalQuestions}`
                        : metrics.answered}
                    </td>
                    <td className="py-3 px-3 text-center font-mono tabular-nums">
                      {metrics.accuracy}%
                    </td>
                    <td className="py-3 px-3 text-center font-mono tabular-nums">
                      <span className="font-bold">{metrics.score}</span>
                      {metrics.grade12 !== null && (
                        <span className={`ml-1.5 text-xs ${subTextCls}`}>
                          ({metrics.grade12}/12)
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full border text-xs font-semibold ${badgePalette[metrics.finalStatus.tone]}`}
                      >
                        {metrics.finalStatus.label}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
