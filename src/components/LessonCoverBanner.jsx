import { useEffect, useState } from 'react';
import { BookOpen, Clock } from 'lucide-react';

/**
 * Кінематографічна 16:9 обкладинка уроку (meta.cover).
 * - object-[50%_20%] зберігає обличчя героїв.
 * - loading="lazy" + безпечний onError (при помилці просто повертає null, не ламаючи верстку).
 * - variant: 'card' | 'hero' | 'projector'
 */
export default function LessonCoverBanner({
  src,
  title = '',
  paragraph = '',
  grade = null,
  subject = '',
  estimatedMinutes = null,
  variant = 'card',
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) return null;

  const badgeText = paragraph || (grade ? `${grade} клас` : '');

  if (variant === 'projector') {
    return (
      <div className="relative w-full h-24 lg:h-28 rounded-2xl overflow-hidden shrink-0 bg-slate-200 dark:bg-slate-700 border border-slate-200/80">
        <img
          src={src}
          alt={title || paragraph || 'Обкладинка уроку'}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover object-[50%_20%] block"
          draggable={false}
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-900/80 via-slate-900/20 to-transparent" />
        {(badgeText || subject) && (
          <div className="absolute inset-x-3 bottom-2.5 flex items-center justify-between gap-2">
            {badgeText && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-slate-900/75 border border-amber-300/50 text-amber-200 text-xs font-bold backdrop-blur-sm">
                <BookOpen size={12} strokeWidth={1.75} />
                <span>{badgeText}</span>
              </span>
            )}
            {subject && (
              <span className="text-xs font-semibold text-slate-100 drop-shadow truncate">
                {subject}
              </span>
            )}
          </div>
        )}
      </div>
    );
  }

  if (variant === 'hero') {
    return (
      <div className="relative w-full aspect-video sm:aspect-[21/9] max-h-[210px] rounded-2xl overflow-hidden bg-slate-200 dark:bg-slate-700 border border-slate-200 dark:border-slate-700 shadow-sm mb-4">
        <img
          src={src}
          alt={title || paragraph || 'Обкладинка уроку'}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover object-[50%_20%] block"
          draggable={false}
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-900/85 via-slate-900/25 to-transparent" />
        <div className="absolute inset-x-3.5 bottom-3 flex flex-wrap items-end justify-between gap-2">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              {badgeText && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-900/75 border border-amber-300/50 text-amber-200 text-[11px] font-bold backdrop-blur-sm">
                  <BookOpen size={11} strokeWidth={1.75} />
                  <span>{badgeText}</span>
                </span>
              )}
              {estimatedMinutes && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-900/65 text-slate-100 text-[11px] font-semibold backdrop-blur-sm">
                  <Clock size={11} strokeWidth={1.75} />
                  <span>{estimatedMinutes} хв</span>
                </span>
              )}
            </div>
            {title && (
              <h2 className="text-sm sm:text-base font-bold text-slate-50 leading-snug drop-shadow line-clamp-2">
                {title}
              </h2>
            )}
          </div>
        </div>
      </div>
    );
  }

  // variant === 'card'
  return (
    <div className="relative aspect-video w-full overflow-hidden bg-slate-200 dark:bg-slate-700">
      <img
        src={src}
        alt={title || paragraph || 'Обкладинка уроку'}
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover object-[50%_20%] block transition-transform duration-300 group-hover:scale-[1.02]"
        draggable={false}
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-900/80 via-slate-900/20 to-transparent" />
      {(badgeText || grade) && (
        <div className="absolute inset-x-3 bottom-2.5 flex items-center justify-between gap-2">
          {badgeText && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-slate-900/75 border border-amber-300/45 text-amber-200 text-xs font-bold backdrop-blur-sm">
              <BookOpen size={12} strokeWidth={1.75} />
              <span>{badgeText}</span>
            </span>
          )}
          {grade && paragraph && (
            <span className="px-2 py-0.5 rounded-full bg-slate-900/65 text-slate-100 text-[11px] font-semibold backdrop-blur-sm">
              {grade} клас
            </span>
          )}
        </div>
      )}
    </div>
  );
}
