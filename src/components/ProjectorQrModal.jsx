import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';

export default function ProjectorQrModal({ cls, onClose }) {
  const [copied, setCopied] = useState(false);

  const joinUrl = `${window.location.origin}/join?code=${encodeURIComponent(cls.join_code)}`;

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  async function copyForViber() {
    const text = `Приєднуйся до уроку «${cls.name} • ${cls.subject}» у Clio.UA:\n${joinUrl}\nКод класу: ${cls.join_code}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Фолбек для старіших браузерів
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-stone-950/90 backdrop-blur-sm flex items-center justify-center p-4 sm:p-8"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-5xl aspect-video max-h-[92vh] bg-[#fffdf9] rounded-3xl border border-line shadow-2xl p-6 sm:p-10 flex flex-col justify-between overflow-y-auto">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-xs sm:text-sm font-bold uppercase tracking-wider text-teal-800">
              Clio.UA • Вхід на урок
            </div>
            <h2 className="font-editorial text-2xl sm:text-4xl font-bold text-stone-900 mt-1">
              {cls.name} — {cls.subject}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-stone-200 hover:bg-stone-300 text-stone-800 text-sm font-bold transition"
          >
            Закрити ✕
          </button>
        </div>

        <div className="grid md:grid-cols-2 gap-8 items-center my-4">
          {/* Великий контрастний QR-код */}
          <div className="flex items-center justify-center">
            <div className="p-5 bg-white rounded-3xl border-2 border-stone-900 shadow-sm">
              <QRCodeSVG
                value={joinUrl}
                size={280}
                level="M"
                bgColor="#ffffff"
                fgColor="#1c1917"
              />
            </div>
          </div>

          {/* Код класу від 48px + кнопка Viber */}
          <div className="space-y-5 text-center md:text-left">
            <div className="space-y-1">
              <div className="text-sm sm:text-base font-semibold text-stone-500">
                Скануй QR-код камерою або введи код класу:
              </div>
              <div
                className="font-mono font-extrabold tracking-widest text-teal-900 leading-none select-all py-2"
                style={{ fontSize: 'clamp(48px, 6vw, 76px)' }}
              >
                {cls.join_code}
              </div>
            </div>

            <div className="text-sm text-stone-600 break-all bg-[#f5efe6] px-4 py-2.5 rounded-xl border border-line font-mono">
              {joinUrl}
            </div>

            <div className="flex flex-wrap items-center justify-center md:justify-start gap-3">
              <button
                type="button"
                onClick={copyForViber}
                className="px-6 py-3.5 rounded-2xl bg-teal-800 hover:bg-teal-900 text-white text-sm sm:text-base font-bold transition shadow-sm"
              >
                {copied ? '✓ Посилання скопійовано!' : '📋 Скопіювати посилання для Viber'}
              </button>
            </div>
          </div>
        </div>

        <div className="text-xs text-stone-400 text-center">
          Натисніть Esc, щоб вийти з повноекранного режиму
        </div>
      </div>
    </div>
  );
}
