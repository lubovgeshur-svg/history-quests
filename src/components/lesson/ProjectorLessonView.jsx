import { useEffect, useMemo, useState } from 'react';
import SpeakButton from '../SpeakButton';
import ClioMascot from '../ClioMascot';
import LessonMedia from '../LessonMedia';
import LessonCoverBanner from '../LessonCoverBanner';
import SnowOverlay from './SkinEffects';
import { SKINS, STATION_META } from '../../lib/clioTheme';

export default function ProjectorLessonView({ pack, skin = 'craft', onChangeSkin, onExit }) {
  const [station, setStation] = useState('warmup');
  const [idx, setIdx] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [clueStep, setClueStep] = useState(1);

  // Таймер 60 с
  const [seconds, setSeconds] = useState(60);
  const [timerOn, setTimerOn] = useState(false);

  useEffect(() => {
    if (!timerOn) return;
    if (seconds <= 0) {
      setTimerOn(false);
      return;
    }
    const id = setInterval(() => setSeconds((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(id);
  }, [timerOn, seconds]);

  const slides = useMemo(() => {
    if (station === 'warmup') {
      const odd = (pack.warmup?.odd_one_out || []).map((t) => ({ kind: 'odd', ...t }));
      const clues = (pack.warmup?.three_clues || []).map((t) => ({ kind: 'clues', ...t }));
      return [...odd, ...clues];
    }
    if (station === 'flashcards') {
      return (pack.flashcards || []).map((c) => ({ kind: 'card', ...c }));
    }
    if (station === 'pairs') {
      return (pack.sequence_pairs?.items || []).map((p) => ({ kind: 'pair', ...p }));
    }
    if (station === 'check') {
      const f = (pack.factcheck || []).map((x) => ({ kind: 'fact', ...x }));
      const q = (pack.quick_quiz || []).map((x) => ({ kind: 'quiz', ...x }));
      return [...f, ...q];
    }
    return [];
  }, [pack, station]);

  const safeIdx = Math.min(idx, Math.max(0, slides.length - 1));
  const cur = slides[safeIdx];
  const stMeta = STATION_META.find((s) => s.key === station) || STATION_META[0];

  function switchStation(key) {
    setStation(key);
    setIdx(0);
    setRevealed(false);
    setClueStep(1);
  }

  function stepSlide(dir) {
    setIdx((i) => Math.max(0, Math.min(slides.length - 1, i + dir)));
    setRevealed(false);
    setClueStep(1);
  }

  function toggleReveal() {
    if (!cur) return;
    if (cur.kind === 'clues' && !revealed && clueStep < (cur.clues || []).length) {
      setClueStep((c) => c + 1);
      return;
    }
    setRevealed((r) => !r);
  }

  useEffect(() => {
    function onKey(e) {
      if (e.defaultPrevented) return;
      if (e.key === 'Escape') {
        onExit();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepSlide(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepSlide(-1);
      } else if (e.key === ' ') {
        e.preventDefault();
        toggleReveal();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const speakText = !cur
    ? ''
    : cur.kind === 'odd'
      ? (cur.items || []).join(', ')
      : cur.kind === 'clues'
        ? (cur.clues || []).slice(0, clueStep).join('. ')
        : cur.kind === 'card'
          ? (revealed ? cur.back : cur.front)
          : cur.kind === 'pair'
            ? (revealed ? `${cur.left} — ${cur.right}` : cur.left)
            : cur.kind === 'fact'
              ? cur.statement
              : cur.question;

  const slideImage = cur ? (cur.image || cur.image_url || null) : null;
  const slideCaption = cur
    ? cur.kind === 'card' && !revealed
      ? null
      : (cur.imageCaption || null)
    : null;

  const slideContent = !cur ? null : (
    <>
      {cur.kind === 'odd' && (
        <div className="space-y-3">
          <div className="grid sm:grid-cols-2 gap-3">
            {(cur.items || []).map((item, i) => (
              <div
                key={i}
                className={`px-4 py-3.5 rounded-2xl border-2 text-[clamp(1.05rem,1.6vw,1.5rem)] leading-snug font-bold transition ${
                  revealed && i === cur.oddIndex
                    ? 'bg-emerald-100 border-emerald-600 text-emerald-950'
                    : 'bg-white border-stone-300 text-stone-900'
                }`}
              >
                {i + 1}. {item}
              </div>
            ))}
          </div>
          {revealed && (
            <div className="px-4 py-3 rounded-2xl bg-amber-50 border border-amber-300 text-[clamp(1rem,1.4vw,1.3rem)] leading-snug text-amber-950">
              ✓ {cur.explanation}
            </div>
          )}
        </div>
      )}

      {cur.kind === 'clues' && (
        <div className="space-y-2.5">
          {(cur.clues || []).slice(0, clueStep).map((clue, i) => (
            <div
              key={i}
              className="px-4 py-2.5 rounded-2xl bg-[#faf6ef] border border-stone-300 text-[clamp(1rem,1.45vw,1.35rem)] leading-snug font-semibold text-stone-900"
            >
              <span className="text-teal-800 font-extrabold mr-2.5">{i + 1}.</span>
              {clue}
            </div>
          ))}
          {revealed && (
            <div className="px-4 py-3 rounded-2xl bg-emerald-100 border-2 border-emerald-600 text-[clamp(1.15rem,1.8vw,1.75rem)] leading-snug font-extrabold text-emerald-950">
              ✓ {cur.answer}
            </div>
          )}
        </div>
      )}

      {cur.kind === 'card' && (
        <div className="py-4 text-center space-y-4">
          {!revealed ? (
            <div className="font-editorial text-[clamp(1.6rem,2.8vw,2.6rem)] font-bold text-stone-900 leading-snug">
              {cur.front}
            </div>
          ) : (
            <>
              <div className="text-[clamp(1.25rem,2.2vw,2rem)] font-bold text-teal-950 leading-snug">
                {cur.back}
              </div>
              {cur.mnemonic && (
                <div className="inline-block px-4 py-2.5 rounded-2xl bg-amber-50 border border-amber-300 text-[clamp(1rem,1.45vw,1.35rem)] leading-snug text-amber-950">
                  💡 {cur.mnemonic}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {cur.kind === 'pair' && (
        <div className="py-4 text-center space-y-4">
          <div className="font-editorial text-[clamp(1.6rem,2.8vw,2.6rem)] font-bold text-stone-900 leading-snug">
            {cur.left}
          </div>
          {revealed && (
            <div className="px-4 py-3.5 rounded-2xl bg-emerald-50 border-2 border-emerald-500 text-[clamp(1.25rem,2.2vw,2rem)] leading-snug font-bold text-emerald-950">
              → {cur.right}
            </div>
          )}
        </div>
      )}

      {cur.kind === 'fact' && (
        <div className="space-y-4">
          <div className="font-editorial text-[clamp(1.25rem,2.2vw,2rem)] font-bold text-stone-900 leading-snug">
            {cur.statement}
          </div>
          {revealed && (
            <div className={`px-4 py-3.5 rounded-2xl border-2 space-y-1.5 ${
              cur.isFake ? 'bg-rose-50 border-rose-500 text-rose-950' : 'bg-emerald-50 border-emerald-500 text-emerald-950'
            }`}>
              <div className="text-[clamp(1.1rem,1.7vw,1.5rem)] font-extrabold leading-snug">
                {cur.isFake ? 'ФЕЙК' : '✓ ПРАВДА'}
              </div>
              {cur.correction && (
                <div className="text-[clamp(1rem,1.4vw,1.3rem)] font-medium leading-snug">
                  {cur.correction}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {cur.kind === 'quiz' && (
        <div className="space-y-3.5">
          <div className="font-editorial text-[clamp(1.25rem,2.2vw,2rem)] font-bold text-stone-900 leading-snug">
            {cur.question}
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            {(cur.options || []).map((opt, i) => (
              <div
                key={i}
                className={`px-4 py-3 rounded-2xl border-2 text-[clamp(1rem,1.45vw,1.35rem)] leading-snug font-semibold ${
                  revealed && i === cur.correct
                    ? 'bg-emerald-100 border-emerald-600 text-emerald-950 font-bold'
                    : 'bg-white border-stone-300 text-stone-800'
                }`}
              >
                {String.fromCharCode(65 + i)}. {opt}
              </div>
            ))}
          </div>
          {revealed && cur.explanation && (
            <div className="px-4 py-2.5 rounded-2xl bg-amber-50 border border-amber-300 text-[clamp(0.95rem,1.3vw,1.2rem)] leading-snug text-amber-950">
              ✓ {cur.explanation}
            </div>
          )}
        </div>
      )}
    </>
  );

  // Контрастний фон проєктора залежно від скіну (щоб текст чітко читався з останньої парти)
  const bgCls =
    skin === 'winter'
      ? 'bg-[#09152a] text-sky-50'
      : skin === 'cyber'
        ? 'bg-[#0d0e17] text-violet-50'
        : skin === 'storybook'
          ? 'bg-[#103832] text-emerald-50'
          : 'bg-stone-950 text-stone-100';

  return (
    <div className={`fixed inset-0 z-50 h-dvh w-screen overflow-hidden flex flex-col select-none ${bgCls}`}>
      <SnowOverlay active={skin === 'winter'} />

      {/* Верхня шапка — строго 1 компактний рядок (56px) */}
      <header className="shrink-0 h-14 px-4 py-2 flex items-center justify-between gap-4 border-b border-white/15 relative z-20">
        <div className="min-w-0 flex-1 flex items-center gap-2.5">
          <ClioMascot type={stMeta.mascot} mood={revealed ? 'happy' : 'idle'} size={36} compact />
          <span className="shrink-0 px-2.5 py-1 rounded-lg bg-amber-400/15 border border-amber-400/35 text-amber-300 text-xs font-bold whitespace-nowrap">
            {pack.meta?.grade ? `${pack.meta.grade} клас` : stMeta.name}
            {pack.meta?.paragraph ? ` • ${pack.meta.paragraph}` : ''}
          </span>
          <h1
            title={pack.meta?.title}
            className="font-editorial text-base lg:text-lg font-bold text-white truncate min-w-0"
          >
            {pack.meta?.title}
          </h1>
        </div>

        <div className="shrink-0 flex items-center gap-2">
          {onChangeSkin && (
            <div className="hidden md:flex items-center gap-1 bg-white/10 p-0.5 rounded-xl">
              {SKINS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onChangeSkin(s.id)}
                  title={s.label}
                  className={`px-2 py-1 rounded-lg text-xs transition ${
                    skin === s.id ? 'bg-amber-400 text-stone-950 font-bold' : 'hover:bg-white/10'
                  }`}
                >
                  {s.emoji}
                </button>
              ))}
            </div>
          )}
          {speakText && <SpeakButton text={speakText} size="md" />}
          <button
            type="button"
            onClick={onExit}
            className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs sm:text-sm font-bold whitespace-nowrap transition"
          >
            Вийти (Esc)
          </button>
        </div>
      </header>

      {/* Центральна сцена 16:9 (Zero-Clipping: my-auto на картці замість justify-center на скролі) */}
      <main className="flex-1 min-h-0 w-full overflow-y-auto px-4 sm:px-6 py-3 flex flex-col items-center relative z-20">
        {!cur ? (
          <div className="my-auto text-2xl opacity-60">У цій станції немає слайдів</div>
        ) : (
          <div
            onClick={toggleReveal}
            className="my-auto w-full max-w-5xl shrink-0 bg-[#fffdf9] text-stone-900 rounded-3xl p-5 lg:p-7 shadow-2xl border-2 border-amber-400/60 cursor-pointer space-y-4 relative"
          >
            {/* Верхній рядок картки: режим, inline-штамп фейку, лічильник */}
            <div className="shrink-0 mb-3 flex items-center justify-between gap-3">
              <span className="text-xs sm:text-sm font-bold text-teal-800 truncate min-w-0">
                {cur.kind === 'odd' && '✨ Іскра Мозку • Знайди зайве'}
                {cur.kind === 'clues' && '✨ Іскра Мозку • Вгадай за 3 підказками'}
                {cur.kind === 'card' && `🦉 Скарбниця Пам’яті • ${cur.category || 'Термін'}`}
                {cur.kind === 'pair' && '🧭 Портал Часу • Дата / Поняття'}
                {cur.kind === 'fact' && '🔍 Детектор Правди • Правда чи Фейк?'}
                {cur.kind === 'quiz' && `🔍 Детектор Правди • Мінітест ${cur.gr ? `(${cur.gr})` : ''}`}
              </span>

              <div className="shrink-0 flex items-center gap-2.5">
                {cur.kind === 'fact' && revealed && cur.isFake && (
                  <span className="pointer-events-none px-2.5 py-1 rounded-lg border-2 border-rose-600 bg-rose-50 text-rose-700 font-extrabold text-[11px] sm:text-xs tracking-wide uppercase whitespace-nowrap shadow-sm">
                    ФЕЙК ЗНЕШКОДЖЕНО
                  </span>
                )}
                <span className="text-xs sm:text-sm font-mono font-semibold text-stone-500 whitespace-nowrap">
                  {safeIdx + 1} / {slides.length}
                </span>
              </div>
            </div>

            {station === 'warmup' && safeIdx === 0 && pack.meta?.cover && (
              <LessonCoverBanner
                src={pack.meta.cover}
                title={pack.meta?.title}
                paragraph={pack.meta?.paragraph}
                grade={pack.meta?.grade}
                subject={pack.meta?.subject}
                variant="projector"
              />
            )}

            {slideImage ? (
              <div className="grid grid-cols-1 lg:grid-cols-[40%_1fr] gap-6 items-center">
                <div className="min-w-0">
                  <LessonMedia
                    src={slideImage}
                    caption={slideCaption}
                    alt={pack.meta?.title || 'Ілюстрація уроку'}
                    variant="projector"
                  />
                </div>
                <div className="min-w-0">{slideContent}</div>
              </div>
            ) : (
              slideContent
            )}

            <div className="text-center text-[11px] text-stone-400 pt-1">
              Пробіл або клік — {revealed ? 'сховати' : 'відкрити відповідь'} • ← / → — перемикання слайдів
            </div>
          </div>
        )}
      </main>

      {/* Нижній док: 4 ігрові станції + навігація + таймер 60 с */}
      <footer className="shrink-0 px-4 py-2.5 border-t border-white/15 flex flex-wrap items-center justify-between gap-2 relative z-20">
        <div className="flex flex-wrap items-center gap-1.5">
          {STATION_META.map((s) => (
            <button
              key={s.key}
              type="button"
              onClick={() => switchStation(s.key)}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition ${
                station === s.key ? 'bg-amber-400 text-stone-950 shadow-sm' : 'bg-white/10 text-white/85 hover:bg-white/20'
              }`}
            >
              {s.icon} {s.name}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={safeIdx === 0}
            onClick={() => stepSlide(-1)}
            className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 disabled:opacity-35 text-xs sm:text-sm font-bold"
          >
            ←
          </button>
          <button
            type="button"
            onClick={toggleReveal}
            className="px-3.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs sm:text-sm font-bold whitespace-nowrap"
          >
            {revealed ? 'Сховати' : 'Відповідь (Пробіл)'}
          </button>
          <button
            type="button"
            disabled={safeIdx >= slides.length - 1}
            onClick={() => stepSlide(1)}
            className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 disabled:opacity-35 text-xs sm:text-sm font-bold"
          >
            →
          </button>
        </div>

        <div className="flex items-center gap-1.5 bg-black/30 border border-white/15 rounded-xl px-2.5 py-1">
          <span className={`font-mono text-base sm:text-lg font-extrabold min-w-[42px] text-center ${
            seconds <= 10 ? 'text-rose-400' : 'text-amber-300'
          }`}>
            {String(seconds).padStart(2, '0')}с
          </span>
          <button
            type="button"
            onClick={() => setTimerOn((t) => !t)}
            className="px-2 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-[11px] font-bold"
          >
            {timerOn ? 'Пауза' : 'Старт'}
          </button>
          <button
            type="button"
            onClick={() => {
              setTimerOn(false);
              setSeconds(60);
            }}
            className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-bold text-white/70"
          >
            60с
          </button>
        </div>
      </footer>
    </div>
  );
}
