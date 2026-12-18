import React from 'react';

export type MascotType = 'firefly' | 'owl' | 'fox' | 'raccoon';
export type MascotMood = 'idle' | 'happy' | 'thinking' | 'celebrate';

interface ClioMascotProps {
  type: MascotType;
  mood?: MascotMood;
  speech?: string;
  name?: string;
  size?: number;
  compact?: boolean;
}

function Eyes({ mood, y = 40 }: { mood: MascotMood; y?: number }) {
  if (mood === 'happy' || mood === 'celebrate') {
    return (
      <g stroke="#1c1917" strokeWidth="2.6" strokeLinecap="round" fill="none">
        <path d={`M33 ${y} Q37 ${y - 5} 41 ${y}`} />
        <path d={`M55 ${y} Q59 ${y - 5} 63 ${y}`} />
      </g>
    );
  }
  return (
    <g>
      <circle cx="37" cy={y} r="3.2" fill="#1c1917" />
      <circle cx="59" cy={y} r="3.2" fill="#1c1917" />
      <circle cx="38.2" cy={y - 1.2} r="1.1" fill="#ffffff" />
      <circle cx="60.2" cy={y - 1.2} r="1.1" fill="#ffffff" />
    </g>
  );
}

function FireflySvg({ mood }: { mood: MascotMood }) {
  return (
    <svg viewBox="0 0 96 96" className="w-full h-full">
      {/* Крильця */}
      <ellipse cx="24" cy="48" rx="14" ry="8" transform="rotate(-24 24 48)" fill="#bae6fd" fillOpacity="0.85" stroke="#38bdf8" strokeWidth="1.5" />
      <ellipse cx="72" cy="48" rx="14" ry="8" transform="rotate(24 72 48)" fill="#bae6fd" fillOpacity="0.85" stroke="#38bdf8" strokeWidth="1.5" />
      {/* Сяючий хвостик */}
      <circle cx="48" cy="72" r="14" fill="#fde047" fillOpacity="0.45" />
      <ellipse cx="48" cy="68" rx="13" ry="12" fill="#facc15" stroke="#ca8a04" strokeWidth="1.8" />
      {/* Голова */}
      <circle cx="48" cy="42" r="20" fill="#fef3c7" stroke="#b45309" strokeWidth="2" />
      {/* Вусики */}
      <path d="M40 24 Q35 12 28 14" fill="none" stroke="#b45309" strokeWidth="2" strokeLinecap="round" />
      <path d="M56 24 Q61 12 68 14" fill="none" stroke="#b45309" strokeWidth="2" strokeLinecap="round" />
      <circle cx="28" cy="14" r="3" fill="#facc15" />
      <circle cx="68" cy="14" r="3" fill="#facc15" />
      {/* Окуляри */}
      <circle cx="37" cy="41" r="8" fill="#ffffff" fillOpacity="0.7" stroke="#0f5c52" strokeWidth="2.4" />
      <circle cx="59" cy="41" r="8" fill="#ffffff" fillOpacity="0.7" stroke="#0f5c52" strokeWidth="2.4" />
      <line x1="45" y1="41" x2="51" y2="41" stroke="#0f5c52" strokeWidth="2.4" />
      <Eyes mood={mood} y={41} />
      {/* Посмішка */}
      <path d="M43 51 Q48 56 53 51" fill="none" stroke="#92400e" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

function OwlSvg({ mood }: { mood: MascotMood }) {
  return (
    <svg viewBox="0 0 96 96" className="w-full h-full">
      {/* Тулуб */}
      <ellipse cx="48" cy="56" rx="25" ry="28" fill="#8b5e3c" stroke="#5c3a21" strokeWidth="2" />
      <ellipse cx="48" cy="64" rx="16" ry="16" fill="#f5e6d3" />
      {/* Вушка-пір'їнки */}
      <polygon points="27,31 35,16 42,29" fill="#8b5e3c" stroke="#5c3a21" strokeWidth="1.8" />
      <polygon points="69,31 61,16 54,29" fill="#8b5e3c" stroke="#5c3a21" strokeWidth="1.8" />
      {/* Лицьовий диск */}
      <circle cx="37" cy="41" r="11" fill="#fffbeb" stroke="#78350f" strokeWidth="1.5" />
      <circle cx="59" cy="41" r="11" fill="#fffbeb" stroke="#78350f" strokeWidth="1.5" />
      <Eyes mood={mood} y={41} />
      {/* Дзьобик */}
      <polygon points="48,44 43,51 53,51" fill="#f59e0b" stroke="#b45309" strokeWidth="1.4" />
      {/* Затишний шалик */}
      <rect x="26" y="54" width="44" height="9" rx="4.5" fill="#0f5c52" stroke="#0b4740" strokeWidth="1.5" />
      <rect x="55" y="61" width="9" height="16" rx="3" fill="#14b8a6" stroke="#0f5c52" strokeWidth="1.4" />
      <line x1="34" y1="58.5" x2="62" y2="58.5" stroke="#fde68a" strokeWidth="2" strokeDasharray="4 4" />
    </svg>
  );
}

function FoxSvg({ mood }: { mood: MascotMood }) {
  return (
    <svg viewBox="0 0 96 96" className="w-full h-full">
      {/* Вуха */}
      <polygon points="24,38 22,12 42,27" fill="#ea580c" stroke="#9a3412" strokeWidth="2" />
      <polygon points="26,33 25,18 37,27" fill="#fed7aa" />
      <polygon points="72,38 74,12 54,27" fill="#ea580c" stroke="#9a3412" strokeWidth="2" />
      <polygon points="70,33 71,18 59,27" fill="#fed7aa" />
      {/* Тулуб */}
      <ellipse cx="48" cy="70" rx="20" ry="16" fill="#ea580c" stroke="#9a3412" strokeWidth="2" />
      {/* Голова */}
      <ellipse cx="48" cy="44" rx="24" ry="20" fill="#f97316" stroke="#9a3412" strokeWidth="2" />
      {/* Білі щічки */}
      <path d="M25 46 Q36 58 48 56 Q60 58 71 46 Q62 63 48 63 Q34 63 25 46 Z" fill="#fff7ed" />
      <Eyes mood={mood} y={41} />
      {/* Носик */}
      <ellipse cx="48" cy="51" rx="4" ry="3" fill="#1c1917" />
      {/* Золотий компас часу */}
      <circle cx="48" cy="73" r="9.5" fill="#fef3c7" stroke="#d97706" strokeWidth="2.4" />
      <polygon points="48,66 51,73 48,80 45,73" fill="#0f5c52" />
      <circle cx="48" cy="73" r="2" fill="#f59e0b" />
    </svg>
  );
}

function RaccoonSvg({ mood }: { mood: MascotMood }) {
  return (
    <svg viewBox="0 0 96 96" className="w-full h-full">
      {/* Вушка */}
      <circle cx="28" cy="27" r="9" fill="#64748b" stroke="#334155" strokeWidth="2" />
      <circle cx="68" cy="27" r="9" fill="#64748b" stroke="#334155" strokeWidth="2" />
      {/* Тулуб */}
      <ellipse cx="48" cy="72" rx="20" ry="15" fill="#94a3b8" stroke="#334155" strokeWidth="2" />
      {/* Голова */}
      <ellipse cx="48" cy="45" rx="24" ry="20" fill="#cbd5e1" stroke="#334155" strokeWidth="2" />
      {/* Маска єнота */}
      <ellipse cx="37" cy="43" rx="10" ry="7.5" fill="#334155" />
      <ellipse cx="59" cy="43" rx="10" ry="7.5" fill="#334155" />
      {/* Білі очні яблука для контрасту */}
      <circle cx="37" cy="42" r="4.5" fill="#ffffff" />
      <circle cx="59" cy="42" r="4.5" fill="#ffffff" />
      <Eyes mood={mood} y={42} />
      {/* Мордочка і носик */}
      <ellipse cx="48" cy="53" rx="8" ry="5.5" fill="#f8fafc" />
      <ellipse cx="48" cy="51" rx="3.8" ry="2.6" fill="#0f172a" />
      {/* Капелюх детектива */}
      <path d="M27 28 Q48 14 69 28 Z" fill="#78350f" stroke="#451a03" strokeWidth="1.8" />
      <rect x="23" y="26" width="50" height="4.5" rx="2.2" fill="#92400e" />
      {/* Лупа детектива */}
      <circle cx="74" cy="64" r="9" fill="#e0f2fe" fillOpacity="0.8" stroke="#d97706" strokeWidth="2.8" />
      <line x1="80" y1="71" x2="88" y2="80" stroke="#78350f" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

export default function ClioMascot({
  type,
  mood = 'idle',
  speech,
  name,
  size = 72,
  compact = false,
}: ClioMascotProps) {
  const animCls =
    mood === 'happy'
      ? 'mascot-happy'
      : mood === 'thinking'
        ? 'mascot-thinking'
        : mood === 'celebrate'
          ? 'mascot-celebrate'
          : 'mascot-idle';

  return (
    <div className={`flex items-center gap-3 ${compact ? '' : 'w-full'}`}>
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <div className={`w-full h-full ${animCls}`}>
          {type === 'firefly' && <FireflySvg mood={mood} />}
          {type === 'owl' && <OwlSvg mood={mood} />}
          {type === 'fox' && <FoxSvg mood={mood} />}
          {type === 'raccoon' && <RaccoonSvg mood={mood} />}
        </div>

        {(mood === 'happy' || mood === 'celebrate') && (
          <span className="pointer-events-none absolute -top-1 -right-1 text-base animate-combo">
            {mood === 'celebrate' ? '🎉' : '✨'}
          </span>
        )}
        {mood === 'thinking' && (
          <span className="pointer-events-none absolute -top-1 -right-1 text-sm font-extrabold px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300">
            ?
          </span>
        )}
      </div>

      {speech && (
        <div className="clio-card-soft px-3.5 py-2.5 text-xs sm:text-sm leading-snug relative flex-1">
          {name && (
            <div className="text-[11px] font-extrabold uppercase tracking-wide opacity-70 mb-0.5">
              {name}
            </div>
          )}
          <div className="font-medium">{speech}</div>
        </div>
      )}
    </div>
  );
}
