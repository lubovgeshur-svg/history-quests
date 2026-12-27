export default function AntiCheatToast({ message, onDismiss }) {
  if (!message) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 right-4 left-4 sm:left-auto z-50 sm:max-w-sm bg-[#fffdf9] border-2 border-amber-300 text-stone-900 rounded-2xl shadow-xl px-4 py-3 flex items-start gap-3"
    >
      <span className="text-lg leading-none mt-0.5 shrink-0">🛡️</span>
      <p className="text-xs sm:text-sm font-medium leading-snug flex-1">{message}</p>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Закрити підказку"
          className="text-stone-400 hover:text-stone-700 text-xs font-bold px-1 shrink-0"
        >
          ✕
        </button>
      )}
    </div>
  );
}
