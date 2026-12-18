import { useState } from 'react';
import SpeakButton from '../SpeakButton';

export default function Station2Flashcards({ flashcards = [], onComplete }) {
  const [queue, setQueue] = useState(() => flashcards.map((_, i) => i));
  const [flipped, setFlipped] = useState(false);
  const [knownCount, setKnownCount] = useState(0);
  const [retries, setRetries] = useState(0);

  if (flashcards.length === 0) {
    return (
      <div className="warm-card p-6 text-center space-y-3">
        <p className="text-sm text-stone-600">У цьому уроці немає флешкарток.</p>
        <button onClick={() => onComplete({ retries: 0 })} className="px-5 py-2.5 rounded-xl bg-teal-800 text-white text-sm font-bold">
          Далі: Тренажер дат і пар →
        </button>
      </div>
    );
  }

  if (queue.length === 0) {
    return (
      <div className="warm-card p-8 text-center space-y-4">
        <div className="text-4xl">🧠</div>
        <h2 className="font-editorial text-2xl font-bold text-stone-900">Усі картки вивчено!</h2>
        <p className="text-sm text-stone-600">
          Ти перевів усі {flashcards.length} карток у «Знаю!»{retries > 0 ? ` (повторень: ${retries})` : ''}.
        </p>
        <button
          type="button"
          onClick={() => onComplete({ retries })}
          className="px-6 py-3 rounded-xl bg-teal-800 hover:bg-teal-900 text-white text-sm font-bold transition"
        >
          Далі: Тренажер дат і пар →
        </button>
      </div>
    );
  }

  const card = flashcards[queue[0]];

  function handleAgain() {
    setRetries((r) => r + 1);
    setQueue((q) => [...q.slice(1), q[0]]);
    setFlipped(false);
  }

  function handleKnown() {
    const nextKnown = knownCount + 1;
    setKnownCount(nextKnown);
    setQueue((q) => q.slice(1));
    setFlipped(false);
  }

  const pct = Math.round((knownCount / flashcards.length) * 100);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-xs text-stone-500">
        <span className="font-bold text-teal-800">🃏 Флешкартки Лейтнера</span>
        <span>Вивчено: {knownCount} з {flashcards.length} • Залишилось у колоді: {queue.length}</span>
      </div>

      <div className="h-2 rounded-full bg-line overflow-hidden">
        <div className="h-full bg-teal-700 transition-all duration-300" style={{ width: `${pct}%` }} />
      </div>

      {/* Інтерактивна картка */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => setFlipped((f) => !f)}
        onKeyDown={(e) => {
          if (e.key === ' ' || e.key === 'Enter') {
            e.preventDefault();
            setFlipped((f) => !f);
          }
        }}
        className={`warm-card p-6 sm:p-8 min-h-[240px] flex flex-col justify-between cursor-pointer select-none transition-all duration-300 ${
          flipped ? 'bg-[#fffdf7] border-teal-500 shadow-md' : 'bg-white hover:border-amber-400'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-[#f5efe6] text-stone-700">
            {card.category || 'Термін'}
          </span>
          <div className="flex items-center gap-2">
            {card.ref && <span className="text-[11px] text-stone-400">{card.ref}</span>}
            <SpeakButton text={flipped ? `${card.back}. ${card.mnemonic || ''}` : card.front} />
          </div>
        </div>

        <div className="py-6 text-center space-y-3">
          {!flipped ? (
            <>
              <div className="font-editorial text-2xl sm:text-3xl font-bold text-stone-900 leading-snug">
                {card.front}
              </div>
              <div className="text-xs text-stone-400">Натисни на картку, щоб перевернути</div>
            </>
          ) : (
            <>
              <div className="text-base sm:text-lg font-semibold text-stone-900 leading-relaxed">
                {card.back}
              </div>
              {card.mnemonic && (
                <div className="inline-block px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-950">
                  💡 <strong>Асоціація:</strong> {card.mnemonic}
                </div>
              )}
            </>
          )}
        </div>

        <div className="text-center text-[11px] text-stone-400">
          {flipped ? 'Зворотний бік' : 'Лицьовий бік'}
        </div>
      </div>

      {/* 2 кнопки внизу */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={handleAgain}
          className="py-3.5 rounded-2xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950 text-sm font-bold transition"
        >
          ↺ Ще раз
        </button>
        <button
          type="button"
          onClick={handleKnown}
          className="py-3.5 rounded-2xl bg-teal-800 hover:bg-teal-900 text-white text-sm font-bold transition shadow-sm"
        >
          ✓ Знаю!
        </button>
      </div>
    </div>
  );
}
