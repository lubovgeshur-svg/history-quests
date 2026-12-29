import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, X } from 'lucide-react';
import {
  ENABLE_WINTER_2027,
  getWinterBadgeById,
  markWinterWelcomeSeen,
  saveWinterBadgeId,
  WINTER_BADGES,
  WINTER_HERO_SRC,
} from '../config/winterTheme';

const KNIT_BG_STYLE = {
  backgroundImage:
    'repeating-linear-gradient(45deg, rgba(245, 241, 230, 0.055) 0px, rgba(245, 241, 230, 0.055) 2px, transparent 2px, transparent 10px), repeating-linear-gradient(-45deg, rgba(244, 197, 105, 0.045) 0px, rgba(244, 197, 105, 0.045) 2px, transparent 2px, transparent 10px)',
  outline: '1.5px dashed rgba(244, 197, 105, 0.35)',
  outlineOffset: '-8px',
};

const CTA_STITCH_STYLE = {
  outline: '1px dashed rgba(255, 255, 255, 0.4)',
  outlineOffset: '-4px',
};

export default function WinterWelcomeModal({
  open,
  studentId,
  studentName = '',
  initialBadgeId = null,
  onClose,
  onSaved = null,
}) {
  // Усі хуки суворо до будь-якого return
  const [selectedId, setSelectedId] = useState(() =>
    getWinterBadgeById(initialBadgeId) ? initialBadgeId : 'owl'
  );

  useEffect(() => {
    if (!open) return;
    setSelectedId(getWinterBadgeById(initialBadgeId) ? initialBadgeId : 'owl');
  }, [open, initialBadgeId]);

  const handleDismiss = useCallback(() => {
    markWinterWelcomeSeen(studentId);
    onClose?.();
  }, [studentId, onClose]);

  const handleConfirm = useCallback(() => {
    const savedId = saveWinterBadgeId(studentId, selectedId);
    onSaved?.(savedId);
    onClose?.();
  }, [studentId, selectedId, onSaved, onClose]);

  useEffect(() => {
    if (!open || !ENABLE_WINTER_2027) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    function onKeyDown(e) {
      if (e.key === 'Escape') handleDismiss();
    }

    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, handleDismiss]);

  if (!open || !ENABLE_WINTER_2027) return null;

  const firstName = String(studentName || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)[0] || '';
  const headingText = firstName
    ? `З поверненням, ${firstName}!`
    : 'Ласкаво просимо на Clio.UA!';

  const modalNode = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={headingText}
      onClick={handleDismiss}
      className="fixed inset-0 z-[130] bg-[#172A3E]/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={KNIT_BG_STYLE}
        className="relative w-full max-w-[92vw] max-h-[90dvh] md:max-w-xl flex flex-col rounded-3xl bg-[#233B54] text-[#F5F1E6] shadow-2xl overflow-hidden"
      >
        {/* Кнопка закриття */}
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Закрити"
          className="absolute top-4 right-4 z-10 w-9 h-9 rounded-full bg-[#1B2F44]/80 hover:bg-[#2D4A68] text-[#F5F1E6] flex items-center justify-center transition focus:outline-none focus:ring-2 focus:ring-[#F4C569]"
        >
          <X size={18} strokeWidth={1.75} />
        </button>

        {/* Прокручуваний вміст */}
        <div className="flex-1 min-h-0 overflow-y-auto px-5 pt-5 pb-3 md:px-7 md:pt-6 md:pb-4 space-y-3.5 md:space-y-4">
          <img
            src={WINTER_HERO_SRC}
            alt="Зимова фортеця Clio.UA"
            className="mx-auto h-28 md:h-40 w-auto max-w-full object-contain block select-none"
          />

          <div className="text-center space-y-1">
            <h2 className="text-xl md:text-2xl font-bold text-[#F5F1E6] leading-tight">
              {headingText}
            </h2>
            <p className="text-xs md:text-sm text-[#F5F1E6]/80 leading-relaxed">
              Обери свою зимову нашивку профілю на старт II семестру
            </p>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 md:gap-3 pt-1">
            {WINTER_BADGES.map((badge) => {
              const selected = selectedId === badge.id;
              return (
                <button
                  key={badge.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setSelectedId(badge.id)}
                  className={`relative rounded-2xl p-2.5 md:p-3 flex flex-col items-center gap-1.5 transition focus:outline-none focus:ring-2 focus:ring-[#F4C569] ${
                    selected
                      ? 'border-2 border-[#F4C569] bg-[#2D4A68]'
                      : 'border border-[#F5F1E6]/15 bg-[#1C3147]/70 hover:bg-[#2A4562]/80'
                  }`}
                >
                  {selected && (
                    <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-[#F4C569] text-[#172A3E] flex items-center justify-center shadow-sm">
                      <Check size={12} strokeWidth={2.5} />
                    </span>
                  )}
                  <img
                    src={badge.src}
                    alt={badge.label}
                    className="w-14 h-14 md:w-16 md:h-16 object-contain mx-auto select-none"
                  />
                  <span className="text-[11px] md:text-xs font-semibold leading-tight text-center text-[#F5F1E6]">
                    {badge.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Кнопка дії у зоні великого пальця */}
        <div className="shrink-0 px-5 pb-5 pt-2 md:px-7 md:pb-6">
          <button
            type="button"
            onClick={handleConfirm}
            style={CTA_STITCH_STYLE}
            className="w-full min-h-[48px] rounded-2xl bg-[#A64432] hover:bg-[#8E3727] text-white text-sm sm:text-base font-bold transition shadow-md focus:outline-none focus:ring-2 focus:ring-[#F4C569]"
          >
            Почати
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
}
