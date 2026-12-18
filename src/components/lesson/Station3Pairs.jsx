import { useMemo, useState } from 'react';
import SpeakButton from '../SpeakButton';
import ClioMascot from '../ClioMascot';

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export default function Station3Pairs({ sequencePairs, combo = 0, trackLevel = 'standard', onHit, onMiss, onRecordStat, onComplete }) {
  const isBasic = trackLevel === 'basic';
  const items = sequencePairs?.items || [];
  const isChronology = sequencePairs?.mode === 'chronology';

  const [subMode, setSubMode] = useState('pairs'); // 'pairs' | 'order'
  const [selectedLeft, setSelectedLeft] = useState(null);
  const [matchedIds, setMatchedIds] = useState([]);
  const [wrongPair, setWrongPair] = useState(null);
  const [mistakes, setMistakes] = useState(0);
  const [lastEvent, setLastEvent] = useState('idle'); // 'idle' | 'hit' | 'miss'

  const shuffledRight = useMemo(() => shuffle(items), [items]);
  const [orderList, setOrderList] = useState(() => shuffle(items));
  const [orderChecked, setOrderChecked] = useState(false);

  if (items.length === 0) {
    return (
      <div className="clio-card p-6 text-center space-y-3">
        <p className="text-sm opacity-80">У цьому уроці немає завдань на пари або хронологію.</p>
        <button onClick={() => onComplete({ perfect: true })} className="px-5 py-2.5 rounded-xl clio-accent-btn text-sm font-bold">
          Далі: Детектор Правди →
        </button>
      </div>
    );
  }

  function handleRightClick(rightItem) {
    if (!selectedLeft || matchedIds.includes(rightItem.id)) return;
    const leftItem = items.find((x) => x.id === selectedLeft);
    const isMistake = selectedLeft !== rightItem.id;
    onRecordStat?.({
      station: 'Портал Часу',
      questionId: leftItem?.id || selectedLeft,
      questionText: leftItem ? `${leftItem.left} — ${leftItem.right}` : String(selectedLeft),
      isMistake,
    });
    if (!isMistake) {
      setMatchedIds((prev) => [...prev, rightItem.id]);
      setSelectedLeft(null);
      setWrongPair(null);
      setLastEvent('hit');
      onHit?.();
    } else {
      setMistakes((m) => m + 1);
      setWrongPair({ leftId: selectedLeft, rightId: rightItem.id });
      setLastEvent('miss');
      onMiss?.();
      setTimeout(() => setWrongPair(null), 450);
    }
  }

  function moveOrder(i, dir) {
    const j = i + dir;
    if (j < 0 || j >= orderList.length) return;
    const next = [...orderList];
    [next[i], next[j]] = [next[j], next[i]];
    setOrderList(next);
    setOrderChecked(false);
  }

  const allMatched = matchedIds.length === items.length;
  const expectedOrder = useMemo(
    () => [...items].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [items]
  );
  const orderAllRight = orderChecked && orderList.every((it, idx) => it.id === expectedOrder[idx]?.id);

  const mood = allMatched || orderAllRight
    ? 'celebrate'
    : lastEvent === 'hit'
      ? 'happy'
      : lastEvent === 'miss'
        ? 'thinking'
        : 'idle';

  const speech = allMatched || orderAllRight
    ? 'Портал Часу стабілізовано! Можемо стрибати далі!'
    : lastEvent === 'hit'
      ? combo >= 2
        ? `Вау, комбо x${combo}! Справжній хрононавт!`
        : 'Точне влучання в лінію часу!'
      : lastEvent === 'miss'
        ? 'Трохи не та епоха — спробуй іншу пару!'
        : 'З’єднай ліву й праву картки, щоб відкрити Портал Часу.';

  return (
    <div className="space-y-4">
      <ClioMascot type="fox" mood={mood} name="Лис-Хрононавт Лекс" speech={speech} />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold opacity-80">
          🧭 Портал Часу ({matchedIds.length}/{items.length})
        </span>
        {isChronology && (
          <div className="inline-flex p-0.5 rounded-xl clio-card-soft gap-0.5">
            <button
              type="button"
              onClick={() => setSubMode('pairs')}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                subMode === 'pairs' ? 'clio-accent-btn shadow-sm' : 'opacity-70'
              }`}
            >
              З’єднати пари
            </button>
            <button
              type="button"
              onClick={() => setSubMode('order')}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                subMode === 'order' ? 'clio-accent-btn shadow-sm' : 'opacity-70'
              }`}
            >
              Хронологічний порядок
            </button>
          </div>
        )}
      </div>

      {subMode === 'pairs' ? (
        <div className="clio-card p-5 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2.5">
              {items.map((it) => {
                const matched = matchedIds.includes(it.id);
                const selected = selectedLeft === it.id;
                const shaking = wrongPair?.leftId === it.id;
                return (
                  <button
                    key={it.id}
                    type="button"
                    disabled={matched}
                    onClick={() => setSelectedLeft(it.id)}
                    className={`w-full p-3.5 rounded-2xl border text-left text-xs sm:text-sm font-semibold flex items-center justify-between gap-2 transition ${
                      shaking ? 'animate-shake border-rose-400 bg-rose-50 text-rose-900'
                        : matched ? 'border-emerald-400 bg-emerald-50 text-emerald-900 opacity-85'
                        : selected ? 'border-amber-400 clio-accent-btn shadow-sm scale-[1.01]'
                        : 'clio-card-soft hover:scale-[1.01]'
                    }`}
                  >
                    <span>{matched ? '✓ ' : ''}{it.left}</span>
                    <SpeakButton highlight={isBasic} text={it.left} />
                  </button>
                );
              })}
            </div>

            <div className="space-y-2.5">
              {shuffledRight.map((it) => {
                const matched = matchedIds.includes(it.id);
                const shaking = wrongPair?.rightId === it.id;
                return (
                  <button
                    key={it.id}
                    type="button"
                    disabled={matched || !selectedLeft}
                    onClick={() => handleRightClick(it)}
                    className={`w-full p-3.5 rounded-2xl border text-left text-xs sm:text-sm font-medium flex items-center justify-between gap-2 transition ${
                      shaking ? 'animate-shake border-rose-400 bg-rose-50 text-rose-900'
                        : matched ? 'border-emerald-400 bg-emerald-50 text-emerald-900 opacity-85'
                        : selectedLeft ? 'clio-card-soft hover:border-amber-400 hover:scale-[1.01]'
                        : 'clio-card-soft opacity-60'
                    }`}
                  >
                    <span>{matched ? '✓ ' : ''}{it.right}</span>
                    <SpeakButton highlight={isBasic} text={it.right} />
                  </button>
                );
              })}
            </div>
          </div>

          {allMatched && (
            <div className="pt-3 flex flex-wrap items-center justify-between gap-3 border-t border-black/10">
              <div className="text-sm font-bold text-emerald-600">
                ✓ Усі пари знайдено!{mistakes === 0 ? ' Жодної помилки!' : ''}
              </div>
              <button
                type="button"
                onClick={() => onComplete({ perfect: mistakes === 0 })}
                className="px-6 py-2.5 rounded-xl clio-accent-btn text-sm font-bold transition shadow-sm"
              >
                Далі: Детектор Правди →
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="clio-card p-5 space-y-4">
          <p className="text-xs opacity-75">
            Розташуй події від найдавнішої до найпізнішої кнопками ⬆️ та ⬇️.
          </p>
          <div className="space-y-2">
            {orderList.map((it, i) => {
              const isOk = orderChecked && it.id === expectedOrder[i]?.id;
              return (
                <div
                  key={it.id}
                  className={`p-3.5 rounded-2xl border flex items-center justify-between gap-2 transition ${
                    orderChecked
                      ? isOk ? 'bg-emerald-50 border-emerald-300 text-emerald-950' : 'bg-rose-50 border-rose-200 text-rose-950'
                      : 'clio-card-soft'
                  }`}
                >
                  <div className="text-sm">
                    <strong className="mr-2 opacity-75">{i + 1}.</strong>
                    {it.right}
                    {orderChecked && <span className="ml-2 text-xs font-mono opacity-70">({it.left})</span>}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <SpeakButton highlight={isBasic} text={it.right} />
                    <button
                      type="button"
                      disabled={i === 0}
                      onClick={() => moveOrder(i, -1)}
                      className="px-2.5 py-1 rounded-lg bg-black/5 hover:bg-black/10 disabled:opacity-30 text-xs font-bold"
                    >
                      ⬆️
                    </button>
                    <button
                      type="button"
                      disabled={i === orderList.length - 1}
                      onClick={() => moveOrder(i, 1)}
                      className="px-2.5 py-1 rounded-lg bg-black/5 hover:bg-black/10 disabled:opacity-30 text-xs font-bold"
                    >
                      ⬇️
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={() => {
                setOrderChecked(true);
                const ok = orderList.every((it, idx) => it.id === expectedOrder[idx]?.id);
                if (ok) onHit?.();
                else onMiss?.();
              }}
              className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-stone-950 text-sm font-extrabold transition"
            >
              Перевірити порядок
            </button>
            {orderAllRight && (
              <button
                type="button"
                onClick={() => onComplete({ perfect: mistakes === 0 })}
                className="px-6 py-2.5 rounded-xl clio-accent-btn text-sm font-bold transition shadow-sm"
              >
                Ідеально! Далі →
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
