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
      className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-sm flex items-center justify-center p-4 sm:p-8"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl max-h-[92vh] clio-surface shadow-2xl p-6 sm:p-10 flex flex-col justify-between overflow-y-auto gap-6"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-xs sm:text-sm font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              Clio.UA · Вхід на урок
            </div>
            <h2 className="text-2xl sm:text-4xl font-bold text-slate-900 dark:text-slate-50 mt-1">
              {cls.name} — {cls.subject}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-100 text-sm font-semibold transition"
          >
            <span>Закрити</span>
            <X size={16} strokeWidth={1.75} />
          </button>
        </div>

        <div className="grid md:grid-cols-2 gap-8 items-center my-2">
          <div className="flex items-center justify-center">
            <div className="rounded-3xl overflow-hidden border border-slate-200 dark:border-slate-700 shadow-lg bg-white p-2">
              <QRCodeSVG
                value={joinUrl}
                size={280}
                level="M"
                includeMargin
                bgColor="#ffffff"
                fgColor="#0f172a"
              />
            </div>
          </div>

          <div className="space-y-5 text-center md:text-left">
            <div className="space-y-1">
              <div className="text-sm sm:text-base font-medium text-slate-600 dark:text-slate-300">
                Скануй QR-код камерою або введи код класу:
              </div>
              <div
                className="font-mono font-extrabold tracking-widest text-emerald-700 dark:text-emerald-400 leading-none select-all py-2"
                style={{ fontSize: 'clamp(48px, 6vw, 76px)' }}
              >
                {cls.join_code}
              </div>
            </div>

            <div className="text-sm text-slate-700 dark:text-slate-200 break-all bg-slate-50 dark:bg-slate-900 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 font-mono">
              {joinUrl}
            </div>

            <div className="flex flex-wrap items-center justify-center md:justify-start gap-3">
              <button
                type="button"
                onClick={copyForViber}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white text-sm sm:text-base font-semibold transition shadow-sm"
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

        <div className="text-xs text-slate-500 dark:text-slate-400 text-center">
          Натисніть Esc, щоб вийти з повноекранного режиму
        </div>
      </div>
    </div>
  );
}
