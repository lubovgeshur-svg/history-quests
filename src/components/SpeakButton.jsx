import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, Square, Volume2, X } from 'lucide-react';
import { stopUkrainianSpeech, toggleUkrainianSpeech } from '../utils/ukrainianTTS';

export default function SpeakButton({ text, size = 'sm', highlight = false, className = '' }) {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const toastTimerRef = useRef(null);

  // Автоматично зупиняємо озвучку при зміні тексту (перемикання слайда/картки) та unmount (вихід Esc)
  useEffect(() => {
    setIsSpeaking(false);
    return () => {
      stopUkrainianSpeech();
    };
  }, [text]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  function showToast(msg) {
    setToastMsg(msg);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg('');
      toastTimerRef.current = null;
    }, 5000);
  }

  async function handleClick(e) {
    e.stopPropagation();
    const res = await toggleUkrainianSpeech(text, setIsSpeaking);
    if (!res?.ok && res?.reason === 'no-ukrainian-voice' && res.message) {
      showToast(res.message);
    }
  }

  const sizeCls =
    size === 'lg'
      ? 'w-11 h-11 rounded-xl'
      : size === 'md'
        ? 'w-9 h-9 rounded-xl'
        : 'w-8 h-8 rounded-lg';

  const iconSize = size === 'lg' ? 20 : size === 'md' ? 18 : 16;

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        title={isSpeaking ? 'Зупинити озвучку' : 'Озвучити українською'}
        aria-label={isSpeaking ? 'Зупинити озвучку' : 'Озвучити текст українською'}
        aria-pressed={isSpeaking}
        className={`inline-flex items-center justify-center shrink-0 border transition ${sizeCls} ${
          isSpeaking
            ? 'bg-emerald-600 border-emerald-500 text-white ring-2 ring-emerald-400/60 shadow-sm'
            : highlight
              ? 'bg-amber-100 border-amber-400 text-amber-950 ring-2 ring-amber-300/70'
              : 'bg-[#f5efe6] dark:bg-slate-700 border-line dark:border-slate-600 text-stone-700 dark:text-slate-100 hover:bg-[#e7e0d4] dark:hover:bg-slate-600'
        } ${className}`}
      >
        {isSpeaking ? (
          <Square size={iconSize - 2} strokeWidth={2} className="fill-current animate-pulse" />
        ) : (
          <Volume2 size={iconSize} strokeWidth={1.75} />
        )}
      </button>

      {toastMsg &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[250] max-w-md w-[calc(100vw-2rem)] p-3.5 rounded-2xl bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-500/40 shadow-2xl flex items-start gap-2.5 text-slate-900 dark:text-slate-50"
          >
            <AlertCircle
              size={18}
              strokeWidth={1.75}
              className="text-amber-600 dark:text-amber-400 shrink-0 mt-0.5"
            />
            <p className="text-xs sm:text-sm leading-snug flex-1">{toastMsg}</p>
            <button
              type="button"
              aria-label="Закрити сповіщення"
              onClick={() => setToastMsg('')}
              className="p-1 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 shrink-0"
            >
              <X size={15} strokeWidth={1.75} />
            </button>
          </div>,
          document.body
        )}
    </>
  );
}
