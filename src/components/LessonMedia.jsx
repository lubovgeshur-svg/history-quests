import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, ZoomIn } from 'lucide-react';

export default function LessonMedia({
  src,
  caption = null,
  variant = 'student',
  maxHeight = null,
  alt = '',
  className = '',
  hideCaption = false,
  onLightboxChange = null,
}) {
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const onLightboxChangeRef = useRef(onLightboxChange);

  useEffect(() => {
    onLightboxChangeRef.current = onLightboxChange;
  }, [onLightboxChange]);

  useEffect(() => {
    onLightboxChangeRef.current?.(open);
  }, [open]);

  useEffect(() => {
    return () => {
      onLightboxChangeRef.current?.(false);
    };
  }, []);

  useEffect(() => {
    setFailed(false);
    setOpen(false);
  }, [src]);

  useEffect(() => {
    if (!open) return;

    function onKey(e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation?.();
        setOpen(false);
      }
    }

    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open]);

  if (!src || failed) return null;

  const isProjector = variant === 'projector';
  const visibleCaption = hideCaption ? null : caption;
  const imgAlt = visibleCaption || alt || 'Ілюстрація уроку';
  const resolvedMaxHeight = maxHeight || (isProjector ? 'max-h-[55vh]' : 'max-h-48 sm:max-h-56');

  const frameCls = isProjector
    ? 'border-stone-200 bg-stone-100/80 hover:border-amber-500/60'
    : 'border-slate-300/60 dark:border-slate-700/70 bg-black/[0.03] dark:bg-white/[0.04] hover:border-emerald-500/50';

  const captionCls = isProjector
    ? 'text-xs sm:text-sm text-stone-600 text-center leading-snug mt-2'
    : 'text-xs opacity-80 text-center leading-snug mt-1.5';

  return (
    <>
      <figure
        className={`w-full ${className}`}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setOpen(true);
          }}
          aria-label={`Збільшити зображення: ${imgAlt}`}
          className={`group relative block w-full overflow-hidden rounded-xl border p-1.5 transition focus:outline-none focus:ring-2 focus:ring-amber-400/70 cursor-zoom-in ${frameCls}`}
        >
          <img
            src={src}
            alt={imgAlt}
            loading="lazy"
            onError={() => setFailed(true)}
            className={`w-full h-auto ${resolvedMaxHeight} object-contain mx-auto block rounded-lg`}
          />
          <span className="pointer-events-none absolute bottom-2.5 right-2.5 bg-slate-900/75 text-white backdrop-blur-sm border border-white/15 rounded-lg px-2 py-1 text-[11px] font-medium flex items-center gap-1 shadow-sm opacity-90 group-hover:opacity-100 transition">
            <ZoomIn className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>Збільшити</span>
          </span>
        </button>
        {visibleCaption && <figcaption className={captionCls}>{visibleCaption}</figcaption>}
      </figure>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={imgAlt}
            onClick={(e) => {
              e.stopPropagation();
              setOpen(false);
            }}
            className="fixed inset-0 z-[240] bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6"
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setOpen(false);
              }}
              aria-label="Закрити зображення"
              className="fixed top-4 right-4 z-[241] flex h-10 w-10 items-center justify-center rounded-full bg-slate-900/80 text-white border border-white/20 hover:bg-slate-800 transition focus:outline-none focus:ring-2 focus:ring-amber-400"
            >
              <X className="w-5 h-5" strokeWidth={1.75} />
            </button>

            <div
              onClick={(e) => e.stopPropagation()}
              className="flex flex-col items-center gap-3 max-w-[92vw]"
            >
              <img
                src={src}
                alt={imgAlt}
                className="max-h-[82vh] max-w-[92vw] w-auto h-auto object-contain rounded-xl shadow-2xl border border-white/10"
              />
              {visibleCaption && (
                <p className="text-center text-sm text-slate-200 max-w-2xl leading-relaxed">
                  {visibleCaption}
                </p>
              )}
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
