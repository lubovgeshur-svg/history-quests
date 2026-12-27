import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Check, Copy, X } from 'lucide-react';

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
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 sm:p-8"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-5xl aspect-video max-h-[92vh] clio-dark-card border-emerald-500/25 shadow-2xl p-6 sm:p-10 flex flex-col justify-between overflow-y-auto">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-xs sm:text-sm font-bold uppercase tracking-wider text-emerald-400">
              Clio.UA • Вхід на урок
            </div>
            <h2 className="font-editorial text-2xl sm:text-4xl font-bold text-white mt-1">
              {cls.name} — {cls.subject}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#08130F] hover:bg-emerald-500/15 border border-emerald-500/20 text-emerald-100 text-sm font-bold transition"
          >
            <span>Закрити</span>
            <X size={16} strokeWidth={1.75} />
          </button>
        </div>

        <div className="grid md:grid-cols-2 gap-8 items-center my-4">
          {/* Великий контрастний QR-код (біле поле всередині SVG для 100% зчитування камерою) */}
          <div className="flex items-center justify-center">
            <div className="rounded-3xl overflow-hidden border-2 border-emerald-400/35 shadow-2xl">
              <QRCodeSVG
                value={joinUrl}
                size={300}
                level="M"
                includeMargin
                bgColor="#ffffff"
                fgColor="#060e0b"
              />
            </div>
          </div>

          {/* Код класу від 48px + кнопка Viber */}
          <div className="space-y-5 text-center md:text-left">
            <div className="space-y-1">
              <div className="text-sm sm:text-base font-medium text-emerald-200/75">
                Скануй QR-код камерою або введи код класу:
              </div>
              <div
                className="font-mono font-extrabold tracking-widest text-amber-400 leading-none select-all py-2"
                style={{ fontSize: 'clamp(48px, 6vw, 76px)' }}
              >
                {cls.join_code}
              </div>
            </div>

            <div className="text-sm text-emerald-100 break-all bg-[#060E0B] px-4 py-2.5 rounded-xl border border-emerald-500/20 font-mono">
              {joinUrl}
            </div>

            <div className="flex flex-wrap items-center justify-center md:justify-start gap-3">
              <button
                type="button"
                onClick={copyForViber}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-amber-400 hover:bg-amber-300 text-[#060E0B] text-sm sm:text-base font-bold transition shadow-sm"
              >
                {copied ? (
                  <>
                    <Check size={18} strokeWidth={2} />
                    <span>Посилання скопійовано</span>
                  </>
                ) : (
                  <>
                    <Copy size={18} strokeWidth={1.75} />
                    <span>Скопіювати посилання для Viber</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        <div className="text-xs text-emerald-200/50 text-center">
          Натисніть Esc, щоб вийти з повноекранного режиму
        </div>
      </div>
    </div>
  );
}
