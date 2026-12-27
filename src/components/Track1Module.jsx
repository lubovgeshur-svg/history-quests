import { useMemo, useRef, useState } from 'react';
import { applyRetryBonus, gradeSingleChoice, levelLabel } from '../lib/grading';
import { gradeBadgeClass, revealAnswers, saveAttempt, shuffleOptions, useActivityTracker } from '../lib/questUtils';
import { awardClioElevation, checkRematchAvailable, computeBaseMeters } from '../lib/elevation';
import { useAntiCheat } from '../hooks/useAntiCheat';
import AntiCheatToast from './AntiCheatToast';
import QuestElevationBanner from './QuestElevationBanner';

export default function Track1Module({ quest, questions, studentId, clioStudentId = null, onElevationAwarded, prevBest, onBack, onComplete }) {
  const [attemptNum, setAttemptNum] = useState(1);
  const [answers, setAnswers] = useState({});
  const [stepMode, setStepMode] = useState(true);
  const [idx, setIdx] = useState(0);
  const [checked, setChecked] = useState(null); // { keysMap, correctCount, rawGrade, finalGrade, bonus, saved }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [isRematch, setIsRematch] = useState(false);
  const [runId, setRunId] = useState(0);
  const [elevationResult, setElevationResult] = useState(null);
  const awardedRunRef = useRef(-1);

  const items = useMemo(
    () => questions.filter((q) => q.stage === 'practice' && q.module === 'ГР1' && q.variant === attemptNum),
    [questions, attemptNum]
  );

  // Перемішуємо варіанти один раз на спробу
  const shuffled = useMemo(() => {
    const map = {};
    items.forEach((q) => { map[q.id] = shuffleOptions(q.options || []); });
    return map;
  }, [items]);

  const getActivity = useActivityTracker(!checked);
  const antiCheat = useAntiCheat(!checked, runId);
  const answeredCount = items.filter((q) => answers[q.id] !== undefined).length;
  const hasAttempt2 = questions.some((q) => q.stage === 'practice' && q.module === 'ГР1' && q.variant === 2);

  async function handleCheck() {
    setBusy(true);
    setError('');
    try {
      const { durationSec } = getActivity();
      const { tabSwitches, honestyInfo } = antiCheat.getSnapshot();
      const keysMap = await revealAnswers(items.map((q) => q.id));
      let correctCount = 0;
      items.forEach((q) => {
        const k = keysMap.get(q.id);
        if (k && answers[q.id] === k.correct_answer) correctCount += 1;
      });
      const rawGrade = gradeSingleChoice(correctCount, items.length);
      let finalGrade = rawGrade;
      let bonus = 0;
      if (attemptNum === 2) {
        const prev = prevBest ?? 0;
        const r = applyRetryBonus(rawGrade, prev);
        finalGrade = r.grade;
        bonus = r.bonus;
      }
      const saved = await saveAttempt({
        studentId,
        questId: quest.id,
        scoreGr1: finalGrade,
        grade12: finalGrade,
        durationSec,
        tabSwitches,
        details: { track: 'ГР1', attempt: attemptNum, correct: correctCount, total: items.length, bonus },
      });
      const accuracyPct = Math.round((correctCount / Math.max(1, items.length)) * 100);
      setChecked({ keysMap, correctCount, accuracyPct, rawGrade, finalGrade, bonus, saved });
      setStepMode(false);
      onComplete(saved);

      if (awardedRunRef.current !== runId) {
        awardedRunRef.current = runId;
        const questKey = `${quest.id}:gr1`;
        const baseMeters = computeBaseMeters(correctCount, items.length);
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
      setError(e.message || 'Не вдалося перевірити відповіді');
    } finally {
      setBusy(false);
    }
  }

  function startAttempt2() {
    setAttemptNum(2);
    setIsRematch(false);
    setRunId((r) => r + 1);
    setElevationResult(null);
    setAnswers({});
    setIdx(0);
    setChecked(null);
    setStepMode(true);
  }

  function startRematch() {
    setIsRematch(true);
    setRunId((r) => r + 1);
    setElevationResult(null);
    setAnswers({});
    setIdx(0);
    setChecked(null);
    setStepMode(true);
  }

  const renderCard = (q, i) => {
    const opts = shuffled[q.id] || [];
    const chosen = answers[q.id];
    const key = checked?.keysMap.get(q.id);
    const isRight = key && chosen === key.correct_answer;

    return (
      <div key={q.id} className="warm-card p-5 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="text-xs font-bold text-teal-800">Питання {i + 1} з {items.length}</div>
          {q.source_ref && <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#f5efe6] text-stone-600">{q.source_ref}</span>}
        </div>
        <p className="font-semibold text-stone-900 leading-snug">{q.question_text}</p>
        {q.image_url && (
          <figure className="space-y-1">
            <img src={q.image_url} alt={q.image_caption || ''} className="rounded-xl max-h-64 object-contain border border-line" />
            {q.image_caption && <figcaption className="text-xs text-stone-500">{q.image_caption}</figcaption>}
          </figure>
        )}
        <div className="space-y-2">
          {opts.map((opt) => {
            const selected = chosen === opt.origIdx;
            const isCorrectOpt = key && opt.origIdx === key.correct_answer;
            let cls = 'border-line bg-white hover:bg-[#faf6ef] text-stone-800';
            if (checked) {
              if (isCorrectOpt) cls = 'border-emerald-400 bg-emerald-50 text-emerald-950 font-semibold';
              else if (selected) cls = 'border-rose-300 bg-rose-50 text-rose-900';
              else cls = 'border-line bg-stone-50/50 text-stone-500';
            } else if (selected) {
              cls = 'border-teal-700 bg-teal-50/70 text-teal-950 font-semibold';
            }
            return (
              <button
                key={opt.origIdx}
                type="button"
                disabled={!!checked}
                onClick={() => setAnswers({ ...answers, [q.id]: opt.origIdx })}
                className={`w-full text-left px-3.5 py-2.5 rounded-xl border text-sm transition ${cls}`}
              >
                {opt.text}
              </button>
            );
          })}
        </div>
        {checked && key && (
          <div className={`text-xs p-3 rounded-xl border ${isRight ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-amber-50 border-amber-200 text-amber-950'}`}>
            <strong>{isRight ? '✓ Правильно! ' : 'Пояснення: '}</strong>
            {key.explanation}
          </div>
        )}
      </div>
    );
  };

  const cur = items[Math.min(idx, Math.max(0, items.length - 1))];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button onClick={onBack} className="text-sm font-semibold text-stone-600 hover:text-stone-900">← Назад до квесту</button>
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-amber-50 text-amber-900 border border-amber-200">
            ГР1 • Спроба {attemptNum}
          </span>
          {!checked && (
            <button onClick={() => setStepMode(!stepMode)} className="text-xs px-3 py-1 rounded-xl bg-white border border-line hover:bg-[#f5efe6] font-semibold">
              {stepMode ? 'Усі списком' : 'По одному'}
            </button>
          )}
        </div>
      </div>

      {error && <div className="warm-card p-3 text-sm text-rose-700">{error}</div>}

      {checked && (
        <div className="warm-card p-5 flex flex-wrap items-center justify-between gap-4 bg-[#fffdf9]">
          <div className="space-y-1">
            <div className="text-xs font-semibold text-stone-500">Результат збережено в базу</div>
            <div className="flex items-center gap-2.5">
              <span className="text-3xl font-extrabold text-teal-900">{checked.finalGrade}<span className="text-base text-stone-400">/12</span></span>
              <span className={`text-xs font-bold px-2.5 py-1 rounded-full border ${gradeBadgeClass(checked.finalGrade)}`}>{levelLabel(checked.finalGrade)}</span>
              {checked.bonus > 0 && <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">+1 бонус</span>}
            </div>
            <p className="text-xs text-stone-600">Правильних відповідей: {checked.correctCount} з {items.length}</p>
          </div>
          <div className="flex gap-2">
            {attemptNum === 1 && hasAttempt2 && (
              <button onClick={startAttempt2} className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-stone-950 text-xs font-bold">
                Спроба 2 (+1 бонус)
              </button>
            )}
            <button onClick={onBack} className="px-4 py-2 rounded-xl bg-teal-800 hover:bg-teal-900 text-white text-xs font-bold">
              До модулів →
            </button>
          </div>
          <QuestElevationBanner
            elevationResult={elevationResult}
            accuracyPct={checked.accuracyPct}
            onRematch={startRematch}
          />
        </div>
      )}

      {stepMode && !checked && cur ? (
        <>
          <div className="grid grid-cols-10 gap-1.5">
            {items.map((q, i) => (
              <button
                key={q.id}
                onClick={() => setIdx(i)}
                className={`h-2.5 rounded-full transition ${i === idx ? 'bg-teal-800' : answers[q.id] !== undefined ? 'bg-emerald-500' : 'bg-line'}`}
              />
            ))}
          </div>
          {renderCard(cur, idx)}
          <div className="flex items-center justify-between">
            <button disabled={idx === 0} onClick={() => setIdx(idx - 1)} className="px-4 py-2 rounded-xl bg-white border border-line text-sm font-semibold disabled:opacity-40">
              ← Назад
            </button>
            {idx < items.length - 1 ? (
              <button onClick={() => setIdx(idx + 1)} className="px-5 py-2 rounded-xl bg-teal-800 hover:bg-teal-900 text-white text-sm font-bold">
                Далі →
              </button>
            ) : (
              <button disabled={busy || answeredCount === 0} onClick={handleCheck} className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-stone-950 text-sm font-extrabold disabled:opacity-50">
                {busy ? 'Перевіряємо…' : `Перевірити (${answeredCount}/${items.length})`}
              </button>
            )}
          </div>
        </>
      ) : (
        <>
          <div className="space-y-3">{items.map(renderCard)}</div>
          {!checked && (
            <div className="flex justify-end">
              <button disabled={busy || answeredCount === 0} onClick={handleCheck} className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-stone-950 text-sm font-extrabold disabled:opacity-50">
                {busy ? 'Перевіряємо…' : `Перевірити (${answeredCount}/${items.length})`}
              </button>
            </div>
          )}
        </>
      )}
      <AntiCheatToast message={antiCheat.toastMessage} onDismiss={antiCheat.dismissToast} />
    </div>
  );
}
