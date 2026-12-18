import { useEffect, useState } from 'react';
import { stopSpeaking, toggleSpeak } from '../lib/speech';

export default function SpeakButton({ text, size = 'sm', highlight = false, className = '' }) {
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => () => stopSpeaking(), []);

  const sizeCls =
    size === 'lg'
      ? 'w-11 h-11 text-xl rounded-xl'
      : 'w-8 h-8 text-sm rounded-lg';

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        toggleSpeak(text, setSpeaking);
      }}
      title={speaking ? 'Зупинити озвучку' : 'Озвучити українською'}
      aria-label={speaking ? 'Зупинити озвучку' : 'Озвучити текст'}
      className={`inline-flex items-center justify-center shrink-0 border transition ${sizeCls} ${
        speaking
          ? 'bg-teal-800 border-teal-800 text-white'
          : highlight
            ? 'bg-amber-100 border-amber-400 text-amber-950 ring-2 ring-amber-300/70'
            : 'bg-[#f5efe6] border-line text-stone-700 hover:bg-[#e7e0d4]'
      } ${className}`}
    >
      {speaking ? '⏹' : '🔊'}
    </button>
  );
}
