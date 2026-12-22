import { useEffect, useRef, useState } from 'react';
import { findWarmupById } from '../data/warmupsRegistry';

export default function WarmupViewer({ warmupId, onBack }) {
  const warmup = findWarmupById(warmupId);
  const containerRef = useRef(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const onFsChange = () => {
      try {
        setIsFullscreen(Boolean(document.fullscreenElement));
      } catch {
        setIsFullscreen(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !document.fullscreenElement) {
        onBack();
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onBack]);

  function toggleFullscreen() {
    try {
      if (!document.fullscreenElement) {
        (containerRef.current || document.documentElement).requestFullscreen?.();
      } else {
        document.exitFullscreen?.();
      }
    } catch {
      // Резерв: якщо Fullscreen API недоступний — відкриваємо у новій вкладці
      if (warmup?.filePath) {
        window.open(warmup.filePath, '_blank', 'noopener,noreferrer');
      }
    }
  }

  if (!warmup) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-paper p-4">
        <div className="warm-card p-6 max-w-md w-full text-center space-y-4">
          <div className="text-3xl">🧭</div>
          <h1 className="font-editorial text-xl font-bold text-stone-900">Актуалізацію не знайдено</h1>
          <p className="text-sm text-stone-500">Перевірте посилання або оберіть тему зі списку Clio.UA.</p>
          <button
            type="button"
            onClick={onBack}
            className="px-5 py-2.5 rounded-xl bg-teal-800 hover:bg-teal-900 text-white text-sm font-bold transition"
          >
            ← Назад до Clio.UA
          </button>
        </div>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="h-screen w-full flex flex-col overflow-hidden bg-[#faf7f2]">
      {/* Тонка верхня панель ~48px */}
      <header className="h-12 shrink-0 bg-[#fffdf9] border-b border-line px-3 sm:px-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="px-2.5 py-1 rounded-lg bg-[#f5efe6] hover:bg-[#e7e0d4] text-stone-800 text-xs font-bold shrink-0 transition"
          >
            ← Назад до Clio.UA
          </button>
          <span className="hidden md:inline-block px-2 py-0.5 rounded-full bg-teal-50 text-teal-900 border border-teal-200 text-[11px] font-bold shrink-0">
            {warmup.grade} клас · {warmup.paragraph}
          </span>
          <h1 className="text-xs sm:text-sm font-bold text-stone-900 truncate">
            {warmup.title}
          </h1>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <a
            href={warmup.filePath}
            target="_blank"
            rel="noopener noreferrer"
            title="Відкрити у новій вкладці"
            className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-lg border border-line bg-white hover:bg-[#f5efe6] text-stone-700 text-xs font-semibold transition"
          >
            ↗ Нова вкладка
          </a>
          <button
            type="button"
            onClick={toggleFullscreen}
            className="px-2.5 py-1 rounded-lg bg-teal-800 hover:bg-teal-900 text-white text-xs font-bold transition"
          >
            {isFullscreen ? '⤢ Вийти' : '⛶ На весь екран'}
          </button>
        </div>
      </header>

      {/* Вбудований самодостатній HTML без подвійного скролу */}
      <iframe
        src={warmup.filePath}
        title="Інтерактивна актуалізація"
        className="w-full flex-1 border-0 bg-white"
        allow="fullscreen"
      />
    </div>
  );
}
