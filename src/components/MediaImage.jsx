import { useEffect, useState } from 'react';

export default function MediaImage({ src, alt = 'Ілюстрація до завдання', maxHeight = 'max-h-60', className = '' }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!src) return null;

  return (
    <>
      <div className={`flex justify-center ${className}`}>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setOpen(true);
          }}
          title="Натисни, щоб збільшити зображення"
          className="group relative rounded-2xl overflow-hidden border border-black/10 bg-white/80 p-1.5 shadow-sm hover:shadow-md transition"
        >
          <img
            src={src}
            alt={alt}
            className={`${maxHeight} w-auto max-w-full object-contain rounded-xl`}
          />
          <span className="pointer-events-none absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded-lg bg-stone-900/75 text-white text-[11px] font-bold opacity-80 group-hover:opacity-100 transition">
            🔍 Збільшити
          </span>
        </button>
      </div>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            e.stopPropagation();
            setOpen(false);
          }}
          className="fixed inset-0 z-[70] bg-stone-950/92 backdrop-blur-sm flex items-center justify-center p-4 sm:p-8 cursor-zoom-out"
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setOpen(false);
            }}
            className="absolute top-4 right-4 px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-sm font-bold"
          >
            Закрити ✕
          </button>
          <img
            src={src}
            alt={alt}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[88vh] max-w-[94vw] object-contain rounded-2xl bg-white p-2 shadow-2xl cursor-default"
          />
        </div>
      )}
    </>
  );
}
