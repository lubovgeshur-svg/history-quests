import { useMemo, useRef, useState } from 'react';
import { applyRetryBonus, gradeFactCheck, levelLabel } from '../lib/grading';
import { gradeBadgeClass, revealAnswers, saveAttempt, shuffleOptions, useActivityTracker } from '../lib/questUtils';
import { awardClioElevation, checkRematchAvailable, computeBaseMeters } from '../lib/elevation';
import { useAntiCheat } from '../hooks/useAntiCheat';
import AntiCheatToast from './AntiCheatToast';
import QuestElevationBanner from './QuestElevationBanner';

export default function Track2Module({ quest, questions, studentId, clioStudentId = null, onElevationAwarded, prevBest, onBack, onComplete }) {
  const [attemptNum, setAttemptNum] = useState(1);
  const [marks, setMarks] = useState({}); // { [id]: 'true' | 'fake' }
  const [fixes, setFixes] = useState({}); // { [id]: origIdx }
  const [checked, setChecked] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [isRematch, setIsRematch] = useState(false);
  const [runId, setRunId] = useState(0);
  const [elevationResult, setElevationResult] = useState(null);
  const awardedRunRef = useRef(-1);

  const items = useMemo(
    () => questions.filter((q) => q.stage === 'practice' && q.module === 'ГР2' && q.variant === attemptNum),
    [questions, attemptNum]
  );

  const shuffled = useMemo(() => {
    const map = {};
    items.forEach((q) => { map[q.id] = shuffleOptions(q.options || []); });
    return map;
  }, [items]);

  const getActivity = useActivityTracker(!checked);
  const antiCheat = useAntiCheat(!checked, runId);
  const fakeCount = Object.values(marks).filter((v) => v === 'fake').length;
  const hasAttempt2 = questions.some((q) => q.stage === 'practice' && q.module === 'ГР2' && q.variant === 2);

  function setMark(id, val) {
    if (val === 'fake' && marks[id] !== 'fake' && fakeCount >= 4) return;
    setMarks({ ...marks, [id]: val });
    if (val !== 'fake') {
      const next = { ...fixes };
      delete next[id];
      setFixes(next);
    }
  }

  async function handleCheck() {
    setBusy(true);
    setError('');
    try {
      const { durationSec } = getActivity();
      const { tabSwitches, honestyInfo } = antiCheat.getSnapshot();
      const keysMap = await revealAnswers(items.map((q) => q.id));
      let pts = 0;
      items.forEach((q) => {
        const ans = keysMap.get(q.id)?.correct_answer;
        const hasFixes = (q.options || []).length > 0 && ans?.fix !== -1;
        if (ans?.is_fake && marks[q.id] === 'fake') {
          pts += hasFixes ? 1 : 2;
          if (hasFixes && fixes[q.id] === ans.fix) pts += 1;
        }
      });
      const rawGrade = gradeFactCheck(pts, 8);
      let finalGrade = rawGrade;
      let bonus = 0;
      if (attemptNum === 2) {
        const r = applyRetryBonus(rawGrade, prevBest ?? 0);
        finalGrade = r.grade;
        bonus = r.bonus;
      }
      const saved = await saveAttempt({
        studentId,
        questId: quest.id,
        scoreGr2: finalGrade,
        grade12: finalGrade,
        durationSec,
        tabSwitches,
        details: { track: 'ГР2', attempt: attemptNum, points: pts, max: 8, bonus },
      });
      const accuracyPct = Math.round((pts / 8) * 100);
      setChecked({ keysMap, pts, accuracyPct, finalGrade, bonus, saved });
      onComplete(saved);

      if (awardedRunRef.current !== runId) {
        awardedRunRef.current = runId;
        const questKey = `${quest.id}:gr2`;
        const baseMeters = computeBaseMeters(pts, 8);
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

  function startAttempt2() {
    setAttemptNum(2);
    setIsRematch(false);
    setRunId((r) => r + 1);
    setElevationResult(null);
    setMarks({});
    setFixes({});
    setChecked(null);
  }

  function startRematch() {
    setIsRematch(true);
    setRunId((r) => r + 1);
    setElevationResult(null);
    setMarks({});
    setFixes({});
    setChecked(null);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button onClick={onBack} className="text-sm font-semibold text-stone-600 hover:text-stone-900">← Назад до квесту</button>
        <div className="flex items-center gap-2">
          <span className={`text-xs font-bold px-2.5 py-1 rounded-full border ${fakeCount === 4 ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-white border-line text-stone-700'}`}>
            🚩 Фейків: {fakeCount} / 4
          </span>
          <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-amber-50 text-amber-900 border border-amber-200">
            ГР2 • Спроба {attemptNum}
          </span>
        </div>
      </div>

      <p className="text-xs text-stone-600 warm-card p-3.5">
        Серед {items.length} тверджень заховано <strong>4 історичні фейки</strong>. Познач кожен фейк і обери правильне виправлення (1 бал за виявлення + 1 бал за виправлення).
      </p>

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
            <p className="text-xs text-stone-600">Набрано балів: {checked.pts} з 8</p>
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

      <div className="space-y-3">
        {items.map((q, i) => {
          const mark = marks[q.id];
          const key = checked?.keysMap.get(q.id);
          const isFakeReal = key?.correct_answer?.is_fake;
          const opts = shuffled[q.id] || [];

          return (
            <div key={q.id} className="warm-card p-5 space-y-3">
              <div className="flex items-center justify-between text-xs text-stone-500">
                <span className="font-bold text-teal-800">Твердження {i + 1}</span>
                {q.source_ref && <span className="px-2 py-0.5 rounded-full bg-[#f5efe6]">{q.source_ref}</span>}
              </div>
              <p className="text-sm font-medium text-stone-900 leading-relaxed">{q.question_text}</p>
              {q.image_url && (
                <figure className="space-y-1">
                  <img src={q.image_url} alt={q.image_caption || ''} className="rounded-xl max-h-60 object-contain border border-line" />
                  {q.image_caption && <figcaption className="text-xs text-stone-500">{q.image_caption}</figcaption>}
                </figure>
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={!!checked}
                  onClick={() => setMark(q.id, 'true')}
                  className={`flex-1 py-2 rounded-xl text-xs font-bold border transition ${mark === 'true' ? 'bg-emerald-50 border-emerald-400 text-emerald-900' : 'bg-white border-line text-stone-700 hover:bg-stone-50'}`}
                >
                  ✓ Правда
                </button>
                <button
                  type="button"
                  disabled={!!checked || (mark !== 'fake' && fakeCount >= 4)}
                  onClick={() => setMark(q.id, 'fake')}
                  className={`flex-1 py-2 rounded-xl text-xs font-bold border transition disabled:opacity-40 ${mark === 'fake' ? 'bg-rose-50 border-rose-400 text-rose-900' : 'bg-white border-line text-stone-700 hover:bg-stone-50'}`}
                >
                  🚩 Це фейк
                </button>
              </div>

              {(mark === 'fake' || (checked && isFakeReal)) && opts.length > 0 && (
                <div className="pt-2 border-t border-line space-y-1.5">
                  <div className="text-xs font-semibold text-stone-600">Обери правильне виправлення:</div>
                  {opts.map((opt) => {
                    const selected = fixes[q.id] === opt.origIdx;
                    const isCorrectFix = key && isFakeReal && opt.origIdx === key.correct_answer.fix;
                    let cls = 'border-line bg-white hover:bg-[#faf6ef]';
                    if (checked) {
                      if (isCorrectFix) cls = 'border-emerald-400 bg-emerald-50 text-emerald-950 font-semibold';
                      else if (selected) cls = 'border-rose-300 bg-rose-50 text-rose-900';
                    } else if (selected) {
                      cls = 'border-teal-700 bg-teal-50/70 font-semibold';
                    }
                    return (
                      <button
                        key={opt.origIdx}
                        type="button"
                        disabled={!!checked}
                        onClick={() => setFixes({ ...fixes, [q.id]: opt.origIdx })}
                        className={`w-full text-left px-3 py-2 rounded-xl border text-xs transition ${cls}`}
                      >
                        {opt.text}
                      </button>
                    );
                  })}
                </div>
              )}

              {checked && key && (
                <div className={`text-xs p-3 rounded-xl border ${((isFakeReal && mark === 'fake') || (!isFakeReal && mark !== 'fake')) ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-amber-50 border-amber-200 text-amber-950'}`}>
                  {key.explanation}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {!checked && (
        <div className="flex justify-end">
          <button disabled={busy || fakeCount === 0} onClick={handleCheck} className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-stone-950 text-sm font-extrabold disabled:opacity-50">
            {busy ? 'Перевіряємо…' : `Перевірити (🚩 ${fakeCount}/4)`}
          </button>
        </div>
      )}
      <AntiCheatToast message={antiCheat.toastMessage} onDismiss={antiCheat.dismissToast} />
    </div>
  );
}
