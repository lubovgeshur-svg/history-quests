import { useMemo, useRef, useState } from 'react';
import { gradeCases, levelLabel, scoreOpenAnswer } from '../lib/grading';
import { gradeBadgeClass, revealAnswers, saveAttempt, shuffleOptions, useActivityTracker } from '../lib/questUtils';
import { awardClioElevation, checkRematchAvailable, computeBaseMeters } from '../lib/elevation';
import { useAntiCheat } from '../hooks/useAntiCheat';
import AntiCheatToast from './AntiCheatToast';
import QuestElevationBanner from './QuestElevationBanner';

export default function Track3Module({ quest, questions, studentId, clioStudentId = null, onElevationAwarded, onBack, onComplete }) {
  const [q1Ans, setQ1Ans] = useState({});
  const [q2Ans, setQ2Ans] = useState({}); // текст для відкритого питання АБО origIdx для 2-го тесту
  const [checked, setChecked] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [isRematch, setIsRematch] = useState(false);
  const [runId, setRunId] = useState(0);
  const [elevationResult, setElevationResult] = useState(null);
  const awardedRunRef = useRef(-1);

  const items = useMemo(
    () => questions.filter((q) => q.stage === 'practice' && q.module === 'ГР3'),
    [questions]
  );

  const shuffled = useMemo(() => {
    const map = {};
    items.forEach((q) => {
      map[q.id] = {
        q1: shuffleOptions(q.options || []),
        q2: shuffleOptions(q.public_extra?.q2_options || []),
      };
    });
    return map;
  }, [items]);

  const getActivity = useActivityTracker(!checked);
  const antiCheat = useAntiCheat(!checked, runId);

  async function handleCheck() {
    setBusy(true);
    setError('');
    try {
      const { durationSec } = getActivity();
      const { tabSwitches, honestyInfo } = antiCheat.getSnapshot();
      const keysMap = await revealAnswers(items.map((q) => q.id));
      let totalPts = 0;
      let maxPts = 0;
      const perCase = {};

      items.forEach((q) => {
        const k = keysMap.get(q.id);
        const isTwoTests = q.public_extra?.case_mode === 'two_tests';
        if (isTwoTests) {
          const p1 = k && q1Ans[q.id] === k.correct_answer?.q1 ? 1 : 0;
          const p2 = k && q2Ans[q.id] === k.correct_answer?.q2 ? 1 : 0;
          totalPts += p1 + p2;
          maxPts += 2;
          perCase[q.id] = { p1, p2, max: 2, isTwoTests: true };
        } else {
          const p1 = k && q1Ans[q.id] === k.correct_answer ? 1 : 0;
          const p2 = scoreOpenAnswer(q2Ans[q.id], k?.extra?.open_keywords || []);
          totalPts += p1 + p2;
          maxPts += 3;
          perCase[q.id] = { p1, p2, max: 3, isTwoTests: false };
        }
      });

      const finalGrade = maxPts === 12
        ? gradeCases(totalPts)
        : Math.max(1, Math.min(12, Math.round((totalPts / Math.max(1, maxPts)) * 12)));

      const saved = await saveAttempt({
        studentId,
        questId: quest.id,
        scoreGr3: finalGrade,
        grade12: finalGrade,
        durationSec,
        tabSwitches,
        details: { track: 'ГР3', points: totalPts, max: maxPts, open_answers: q2Ans },
      });
      const accuracyPct = Math.round((totalPts / Math.max(1, maxPts)) * 100);
      setChecked({ keysMap, totalPts, maxPts, accuracyPct, finalGrade, perCase, saved });
      onComplete(saved);

      if (awardedRunRef.current !== runId) {
        awardedRunRef.current = runId;
        const questKey = `${quest.id}:gr3`;
        const baseMeters = computeBaseMeters(totalPts, Math.max(1, maxPts));
        setElevationResult({ loading: true, awardedMeters: 0, honestyInfo, isRematch, rematchAvailable: false });
        const res = await awardClioElevation({
          studentId: clioStudentId,
          questId: questKey,
          baseMeters,
          honestyMultiplier: honestyInfo.multiplier,
          tabSwitches,
          isRematch,
        });
        if (res.persisted && res.awarded > 0) onElevationAwarded?.(res.awarded);
        const rematchAvailable = await checkRematchAvailable(clioStudentId, questKey);
        setElevationResult({ loading: false, awardedMeters: res.awarded, honestyInfo, isRematch, rematchAvailable });
      }
    } catch (e) {
      setError(e.message || 'Помилка перевірки');
    } finally {
      setBusy(false);
    }
  }

  function startRematch() {
    setIsRematch(true);
    setRunId((r) => r + 1);
    setElevationResult(null);
    setQ1Ans({});
    setQ2Ans({});
    setChecked(null);
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <button onClick={onBack} className="text-sm font-semibold text-stone-600 hover:text-stone-900">← Назад до квесту</button>
        <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-amber-50 text-amber-900 border border-amber-200">
          ГР3 • Історичні кейси ({items.length})
        </span>
      </div>

      {error && <div className="warm-card p-3 text-sm text-rose-700">{error}</div>}

      {checked && (
        <div className="warm-card p-5 flex flex-wrap items-center justify-between gap-4 bg-[#fffdf9]">
          <div className="space-y-1">
            <div className="text-xs font-semibold text-stone-500">Результат збережено в базу</div>
            <div className="flex items-center gap-2.5">
              <span className="text-3xl font-extrabold text-teal-900">{checked.finalGrade}<span className="text-base text-stone-400">/12</span></span>
              <span className={`text-xs font-bold px-2.5 py-1 rounded-full border ${gradeBadgeClass(checked.finalGrade)}`}>{levelLabel(checked.finalGrade)}</span>
            </div>
            <p className="text-xs text-stone-600">Набрано балів: {checked.totalPts} з {checked.maxPts}</p>
          </div>
          <button onClick={onBack} className="px-4 py-2 rounded-xl bg-teal-800 hover:bg-teal-900 text-white text-xs font-bold">
            До модулів →
          </button>
          <QuestElevationBanner
            elevationResult={elevationResult}
            accuracyPct={checked.accuracyPct}
            onRematch={startRematch}
          />
        </div>
      )}

      <div className="space-y-4">
        {items.map((q, i) => {
          const ex = q.public_extra || {};
          const isTwoTests = ex.case_mode === 'two_tests';
          const key = checked?.keysMap.get(q.id);
          const sc = checked?.perCase[q.id];
          const opts1 = shuffled[q.id]?.q1 || [];
          const opts2 = shuffled[q.id]?.q2 || [];
          const correctQ1 = isTwoTests ? key?.correct_answer?.q1 : key?.correct_answer;

          return (
            <div key={q.id} className="warm-card p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-editorial text-base font-bold text-stone-900">
                  Кейс {i + 1}. {ex.title || ex.short_title}
                </h3>
                {q.source_ref && <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#f5efe6] text-stone-600">{q.source_ref}</span>}
              </div>

              {ex.source && (
                <blockquote className="text-xs sm:text-sm text-stone-700 bg-[#faf6ef] border-l-4 border-amber-500 p-3.5 rounded-r-xl leading-relaxed">
                  {ex.source}
                </blockquote>
              )}
              {q.image_url && (
                <figure className="space-y-1">
                  <img src={q.image_url} alt={q.image_caption || ''} className="rounded-xl max-h-64 object-contain border border-line" />
                  {q.image_caption && <figcaption className="text-xs text-stone-500">{q.image_caption}</figcaption>}
                </figure>
              )}

              <div className="space-y-2">
                <div className="text-sm font-semibold text-stone-900">1. {q.question_text}</div>
                {opts1.map((opt) => {
                  const selected = q1Ans[q.id] === opt.origIdx;
                  const isCorrect = key && opt.origIdx === correctQ1;
                  let cls = 'border-line bg-white hover:bg-[#faf6ef]';
                  if (checked) {
                    if (isCorrect) cls = 'border-emerald-400 bg-emerald-50 text-emerald-950 font-semibold';
                    else if (selected) cls = 'border-rose-300 bg-rose-50 text-rose-900';
                  } else if (selected) {
                    cls = 'border-teal-700 bg-teal-50/70 font-semibold';
                  }
                  return (
                    <button
                      key={opt.origIdx}
                      type="button"
                      disabled={!!checked}
                      onClick={() => setQ1Ans({ ...q1Ans, [q.id]: opt.origIdx })}
                      className={`w-full text-left px-3.5 py-2 rounded-xl border text-xs sm:text-sm transition ${cls}`}
                    >
                      {opt.text}
                    </button>
                  );
                })}
              </div>

              {isTwoTests ? (
                <div className="space-y-2 pt-1">
                  <div className="text-sm font-semibold text-stone-900">2. {ex.q2_text}</div>
                  {opts2.map((opt) => {
                    const selected = q2Ans[q.id] === opt.origIdx;
                    const isCorrect = key && opt.origIdx === key.correct_answer?.q2;
                    let cls = 'border-line bg-white hover:bg-[#faf6ef]';
                    if (checked) {
                      if (isCorrect) cls = 'border-emerald-400 bg-emerald-50 text-emerald-950 font-semibold';
                      else if (selected) cls = 'border-rose-300 bg-rose-50 text-rose-900';
                    } else if (selected) {
                      cls = 'border-teal-700 bg-teal-50/70 font-semibold';
                    }
                    return (
                      <button
                        key={opt.origIdx}
                        type="button"
                        disabled={!!checked}
                        onClick={() => setQ2Ans({ ...q2Ans, [q.id]: opt.origIdx })}
                        className={`w-full text-left px-3.5 py-2 rounded-xl border text-xs sm:text-sm transition ${cls}`}
                      >
                        {opt.text}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-1.5 pt-1">
                  <label className="block text-sm font-semibold text-stone-900">2. {ex.open_prompt || 'Напиши короткий висновок (2 речення)'}</label>
                  <textarea
                    rows={3}
                    disabled={!!checked}
                    value={q2Ans[q.id] || ''}
                    onChange={(e) => setQ2Ans({ ...q2Ans, [q.id]: e.target.value })}
                    placeholder="Напиши свою аргументовану відповідь…"
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-stone-300 bg-white focus:outline-none focus:ring-2 focus:ring-teal-700/20 disabled:bg-stone-50"
                  />
                </div>
              )}

              {checked && key && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 space-y-1">
                  <div className="font-bold">Оцінка за кейс: {sc.p1 + sc.p2} / {sc.max}</div>
                  {isTwoTests ? (
                    <>
                      {key.explanation && <div><strong>1:</strong> {key.explanation}</div>}
                      {key.extra?.q2_insight && <div><strong>2:</strong> {key.extra.q2_insight}</div>}
                    </>
                  ) : (
                    <div><strong>Зразок відповіді:</strong> {key.extra?.model_answer || key.explanation}</div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {!checked && (
        <div className="flex justify-end">
          <button disabled={busy} onClick={handleCheck} className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-stone-950 text-sm font-extrabold disabled:opacity-50">
            {busy ? 'Перевіряємо…' : 'Перевірити всі кейси'}
          </button>
        </div>
      )}
      <AntiCheatToast message={antiCheat.toastMessage} onDismiss={antiCheat.dismissToast} />
    </div>
  );
}
