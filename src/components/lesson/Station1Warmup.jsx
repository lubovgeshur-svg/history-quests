import { useMemo, useState } from 'react';
import SpeakButton from '../SpeakButton';
import ClioMascot from '../ClioMascot';
import LessonMedia from '../LessonMedia';

export default function Station1Warmup({ warmup, combo = 0, trackLevel = 'standard', onHit, onMiss, onRecordStat, onComplete }) {
  const isBasic = trackLevel === 'basic';
  const tasks = useMemo(() => {
    const odd = (warmup?.odd_one_out || []).map((t) => ({ kind: 'odd', ...t }));
    const clues = (warmup?.three_clues || []).map((t) => ({ kind: 'clues', ...t }));
    return [...odd, ...clues];
  }, [warmup]);

  const [idx, setIdx] = useState(0);
  const [pickedOdd, setPickedOdd] = useState(null);
  const [clueStep, setClueStep] = useState(isBasic ? 2 : 1);
  const [revealedAnswer, setRevealedAnswer] = useState(false);

  if (tasks.length === 0) {
    return (
      <div className="clio-card p-6 text-center space-y-3">
        <p className="text-sm opacity-80">У цьому уроці немає завдань розігріву.</p>
        <button onClick={() => onComplete()} className="px-5 py-2.5 rounded-xl clio-accent-btn text-sm font-bold">
          Далі: Скарбниця Пам’яті →
        </button>
      </div>
    );
  }

  const cur = tasks[idx];
  const isLast = idx >= tasks.length - 1;

  const isOddRight = cur.kind === 'odd' && pickedOdd !== null && pickedOdd === cur.oddIndex;
  const isOddWrong = cur.kind === 'odd' && pickedOdd !== null && pickedOdd !== cur.oddIndex;

  const mood = isOddRight || revealedAnswer
    ? 'happy'
    : isOddWrong
      ? 'thinking'
      : 'idle';

  const speech = isOddRight
    ? combo >= 2
      ? `Вау, комбо x${combo}! Твій мозок іскрить на повну!`
      : 'Бінго! Зайве знайдено з першого погляду!'
    : isOddWrong
      ? 'Ой, цікава спроба! Прочитай пояснення — і наступного разу влучиш.'
      : revealedAnswer
        ? 'Ось і розгадка! Запам’ятай цю підказку.'
        : cur.kind === 'odd'
          ? 'Розігріємо думки! Знайди одне зайве поняття серед чотирьох.'
          : 'Спробуй вгадати відповідь ще до третьої підказки!';

  function handlePickOdd(i) {
    if (pickedOdd !== null) return;
    setPickedOdd(i);
    const isMistake = i !== cur.oddIndex;
    onRecordStat?.({
      station: 'Іскра Мозку',
      questionId: cur.id || `odd-${idx}`,
      questionText: `Знайди зайве: ${(cur.items || []).join(', ')}`,
      isMistake,
    });
    if (!isMistake) onHit?.();
    else onMiss?.();
  }

  function goNext() {
    if (isLast) {
      onComplete();
      return;
    }
    setIdx((i) => i + 1);
    setPickedOdd(null);
    setClueStep(isBasic ? 2 : 1);
    setRevealedAnswer(false);
  }

  return (
    <div className="space-y-4">
      <ClioMascot type="firefly" mood={mood} name="Світлячок Іскорка" speech={speech} />

      <div className="flex items-center justify-between text-xs opacity-75">
        <span className="font-bold">
          {cur.kind === 'odd' ? '✨ Іскра Мозку • Знайди зайве' : '✨ Іскра Мозку • 3 підказки'}
        </span>
        <span>{idx + 1} з {tasks.length}</span>
      </div>

      {cur.kind === 'odd' ? (
        <div className="clio-card p-6 space-y-4">
          <LessonMedia
            src={cur.image || cur.image_url}
            caption={cur.imageCaption}
            alt="Ілюстрація до розігріву"
            variant="student"
          />
          <div className="flex items-start justify-between gap-3">
            <h2 className="font-editorial text-lg font-bold">
              Одне з цих 4 понять — зайве. Яке саме?
            </h2>
            <SpeakButton highlight={isBasic} text={`Знайди зайве: ${(cur.items || []).join(', ')}`} />
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            {(cur.items || []).map((item, i) => {
              const isOdd = i === cur.oddIndex;
              const chosen = pickedOdd === i;
              let cls = 'clio-card-soft hover:scale-[1.01]';
              if (pickedOdd !== null) {
                if (isOdd) cls = 'border-emerald-400 bg-emerald-50 text-emerald-950 font-bold';
                else if (chosen) cls = 'border-rose-300 bg-rose-50 text-rose-900 animate-shake';
                else cls = 'opacity-45 clio-card-soft';
              }
              return (
                <button
                  key={i}
                  type="button"
                  disabled={pickedOdd !== null}
                  onClick={() => handlePickOdd(i)}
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
                isOddRight
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                  : 'bg-amber-50 border-amber-200 text-amber-950'
              }`}>
                <div>
                  <strong>{isOddRight ? '✓ Точно! ' : 'Пояснення: '}</strong>
                  {cur.explanation}
                </div>
                <SpeakButton text={cur.explanation} />
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={goNext}
                  className="px-6 py-2.5 rounded-xl clio-accent-btn text-sm font-bold transition shadow-sm"
                >
                  {isLast ? 'До Скарбниці Пам’яті →' : 'Наступне →'}
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="clio-card p-6 space-y-4">
          <LessonMedia
            src={cur.image || cur.image_url}
            caption={cur.imageCaption}
            alt="Ілюстрація до підказок"
            variant="student"
          />
          <div className="flex items-start justify-between gap-3">
            <h2 className="font-editorial text-lg font-bold">
              Спробуй вгадати з першої підказки!
            </h2>
            <SpeakButton highlight={isBasic} text={(cur.clues || []).slice(0, clueStep).join('. ')} />
          </div>

          <div className="space-y-2.5">
            {(cur.clues || []).slice(0, clueStep).map((clue, i) => (
              <div key={i} className="clio-card-soft p-4 flex items-start justify-between gap-3">
                <div className="text-sm sm:text-base">
                  <span className="font-extrabold mr-2 opacity-75">Підказка {i + 1}:</span>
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
                  className="px-4 py-2.5 rounded-xl clio-card-soft text-sm font-bold transition"
                >
                  Наступна підказка ({clueStep}/{(cur.clues || []).length})
                </button>
              ) : (
                <span className="text-xs opacity-60">Усі підказки відкрито</span>
              )}

              <button
                type="button"
                onClick={() => {
                  setRevealedAnswer(true);
                  onHit?.();
                }}
                className="px-5 py-2.5 rounded-xl clio-accent-btn text-sm font-bold transition shadow-sm"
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
                  className="px-6 py-2.5 rounded-xl clio-accent-btn text-sm font-bold transition shadow-sm"
                >
                  {isLast ? 'До Скарбниці Пам’яті →' : 'Наступне →'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
