import { useState } from 'react';
import SpeakButton from '../SpeakButton';
import ClioMascot from '../ClioMascot';
import LessonMedia from '../LessonMedia';

export default function Station4Check({ factcheck = [], quickQuiz = [], combo = 0, trackLevel = 'standard', onHit, onMiss, onRecordStat, onComplete }) {
  const isBasic = trackLevel === 'basic';
  const isPro = trackLevel === 'pro';
  const [phase, setPhase] = useState(factcheck.length > 0 ? 'fact' : 'quiz');
  const [idx, setIdx] = useState(0);

  const [factChoice, setFactChoice] = useState(null);
  const [factCorrect, setFactCorrect] = useState(0);

  const [quizChoice, setQuizChoice] = useState(null);
  const [quizCorrect, setQuizCorrect] = useState(0);

  if (factcheck.length === 0 && quickQuiz.length === 0) {
    return (
      <div className="clio-card p-6 text-center space-y-3">
        <p className="text-sm opacity-80">Завершуємо урок!</p>
        <button
          onClick={() => onComplete({ quizPct: 100, correctCount: 1, totalCount: 1, factPerfect: true })}
          className="px-6 py-2.5 rounded-xl clio-accent-btn text-sm font-bold"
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
    const bustedFake = isRight && Boolean(item.isFake);

    const mood = !answered ? 'idle' : isRight ? 'happy' : 'thinking';
    const speech = bustedFake
      ? combo >= 2
        ? `Фейк знешкоджено! Комбо x${combo} — Шерлок у захваті!`
        : 'Штамп поставлено — цей фейк нас не проведе!'
      : isRight
        ? 'Точно! Цей історичний факт — чиста правда.'
        : answered
          ? 'Хитрюга-факт! Запам’ятай правильну версію нижче.'
          : 'Беремо лупу! Перевір твердження: це правда чи фейк?';

    function pickFact(chosenIsFake) {
      if (answered) return;
      setFactChoice(chosenIsFake);
      const isMistake = chosenIsFake !== Boolean(item.isFake);
      onRecordStat?.({
        station: 'Детектор Правди (Фактчекінг)',
        questionId: item.id || `fact-${idx}`,
        questionText: item.statement,
        isMistake,
      });
      if (!isMistake) {
        setFactCorrect((c) => c + 1);
        onHit?.();
      } else {
        onMiss?.();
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
        const totalItems = Math.max(1, factcheck.length);
        const pct = Math.round((factCorrect / totalItems) * 100);
        onComplete({
          quizPct: pct,
          correctCount: factCorrect,
          totalCount: totalItems,
          factPerfect: factCorrect === factcheck.length,
        });
      }
    }

    return (
      <div className="space-y-4">
        <ClioMascot type="raccoon" mood={mood} name="Єнот-Детектив Шерлок" speech={speech} />

        <div className="flex items-center justify-between text-xs opacity-75">
          <span className="font-bold">🔍 Детектор Правди • Правда чи Фейк?</span>
          <span>{idx + 1} з {factcheck.length}</span>
        </div>

        <div className="clio-card p-6 space-y-5 relative overflow-hidden">
          {/* Штамп «ФЕЙК ЗНЕШКОДЖЕНО!» */}
          {bustedFake && (
            <div className="pointer-events-none absolute top-4 right-4 z-20 animate-stamp">
              <div className="px-3.5 py-1.5 rounded-xl border-[3px] border-rose-600 bg-rose-50/95 text-rose-700 font-extrabold text-xs sm:text-sm tracking-wider uppercase shadow-md">
                🛡️ ФЕЙК ЗНЕШКОДЖЕНО!
              </div>
            </div>
          )}

          <LessonMedia
            src={item.image || item.image_url}
            caption={item.imageCaption}
            alt="Ілюстрація до фактчекінгу"
            variant="student"
          />
          <div className="flex items-start justify-between gap-3">
            <p className="font-editorial text-lg sm:text-xl font-bold leading-snug pr-4">
              {item.statement}
            </p>
            <SpeakButton highlight={isBasic} text={item.statement} />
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
                    ? 'border-rose-300 bg-rose-50 text-rose-900 animate-shake'
                    : 'clio-card-soft hover:border-emerald-400'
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
                    ? 'border-rose-300 bg-rose-50 text-rose-900 animate-shake'
                    : 'clio-card-soft hover:border-rose-400'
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
                  className="px-6 py-2.5 rounded-xl clio-accent-btn text-sm font-bold transition shadow-sm"
                >
                  {idx < factcheck.length - 1 ? 'Далі →' : quickQuiz.length > 0 ? 'До фінального тесту →' : 'Фініш уроку 🏆'}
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

  const mood = !answered ? 'idle' : isRight ? 'happy' : 'thinking';
  const speech = !answered
    ? 'Останній ривок! Обери точну відповідь.'
    : isRight
      ? combo >= 2
        ? `Вау, комбо x${combo}! Ти непереможний детектив!`
        : 'У самісіньку ціль!'
      : 'Не хвилюйся — прочитай підказку, і ти це запам’ятаєш надовго.';

  function pickQuiz(i) {
    if (answered) return;
    setQuizChoice(i);
    const isMistake = i !== q.correct;
    onRecordStat?.({
      station: 'Детектор Правди (Мінітест)',
      questionId: q.id || `quiz-${idx}`,
      questionText: q.question,
      isMistake,
    });
    if (!isMistake) {
      setQuizCorrect((c) => c + 1);
      onHit?.();
    } else {
      onMiss?.();
    }
  }

  function nextQuiz() {
    if (idx < quickQuiz.length - 1) {
      setIdx((i) => i + 1);
      setQuizChoice(null);
    } else {
      const totalItems = Math.max(1, factcheck.length + quickQuiz.length);
      const totalRight = factCorrect + quizCorrect;
      const pct = Math.round((totalRight / totalItems) * 100);
      onComplete({
        quizPct: pct,
        correctCount: totalRight,
        totalCount: totalItems,
        factPerfect: factcheck.length > 0 && factCorrect === factcheck.length,
      });
    }
  }

  return (
    <div className="space-y-4">
      <ClioMascot type="raccoon" mood={mood} name="Єнот-Детектив Шерлок" speech={speech} />

      <div className="flex items-center justify-between text-xs opacity-75">
        <span className="font-bold">⚡ Детектор Правди • Мінітест {q.gr ? `(${q.gr})` : ''}</span>
        <span>{idx + 1} з {quickQuiz.length}</span>
      </div>

      <div className="clio-card p-6 space-y-4">
        <LessonMedia
          src={q.image || q.image_url}
          caption={q.imageCaption}
          alt="Ілюстрація до запитання"
          variant="student"
        />
        <div className="flex items-start justify-between gap-3">
          <h2 className="font-editorial text-lg font-bold leading-snug">{q.question}</h2>
          <SpeakButton highlight={isBasic} text={q.question} />
        </div>

        <div className="space-y-2.5">
          {(q.options || []).map((opt, i) => {
            const isCorrectOpt = i === q.correct;
            const chosen = quizChoice === i;
            let cls = 'clio-card-soft hover:scale-[1.01]';
            if (answered) {
              if (isCorrectOpt) cls = 'border-emerald-400 bg-emerald-50 text-emerald-950 font-bold';
              else if (chosen) cls = 'border-rose-300 bg-rose-50 text-rose-900 animate-shake';
              else cls = 'clio-card-soft opacity-45';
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
                {isPro && q.gr && (
                  <div className="text-xs font-semibold mt-1 opacity-85">
                    🎯 Профі-фокус: Група результатів {q.gr}
                  </div>
                )}
                {q.ref && <div className="text-[11px] opacity-70 mt-1">{q.ref}</div>}
              </div>
              <SpeakButton text={q.explanation} />
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={nextQuiz}
                className="px-6 py-2.5 rounded-xl clio-accent-btn text-sm font-bold transition shadow-sm"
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
