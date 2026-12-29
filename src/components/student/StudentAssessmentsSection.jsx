import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  KeyRound,
  Loader2,
  Lock,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { getGradeTone } from '../../lib/grading';
import { ASSESSMENT_STATUS_META } from '../../utils/assessmentPool';
import {
  buildAssessmentVariant,
  fetchPacksByIds,
  gradeAssessment,
} from '../../utils/assessmentEngine';
import LessonMedia from '../LessonMedia';
import AssessmentPlayer from './AssessmentPlayer';

const QUIZ_LETTERS = ['А', 'Б', 'В', 'Г'];

function AssessmentReviewModal({ assessment, attempt, onClose }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reviewData, setReviewData] = useState(null);

  useEffect(() => {
    let active = true;
    async function loadReview() {
      setLoading(true);
      setError('');
      try {
        const packs = await fetchPacksByIds(supabase, assessment?.pack_ids || []);
        const variant = buildAssessmentVariant(packs, assessment?.config || {}, attempt?.seed);
        const graded = gradeAssessment(variant, attempt?.answers || {});
        if (!active) return;
        setReviewData({ variant, graded });
      } catch (e) {
        if (!active) return;
        setError(e?.message || 'Не вдалося відкрити розбір роботи.');
      } finally {
        if (active) setLoading(false);
      }
    }
    loadReview();
    return () => {
      active = false;
    };
  }, [assessment, attempt]);

  return (
    <div className="fixed inset-0 z-[95] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5">
      <div className="w-full max-w-2xl max-h-[90dvh] flex flex-col rounded-3xl bg-[#F6F8F7] dark:bg-slate-900 border border-slate-200 dark:border-slate-700 overflow-hidden shadow-2xl">
        <div className="shrink-0 bg-white dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 px-5 py-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-50 truncate">
              Розбір: {assessment.title}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Результат: {attempt.score_12 ?? '—'} / 12 ({attempt.score_raw ?? 0} з {attempt.score_max ?? 0} б.)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрити розбір"
            className="shrink-0 w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-200 flex items-center justify-center hover:bg-slate-200 dark:hover:bg-slate-600 transition"
          >
            <X size={18} strokeWidth={1.75} />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-3.5">
          {loading ? (
            <div className="clio-surface p-10 text-center space-y-2">
              <Loader2 size={22} strokeWidth={1.75} className="mx-auto animate-spin text-emerald-600" />
              <p className="text-sm text-slate-600 dark:text-slate-300">Завантажуємо розбір…</p>
            </div>
          ) : error ? (
            <div className="clio-surface p-6 text-center text-sm text-rose-600 dark:text-rose-400">
              {error}
            </div>
          ) : reviewData ? (
            reviewData.variant.questions.map((q, idx) => {
              const bd = reviewData.graded.breakdown[idx];
              const ans = (attempt?.answers || {})[q.id];
              const isPartial = bd.earned > 0 && bd.earned < bd.maxPoints;

              return (
                <div key={q.id} className="clio-surface p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      #{idx + 1} · {q.gr}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-mono font-bold px-2.5 py-0.5 rounded-full border ${
                        bd.isFull
                          ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                          : isPartial
                            ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-200 dark:border-amber-500/35 text-amber-700 dark:text-amber-300'
                            : 'bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/35 text-rose-700 dark:text-rose-300'
                      }`}
                    >
                      {bd.isFull ? (
                        <CheckCircle2 size={13} strokeWidth={1.75} />
                      ) : isPartial ? (
                        <AlertTriangle size={13} strokeWidth={1.75} />
                      ) : (
                        <XCircle size={13} strokeWidth={1.75} />
                      )}
                      <span>
                        {bd.earned} / {bd.maxPoints}
                      </span>
                    </span>
                  </div>

                  {q.block === 'chronology' && (() => {
                    const itemById = {};
                    q.items.forEach((it) => { itemById[it.id] = it; });
                    const userArr = Array.isArray(ans) ? ans : [];
                    return (
                      <div className="space-y-2">
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-50">{q.prompt}</p>
                        <div className="space-y-1.5">
                          {q.correctOrder.map((cid, pos) => {
                            const item = itemById[cid];
                            const rightSpot = userArr[pos] === cid;
                            return (
                              <div
                                key={cid}
                                className={`p-2.5 rounded-xl border text-xs sm:text-sm flex items-start gap-2 ${
                                  rightSpot
                                    ? 'bg-emerald-50/70 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30'
                                    : 'bg-rose-50/60 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/30'
                                }`}
                              >
                                <span className="shrink-0 font-mono font-bold text-slate-700 dark:text-slate-200">
                                  {pos + 1}.
                                </span>
                                <div className="min-w-0 space-y-0.5">
                                  <div className="font-semibold text-slate-900 dark:text-slate-50">
                                    {item?.dateLabel ? `${item.dateLabel} — ` : ''}{item?.text}
                                  </div>
                                  {!rightSpot && (
                                    <div className="text-xs text-rose-700 dark:text-rose-300">
                                      Твоя позиція: {userArr.indexOf(cid) !== -1 ? userArr.indexOf(cid) + 1 : 'не вказано'}
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}

                  {q.block === 'matching' && (() => {
                    const leftById = {};
                    const rightById = {};
                    q.leftItems.forEach((l) => { leftById[l.id] = l; });
                    q.rightItems.forEach((r) => { rightById[r.id] = r; });
                    const userMap = ans && typeof ans === 'object' ? ans : {};
                    return (
                      <div className="space-y-2">
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-50">{q.prompt}</p>
                        <div className="space-y-1.5">
                          {Object.entries(q.correctMap).map(([lid, rid]) => {
                            const ok = userMap[lid] === rid;
                            return (
                              <div
                                key={lid}
                                className={`p-2.5 rounded-xl border text-xs sm:text-sm space-y-0.5 ${
                                  ok
                                    ? 'bg-emerald-50/70 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30'
                                    : 'bg-rose-50/60 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/30'
                                }`}
                              >
                                <div className="font-semibold text-slate-900 dark:text-slate-50">
                                  {leftById[lid]?.text} — {rightById[rid]?.text}
                                </div>
                                {!ok && (
                                  <div className="text-xs text-rose-700 dark:text-rose-300">
                                    Твоя відповідь: {rightById[userMap[lid]]?.text || 'не вибрано'}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}

                  {q.block === 'factcheck' && (
                    <div className="space-y-2">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-50">{q.statement}</p>
                      {q.sourceText && (
                        <div className="border-l-4 border-amber-500 bg-slate-50 dark:bg-slate-800/60 px-3 py-2 rounded-r-xl space-y-1">
                          <div className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-400">
                            <FileText size={12} strokeWidth={1.75} />
                            <span>Історичне джерело</span>
                          </div>
                          <p className="italic text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                            {q.sourceText}
                          </p>
                        </div>
                      )}
                      {(q.image || q.image_url) && (
                        <LessonMedia
                          src={q.image || q.image_url}
                          caption={q.imageCaption}
                          alt="Ілюстрація до завдання"
                          variant="student"
                          maxHeight="max-h-40"
                        />
                      )}
                      <div className="flex flex-wrap gap-3 text-xs">
                        <span className="text-slate-600 dark:text-slate-300">
                          Твоя відповідь:{' '}
                          <strong className="text-slate-900 dark:text-slate-50">
                            {typeof ans === 'boolean' ? (ans ? 'Правда' : 'Фейк') : 'не вибрано'}
                          </strong>
                        </span>
                        <span className="text-emerald-700 dark:text-emerald-400">
                          Правильно: <strong>{q.correctAnswer ? 'Правда' : 'Фейк'}</strong>
                        </span>
                      </div>
                      {(q.correction || q.insight) && (
                        <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-100/80 dark:bg-slate-800 rounded-xl p-2.5 leading-relaxed">
                          {q.correction || q.insight}
                        </p>
                      )}
                    </div>
                  )}

                  {q.block === 'quiz' && (
                    <div className="space-y-2">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-50">{q.question}</p>
                      {q.sourceText && (
                        <div className="border-l-4 border-amber-500 bg-slate-50 dark:bg-slate-800/60 px-3 py-2 rounded-r-xl space-y-1">
                          <div className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-400">
                            <FileText size={12} strokeWidth={1.75} />
                            <span>Історичне джерело</span>
                          </div>
                          <p className="italic text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                            {q.sourceText}
                          </p>
                        </div>
                      )}
                      {(q.image || q.image_url) && (
                        <LessonMedia
                          src={q.image || q.image_url}
                          caption={q.imageCaption}
                          alt="Ілюстрація до завдання"
                          variant="student"
                          maxHeight="max-h-40"
                        />
                      )}
                      <div className="space-y-1 text-xs sm:text-sm">
                        <div className="text-slate-600 dark:text-slate-300">
                          Твоя відповідь:{' '}
                          <strong className="text-slate-900 dark:text-slate-50">
                            {typeof ans === 'number' && q.options[ans]
                              ? `${QUIZ_LETTERS[ans] || ''}) ${q.options[ans]}`
                              : 'не вибрано'}
                          </strong>
                        </div>
                        <div className="text-emerald-700 dark:text-emerald-400">
                          Правильно:{' '}
                          <strong>
                            {QUIZ_LETTERS[q.correctIndex] || ''}) {q.options[q.correctIndex]}
                          </strong>
                        </div>
                      </div>
                      {q.explanation && (
                        <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-100/80 dark:bg-slate-800 rounded-xl p-2.5 leading-relaxed">
                          {q.explanation}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          ) : null}
        </div>
      </div>
    </div>
  );
}

export default function StudentAssessmentsSection({
  studentSession,
  onActiveCountChange,
}) {
  // Усі хуки суворо перед будь-яким умовним return
  const [assessments, setAssessments] = useState([]);
  const [attemptsByAssessment, setAttemptsByAssessment] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [codeModalItem, setCodeModalItem] = useState(null);
  const [codeInput, setCodeInput] = useState('');
  const [codeError, setCodeError] = useState('');
  const [starting, setStarting] = useState(false);

  const [activeSession, setActiveSession] = useState(null); // { assessment, attempt }
  const [reviewItem, setReviewItem] = useState(null); // { assessment, attempt }

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data: assRows, error: assErr } = await supabase
        .from('clio_assessments')
        .select('id, class_id, title, pack_ids, access_code, status, show_review, config, paused_at, created_at')
        .eq('class_id', studentSession.classId)
        .in('status', ['open', 'paused', 'closed'])
        .order('created_at', { ascending: false });

      if (assErr) throw assErr;

      const rows = Array.isArray(assRows) ? assRows : [];
      const ids = rows.map((r) => r.id);

      let attMap = {};
      if (ids.length > 0) {
        const { data: attRows, error: attErr } = await supabase
          .from('clio_assessment_attempts')
          .select('*')
          .eq('student_id', studentSession.studentId)
          .in('assessment_id', ids);

        if (!attErr && Array.isArray(attRows)) {
          attRows.forEach((a) => {
            attMap[a.assessment_id] = a;
          });
        }
      }

      const visible = rows.filter(
        (r) => r.status === 'open' || r.status === 'paused' || Boolean(attMap[r.id])
      );
      const openCount = visible.filter((r) => r.status === 'open' && attMap[r.id]?.status !== 'submitted').length;

      setAssessments(visible);
      setAttemptsByAssessment(attMap);
      onActiveCountChange?.(openCount);
    } catch (e) {
      setError(e?.message || 'Не вдалося завантажити контрольні роботи.');
    } finally {
      setLoading(false);
    }
  }, [studentSession.classId, studentSession.studentId, onActiveCountChange]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const startAttemptWithCode = useCallback(
    async (rawCode) => {
      if (!codeModalItem || starting) return;
      const clean = String(rawCode ?? '').replace(/\D/g, '').trim();
      const expected = String(codeModalItem.access_code ?? '').trim();

      if (clean.length < 4) {
        setCodeError('Введіть 4 цифри коду допуску.');
        return;
      }
      if (clean !== expected) {
        setCodeError('Невірний код допуску.');
        return;
      }

      setStarting(true);
      setCodeError('');
      try {
        const seed = `${codeModalItem.id}:${studentSession.studentId}`;
        const insertPayload = {
          assessment_id: codeModalItem.id,
          student_id: studentSession.studentId,
          seed,
          status: 'in_progress',
          current_index: 0,
          answers: {},
          anticheat_flags: {
            tab_switches: 0,
            away_seconds: 0,
            split_screen: false,
            events: [],
          },
        };

        let attemptRow = null;
        const { data, error: insErr } = await supabase
          .from('clio_assessment_attempts')
          .insert(insertPayload)
          .select('*')
          .single();

        if (insErr) {
          // На випадок повторного кліку / унікального обмеження — читаємо існуючу спробу
          const { data: existing, error: fetchErr } = await supabase
            .from('clio_assessment_attempts')
            .select('*')
            .eq('assessment_id', codeModalItem.id)
            .eq('student_id', studentSession.studentId)
            .maybeSingle();
          if (fetchErr || !existing) throw insErr;
          attemptRow = existing;
        } else {
          attemptRow = data;
        }

        const chosenAssessment = codeModalItem;
        setAttemptsByAssessment((prev) => ({
          ...prev,
          [chosenAssessment.id]: attemptRow,
        }));
        setCodeModalItem(null);
        setCodeInput('');
        setActiveSession({ assessment: chosenAssessment, attempt: attemptRow });
      } catch (e) {
        setCodeError(e?.message || 'Не вдалося розпочати роботу. Спробуйте ще раз.');
      } finally {
        setStarting(false);
      }
    },
    [codeModalItem, starting, studentSession.studentId]
  );

  const handleCodeChange = (e) => {
    const val = e.target.value.replace(/\D/g, '').slice(0, 4);
    setCodeInput(val);
    setCodeError('');
    if (val.length === 4) {
      startAttemptWithCode(val);
    }
  };

  const handlePlayerSubmitted = useCallback(
    (updatedAttempt) => {
      if (updatedAttempt?.assessment_id) {
        setAttemptsByAssessment((prev) => ({
          ...prev,
          [updatedAttempt.assessment_id]: updatedAttempt,
        }));
      }
      setActiveSession(null);
      loadData();
    },
    [loadData]
  );

  if (activeSession) {
    return (
      <AssessmentPlayer
        assessment={activeSession.assessment}
        attempt={activeSession.attempt}
        studentSession={studentSession}
        onSubmitted={handlePlayerSubmitted}
        onExit={() => {
          setActiveSession(null);
          loadData();
        }}
      />
    );
  }

  return (
    <div className="space-y-3">
      {error && (
        <div
          role="alert"
          className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-500/40 text-sm text-rose-700 dark:text-rose-200"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="clio-surface p-8 text-center text-sm text-slate-600 dark:text-slate-300">
          Завантажуємо контрольні роботи…
        </div>
      ) : assessments.length === 0 ? (
        <div className="clio-surface p-8 text-center space-y-2.5">
          <div className="mx-auto w-10 h-10 rounded-2xl bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-300 flex items-center justify-center">
            <ShieldCheck size={19} strokeWidth={1.75} />
          </div>
          <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
            Наразі відкритих контрольних робіт немає.
          </p>
        </div>
      ) : (
        assessments.map((item) => {
          const att = attemptsByAssessment[item.id];
          const isSubmitted = att?.status === 'submitted';
          const isInProgress = att?.status === 'in_progress';
          const statusMeta = ASSESSMENT_STATUS_META[item.status] || ASSESSMENT_STATUS_META.open;
          const timeLimitMin = Number(item?.config?.time_limit_min || 15);
          const gradeTone = getGradeTone(isSubmitted ? att?.score_12 : null);

          return (
            <div key={item.id} className="clio-surface p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1.5">
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-50 leading-snug break-words">
                    {item.title}
                  </h3>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-xs font-semibold ${statusMeta.badgeCls}`}
                    >
                      {statusMeta.label}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                      <Clock size={12} strokeWidth={1.75} />
                      <span>{timeLimitMin} хв</span>
                    </span>
                  </div>
                </div>

                {isSubmitted && (
                  <span
                    className={`shrink-0 text-sm font-mono font-bold px-3 py-1 rounded-xl border ${gradeTone.badgeCls}`}
                  >
                    {att.score_12 ?? '—'} / 12
                  </span>
                )}
              </div>

              {isSubmitted ? (
                <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1 border-t border-slate-100 dark:border-slate-700/70">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {att.gr1_pct !== null && att.gr1_pct !== undefined && (
                      <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                        ГР1: {att.gr1_pct}%
                      </span>
                    )}
                    {att.gr2_pct !== null && att.gr2_pct !== undefined && (
                      <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                        ГР2: {att.gr2_pct}%
                      </span>
                    )}
                    {att.gr3_pct !== null && att.gr3_pct !== undefined && (
                      <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                        ГР3: {att.gr3_pct}%
                      </span>
                    )}
                  </div>

                  {item.show_review ? (
                    <button
                      type="button"
                      onClick={() => setReviewItem({ assessment: item, attempt: att })}
                      className="min-h-[38px] px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-900 dark:text-slate-50 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition"
                    >
                      <Eye size={14} strokeWidth={1.75} />
                      <span>Переглянути розбір</span>
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                      <Lock size={12} strokeWidth={1.75} />
                      <span>Розбір відкриє вчитель</span>
                    </span>
                  )}
                </div>
              ) : isInProgress ? (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setActiveSession({ assessment: item, attempt: att })}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white text-sm font-semibold transition"
                  >
                    Продовжити роботу
                  </button>
                </div>
              ) : item.status === 'open' ? (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setCodeModalItem(item);
                      setCodeInput('');
                      setCodeError('');
                    }}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white text-sm font-semibold transition"
                  >
                    Розпочати
                  </button>
                </div>
              ) : (
                <div className="text-xs font-medium text-amber-700 dark:text-amber-300">
                  Очікуйте відновлення роботи вчителем.
                </div>
              )}
            </div>
          );
        })
      )}

      {/* Модалка введення 4-значного коду допуску */}
      {codeModalItem && (
        <div className="fixed inset-0 z-[90] bg-slate-900/55 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <KeyRound size={18} strokeWidth={1.75} />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
                    Код допуску
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1">
                    {codeModalItem.title}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCodeModalItem(null);
                  setCodeInput('');
                  setCodeError('');
                }}
                aria-label="Закрити"
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 flex items-center justify-center transition"
              >
                <X size={18} strokeWidth={1.75} />
              </button>
            </div>

            <div className="space-y-2">
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={4}
                value={codeInput}
                onChange={handleCodeChange}
                placeholder="0000"
                autoFocus
                className="w-full h-14 text-center font-mono text-2xl font-bold tracking-[0.45em] rounded-2xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-50 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              {codeError && (
                <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400 text-center">
                  {codeError}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() => startAttemptWithCode(codeInput)}
              disabled={starting || codeInput.length < 4}
              className="w-full min-h-[46px] rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 text-white text-sm font-semibold transition disabled:opacity-50"
            >
              {starting ? 'Перевіряємо…' : 'Почати роботу'}
            </button>
          </div>
        </div>
      )}

      {/* Модалка розбору помилок (коли show_review === true) */}
      {reviewItem && (
        <AssessmentReviewModal
          assessment={reviewItem.assessment}
          attempt={reviewItem.attempt}
          onClose={() => setReviewItem(null)}
        />
      )}
    </div>
  );
}
