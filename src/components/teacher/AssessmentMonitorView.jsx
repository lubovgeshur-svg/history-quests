import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Award,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  FileCheck2,
  Lock,
  Monitor,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { formatGradeLabel } from '../../lib/clioSession';
import { ASSESSMENT_STATUS_META } from '../../utils/assessmentPool';

const FILTER_OPTIONS = [
  { key: 'all', label: 'Усі' },
  { key: 'in_progress', label: 'У процесі' },
  { key: 'submitted', label: 'Здали' },
  { key: 'risk', label: 'Ризик' },
];

const POLL_INTERVAL_MS = 10000;

function formatTimeHHMM(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleTimeString('uk-UA', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function formatTimeHHMMSS(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleTimeString('uk-UA', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '—';
  }
}

function csvEscape(value) {
  const str = String(value ?? '');
  if (/[",\r\n;]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function monitorGradeBadgeCls(score12) {
  const n = Number(score12);
  if (!Number.isFinite(n) || score12 === null || score12 === undefined) {
    return 'bg-slate-100 dark:bg-slate-700/70 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-600';
  }
  if (n >= 10) {
    return 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/35';
  }
  if (n >= 7) {
    return 'bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-500/35';
  }
  if (n >= 4) {
    return 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/35';
  }
  return 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/35';
}

function classifyHonesty(attempt) {
  if (!attempt) {
    return {
      level: 'none',
      label: '—',
      tabSwitches: 0,
      awaySeconds: 0,
      splitScreen: false,
      events: [],
    };
  }
  const flags = attempt.anticheat_flags && typeof attempt.anticheat_flags === 'object'
    ? attempt.anticheat_flags
    : {};
  const tabSwitches = Number.isFinite(Number(flags.tab_switches)) ? Number(flags.tab_switches) : 0;
  const awaySeconds = Number.isFinite(Number(flags.away_seconds)) ? Number(flags.away_seconds) : 0;
  const splitScreen = Boolean(flags.split_screen);
  const events = Array.isArray(flags.events) ? flags.events : [];

  if (tabSwitches >= 3 || splitScreen) {
    return { level: 'risk', label: 'Ризик', tabSwitches, awaySeconds, splitScreen, events };
  }
  if (tabSwitches >= 1) {
    return { level: 'warning', label: 'Увага', tabSwitches, awaySeconds, splitScreen, events };
  }
  return { level: 'clean', label: 'Чисто', tabSwitches, awaySeconds, splitScreen, events };
}

export default function AssessmentMonitorView({
  assessment,
  activeClass = null,
  onBack,
  onAssessmentUpdated = null,
}) {
  // Усі хуки суворо на початку компонента
  const [liveAssessment, setLiveAssessment] = useState(assessment);
  const [students, setStudents] = useState([]);
  const [attempts, setAttempts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [filter, setFilter] = useState('all');
  const [busyAction, setBusyAction] = useState(false);

  const [projectorOpen, setProjectorOpen] = useState(false);
  const [eventsModalRow, setEventsModalRow] = useState(null);
  const [resetTarget, setResetTarget] = useState(null);
  const [resetting, setResetting] = useState(false);

  const noticeTimerRef = useRef(null);

  const flashNotice = useCallback((text) => {
    setNotice(text);
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => {
      setNotice((prev) => (prev === text ? '' : prev));
    }, 3200);
  }, []);

  useEffect(() => {
    setLiveAssessment(assessment);
  }, [assessment]);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    };
  }, []);

  const loadMonitorData = useCallback(
    async (silent = false) => {
      if (!liveAssessment?.id || !liveAssessment?.class_id) {
        setLoading(false);
        return;
      }
      if (silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      if (!silent) setError('');
      try {
        const [sRes, aRes] = await Promise.all([
          supabase
            .from('clio_students')
            .select('id, class_id, display_name')
            .eq('class_id', liveAssessment.class_id)
            .order('display_name', { ascending: true }),
          supabase
            .from('clio_assessment_attempts')
            .select(
              'id, assessment_id, student_id, status, current_index, score_raw, score_max, score_12, gr1_pct, gr2_pct, gr3_pct, anticheat_flags, started_at, submitted_at, updated_at'
            )
            .eq('assessment_id', liveAssessment.id),
        ]);

        if (sRes.error) throw sRes.error;
        if (aRes.error) throw aRes.error;

        setStudents(Array.isArray(sRes.data) ? sRes.data : []);
        setAttempts(Array.isArray(aRes.data) ? aRes.data : []);
      } catch (e) {
        if (!silent) {
          setError(e?.message || 'Не вдалося завантажити дані моніторингу.');
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [liveAssessment?.id, liveAssessment?.class_id]
  );

  useEffect(() => {
    loadMonitorData(false);
  }, [loadMonitorData]);

  // Supabase Realtime підписка на clio_assessment_attempts
  useEffect(() => {
    if (!liveAssessment?.id) return undefined;
    const channel = supabase
      .channel(`clio_monitor_attempts_${liveAssessment.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'clio_assessment_attempts',
          filter: `assessment_id=eq.${liveAssessment.id}`,
        },
        () => {
          loadMonitorData(true);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [liveAssessment?.id, loadMonitorData]);

  // Страхувальний polling кожні 10 с, коли контрольна відкрита
  useEffect(() => {
    if (liveAssessment?.status !== 'open') return undefined;
    const intervalId = window.setInterval(() => {
      loadMonitorData(true);
    }, POLL_INTERVAL_MS);
    return () => window.clearInterval(intervalId);
  }, [liveAssessment?.status, loadMonitorData]);

  // Закриття модалок по Esc
  useEffect(() => {
    if (!projectorOpen && !eventsModalRow && !resetTarget) return undefined;
    function onKey(e) {
      if (e.key === 'Escape') {
        setProjectorOpen(false);
        setEventsModalRow(null);
        if (!resetting) setResetTarget(null);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [projectorOpen, eventsModalRow, resetTarget, resetting]);

  const counts = liveAssessment?.config?.counts || {};
  const totalQuestions = useMemo(() => {
    const sum =
      Number(counts.chronology ?? 0) +
      Number(counts.matching ?? 0) +
      Number(counts.factcheck ?? 0) +
      Number(counts.quiz ?? 0);
    return sum > 0 ? sum : 12;
  }, [counts.chronology, counts.matching, counts.factcheck, counts.quiz]);

  const grEnabled = useMemo(
    () => ({
      gr1: Number(counts.chronology ?? 0) > 0,
      gr2: Number(counts.matching ?? 0) + Number(counts.factcheck ?? 0) > 0,
      gr3: Number(counts.quiz ?? 0) > 0,
    }),
    [counts.chronology, counts.matching, counts.factcheck, counts.quiz]
  );

  const mergedRows = useMemo(() => {
    const attemptByStudent = {};
    attempts.forEach((att) => {
      if (att?.student_id) attemptByStudent[att.student_id] = att;
    });

    const seenIds = new Set();
    const list = students.map((st) => {
      seenIds.add(st.id);
      const attempt = attemptByStudent[st.id] || null;
      const honesty = classifyHonesty(attempt);
      return {
        studentId: st.id,
        displayName: st.display_name || 'Учень',
        attempt,
        status: attempt?.status || 'not_started',
        honesty,
      };
    });

    // На випадок, якщо спроба залишилася без запису в students
    attempts.forEach((att) => {
      if (!seenIds.has(att.student_id)) {
        list.push({
          studentId: att.student_id,
          displayName: 'Учень',
          attempt: att,
          status: att.status || 'in_progress',
          honesty: classifyHonesty(att),
        });
      }
    });

    list.sort((a, b) => a.displayName.localeCompare(b.displayName, 'uk-UA'));
    return list;
  }, [students, attempts]);

  const kpi = useMemo(() => {
    const totalStudents = mergedRows.length;
    const submittedRows = mergedRows.filter((r) => r.status === 'submitted');
    const inProgressRows = mergedRows.filter((r) => r.status === 'in_progress');
    const antiCheatRows = mergedRows.filter(
      (r) => r.honesty.level === 'warning' || r.honesty.level === 'risk'
    );

    const scoreValues = submittedRows
      .map((r) => Number(r.attempt?.score_12))
      .filter((v) => Number.isFinite(v) && v >= 1 && v <= 12);
    const avgScore12 =
      scoreValues.length > 0
        ? (scoreValues.reduce((s, v) => s + v, 0) / scoreValues.length).toFixed(1)
        : '—';

    const avgPct = (key) => {
      const vals = submittedRows
        .map((r) => r.attempt?.[key])
        .filter((v) => v !== null && v !== undefined && Number.isFinite(Number(v)))
        .map(Number);
      if (vals.length === 0) return null;
      return Math.round(vals.reduce((s, v) => s + v, 0) / vals.length);
    };

    return {
      totalStudents,
      submittedCount: submittedRows.length,
      inProgressCount: inProgressRows.length,
      avgScore12,
      antiCheatCount: antiCheatRows.length,
      hasRisk: mergedRows.some((r) => r.honesty.level === 'risk'),
      avgGr1: avgPct('gr1_pct'),
      avgGr2: avgPct('gr2_pct'),
      avgGr3: avgPct('gr3_pct'),
    };
  }, [mergedRows]);

  const filteredRows = useMemo(() => {
    if (filter === 'in_progress') return mergedRows.filter((r) => r.status === 'in_progress');
    if (filter === 'submitted') return mergedRows.filter((r) => r.status === 'submitted');
    if (filter === 'risk') {
      return mergedRows.filter((r) => r.honesty.level === 'warning' || r.honesty.level === 'risk');
    }
    return mergedRows;
  }, [mergedRows, filter]);

  const updateAssessmentStatus = useCallback(
    async (nextStatus) => {
      if (!liveAssessment?.id || busyAction) return;
      setBusyAction(true);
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
          .eq('id', liveAssessment.id)
          .select('*')
          .single();
        if (err) throw err;
        setLiveAssessment(data);
        onAssessmentUpdated?.(data);
        flashNotice(`Статус змінено: ${ASSESSMENT_STATUS_META[nextStatus]?.label || nextStatus}`);
      } catch (e) {
        setError(e?.message || 'Не вдалося оновити статус контрольної.');
      } finally {
        setBusyAction(false);
      }
    },
    [liveAssessment?.id, busyAction, onAssessmentUpdated, flashNotice]
  );

  const toggleShowReview = useCallback(async () => {
    if (!liveAssessment?.id || busyAction) return;
    setBusyAction(true);
    setError('');
    const nextVal = !liveAssessment.show_review;
    try {
      const { data, error: err } = await supabase
        .from('clio_assessments')
        .update({ show_review: nextVal, updated_at: new Date().toISOString() })
        .eq('id', liveAssessment.id)
        .select('*')
        .single();
      if (err) throw err;
      setLiveAssessment(data);
      onAssessmentUpdated?.(data);
      flashNotice(
        nextVal ? 'Розбір відповідей відкрито для учнів.' : 'Розбір відповідей приховано.'
      );
    } catch (e) {
      setError(e?.message || 'Не вдалося змінити налаштування розбору.');
    } finally {
      setBusyAction(false);
    }
  }, [liveAssessment?.id, liveAssessment?.show_review, busyAction, onAssessmentUpdated, flashNotice]);

  const confirmResetAttempt = useCallback(async () => {
    if (!resetTarget?.attempt?.id || resetting) return;
    setResetting(true);
    setError('');
    try {
      const { error: err } = await supabase
        .from('clio_assessment_attempts')
        .delete()
        .eq('id', resetTarget.attempt.id);
      if (err) throw err;
      setAttempts((prev) => prev.filter((a) => a.id !== resetTarget.attempt.id));
      flashNotice(`Спробу учня ${resetTarget.displayName} скинуто.`);
      setResetTarget(null);
    } catch (e) {
      setError(e?.message || 'Не вдалося скинути спробу.');
    } finally {
      setResetting(false);
    }
  }, [resetTarget, resetting, flashNotice]);

  const handleDownloadCsv = useCallback(() => {
    const header = [
      'Учень',
      'Статус',
      'Оцінка (1-12)',
      'Бали',
      'ГР1 (%)',
      'ГР2 (%)',
      'ГР3 (%)',
      'Чесність',
      'Виходи з вкладки',
      'Час поза вкладкою (с)',
      'Split-screen',
    ];

    const lines = [header.map(csvEscape).join(';')];
    mergedRows.forEach((row) => {
      const att = row.attempt;
      const statusText =
        row.status === 'submitted'
          ? 'Здано'
          : row.status === 'in_progress'
            ? `У процесі (${Math.min(totalQuestions, Number(att?.current_index || 0) + 1)}/${totalQuestions})`
            : 'Не почав';
      const gradeStr = row.status === 'submitted' && att?.score_12 !== null && att?.score_12 !== undefined ? att.score_12 : '';
      const ptsStr =
        row.status === 'submitted' && att?.score_max > 0 ? `${att.score_raw ?? 0}/${att.score_max}` : '';
      const grVal = (key, enabled) =>
        row.status === 'submitted' && enabled && att?.[key] !== null && att?.[key] !== undefined
          ? att[key]
          : '';

      const cols = [
        row.displayName,
        statusText,
        gradeStr,
        ptsStr,
        grVal('gr1_pct', grEnabled.gr1),
        grVal('gr2_pct', grEnabled.gr2),
        grVal('gr3_pct', grEnabled.gr3),
        row.honesty.level === 'none' ? '' : row.honesty.label,
        att ? row.honesty.tabSwitches : '',
        att ? row.honesty.awaySeconds : '',
        att ? (row.honesty.splitScreen ? 'Так' : 'Ні') : '',
      ];
      lines.push(cols.map(csvEscape).join(';'));
    });

    const csvContent = `\uFEFF${lines.join('\r\n')}`;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const datePart = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `clio_kontrolna_${datePart}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    flashNotice('CSV-файл завантажено.');
  }, [mergedRows, totalQuestions, grEnabled, flashNotice]);

  const handleCopyGrades = useCallback(async () => {
    const text = mergedRows
      .map((row) => {
        const att = row.attempt;
        if (row.status !== 'submitted') {
          return `${row.displayName} — ${row.status === 'in_progress' ? 'у процесі' : 'не почав'}`;
        }
        const g1 = grEnabled.gr1 && att?.gr1_pct !== null && att?.gr1_pct !== undefined ? `${att.gr1_pct}%` : '—';
        const g2 = grEnabled.gr2 && att?.gr2_pct !== null && att?.gr2_pct !== undefined ? `${att.gr2_pct}%` : '—';
        const g3 = grEnabled.gr3 && att?.gr3_pct !== null && att?.gr3_pct !== undefined ? `${att.gr3_pct}%` : '—';
        return `${row.displayName} — ${att?.score_12 ?? '—'} (ГР1: ${g1}, ГР2: ${g2}, ГР3: ${g3})`;
      })
      .join('\n');

    try {
      await navigator.clipboard.writeText(text);
      flashNotice('Оцінки скопійовано');
    } catch {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        flashNotice('Оцінки скопійовано');
      } catch {
        setError('Не вдалося скопіювати оцінки до буфера обміну.');
      }
    }
  }, [mergedRows, grEnabled, flashNotice]);

  const stMeta = ASSESSMENT_STATUS_META[liveAssessment?.status] || ASSESSMENT_STATUS_META.draft;
  const pTime = Number(liveAssessment?.config?.time_limit_min) || 15;

  const renderHonestyBadge = (row) => {
    const h = row.honesty;
    if (h.level === 'none') {
      return <span className="text-xs text-slate-400 dark:text-slate-500">—</span>;
    }
    if (h.level === 'clean') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-xs font-semibold bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300">
          <ShieldCheck size={13} strokeWidth={1.75} />
          <span>Чисто</span>
        </span>
      );
    }
    const isRisk = h.level === 'risk';
    const cls = isRisk
      ? 'bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/35 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-500/25'
      : 'bg-amber-50 dark:bg-amber-500/15 border-amber-200 dark:border-amber-500/35 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-500/25';
    const metaText = [
      h.tabSwitches > 0 ? `${h.tabSwitches} вих. · ${h.awaySeconds}s` : null,
      h.splitScreen ? 'split-screen' : null,
    ]
      .filter(Boolean)
      .join(' · ');

    return (
      <button
        type="button"
        onClick={() => setEventsModalRow(row)}
        className={`inline-flex flex-col items-start gap-0.5 px-2.5 py-1 rounded-xl border text-left transition ${cls}`}
      >
        <span className="inline-flex items-center gap-1 text-xs font-semibold leading-none">
          {isRisk ? <ShieldAlert size={13} strokeWidth={1.75} /> : <AlertTriangle size={13} strokeWidth={1.75} />}
          <span>{h.label}</span>
        </span>
        {metaText && <span className="text-[10px] font-mono opacity-90 leading-tight">{metaText}</span>}
      </button>
    );
  };

  const renderStatusBadge = (row) => {
    if (row.status === 'submitted') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-xs font-semibold bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 size={12} strokeWidth={1.75} />
          <span>Здано {formatTimeHHMM(row.attempt?.submitted_at)}</span>
        </span>
      );
    }
    if (row.status === 'in_progress') {
      const qPos = Math.min(totalQuestions, Number(row.attempt?.current_index || 0) + 1);
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-xs font-semibold bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
          <span>Питання {qPos} / {totalQuestions}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full border text-xs font-semibold bg-slate-100 dark:bg-slate-700/70 border-slate-200 dark:border-slate-600 text-slate-600 dark:text-slate-300">
        Не почав
      </span>
    );
  };

  const formatGrPct = (val, enabled) => {
    if (!enabled || val === null || val === undefined || !Number.isFinite(Number(val))) return '—';
    return `${val}%`;
  };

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
          <button type="button" onClick={() => setError('')} aria-label="Закрити помилку">
            <X size={15} strokeWidth={1.75} />
          </button>
        </div>
      )}

      {notice && (
        <div className="p-3 rounded-2xl text-sm bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 font-medium flex items-center gap-2">
          <CheckCircle2 size={16} strokeWidth={1.75} className="shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Верхня панель керування */}
      <div className="clio-surface p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1.5 flex-1">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition"
            >
              <ArrowLeft size={15} strokeWidth={1.75} />
              <span>Назад</span>
            </button>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg sm:text-xl font-bold text-[#0F172A] dark:text-slate-50 leading-snug">
                {liveAssessment?.title || 'Контрольна робота'}
              </h2>
              <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-xs font-semibold ${stMeta.badgeCls}`}>
                {stMeta.label}
              </span>
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Код допуску: <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">{liveAssessment?.access_code}</span> · {pTime} хв
            </div>
          </div>

          <button
            type="button"
            onClick={() => loadMonitorData(true)}
            disabled={refreshing || loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 transition disabled:opacity-50"
          >
            <RefreshCw size={14} strokeWidth={1.75} className={refreshing ? 'animate-spin' : ''} />
            <span>Оновити</span>
          </button>
        </div>

        {/* Швидкі дії + експорт */}
        <div className="flex flex-wrap items-center gap-2">
          {liveAssessment?.status === 'open' && (
            <button
              type="button"
              disabled={busyAction}
              onClick={() => updateAssessmentStatus('paused')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-semibold transition"
            >
              <Pause size={14} strokeWidth={1.75} />
              <span>Пауза (Тривога)</span>
            </button>
          )}

          {(liveAssessment?.status === 'paused' || liveAssessment?.status === 'draft' || liveAssessment?.status === 'closed') && (
            <button
              type="button"
              disabled={busyAction}
              onClick={() => updateAssessmentStatus('open')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold transition"
            >
              <Play size={14} strokeWidth={1.75} />
              <span>{liveAssessment?.status === 'paused' ? 'Відновити' : 'Відкрити доступ'}</span>
            </button>
          )}

          {(liveAssessment?.status === 'open' || liveAssessment?.status === 'paused') && (
            <button
              type="button"
              disabled={busyAction}
              onClick={() => updateAssessmentStatus('closed')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 disabled:opacity-50 text-slate-800 dark:text-slate-100 text-xs font-semibold transition"
            >
              <Lock size={14} strokeWidth={1.75} />
              <span>Завершити</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setProjectorOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 hover:opacity-90 text-white dark:text-slate-900 text-xs font-semibold transition"
          >
            <Monitor size={14} strokeWidth={1.75} />
            <span>Код на проєктор</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadCsv}
            disabled={mergedRows.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition disabled:opacity-50"
          >
            <Download size={14} strokeWidth={1.75} />
            <span>Завантажити CSV</span>
          </button>

          <button
            type="button"
            onClick={handleCopyGrades}
            disabled={mergedRows.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition disabled:opacity-50"
          >
            <Copy size={14} strokeWidth={1.75} />
            <span>Копіювати оцінки</span>
          </button>

          <label className="ml-auto inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 cursor-pointer text-xs font-semibold text-slate-700 dark:text-slate-200">
            <input
              type="checkbox"
              checked={Boolean(liveAssessment?.show_review)}
              disabled={busyAction}
              onChange={toggleShowReview}
              className="w-4 h-4 accent-emerald-600 rounded"
            />
            <span>Показати розбір учням</span>
          </label>
        </div>
      </div>

      {/* 4 компактні KPI-картки */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="clio-surface p-4 space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
            <CheckCircle2 size={14} strokeWidth={1.75} className="text-emerald-600 dark:text-emerald-400" />
            <span>Здали</span>
          </div>
          <div className="text-2xl font-extrabold font-mono text-slate-900 dark:text-slate-50">
            {kpi.submittedCount} / {kpi.totalStudents}
          </div>
        </div>

        <div className="clio-surface p-4 space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
            <Clock size={14} strokeWidth={1.75} className="text-sky-600 dark:text-sky-400" />
            <span>У процесі</span>
          </div>
          <div className="text-2xl font-extrabold font-mono text-slate-900 dark:text-slate-50">
            {kpi.inProgressCount}
          </div>
        </div>

        <div className="clio-surface p-4 space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
            <Award size={14} strokeWidth={1.75} className="text-amber-600 dark:text-amber-400" />
            <span>Середній бал</span>
          </div>
          <div className="text-2xl font-extrabold font-mono text-slate-900 dark:text-slate-50">
            {kpi.avgScore12}
          </div>
        </div>

        <div
          className={`rounded-2xl border p-4 space-y-1 ${
            kpi.antiCheatCount > 0
              ? kpi.hasRisk
                ? 'bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/35'
                : 'bg-amber-50 dark:bg-amber-500/15 border-amber-200 dark:border-amber-500/35'
              : 'clio-surface'
          }`}
        >
          <div
            className={`inline-flex items-center gap-1.5 text-xs font-medium ${
              kpi.antiCheatCount > 0
                ? kpi.hasRisk
                  ? 'text-rose-700 dark:text-rose-300'
                  : 'text-amber-800 dark:text-amber-300'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <ShieldAlert size={14} strokeWidth={1.75} />
            <span>Сигнали античиту</span>
          </div>
          <div
            className={`text-2xl font-extrabold font-mono ${
              kpi.antiCheatCount > 0
                ? kpi.hasRisk
                  ? 'text-rose-700 dark:text-rose-300'
                  : 'text-amber-800 dark:text-amber-300'
                : 'text-slate-900 dark:text-slate-50'
            }`}
          >
            {kpi.antiCheatCount}
          </div>
        </div>
      </div>

      {/* Міні-смуга середніх результатів класу по НУШ */}
      <div className="clio-surface px-4 py-2.5 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="font-bold text-slate-900 dark:text-slate-50">Середній по класу:</span>
        <span className="font-mono">ГР1 — {kpi.avgGr1 !== null ? `${kpi.avgGr1}%` : '—'}</span>
        <span className="text-slate-300 dark:text-slate-600">·</span>
        <span className="font-mono">ГР2 — {kpi.avgGr2 !== null ? `${kpi.avgGr2}%` : '—'}</span>
        <span className="text-slate-300 dark:text-slate-600">·</span>
        <span className="font-mono">ГР3 — {kpi.avgGr3 !== null ? `${kpi.avgGr3}%` : '—'}</span>
      </div>

      {/* Фільтри */}
      <div className="flex flex-wrap items-center gap-1.5">
        {FILTER_OPTIONS.map((opt) => {
          const active = filter === opt.key;
          return (
            <button
              key={opt.key}
              type="button"
              onClick={() => setFilter(opt.key)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition ${
                active
                  ? 'bg-emerald-600 dark:bg-emerald-500 border-emerald-600 dark:border-emerald-500 text-white'
                  : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="clio-surface p-8 text-center text-sm text-slate-600 dark:text-slate-300">
          Завантажуємо результати учнів…
        </div>
      ) : filteredRows.length === 0 ? (
        <div className="clio-surface p-8 text-center text-sm text-slate-600 dark:text-slate-300">
          Немає учнів за обраним фільтром.
        </div>
      ) : (
        <>
          {/* Таблиця для ПК */}
          <div className="hidden md:block clio-surface overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-700 text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4">Учень</th>
                  <th className="py-3 px-3">Статус</th>
                  <th className="py-3 px-3">Оцінка (1–12)</th>
                  <th className="py-3 px-2.5 text-center">ГР1</th>
                  <th className="py-3 px-2.5 text-center">ГР2</th>
                  <th className="py-3 px-2.5 text-center">ГР3</th>
                  <th className="py-3 px-3">Чесність</th>
                  <th className="py-3 px-3 text-right">Дія</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60">
                {filteredRows.map((row) => {
                  const att = row.attempt;
                  const isSub = row.status === 'submitted';
                  return (
                    <tr key={row.studentId} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/60 transition">
                      <td className="py-3 px-4 text-sm font-semibold text-slate-900 dark:text-slate-50">
                        {row.displayName}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">{renderStatusBadge(row)}</td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        {isSub ? (
                          <div className="flex flex-col items-start gap-0.5">
                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-lg border font-mono text-sm font-bold ${monitorGradeBadgeCls(att?.score_12)}`}>
                              {att?.score_12 ?? '—'}
                            </span>
                            {att?.score_max > 0 && (
                              <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                                {att.score_raw ?? 0} / {att.score_max} б.
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-3 px-2.5 text-center font-mono text-xs font-semibold text-slate-700 dark:text-slate-200">
                        {isSub ? formatGrPct(att?.gr1_pct, grEnabled.gr1) : '—'}
                      </td>
                      <td className="py-3 px-2.5 text-center font-mono text-xs font-semibold text-slate-700 dark:text-slate-200">
                        {isSub ? formatGrPct(att?.gr2_pct, grEnabled.gr2) : '—'}
                      </td>
                      <td className="py-3 px-2.5 text-center font-mono text-xs font-semibold text-slate-700 dark:text-slate-200">
                        {isSub ? formatGrPct(att?.gr3_pct, grEnabled.gr3) : '—'}
                      </td>
                      <td className="py-3 px-3">{renderHonestyBadge(row)}</td>
                      <td className="py-3 px-3 text-right">
                        {att ? (
                          <button
                            type="button"
                            onClick={() => setResetTarget(row)}
                            title="Скинути спробу"
                            aria-label={`Скинути спробу для ${row.displayName}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-500/15 hover:border-rose-200 dark:hover:border-rose-500/35 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 transition"
                          >
                            <RotateCcw size={13} strokeWidth={1.75} />
                            <span>Скинути</span>
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Картки для мобільного (< 768px) */}
          <div className="md:hidden space-y-2.5">
            {filteredRows.map((row) => {
              const att = row.attempt;
              const isSub = row.status === 'submitted';
              return (
                <div key={row.studentId} className="clio-surface p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1.5">
                      <div className="text-sm font-bold text-slate-900 dark:text-slate-50 break-words">
                        {row.displayName}
                      </div>
                      {renderStatusBadge(row)}
                    </div>
                    {isSub && (
                      <div className="text-right shrink-0 space-y-0.5">
                        <span className={`inline-flex items-center px-2.5 py-1 rounded-xl border font-mono text-base font-bold ${monitorGradeBadgeCls(att?.score_12)}`}>
                          {att?.score_12 ?? '—'}
                        </span>
                        {att?.score_max > 0 && (
                          <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                            {att.score_raw ?? 0} / {att.score_max} б.
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {isSub && (
                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 dark:border-slate-700/70">
                      <div className="text-center rounded-xl bg-slate-50 dark:bg-slate-800/70 py-1.5">
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">ГР1</div>
                        <div className="text-xs font-mono font-bold text-slate-800 dark:text-slate-100">
                          {formatGrPct(att?.gr1_pct, grEnabled.gr1)}
                        </div>
                      </div>
                      <div className="text-center rounded-xl bg-slate-50 dark:bg-slate-800/70 py-1.5">
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">ГР2</div>
                        <div className="text-xs font-mono font-bold text-slate-800 dark:text-slate-100">
                          {formatGrPct(att?.gr2_pct, grEnabled.gr2)}
                        </div>
                      </div>
                      <div className="text-center rounded-xl bg-slate-50 dark:bg-slate-800/70 py-1.5">
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">ГР3</div>
                        <div className="text-xs font-mono font-bold text-slate-800 dark:text-slate-100">
                          {formatGrPct(att?.gr3_pct, grEnabled.gr3)}
                        </div>
                      </div>
                    </div>
                  )}

                  {att && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-700/70">
                      <div>{renderHonestyBadge(row)}</div>
                      <button
                        type="button"
                        onClick={() => setResetTarget(row)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300"
                      >
                        <RotateCcw size={13} strokeWidth={1.75} />
                        <span>Скинути спробу</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Модалка хронології подій античиту */}
      {eventsModalRow && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setEventsModalRow(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="clio-surface shadow-xl max-w-md w-full p-5 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[#0F172A] dark:text-slate-50">
                  {eventsModalRow.displayName}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Виходи з вкладки: {eventsModalRow.honesty.tabSwitches} · Поза сторінкою: {eventsModalRow.honesty.awaySeconds} с
                  {eventsModalRow.honesty.splitScreen ? ' · Split-screen' : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEventsModalRow(null)}
                aria-label="Закрити"
                className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-200"
              >
                <X size={16} strokeWidth={1.75} />
              </button>
            </div>

            {eventsModalRow.honesty.events.length === 0 ? (
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Детальний журнал переходів порожній
                {eventsModalRow.honesty.splitScreen ? ' (зафіксовано режим split-screen).' : '.'}
              </p>
            ) : (
              <div className="max-h-64 overflow-y-auto space-y-2">
                {eventsModalRow.honesty.events.map((ev, i) => (
                  <div
                    key={`${ev?.at || i}_${i}`}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs"
                  >
                    <span className="font-mono text-slate-700 dark:text-slate-200">
                      {formatTimeHHMMSS(ev?.at)}
                    </span>
                    <span className="font-mono font-bold text-amber-700 dark:text-amber-400">
                      {ev?.away_sec ?? 0} с поза вкладкою
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Вбудоване підтвердження скидання спроби (без window.confirm) */}
      {resetTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => !resetting && setResetTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="clio-surface shadow-xl max-w-sm w-full p-5 space-y-4"
          >
            <h3 className="text-base font-bold text-[#0F172A] dark:text-slate-50">
              Скинути спробу учня?
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Результат і прогрес учня <strong>{resetTarget.displayName}</strong> буде видалено, щоб він міг пройти роботу знову.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={resetting}
                onClick={() => setResetTarget(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Скасувати
              </button>
              <button
                type="button"
                disabled={resetting}
                onClick={confirmResetAttempt}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-semibold"
              >
                {resetting ? 'Скидаємо…' : 'Скинути спробу'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 16:9 модалка «Код на проєктор» */}
      {projectorOpen && (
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
              onClick={() => setProjectorOpen(false)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-700/70 hover:bg-slate-600/80 border border-slate-500/50 text-sm font-semibold text-[#F1F5F9] transition"
            >
              <span>Закрити (Esc)</span>
              <X size={16} strokeWidth={1.75} />
            </button>
          </div>

          <div className="flex-1 flex flex-col items-center justify-center text-center gap-6">
            <span className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-full border text-sm sm:text-base font-bold ${stMeta.projectorBadgeCls}`}>
              <span>{stMeta.label}</span>
            </span>
            <h2 className="text-2xl sm:text-4xl lg:text-5xl font-bold text-[#F1F5F9] max-w-4xl leading-tight">
              {liveAssessment?.title}
            </h2>
            <div className="px-6 sm:px-12 py-6 sm:py-8 rounded-3xl bg-[#1E2430]/75 border border-slate-500/40 shadow-2xl">
              <div className="text-xs sm:text-sm font-bold uppercase tracking-[0.2em] text-slate-300 mb-3">
                Код допуску
              </div>
              <div className="text-7xl sm:text-9xl font-mono font-extrabold tracking-[0.25em] text-amber-300 leading-none pl-[0.25em]">
                {liveAssessment?.access_code}
              </div>
            </div>
            <div className="inline-flex items-center gap-2 text-base sm:text-xl font-semibold text-slate-200">
              <Clock size={22} strokeWidth={1.75} className="text-emerald-300" />
              <span>Ліміт часу: {pTime} хв</span>
            </div>
          </div>

          <div className="text-center text-xs sm:text-sm text-slate-400">
            {activeClass ? formatGradeLabel(activeClass.grade) || activeClass.name : ''}
            {activeClass?.subject ? ` · ${activeClass.subject}` : ''}
          </div>
        </div>
      )}
    </div>
  );
}
