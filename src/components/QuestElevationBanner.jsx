export default function QuestElevationBanner({ elevationResult, accuracyPct = 0, onRematch }) {
  if (!elevationResult) return null;

  const { loading, awardedMeters, honestyInfo, isRematch, rematchAvailable } = elevationResult;
  const canRematch = !loading && accuracyPct < 100 && rematchAvailable && Boolean(onRematch);

  return (
    <div className="w-full pt-3 border-t border-line flex flex-wrap items-center justify-between gap-2.5">
      <div className="flex flex-wrap items-center gap-2">
        {loading ? (
          <span className="text-xs text-stone-500">Нараховуємо висоту сходження…</span>
        ) : (
          <>
            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-teal-50 border border-teal-200 text-teal-900 text-xs font-extrabold font-mono">
              🏔 +{awardedMeters} м до висоти
            </span>
            {honestyInfo && (
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-xs font-bold ${honestyInfo.badgeClass}`}
              >
                <span>{honestyInfo.icon}</span>
                <span>{honestyInfo.label}</span>
              </span>
            )}
            {isRematch && (
              <span className="text-[11px] font-semibold text-stone-500">
                (реванш: додано лише приріст)
              </span>
            )}
          </>
        )}
      </div>

      {canRematch && (
        <button
          type="button"
          onClick={onRematch}
          className="px-3.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-500 text-stone-950 text-xs font-extrabold transition shadow-sm"
        >
          ⚔️ Право на реванш (24 год)
        </button>
      )}
    </div>
  );
}
