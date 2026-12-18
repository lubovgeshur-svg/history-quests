import { useEffect, useMemo, useState } from 'react';
import SpeakButton from '../SpeakButton';
import ClioMascot from '../ClioMascot';
import MediaImage from '../MediaImage';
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
    <div className={`fixed inset-0 z-50 flex flex-col justify-between p-4 sm:p-8 select-none ${bgCls}`}>
      <SnowOverlay active={skin === 'winter'} />

      {/* Верхня смуга */}
      <div className="flex flex-wrap items-center justify-between gap-3 relative z-20">
        <div className="flex items-center gap-3 min-w-0">
          <ClioMascot type={stMeta.mascot} mood={revealed ? 'happy' : 'idle'} size={58} compact />
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-bold uppercase tracking-wider text-amber-400">
              {stMeta.icon} {stMeta.name} • Проєктор 16:9 • {pack.meta?.grade ? `${pack.meta.grade} клас` : ''} {pack.meta?.paragraph || ''}
            </div>
            <h1 className="font-editorial text-xl sm:text-3xl font-bold text-white truncate">
              {pack.meta?.title}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onChangeSkin && (
            <div className="hidden md:flex items-center gap-1 bg-white/10 p-1 rounded-xl">
              {SKINS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onChangeSkin(s.id)}
                  title={s.label}
                  className={`px-2 py-1 rounded-lg text-sm transition ${
                    skin === s.id ? 'bg-amber-400 text-stone-950 font-bold' : 'hover:bg-white/10'
                  }`}
                >
                  {s.emoji}
                </button>
              ))}
            </div>
          )}
          {speakText && <SpeakButton text={speakText} size="lg" />}
          <button
            type="button"
            onClick={onExit}
            className="px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-sm font-bold transition"
          >
            Вийти (Esc)
          </button>
        </div>
      </div>

      {/* Центральна висококонтрастна сцена 16:9 */}
      <div className="flex-1 flex items-center justify-center my-4 overflow-y-auto relative z-20">
        {!cur ? (
          <div className="text-2xl opacity-60">У цій станції немає слайдів</div>
        ) : (
          <div
            onClick={toggleReveal}
            className="w-full max-w-5xl bg-[#fffdf9] text-stone-900 rounded-3xl p-8 sm:p-12 shadow-2xl border-2 border-amber-400/60 cursor-pointer space-y-6 relative overflow-hidden"
          >
            {/* Штамп на проєкторі для викритого фейку */}
            {cur.kind === 'fact' && revealed && cur.isFake && (
              <div className="pointer-events-none absolute top-6 right-6 animate-stamp">
                <div className="px-4 py-2 rounded-xl border-4 border-rose-600 bg-rose-50 text-rose-700 font-extrabold text-base sm:text-lg tracking-wider uppercase shadow-md">
                  🛡️ ФЕЙК ЗНЕШКОДЖЕНО!
                </div>
              </div>
            )}

            <div className="flex items-center justify-between text-sm font-bold text-teal-800">
              <span>
                {cur.kind === 'odd' && '✨ Іскра Мозку • Знайди зайве'}
                {cur.kind === 'clues' && '✨ Іскра Мозку • Вгадай за 3 підказками'}
                {cur.kind === 'card' && `🦉 Скарбниця Пам’яті • ${cur.category || 'Термін'}`}
                {cur.kind === 'pair' && '🧭 Портал Часу • Дата / Поняття'}
                {cur.kind === 'fact' && '🔍 Детектор Правди • Правда чи Фейк?'}
                {cur.kind === 'quiz' && `🔍 Детектор Правди • Мінітест ${cur.gr ? `(${cur.gr})` : ''}`}
              </span>
              <span className="text-stone-500">{safeIdx + 1} / {slides.length}</span>
            </div>

            {cur.image_url && (
              <MediaImage src={cur.image_url} alt="Ілюстрація уроку" maxHeight="max-h-64" />
            )}

            {cur.kind === 'odd' && (
              <div className="space-y-6">
                <div className="grid sm:grid-cols-2 gap-4">
                  {(cur.items || []).map((item, i) => (
                    <div
                      key={i}
                      className={`p-6 rounded-2xl border-2 text-2xl sm:text-3xl font-bold transition ${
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
                  <div className="p-5 rounded-2xl bg-amber-50 border border-amber-300 text-xl sm:text-2xl text-amber-950">
                    ✓ {cur.explanation}
                  </div>
                )}
              </div>
            )}

            {cur.kind === 'clues' && (
              <div className="space-y-4">
                {(cur.clues || []).slice(0, clueStep).map((clue, i) => (
                  <div key={i} className="p-5 rounded-2xl bg-[#faf6ef] border border-stone-300 text-2xl sm:text-3xl font-semibold text-stone-900">
                    <span className="text-teal-800 font-extrabold mr-3">{i + 1}.</span>
                    {clue}
                  </div>
                ))}
                {revealed && (
                  <div className="p-6 rounded-2xl bg-emerald-100 border-2 border-emerald-600 text-2xl sm:text-4xl font-extrabold text-emerald-950">
                    ✓ {cur.answer}
                  </div>
                )}
              </div>
            )}

            {cur.kind === 'card' && (
              <div className="py-6 text-center space-y-5">
                {!revealed ? (
                  <div className="font-editorial text-4xl sm:text-5xl font-bold text-stone-900 leading-tight">
                    {cur.front}
                  </div>
                ) : (
                  <>
                    <div className="text-3xl sm:text-4xl font-bold text-teal-950 leading-snug">
                      {cur.back}
                    </div>
                    {cur.mnemonic && (
                      <div className="inline-block px-5 py-3 rounded-2xl bg-amber-50 border border-amber-300 text-xl sm:text-2xl text-amber-950">
                        💡 {cur.mnemonic}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {cur.kind === 'pair' && (
              <div className="py-6 text-center space-y-6">
                <div className="font-editorial text-4xl sm:text-5xl font-bold text-stone-900">
                  {cur.left}
                </div>
                {revealed && (
                  <div className="p-6 rounded-2xl bg-emerald-50 border-2 border-emerald-500 text-2xl sm:text-3xl font-bold text-emerald-950">
                    → {cur.right}
                  </div>
                )}
              </div>
            )}

            {cur.kind === 'fact' && (
              <div className="space-y-6">
                <div className="font-editorial text-3xl sm:text-4xl font-bold text-stone-900 leading-snug pr-8">
                  {cur.statement}
                </div>
                {revealed && (
                  <div className={`p-6 rounded-2xl border-2 text-2xl sm:text-3xl font-bold space-y-2 ${
                    cur.isFake ? 'bg-rose-50 border-rose-500 text-rose-950' : 'bg-emerald-50 border-emerald-500 text-emerald-950'
                  }`}>
                    <div>{cur.isFake ? '🚩 ФЕЙК' : '✓ ПРАВДА'}</div>
                    {cur.correction && <div className="text-xl sm:text-2xl font-medium">{cur.correction}</div>}
                  </div>
                )}
              </div>
            )}

            {cur.kind === 'quiz' && (
              <div className="space-y-5">
                <div className="font-editorial text-2xl sm:text-4xl font-bold text-stone-900 leading-snug">
                  {cur.question}
                </div>
                <div className="grid sm:grid-cols-2 gap-3.5">
                  {(cur.options || []).map((opt, i) => (
                    <div
                      key={i}
                      className={`p-5 rounded-2xl border-2 text-xl sm:text-2xl font-semibold ${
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
                  <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 text-xl text-amber-950">
                    ✓ {cur.explanation}
                  </div>
                )}
              </div>
            )}

            <div className="text-center text-xs text-stone-400 pt-2">
              Пробіл або клік — {revealed ? 'сховати' : 'відкрити відповідь'} • ← / → — перемикання слайдів
            </div>
          </div>
        )}
      </div>

      {/* Нижня панель: 4 ігрові станції + навігація + таймер 60 с */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/15 relative z-20">
        <div className="flex flex-wrap gap-1.5">
          {STATION_META.map((s) => (
            <button
              key={s.key}
              type="button"
              onClick={() => switchStation(s.key)}
              className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition ${
                station === s.key ? 'bg-amber-400 text-stone-950 shadow-sm' : 'bg-white/10 text-white/85 hover:bg-white/20'
              }`}
            >
              {s.icon} {s.name}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={safeIdx === 0}
            onClick={() => stepSlide(-1)}
            className="px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 disabled:opacity-35 text-sm font-bold"
          >
            ←
          </button>
          <button
            type="button"
            onClick={toggleReveal}
            className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-sm font-bold"
          >
            {revealed ? 'Сховати' : 'Відповідь (Пробіл)'}
          </button>
          <button
            type="button"
            disabled={safeIdx >= slides.length - 1}
            onClick={() => stepSlide(1)}
            className="px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 disabled:opacity-35 text-sm font-bold"
          >
            →
          </button>
        </div>

        <div className="flex items-center gap-2 bg-black/30 border border-white/15 rounded-xl px-3 py-1.5">
          <span className={`font-mono text-xl font-extrabold min-w-[48px] text-center ${
            seconds <= 10 ? 'text-rose-400' : 'text-amber-300'
          }`}>
            {String(seconds).padStart(2, '0')}с
          </span>
          <button
            type="button"
            onClick={() => setTimerOn((t) => !t)}
            className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-bold"
          >
            {timerOn ? 'Пауза' : 'Старт'}
          </button>
          <button
            type="button"
            onClick={() => {
              setTimerOn(false);
              setSeconds(60);
            }}
            className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold text-white/70"
          >
            60с
          </button>
        </div>
      </div>
    </div>
  );
}
