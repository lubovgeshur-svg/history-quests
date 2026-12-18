import { useState } from 'react';
import SpeakButton from '../SpeakButton';

export default function Station4Check({ factcheck = [], quickQuiz = [], onComplete }) {
  const [phase, setPhase] = useState(factcheck.length > 0 ? 'fact' : 'quiz');
  const [idx, setIdx] = useState(0);

  // Фактчекінг
  const [factChoice, setFactChoice] = useState(null); // true (fake) | false (truth)
  const [factCorrect, setFactCorrect] = useState(0);

  // Мінітест
  const [quizChoice, setQuizChoice] = useState(null);
  const [quizCorrect, setQuizCorrect] = useState(0);

  if (factcheck.length === 0 && quickQuiz.length === 0) {
    return (
      <div className="warm-card p-6 text-center space-y-3">
        <p className="text-sm text-stone-600">Завершуємо урок!</p>
        <button
          onClick={() => onComplete({ quizPct: 100, factPerfect: true })}
          className="px-6 py-2.5 rounded-xl bg-teal-800 text-white text-sm font-bold"
        >
          До результатів →
        </button>
      </div>
    );
  }

  if (phase === 'fact') {
    const item = factcheck[idx];
    const answered = factChoice !== null;
    const isRight = answered && factChoice === Boolean(item.isFake);

    function pickFact(chosenIsFake) {
      if (answered) return;
      setFactChoice(chosenIsFake);
      if (chosenIsFake === Boolean(item.isFake)) {
        setFactCorrect((c) => c + 1);
      }
    }

    function nextFact() {
      if (idx < factcheck.length - 1) {
        setIdx((i) => i + 1);
        setFactChoice(null);
      } else if (quickQuiz.length > 0) {
        setPhase('quiz');
        setIdx(0);
        setQuizChoice(null);
      } else {
        const pct = Math.round((factCorrect / Math.max(1, factcheck.length)) * 100);
        onComplete({ quizPct: pct, factPerfect: factCorrect === factcheck.length });
      }
    }

    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between text-xs text-stone-500">
          <span className="font-bold text-teal-800">🕵️ Раунд 1: Правда чи Фейк?</span>
          <span>{idx + 1} з {factcheck.length}</span>
        </div>

        <div className="warm-card p-6 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <p className="font-editorial text-lg sm:text-xl font-bold text-stone-900 leading-snug">
              {item.statement}
            </p>
            <SpeakButton text={item.statement} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={answered}
              onClick={() => pickFact(false)}
              className={`py-3.5 rounded-2xl border text-sm font-bold transition ${
                answered && !item.isFake
                  ? 'border-emerald-400 bg-emerald-50 text-emerald-900'
                  : answered && factChoice === false
                    ? 'border-rose-300 bg-rose-50 text-rose-900'
                    : 'border-line bg-white hover:border-emerald-400 hover:bg-emerald-50/40 text-stone-800'
              }`}
            >
              ✓ Правда
            </button>
            <button
              type="button"
              disabled={answered}
              onClick={() => pickFact(true)}
              className={`py-3.5 rounded-2xl border text-sm font-bold transition ${
                answered && item.isFake
                  ? 'border-emerald-400 bg-emerald-50 text-emerald-900'
                  : answered && factChoice === true
                    ? 'border-rose-300 bg-rose-50 text-rose-900'
                    : 'border-line bg-white hover:border-rose-400 hover:bg-rose-50/40 text-stone-800'
              }`}
            >
              🚩 Фейк
            </button>
          </div>

          {answered && (
            <div className="space-y-3">
              <div className={`p-4 rounded-2xl border text-sm space-y-1.5 ${
                isRight ? 'bg-emerald-50 border-emerald-200 text-emerald-950' : 'bg-amber-50 border-amber-200 text-amber-950'
              }`}>
                <div className="flex items-start justify-between gap-2">
                  <strong>{isRight ? '✓ Правильно!' : item.isFake ? 'Це був фейк!' : 'Це правда!'}</strong>
                  <SpeakButton text={`${item.correction || ''} ${item.insight || ''}`} />
                </div>
                {item.correction && <div>{item.correction}</div>}
                {item.insight && <div className="text-xs opacity-85">{item.insight}</div>}
                {item.ref && <div className="text-[11px] opacity-70">{item.ref}</div>}
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={nextFact}
                  className="px-6 py-2.5 rounded-xl bg-teal-800 hover:bg-teal-900 text-white text-sm font-bold transition"
                >
                  {idx < factcheck.length - 1 ? 'Далі →' : quickQuiz.length > 0 ? 'До мінітесту →' : 'Завершити урок →'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Фаза мінітесту (quick_quiz)
  const q = quickQuiz[idx];
  const answered = quizChoice !== null;
  const isRight = answered && quizChoice === q.correct;

  function pickQuiz(i) {
    if (answered) return;
    setQuizChoice(i);
    if (i === q.correct) setQuizCorrect((c) => c + 1);
  }

  function nextQuiz() {
    if (idx < quickQuiz.length - 1) {
      setIdx((i) => i + 1);
      setQuizChoice(null);
    } else {
      const totalItems = factcheck.length + quickQuiz.length;
      const totalRight = factCorrect + quizCorrect;
      const pct = Math.round((totalRight / Math.max(1, totalItems)) * 100);
      onComplete({
        quizPct: pct,
        factPerfect: factcheck.length > 0 && factCorrect === factcheck.length,
      });
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-xs text-stone-500">
        <span className="font-bold text-teal-800">⚡ Раунд 2: Мінітест {q.gr ? `(${q.gr})` : ''}</span>
        <span>{idx + 1} з {quickQuiz.length}</span>
      </div>

      <div className="warm-card p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <h2 className="font-editorial text-lg font-bold text-stone-900 leading-snug">{q.question}</h2>
          <SpeakButton text={q.question} />
        </div>

        <div className="space-y-2.5">
          {(q.options || []).map((opt, i) => {
            const isCorrectOpt = i === q.correct;
            const chosen = quizChoice === i;
            let cls = 'border-line bg-white hover:border-teal-600 hover:bg-[#faf6ef] text-stone-800';
            if (answered) {
              if (isCorrectOpt) cls = 'border-emerald-400 bg-emerald-50 text-emerald-950 font-bold';
              else if (chosen) cls = 'border-rose-300 bg-rose-50 text-rose-900';
              else cls = 'border-line bg-stone-50 text-stone-400';
            }
            return (
              <button
                key={i}
                type="button"
                disabled={answered}
                onClick={() => pickQuiz(i)}
                className={`w-full text-left px-4 py-3 rounded-2xl border text-sm transition ${cls}`}
              >
                {opt}
              </button>
            );
          })}
        </div>

        {answered && (
          <div className="space-y-3 pt-1">
            <div className={`p-4 rounded-2xl border text-sm flex items-start justify-between gap-3 ${
              isRight ? 'bg-emerald-50 border-emerald-200 text-emerald-950' : 'bg-amber-50 border-amber-200 text-amber-950'
            }`}>
              <div>
                <strong>{isRight ? '✓ Чудово! ' : 'Пояснення: '}</strong>
                {q.explanation}
                {q.ref && <div className="text-[11px] opacity-70 mt-1">{q.ref}</div>}
              </div>
              <SpeakButton text={q.explanation} />
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={nextQuiz}
                className="px-6 py-2.5 rounded-xl bg-teal-800 hover:bg-teal-900 text-white text-sm font-bold transition"
              >
                {idx < quickQuiz.length - 1 ? 'Далі →' : 'Фініш уроку 🏆'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
