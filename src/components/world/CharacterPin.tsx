import React, { useEffect, useState } from 'react';
import { getCharacterById } from '../../data/clioCharacters';
import { getGradeColor } from '../../data/clioWorldZones';

export interface CharacterPinProps {
  avatarId?: string | null;
  displayName: string;
  grade?: number | null;
  elevationM?: number | null;
  isCurrentUser?: boolean;
  size?: 'sm' | 'md' | 'lg';
  hideLabel?: boolean;
  onClick?: () => void;
}

const SIZE_PX: Record<'sm' | 'md' | 'lg', number> = {
  sm: 48,
  md: 56,
  lg: 64,
};

function shortName(full: string): string {
  const clean = String(full || '').trim();
  if (!clean) return 'Учень';
  const parts = clean.split(/\s+/);
  return parts[0];
}

export default function CharacterPin({
  avatarId,
  displayName,
  grade,
  elevationM,
  isCurrentUser = false,
  size = 'md',
  hideLabel = false,
  onClick,
}: CharacterPinProps) {
  const character = getCharacterById(avatarId);
  const auraColor = getGradeColor(grade);
  const heightPx = SIZE_PX[size] || 56;
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [character.spritePath]);

  const titleText = [
    displayName,
    grade ? `${grade} клас` : null,
    elevationM !== null && elevationM !== undefined ? `${elevationM} м` : null,
  ]
    .filter(Boolean)
    .join(' • ');

  const Wrapper = onClick ? 'button' : 'div';

  return (
    <Wrapper
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      title={titleText}
      className={`group relative inline-flex flex-col items-center select-none ${
        onClick ? 'cursor-pointer focus:outline-none hover:scale-105 transition-transform' : ''
      }`}
    >
      {/* Пульсуючий золотий маркер «Ти тут» */}
      {isCurrentUser && (
        <span className="clio-here-pulse mb-0.5 px-2 py-0.5 rounded-full bg-amber-400 text-stone-950 border border-amber-600 text-[10px] font-extrabold leading-none shadow-md whitespace-nowrap z-20">
          Ти тут
        </span>
      )}

      {/* Контейнер фігурки + аура під ногами */}
      <div className="relative flex items-end justify-center" style={{ height: heightPx, minWidth: heightPx * 0.78 }}>
        {/* Кольорова аура класу під ногами */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-1 left-1/2 -translate-x-1/2 rounded-full blur-[2px]"
          style={{
            width: Math.round(heightPx * 0.85),
            height: Math.round(heightPx * 0.28),
            background: `radial-gradient(ellipse at center, ${auraColor}CC 0%, ${auraColor}55 55%, transparent 80%)`,
          }}
        />

        {/* Повноростова PNG-фігурка з м'яким диханням або акуратний фолбек */}
        {!imgFailed ? (
          <img
            src={character.spritePath}
            alt={character.name}
            onError={() => setImgFailed(true)}
            className="clio-breathe relative z-10 w-auto object-contain drop-shadow-[0_4px_6px_rgba(0,0,0,0.35)]"
            style={{ height: heightPx }}
          />
        ) : (
          <div
            className="clio-breathe relative z-10 rounded-full border-2 flex items-center justify-center bg-[#fffdf9]/95 shadow-md"
            style={{
              width: Math.round(heightPx * 0.78),
              height: Math.round(heightPx * 0.78),
              borderColor: auraColor,
              fontSize: Math.round(heightPx * 0.42),
            }}
          >
            {character.fallbackEmoji}
          </div>
        )}

        {/* Круглий щиток із цифрою класу (5–11) */}
        {grade && (
          <span
            className="absolute -bottom-1 -right-0.5 z-20 w-5 h-5 rounded-full text-[10px] font-extrabold text-white border-2 border-white shadow flex items-center justify-center leading-none"
            style={{ backgroundColor: auraColor }}
          >
            {grade}
          </span>
        )}
      </div>

      {/* Коротке ім'я */}
      {!hideLabel && (
        <span
          className={`mt-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold leading-none max-w-[76px] truncate shadow-md border ${
            isCurrentUser
              ? 'bg-amber-300 text-stone-950 border-amber-500'
              : 'bg-[#070f0c]/90 text-white border-amber-300/35 backdrop-blur-md'
          }`}
        >
          {shortName(displayName)}
        </span>
      )}
    </Wrapper>
  );
}
