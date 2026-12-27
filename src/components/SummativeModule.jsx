import { useEffect, useMemo, useRef, useState } from 'react';
import { gradeSummative, levelLabel } from '../lib/grading';
import { gradeBadgeClass, revealAnswers, saveAttempt, shuffleOptions, useActivityTracker } from '../lib/questUtils';
import { awardClioElevation, checkRematchAvailable, computeBaseMeters } from '../lib/elevation';
import { useAntiCheat } from '../hooks/useAntiCheat';
import AntiCheatToast from './AntiCheatToast';
import QuestElevationBanner from './QuestElevationBanner';

export default function SummativeModule({ quest, questions, studentId, clioStudentId = null, onElevationAwarded, onBack, onComplete }) {
  const variants = useMemo(() => {
    const s = new Set(questions.filter((q) => q.stage === 'summative').map((q) => q.variant));
    return [...s].sort((a, b) => a - b);
  }, [questions]);

  const [variant, setVariant] = useState(variants[0] || 1);
  const [b1Ans, setB1Ans] = useState({}); // { [id]: term }
  const [b2Order, setB2Order] = useState([]); // [{ id, label }]
  const [b3Marks, setB3Marks] = useState({}); // { [id]: 'true'|'fake' }
  const [b3Fixes, setB3Fixes] = useState({}); // { [id]: origIdx }
  const [b4Ans, setB4Ans] = useState({}); // { [id]: origIdx }
  const [reflection, setReflection] = useState({}); // { [idx]: text }
  const [checked, setChecked] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [isRematch, setIsRematch] = useState(false);
  const [runId, setRunId] = useState(0);
  const [elevationResult, setElevationResult] = useState(null);
  const awardedRunRef = useRef(-1);

  const reflectionPrompts = quest.settings?.reflection_prompts || [];

  const items = useMemo(
    () => questions.filter((q) => q.stage === 'summative' && q.variant === variant),
    [questions, variant]
  );

  const b1 = items.filter((q) => q.question_type === 'term_match');
  const b2 = items.find((q) => q.question_type === 'ordering');
  const b3 = items.filter((q) => q.question_type === 'fact_check');
  const b4 = items.filter((q) => q.question_type === 'single_choice');

  // Ініціалізуємо початковий порядок подій при зміні варіанту
  useEffect(() => {
    setB1Ans({});
    setB2Order(b2?.options || []);
    setB3Marks({});
    setB3Fixes({});
    setB4Ans({});
    setReflection({});
    setChecked(null);
  }, [variant, b2]);

  const shuffled = useMemo(() => {
    const map = {};
    [...b3, ...b4].forEach((q) => { map[q.id] = shuffleOptions(q.options || []); });
    return map;
  }, [items]);

  const getActivity = useActivityTracker(!checked);
  const antiCheat = useAntiCheat(!checked, runId);

  function moveOrder(i, dir) {
    const j = i + dir;
    if (j < 0 || j >= b2Order.length) return;
    const next = [...b2Order];
    [next[i], next[j]] = [next[j], next[i]];
    setB2Order(next);
  }

  async function handleCheck() {
    setBusy(true);
    setError('');
    try {
      const { durationSec } = getActivity();
      const { tabSwitches, honestyInfo } = antiCheat.getSnapshot();
      const keysMap = await revealAnswers(items.map((q) => q.id));

      let s1 = 0, s2 = 0, s3 = 0, s4 = 0;
      b1.forEach((q) => {
        if (b1Ans[q.id] === keysMap.get(q.id)?.correct_answer) s1 += 1;
      });
      if (b2) {
        const expected = keysMap.get(b2.id)?.correct_answer || [];
        expected.forEach((id, i) => { if (b2Order[i]?.id === id) s2 += 1; });
      }
      b3.forEach((q) => {
        const ans = keysMap.get(q.id)?.correct_answer;
        if (ans?.is_fake && b3Marks[q.id] === 'fake') {
          s3 += 1;
          if (b3Fixes[q.id] === ans.fix) s3 += 1;
        }
      });
      b4.forEach((q) => {
        if (b4Ans[q.id] === keysMap.get(q.id)?.correct_answer) s4 += 2;
      });

      const total24 = s1 + s2 + s3 + s4;
      const grade12 = gradeSummative(total24);
      const gr1 = Math.max(1, Math.min(12, s1 + s2));
      const gr2 = s3 === 0 ? 1 : Math.min(12, Math.round((s3 / 8) * 12));
      const gr3 = s4 === 0 ? 1 : Math.min(12, Math.round((s4 / 4) * 12));

      const saved = await saveAttempt({
        studentId,
        questId: quest.id,
        scoreGr1: gr1,
        scoreGr2: gr2,
        scoreGr3: gr3,
        grade12,
        durationSec,
        tabSwitches,
        details: {
          track: 'Підсумкова',
          variant,
          total24,
          b1: s1,
          b2: s2,
          b3: s3,
          b4: s4,
          ...(reflectionPrompts.length > 0 ? { reflection } : {}),
        },
      });
      const accuracyPct = Math.round((total24 / 24) * 100);
      setChecked({ keysMap, s1, s2, s3, s4, total24, accuracyPct, grade12, saved });
      onComplete(saved);

      if (awardedRunRef.current !== runId) {
        awardedRunRef.current = runId;
        const questKey = `${quest.id}:summative`;
        const baseMeters = computeBaseMeters(total24, 24);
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
    setB1Ans({});
    setB2Order(b2?.options || []);
    setB3Marks({});
    setB3Fixes({});
    setB4Ans({});
    setReflection({});
    setChecked(null);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button onClick={onBack} className="text-sm font-semibold text-stone-600 hover:text-stone-900">← Назад до квесту</button>
        <div className="inline-flex rounded-xl bg-[#efe7da] p-0.5 gap-0.5">
          {variants.map((v) => (
            <button
              key={v}
              disabled={!!checked}
              onClick={() => setVariant(v)}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${variant === v ? 'bg-white shadow-sm text-stone-900' : 'text-stone-600'}`}
            >
              В-{v}
            </button>
          ))}
        </div>
      </div>

      {error && <div className="warm-card p-3 text-sm text-rose-700">{error}</div>}

      {checked && (
        <div className="warm-card p-5 flex flex-wrap items-center justify-between gap-4 bg-[#fffdf9]">
          <div className="space-y-1">
            <div className="text-xs font-semibold text-stone-500">Підсумкова робота (Варіант {variant}) збережена</div>
            <div className="flex items-center gap-2.5">
              <span className="text-3xl font-extrabold text-teal-900">{checked.grade12}<span className="text-base text-stone-400">/12</span></span>
              <span className={`text-xs font-bold px-2.5 py-1 rounded-full border ${gradeBadgeClass(checked.grade12)}`}>{levelLabel(checked.grade12)}</span>
            </div>
            <p className="text-xs text-stone-600">
              Усього: {checked.total24}/24 (Терміни: {checked.s1}/6 • Хронологія: {checked.s2}/6 • Фактчекінг: {checked.s3}/8 • Кейси: {checked.s4}/4)
            </p>
          </div>
          <button onClick={onBack} className="px-4 py-2 rounded-xl bg-teal-800 hover:bg-teal-900 text-white text-xs font-bold">
            До квесту →
          </button>
          <QuestElevationBanner
            elevationResult={elevationResult}
            accuracyPct={checked.accuracyPct}
            onRematch={startRematch}
          />
        </div>
      )}

      {/* Блок 1: Терміни */}
      <section className="warm-card p-5 space-y-3">
        <h3 className="font-editorial text-base font-bold text-stone-900">Блок 1. Терміни та поняття (до 6 балів)</h3>
        {b1.map((q, i) => {
          const key = checked?.keysMap.get(q.id);
          const ok = key && b1Ans[q.id] === key.correct_answer;
          return (
            <div key={q.id} className="border-t border-line pt-3 space-y-2">
              <p className="text-sm text-stone-800">{i + 1}. {q.question_text}</p>
              <select
                disabled={!!checked}
                value={b1Ans[q.id] || ''}
                onChange={(e) => setB1Ans({ ...b1Ans, [q.id]: e.target.value })}
                className="w-full sm:w-72 px-3 py-2 text-sm rounded-xl border border-stone-300 bg-white"
              >
                <option value="">— Обери термін —</option>
                {(q.options || []).map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
              {checked && key && (
                <div className={`text-xs p-2.5 rounded-xl ${ok ? 'bg-emerald-50 text-emerald-900' : 'bg-amber-50 text-amber-950'}`}>
                  {ok ? '✓ Правильно. ' : `Правильно: ${key.correct_answer}. `}{key.explanation}
                </div>
              )}
            </div>
          );
        })}
      </section>

      {/* Блок 2: Хронологія */}
      {b2 && (
        <section className="warm-card p-5 space-y-3">
          <h3 className="font-editorial text-base font-bold text-stone-900">Блок 2. Хронологічна послідовність (до 6 балів)</h3>
          <p className="text-xs text-stone-500">Розташуй події від найдавнішої до найпізнішої за допомогою стрілок.</p>
          <div className="space-y-2">
            {b2Order.map((ev, i) => {
              const expected = checked?.keysMap.get(b2.id)?.correct_answer || [];
              const ok = checked && expected[i] === ev.id;
              return (
                <div key={ev.id} className={`flex items-center justify-between gap-2 p-3 rounded-xl border ${checked ? (ok ? 'bg-emerald-50 border-emerald-300' : 'bg-rose-50 border-rose-200') : 'bg-white border-line'}`}>
                  <div className="text-sm"><strong className="text-teal-800 mr-2">{i + 1}.</strong>{ev.label}</div>
                  {!checked && (
                    <div className="flex gap-1 shrink-0">
                      <button type="button" onClick={() => moveOrder(i, -1)} disabled={i === 0} className="px-2 py-1 rounded-lg bg-[#f5efe6] hover:bg-[#e7e0d4] disabled:opacity-30 text-xs font-bold">↑</button>
                      <button type="button" onClick={() => moveOrder(i, 1)} disabled={i === b2Order.length - 1} className="px-2 py-1 rounded-lg bg-[#f5efe6] hover:bg-[#e7e0d4] disabled:opacity-30 text-xs font-bold">↓</button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Блок 3: Фактчекінг */}
      <section className="warm-card p-5 space-y-3">
        <h3 className="font-editorial text-base font-bold text-stone-900">Блок 3. Фактчекінг (до 8 балів)</h3>
        {b3.map((q, i) => {
          const mark = b3Marks[q.id];
          const key = checked?.keysMap.get(q.id);
          const opts = shuffled[q.id] || [];
          return (
            <div key={q.id} className="border-t border-line pt-3 space-y-2">
              <p className="text-sm text-stone-900">{i + 1}. {q.question_text}</p>
              <div className="flex gap-2">
                <button type="button" disabled={!!checked} onClick={() => setB3Marks({ ...b3Marks, [q.id]: 'true' })} className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${mark === 'true' ? 'bg-emerald-50 border-emerald-400 text-emerald-900' : 'bg-white border-line'}`}>✓ Правда</button>
                <button type="button" disabled={!!checked} onClick={() => setB3Marks({ ...b3Marks, [q.id]: 'fake' })} className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${mark === 'fake' ? 'bg-rose-50 border-rose-400 text-rose-900' : 'bg-white border-line'}`}>🚩 Фейк</button>
              </div>
              {(mark === 'fake' || (checked && key?.correct_answer?.is_fake)) && (
                <div className="space-y-1.5">
                  {opts.map((opt) => {
                    const sel = b3Fixes[q.id] === opt.origIdx;
                    const ok = key?.correct_answer?.is_fake && opt.origIdx === key.correct_answer.fix;
                    const cls = checked
                      ? ok ? 'bg-emerald-50 border-emerald-400 font-semibold' : sel ? 'bg-rose-50 border-rose-300' : 'border-line'
                      : sel ? 'bg-teal-50 border-teal-700 font-semibold' : 'border-line bg-white';
                    return (
                      <button key={opt.origIdx} type="button" disabled={!!checked} onClick={() => setB3Fixes({ ...b3Fixes, [q.id]: opt.origIdx })} className={`w-full text-left px-3 py-2 rounded-xl border text-xs ${cls}`}>
                        {opt.text}
                      </button>
                    );
                  })}
                </div>
              )}
              {checked && key && <div className="text-xs text-stone-600 bg-[#faf6ef] p-2.5 rounded-xl">{key.explanation}</div>}
            </div>
          );
        })}
      </section>

      {/* Блок 4: Аналітичні кейси */}
      <section className="warm-card p-5 space-y-3">
        <h3 className="font-editorial text-base font-bold text-stone-900">Блок 4. Аналітичні кейси (до 4 балів)</h3>
        {b4.map((q, i) => {
          const key = checked?.keysMap.get(q.id);
          const opts = shuffled[q.id] || [];
          return (
            <div key={q.id} className="border-t border-line pt-3 space-y-2">
              {q.public_extra?.title && (
                <div className="text-xs font-bold text-teal-800">{q.public_extra.title}</div>
              )}
              <p className="text-sm font-semibold text-stone-900">{i + 1}. {q.question_text}</p>
              {opts.map((opt) => {
                const sel = b4Ans[q.id] === opt.origIdx;
                const ok = key && opt.origIdx === key.correct_answer;
                const cls = checked
                  ? ok ? 'bg-emerald-50 border-emerald-400 font-semibold' : sel ? 'bg-rose-50 border-rose-300' : 'border-line'
                  : sel ? 'bg-teal-50 border-teal-700 font-semibold' : 'border-line bg-white';
                return (
                  <button key={opt.origIdx} type="button" disabled={!!checked} onClick={() => setB4Ans({ ...b4Ans, [q.id]: opt.origIdx })} className={`w-full text-left px-3.5 py-2 rounded-xl border text-xs sm:text-sm ${cls}`}>
                    {opt.text}
                  </button>
                );
              })}
              {checked && key && <div className="text-xs text-stone-600 bg-[#faf6ef] p-2.5 rounded-xl">{key.explanation}</div>}
            </div>
          );
        })}
      </section>

      {/* Блок 5: Рефлексія (необов'язковий, якщо задано в налаштуваннях квесту) */}
      {reflectionPrompts.length > 0 && (
        <section className="warm-card p-5 space-y-3">
          <h3 className="font-editorial text-base font-bold text-stone-900">Блок 5. Рефлексія</h3>
          <p className="text-xs text-stone-500">Короткі відповіді збережуться разом із результатом роботи для вчителя (на бал 1–12 не впливають).</p>
          {reflectionPrompts.map((prompt, idx) => (
            <div key={idx} className="border-t border-line pt-3 space-y-1.5">
              <label className="block text-sm font-medium text-stone-800">{idx + 1}. {prompt}</label>
              <textarea
                rows={2}
                disabled={!!checked}
                value={reflection[idx] || ''}
                onChange={(e) => setReflection({ ...reflection, [idx]: e.target.value })}
                placeholder="Напиши свою думку…"
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-stone-300 bg-white focus:outline-none focus:ring-2 focus:ring-teal-700/20 disabled:bg-stone-50"
              />
            </div>
          ))}
        </section>
      )}

      {!checked && (
        <div className="flex justify-end">
          <button disabled={busy} onClick={handleCheck} className="px-6 py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-stone-950 text-sm font-extrabold disabled:opacity-50">
            {busy ? 'Перевіряємо…' : 'Завершити підсумкову роботу'}
          </button>
        </div>
      )}
      <AntiCheatToast message={antiCheat.toastMessage} onDismiss={antiCheat.dismissToast} />
    </div>
  );
}
