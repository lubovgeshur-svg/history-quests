import { useMemo, useState } from 'react';
import SpeakButton from '../SpeakButton';

export default function Station1Warmup({ warmup, onComplete }) {
  const tasks = useMemo(() => {
    const odd = (warmup?.odd_one_out || []).map((t) => ({ kind: 'odd', ...t }));
    const clues = (warmup?.three_clues || []).map((t) => ({ kind: 'clues', ...t }));
    return [...odd, ...clues];
  }, [warmup]);

  const [idx, setIdx] = useState(0);
  const [pickedOdd, setPickedOdd] = useState(null);
  const [clueStep, setClueStep] = useState(1);
  const [revealedAnswer, setRevealedAnswer] = useState(false);

  if (tasks.length === 0) {
    return (
      <div className="warm-card p-6 text-center space-y-3">
        <p className="text-sm text-stone-600">У цьому уроці немає завдань розігріву.</p>
        <button onClick={() => onComplete()} className="px-5 py-2.5 rounded-xl bg-teal-800 text-white text-sm font-bold">
          Далі: Флешкартки →
        </button>
      </div>
    );
  }

  const cur = tasks[idx];
  const isLast = idx >= tasks.length - 1;

  function goNext() {
    if (isLast) {
      onComplete();
      return;
    }
    setIdx((i) => i + 1);
    setPickedOdd(null);
    setClueStep(1);
    setRevealedAnswer(false);
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-xs text-stone-500">
        <span className="font-bold text-teal-800">
          {cur.kind === 'odd' ? '🧩 Знайди зайве' : '🔎 Вгадай за 3 підказками'}
        </span>
        <span>{idx + 1} з {tasks.length}</span>
      </div>

      {cur.kind === 'odd' ? (
        <div className="warm-card p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <h2 className="font-editorial text-lg font-bold text-stone-900">
              Одне з цих 4 понять — зайве. Яке саме?
            </h2>
            <SpeakButton text={`Знайди зайве: ${(cur.items || []).join(', ')}`} />
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            {(cur.items || []).map((item, i) => {
              const isOdd = i === cur.oddIndex;
              const chosen = pickedOdd === i;
              let cls = 'border-line bg-white hover:border-teal-600 hover:bg-[#faf6ef] text-stone-900';
              if (pickedOdd !== null) {
                if (isOdd) cls = 'border-emerald-400 bg-emerald-50 text-emerald-950 font-bold';
                else if (chosen) cls = 'border-rose-300 bg-rose-50 text-rose-900';
                else cls = 'border-line bg-stone-50 text-stone-400';
              }
              return (
                <button
                  key={i}
                  type="button"
                  disabled={pickedOdd !== null}
                  onClick={() => setPickedOdd(i)}
                  className={`p-4 rounded-2xl border text-left text-sm sm:text-base font-semibold transition ${cls}`}
                >
                  {item}
                </button>
              );
            })}
          </div>

          {pickedOdd !== null && (
            <div className="space-y-3 pt-1">
              <div className={`p-4 rounded-2xl border text-sm flex items-start justify-between gap-3 ${
                pickedOdd === cur.oddIndex
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                  : 'bg-amber-50 border-amber-200 text-amber-950'
              }`}>
                <div>
                  <strong>{pickedOdd === cur.oddIndex ? '✓ Точно! ' : 'Пояснення: '}</strong>
                  {cur.explanation}
                </div>
                <SpeakButton text={cur.explanation} />
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={goNext}
                  className="px-6 py-2.5 rounded-xl bg-teal-800 hover:bg-teal-900 text-white text-sm font-bold transition"
                >
                  {isLast ? 'Завершити розігрів →' : 'Наступне →'}
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="warm-card p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <h2 className="font-editorial text-lg font-bold text-stone-900">
              Спробуй вгадати з першої підказки!
            </h2>
            <SpeakButton text={(cur.clues || []).slice(0, clueStep).join('. ')} />
          </div>

          <div className="space-y-2.5">
            {(cur.clues || []).slice(0, clueStep).map((clue, i) => (
              <div key={i} className="p-4 rounded-2xl bg-[#faf6ef] border border-line flex items-start justify-between gap-3">
                <div className="text-sm sm:text-base text-stone-800">
                  <span className="font-bold text-teal-800 mr-2">Підказка {i + 1}:</span>
                  {clue}
                </div>
                <SpeakButton text={clue} />
              </div>
            ))}
          </div>

          {!revealedAnswer ? (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              {clueStep < (cur.clues || []).length ? (
                <button
                  type="button"
                  onClick={() => setClueStep((s) => s + 1)}
                  className="px-4 py-2.5 rounded-xl bg-[#f5efe6] hover:bg-[#e7e0d4] text-stone-800 text-sm font-bold transition"
                >
                  Наступна підказка ({clueStep}/{(cur.clues || []).length})
                </button>
              ) : (
                <span className="text-xs text-stone-400">Усі підказки відкрито</span>
              )}

              <button
                type="button"
                onClick={() => setRevealedAnswer(true)}
                className="px-5 py-2.5 rounded-xl bg-teal-800 hover:bg-teal-900 text-white text-sm font-bold transition"
              >
                Показати відповідь
              </button>
            </div>
          ) : (
            <div className="space-y-3 pt-1">
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-950 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-editorial text-lg font-bold">✓ {cur.answer}</div>
                  <SpeakButton text={`${cur.answer}. ${cur.explanation || ''}`} />
                </div>
                {cur.explanation && <p className="text-sm">{cur.explanation}</p>}
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={goNext}
                  className="px-6 py-2.5 rounded-xl bg-teal-800 hover:bg-teal-900 text-white text-sm font-bold transition"
                >
                  {isLast ? 'Завершити розігрів →' : 'Наступне →'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
