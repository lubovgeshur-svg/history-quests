import { useEffect, useRef, useState } from 'react';

const SPLASH_SESSION_KEY = 'clio_splash_shown';

function shouldShowSplash() {
  try {
    return window.sessionStorage.getItem(SPLASH_SESSION_KEY) !== '1';
  } catch {
    return false;
  }
}

function detectIsDark() {
  try {
    const saved = window.localStorage.getItem('clio_theme');
    if (saved === 'dark') return true;
    if (saved === 'light') return false;
    return document.documentElement.classList.contains('dark');
  } catch {
    return false;
  }
}

function detectReducedMotion() {
  try {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

export default function ClioSplashScreen() {
  const [visible, setVisible] = useState(() => shouldShowSplash());
  const [fading, setFading] = useState(false);
  const [isDark] = useState(() => detectIsDark());
  const fadeTimerRef = useRef(null);
  const hideTimerRef = useRef(null);
  const dismissedRef = useRef(false);

  useEffect(() => {
    if (!visible) return undefined;

    try {
      window.sessionStorage.setItem(SPLASH_SESSION_KEY, '1');
    } catch {
      // Ігноруємо обмеження приватного режиму
    }

    const reduced = detectReducedMotion();
    const fadeDelay = reduced ? 450 : 1000;
    const hideDelay = reduced ? 680 : 1280;

    fadeTimerRef.current = window.setTimeout(() => {
      setFading(true);
    }, fadeDelay);

    hideTimerRef.current = window.setTimeout(() => {
      setVisible(false);
    }, hideDelay);

    return () => {
      if (fadeTimerRef.current) window.clearTimeout(fadeTimerRef.current);
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    };
  }, [visible]);

  function handleSkip() {
    if (dismissedRef.current) return;
    dismissedRef.current = true;
    if (fadeTimerRef.current) window.clearTimeout(fadeTimerRef.current);
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    setFading(true);
    hideTimerRef.current = window.setTimeout(() => {
      setVisible(false);
    }, 220);
  }

  if (!visible) return null;

  return (
    <div
      role="status"
      aria-label="Завантаження Clio.UA"
      onClick={handleSkip}
      className={`fixed inset-0 z-[200] flex flex-col items-center justify-center select-none cursor-pointer transition-opacity duration-[280ms] ease-out ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      style={{
        backgroundColor: isDark ? '#0F172A' : '#F6F8F7',
        color: isDark ? '#F8FAFC' : '#0F172A',
      }}
    >
      {/* Логотип-компас із м'яким золотисто-смарагдовим ореолом */}
      <div className="relative flex items-center justify-center w-36 h-36 sm:w-40 sm:h-40">
        <div
          aria-hidden="true"
          className="clio-splash-halo absolute inset-0 rounded-full pointer-events-none"
          style={{
            background:
              'radial-gradient(circle, rgba(245,158,11,0.34) 0%, rgba(16,185,129,0.26) 44%, rgba(5,150,105,0) 72%)',
          }}
        />

        <div className="clio-splash-logo relative w-28 h-28 sm:w-32 sm:h-32 rounded-[28px] overflow-hidden shadow-xl">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 512 512"
            className="w-full h-full block"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="splashBg" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#059669" />
                <stop offset="52%" stopColor="#047857" />
                <stop offset="100%" stopColor="#064E3B" />
              </linearGradient>
              <radialGradient id="splashGlow" cx="50%" cy="46%" r="48%">
                <stop offset="0%" stopColor="#34D399" stopOpacity="0.3" />
                <stop offset="55%" stopColor="#059669" stopOpacity="0.06" />
                <stop offset="100%" stopColor="#064E3B" stopOpacity="0" />
              </radialGradient>
              <linearGradient id="splashGold" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#FEF3C7" />
                <stop offset="45%" stopColor="#FDE68A" />
                <stop offset="80%" stopColor="#F59E0B" />
                <stop offset="100%" stopColor="#D97706" />
              </linearGradient>
              <linearGradient id="splashGoldDark" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#F59E0B" />
                <stop offset="100%" stopColor="#B45309" />
              </linearGradient>
            </defs>

            <rect x="0" y="0" width="512" height="512" fill="url(#splashBg)" />
            <rect x="0" y="0" width="512" height="512" fill="url(#splashGlow)" />

            <circle cx="256" cy="256" r="164" fill="none" stroke="url(#splashGold)" strokeWidth="14" />
            <circle cx="256" cy="256" r="144" fill="none" stroke="#FEF3C7" strokeOpacity="0.24" strokeWidth="3" />
            <circle
              cx="256"
              cy="256"
              r="126"
              fill="none"
              stroke="#FDE68A"
              strokeOpacity="0.45"
              strokeWidth="4"
              strokeDasharray="10 14"
              strokeLinecap="round"
            />

            <line x1="256" y1="104" x2="256" y2="132" stroke="#FEF3C7" strokeWidth="12" strokeLinecap="round" />
            <line x1="256" y1="380" x2="256" y2="408" stroke="#FDE68A" strokeWidth="12" strokeLinecap="round" />
            <line x1="104" y1="256" x2="132" y2="256" stroke="#FDE68A" strokeWidth="12" strokeLinecap="round" />
            <line x1="380" y1="256" x2="408" y2="256" stroke="#FDE68A" strokeWidth="12" strokeLinecap="round" />

            <polygon points="256,256 184,184 226,256" fill="#FDE68A" fillOpacity="0.52" />
            <polygon points="256,256 328,184 286,256" fill="#F59E0B" fillOpacity="0.42" />
            <polygon points="256,256 328,328 256,286" fill="#FDE68A" fillOpacity="0.52" />
            <polygon points="256,256 184,328 256,286" fill="#B45309" fillOpacity="0.62" />

            {/* Жива магнітна стрілка компаса */}
            <g className="clio-splash-needle">
              <polygon points="256,120 286,226 256,256" fill="#FEF3C7" />
              <polygon points="256,120 226,226 256,256" fill="#F59E0B" />
              <polygon points="392,256 286,226 256,256" fill="#FDE68A" />
              <polygon points="392,256 286,286 256,256" fill="#D97706" />
              <polygon points="256,392 286,286 256,256" fill="#F59E0B" />
              <polygon points="256,392 226,286 256,256" fill="url(#splashGoldDark)" />
              <polygon points="120,256 226,286 256,256" fill="#F59E0B" />
              <polygon points="120,256 226,226 256,256" fill="#FDE68A" />
              <polygon
                points="256,120 286,226 392,256 286,286 256,392 226,286 120,256 226,226"
                fill="none"
                stroke="#78350F"
                strokeOpacity="0.32"
                strokeWidth="3"
                strokeLinejoin="round"
              />
            </g>

            <circle cx="256" cy="256" r="30" fill="#064E3B" stroke="#FDE68A" strokeWidth="10" />
            <circle cx="256" cy="256" r="12" fill="#F59E0B" />
            <circle cx="252" cy="252" r="4" fill="#FEF3C7" />
          </svg>
        </div>
      </div>

      {/* Типографіка */}
      <div className="clio-splash-text mt-6 text-center space-y-1.5">
        <div className="text-3xl sm:text-4xl font-extrabold tracking-tight leading-none">
          <span>Clio</span>
          <span className={isDark ? 'text-amber-400' : 'text-amber-600'}>.UA</span>
        </div>
        <p
          className="text-sm sm:text-base font-medium"
          style={{ color: isDark ? '#CBD5E1' : '#475569' }}
        >
          Історія, що оживає
        </p>
      </div>
    </div>
  );
}
