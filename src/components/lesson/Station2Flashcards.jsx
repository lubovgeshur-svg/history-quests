import { useState } from 'react';
import SpeakButton from '../SpeakButton';
import ClioMascot from '../ClioMascot';
import LessonMedia from '../LessonMedia';

export default function Station2Flashcards({ flashcards = [], trackLevel = 'standard', onHit, onComplete }) {
  const isBasic = trackLevel === 'basic';
  const [queue, setQueue] = useState(() => flashcards.map((_, i) => i));
  const [flipped, setFlipped] = useState(false);
  const [knownCount, setKnownCount] = useState(0);
  const [retries, setRetries] = useState(0);
  const [lastAction, setLastAction] = useState('start'); // 'start' | 'known' | 'again'

  if (flashcards.length === 0) {
    return (
      <div className="clio-card p-6 text-center space-y-3">
        <p className="text-sm opacity-80">У цьому уроці немає флешкарток.</p>
        <button onClick={() => onComplete({ retries: 0 })} className="px-5 py-2.5 rounded-xl clio-accent-btn text-sm font-bold">
          Далі: Портал Часу →
        </button>
      </div>
    );
  }

  if (queue.length === 0) {
    return (
      <div className="clio-card p-8 text-center space-y-5">
        <div className="flex justify-center">
          <ClioMascot
            type="owl"
            mood="celebrate"
            size={84}
            compact
            name="Совеня Кліо"
            speech="Блискуче! Уся Скарбниця Пам’яті тепер у твоїй голові!"
          />
        </div>
        <h2 className="font-editorial text-2xl font-bold">Усі картки вивчено!</h2>
        <p className="text-sm opacity-75">
          Ти перевів усі {flashcards.length} карток у «Знаю!»{retries > 0 ? ` (повторень: ${retries})` : ''}.
        </p>
        <button
          type="button"
          onClick={() => onComplete({ retries })}
          className="px-6 py-3 rounded-xl clio-accent-btn text-sm font-bold transition shadow-sm"
        >
          Далі: Портал Часу →
        </button>
      </div>
    );
  }

  const card = flashcards[queue[0]];

  function handleAgain() {
    setRetries((r) => r + 1);
    setQueue((q) => [...q.slice(1), q[0]]);
    setFlipped(false);
    setLastAction('again');
  }

  function handleKnown() {
    setKnownCount((c) => c + 1);
    setQueue((q) => q.slice(1));
    setFlipped(false);
    setLastAction('known');
    onHit?.();
  }

  const pct = Math.round((knownCount / flashcards.length) * 100);
  const mood = lastAction === 'known' ? 'happy' : lastAction === 'again' ? 'thinking' : 'idle';
  const speech =
    lastAction === 'again'
      ? 'Повторимо цю картку ще раз — і вона точно твоя!'
      : lastAction === 'known'
        ? 'Чудова пам’ять! Так тримати!'
        : 'Натисни на картку, щоб перевернути її в 3D і перевірити себе.';

  return (
    <div className="space-y-4">
      <ClioMascot type="owl" mood={mood} name="Совеня Кліо" speech={speech} />

      <div className="flex items-center justify-between text-xs opacity-75">
        <span className="font-bold">🦉 Скарбниця Пам’яті</span>
        <span>Вивчено: {knownCount} з {flashcards.length} • У колоді: {queue.length}</span>
      </div>

      <div className="h-2.5 rounded-full bg-black/10 overflow-hidden">
        <div
          className="h-full transition-all duration-300 rounded-full"
          style={{ width: `${pct}%`, backgroundColor: 'var(--clio-accent)' }}
        />
      </div>

      {/* Справжній 3D Flip картки з градієнтним відблиском */}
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
        className="flip-scene cursor-pointer select-none"
      >
        <div className={`flip-inner min-h-[260px] ${flipped ? 'is-flipped' : ''}`}>
          {/* Лицьовий бік */}
          <div className="flip-face clio-card p-6 sm:p-8 min-h-[260px] flex flex-col justify-between relative overflow-hidden">
            <div
              className="pointer-events-none absolute inset-0 opacity-20"
              style={{ background: 'linear-gradient(135deg, rgba(255,255,255,0.7) 0%, transparent 48%, rgba(251,191,36,0.25) 100%)' }}
            />
            <div className="flex items-center justify-between gap-2 relative z-10">
              <span className="text-xs font-bold px-2.5 py-0.5 rounded-full clio-card-soft">
                {card.category || 'Термін'}
              </span>
              <div className="flex items-center gap-2">
                {card.ref && <span className="text-[11px] opacity-60">{card.ref}</span>}
                <SpeakButton highlight={isBasic} text={card.front} />
              </div>
            </div>

            <div className="py-5 text-center space-y-3 relative z-10">
              <LessonMedia
                src={card.image || card.image_url}
                alt={card.front}
                variant="student"
                maxHeight="max-h-40"
              />
              <div className="font-editorial text-2xl sm:text-3xl font-bold leading-snug">
                {card.front}
              </div>
              {isBasic && card.mnemonic && (
                <div className="text-xs px-3 py-1 rounded-full bg-amber-50 text-amber-900 inline-block border border-amber-200">
                  💡 Підказка: {card.mnemonic}
                </div>
              )}
              <div className="text-xs opacity-55">Натисни, щоб перевернути ↻</div>
            </div>

            <div className="text-center text-[11px] opacity-50 relative z-10">Лицьовий бік</div>
          </div>

          {/* Зворотний бік */}
          <div className="flip-face flip-back clio-card p-6 sm:p-8 min-h-[260px] absolute inset-0 flex flex-col justify-between overflow-hidden">
            <div
              className="pointer-events-none absolute inset-0 opacity-25"
              style={{ background: 'linear-gradient(135deg, rgba(20,184,166,0.25) 0%, transparent 55%, rgba(251,191,36,0.2) 100%)' }}
            />
            <div className="flex items-center justify-between gap-2 relative z-10">
              <span className="text-xs font-bold px-2.5 py-0.5 rounded-full clio-card-soft">
                Пояснення
              </span>
              <SpeakButton text={`${card.back}. ${card.mnemonic || ''}`} />
            </div>

            <div className="py-4 text-center space-y-3 relative z-10">
              <div className="text-base sm:text-lg font-semibold leading-relaxed">
                {card.back}
              </div>
              {card.mnemonic && (
                <div className="inline-block px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-950">
                  💡 <strong>Асоціація:</strong> {card.mnemonic}
                </div>
              )}
              {card.imageCaption && (
                <div className="text-xs opacity-75 italic leading-snug">
                  {card.imageCaption}
                </div>
              )}
            </div>

            <div className="text-center text-[11px] opacity-50 relative z-10">Зворотний бік</div>
          </div>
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
          className="py-3.5 rounded-2xl clio-accent-btn text-sm font-bold transition shadow-sm"
        >
          ✓ Знаю!
        </button>
      </div>
    </div>
  );
}
