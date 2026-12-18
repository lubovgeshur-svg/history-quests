import { useMemo, useState } from 'react';
import SpeakButton from '../SpeakButton';

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export default function Station3Pairs({ sequencePairs, onComplete }) {
  const items = sequencePairs?.items || [];
  const isChronology = sequencePairs?.mode === 'chronology';

  const [subMode, setSubMode] = useState('pairs'); // 'pairs' | 'order'
  const [selectedLeft, setSelectedLeft] = useState(null);
  const [matchedIds, setMatchedIds] = useState([]);
  const [wrongPair, setWrongPair] = useState(null); // { leftId, rightId }
  const [mistakes, setMistakes] = useState(0);

  const shuffledRight = useMemo(() => shuffle(items), [items]);
  const [orderList, setOrderList] = useState(() => shuffle(items));
  const [orderChecked, setOrderChecked] = useState(false);

  if (items.length === 0) {
    return (
      <div className="warm-card p-6 text-center space-y-3">
        <p className="text-sm text-stone-600">У цьому уроці немає завдань на пари або хронологію.</p>
        <button onClick={() => onComplete({ perfect: true })} className="px-5 py-2.5 rounded-xl bg-teal-800 text-white text-sm font-bold">
          Далі: Фактчекінг і мінітест →
        </button>
      </div>
    );
  }

  function handleRightClick(rightItem) {
    if (!selectedLeft || matchedIds.includes(rightItem.id)) return;
    if (selectedLeft === rightItem.id) {
      setMatchedIds((prev) => [...prev, rightItem.id]);
      setSelectedLeft(null);
      setWrongPair(null);
    } else {
      setMistakes((m) => m + 1);
      setWrongPair({ leftId: selectedLeft, rightId: rightItem.id });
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

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold text-teal-800">
          🔗 Тренажер дат і пар ({matchedIds.length}/{items.length})
        </span>
        {isChronology && (
          <div className="inline-flex p-0.5 rounded-xl bg-[#efe7da] gap-0.5">
            <button
              type="button"
              onClick={() => setSubMode('pairs')}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                subMode === 'pairs' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-600'
              }`}
            >
              З’єднати пари
            </button>
            <button
              type="button"
              onClick={() => setSubMode('order')}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                subMode === 'order' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-600'
              }`}
            >
              Хронологічний порядок
            </button>
          </div>
        )}
      </div>

      {subMode === 'pairs' ? (
        <div className="warm-card p-5 space-y-4">
          <p className="text-xs text-stone-500">
            Натисни на картку зліва, а потім знайди її пару справа.
          </p>

          <div className="grid grid-cols-2 gap-3">
            {/* Ліва колонка */}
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
                        : matched ? 'border-emerald-300 bg-emerald-50 text-emerald-900 opacity-85'
                        : selected ? 'border-teal-700 bg-teal-50 text-teal-950 shadow-sm'
                        : 'border-line bg-white hover:border-amber-400 text-stone-900'
                    }`}
                  >
                    <span>{matched ? '✓ ' : ''}{it.left}</span>
                    <SpeakButton text={it.left} />
                  </button>
                );
              })}
            </div>

            {/* Права колонка */}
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
                        : matched ? 'border-emerald-300 bg-emerald-50 text-emerald-900 opacity-85'
                        : selectedLeft ? 'border-line bg-white hover:border-teal-600 hover:bg-[#faf6ef] text-stone-900'
                        : 'border-line bg-stone-50/70 text-stone-600'
                    }`}
                  >
                    <span>{matched ? '✓ ' : ''}{it.right}</span>
                    <SpeakButton text={it.right} />
                  </button>
                );
              })}
            </div>
          </div>

          {allMatched && (
            <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-line">
              <div className="text-sm font-bold text-emerald-800">
                ✓ Усі пари знайдено!{mistakes === 0 ? ' Жодної помилки!' : ''}
              </div>
              <button
                type="button"
                onClick={() => onComplete({ perfect: mistakes === 0 })}
                className="px-6 py-2.5 rounded-xl bg-teal-800 hover:bg-teal-900 text-white text-sm font-bold transition"
              >
                Далі: Фактчекінг і мінітест →
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="warm-card p-5 space-y-4">
          <p className="text-xs text-stone-500">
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
                      ? isOk ? 'bg-emerald-50 border-emerald-300' : 'bg-rose-50 border-rose-200'
                      : 'bg-white border-line'
                  }`}
                >
                  <div className="text-sm text-stone-900">
                    <strong className="text-teal-800 mr-2">{i + 1}.</strong>
                    {it.right}
                    {orderChecked && <span className="ml-2 text-xs font-mono text-stone-500">({it.left})</span>}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <SpeakButton text={it.right} />
                    <button
                      type="button"
                      disabled={i === 0}
                      onClick={() => moveOrder(i, -1)}
                      className="px-2.5 py-1 rounded-lg bg-[#f5efe6] hover:bg-[#e7e0d4] disabled:opacity-30 text-xs font-bold"
                    >
                      ⬆️
                    </button>
                    <button
                      type="button"
                      disabled={i === orderList.length - 1}
                      onClick={() => moveOrder(i, 1)}
                      className="px-2.5 py-1 rounded-lg bg-[#f5efe6] hover:bg-[#e7e0d4] disabled:opacity-30 text-xs font-bold"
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
              onClick={() => setOrderChecked(true)}
              className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-stone-950 text-sm font-extrabold transition"
            >
              Перевірити порядок
            </button>
            {orderAllRight && (
              <button
                type="button"
                onClick={() => onComplete({ perfect: mistakes === 0 })}
                className="px-6 py-2.5 rounded-xl bg-teal-800 hover:bg-teal-900 text-white text-sm font-bold transition"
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
