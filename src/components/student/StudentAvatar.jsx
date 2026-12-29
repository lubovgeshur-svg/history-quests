import { useEffect, useState } from 'react';
import { CLIO_CHARACTERS } from '../../data/clioCharacters';

function getInitials(name) {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'У';
  if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export default function StudentAvatar({
  avatarId = null,
  displayName = 'Учень',
  sizeClass = 'w-12 h-12 sm:w-14 sm:h-14',
  onClick = null,
  ariaLabel = 'Відкрити профіль',
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const character = avatarId ? CLIO_CHARACTERS.find((c) => c.id === avatarId) || null : null;
  const spritePath = character?.spritePath || null;

  useEffect(() => {
    setImgFailed(false);
  }, [spritePath]);

  const showImage = Boolean(spritePath && !imgFailed);
  const baseCls = `${sizeClass} shrink-0 rounded-2xl ring-2 ring-emerald-500/25 dark:ring-emerald-400/30 shadow-sm overflow-hidden flex items-center justify-center ${
    showImage
      ? 'bg-white/90 dark:bg-slate-800'
      : 'bg-gradient-to-br from-emerald-500 to-teal-600 text-white font-semibold text-base sm:text-lg tracking-wide'
  }`;

  const content = showImage ? (
    <img
      src={spritePath}
      alt={character?.name || displayName}
      onError={() => setImgFailed(true)}
      className="w-full h-full object-contain p-1 select-none"
    />
  ) : (
    <span aria-hidden="true">{getInitials(displayName)}</span>
  );

  if (typeof onClick === 'function') {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={ariaLabel}
        className={`${baseCls} hover:scale-105 active:scale-95 transition-transform focus:outline-none focus:ring-2 focus:ring-emerald-500`}
      >
        {content}
      </button>
    );
  }

  return <div className={baseCls}>{content}</div>;
}
