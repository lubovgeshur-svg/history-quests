import CharacterPin from './CharacterPin';

// Півколо посадкових місць навколо нічного вогнища (у %)
const CAMPFIRE_SEATS = [
  { x: 24, y: 74 },
  { x: 35, y: 80 },
  { x: 47, y: 83 },
  { x: 59, y: 82 },
  { x: 71, y: 78 },
  { x: 80, y: 72 },
  { x: 18, y: 66 },
  { x: 84, y: 64 },
  { x: 30, y: 64 },
  { x: 70, y: 64 },
];

export default function WorldCampfire({
  currentStudent,
  classStudents,
  todayActiveIds,
  liveSessions = [],
  onJoinLiveByPin,
  onGoLiveJoin,
}) {
  // Однокласники, які заходили сьогодні (+ обов'язково поточний учень)
  const seated = classStudents
    .filter((st) => st.id === currentStudent?.id || todayActiveIds.has(st.id))
    .sort((a, b) => (a.id === currentStudent?.id ? -1 : b.id === currentStudent?.id ? 1 : 0))
    .slice(0, CAMPFIRE_SEATS.length);

  return (
    <div className="space-y-4">
      {/* Сцена 16:9 «Нічне Вогнище спільноти» */}
      <div
        className="relative w-full aspect-video min-h-[260px] rounded-3xl overflow-hidden border-2 border-[#3b2f24] shadow-xl bg-cover bg-center"
        style={{
          backgroundImage:
            "url('/clio-world/spaces/campfire.jpg'), radial-gradient(circle at 50% 62%, #d97706 0%, #7c2d12 24%, #1e1b4b 62%, #0f172a 100%)",
        }}
      >
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-black/30" />

        <div className="absolute top-3 left-3 sm:top-5 sm:left-5 z-20 px-3.5 py-2 rounded-2xl bg-stone-950/70 backdrop-blur-sm border border-amber-400/40 text-white">
          <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
            Нічне Вогнище спільноти
          </div>
          <div className="text-xs sm:text-sm font-semibold">
            Сьогодні біля багаття: {seated.length}
          </div>
        </div>

        {/* Фігурки однокласників півколом навколо вогнища */}
        {seated.map((st, idx) => {
          const seat = CAMPFIRE_SEATS[idx % CAMPFIRE_SEATS.length];
          const isMe = st.id === currentStudent?.id;
          return (
            <div
              key={st.id}
              style={{ left: `${seat.x}%`, top: `${seat.y}%`, zIndex: isMe ? 30 : 10 + idx }}
              className="absolute -translate-x-1/2 -translate-y-full"
            >
              <CharacterPin
                avatarId={st.avatar_id}
                displayName={st.display_name}
                grade={st.grade}
                elevationM={st.elevation_m}
                isCurrentUser={isMe}
                size="md"
              />
            </div>
          );
        })}
      </div>

      {/* Активні живі ігри класу */}
      <section className="warm-card p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-editorial text-lg font-bold text-stone-900">
              🎮 Живі ігри твого класу
            </h2>
            <p className="text-xs text-stone-500">
              Приєднуйся до командної вежі або битви з Босом теми разом з однокласниками!
            </p>
          </div>
          <button
            type="button"
            onClick={onGoLiveJoin}
            className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-500 text-stone-950 text-xs sm:text-sm font-extrabold transition shadow-sm"
          >
            🎮 Увійти в живу гру за PIN
          </button>
        </div>

        {liveSessions.length > 0 ? (
          <div className="grid sm:grid-cols-2 gap-3 pt-1">
            {liveSessions.map((ls) => (
              <div
                key={ls.id}
                className="p-4 rounded-2xl bg-amber-50 border border-amber-300 flex items-center justify-between gap-3"
              >
                <div>
                  <div className="text-sm font-bold text-stone-900">
                    {ls.mode === 'boss' ? '🐉 Спільний Бос теми' : '🏰 Командна вежа'}
                  </div>
                  <div className="text-xs text-amber-900 font-mono font-bold">
                    PIN: {ls.pin_code} • {ls.status === 'playing' ? 'Уже триває' : 'Очікуємо гравців'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onJoinLiveByPin(ls.pin_code)}
                  className="px-4 py-2 rounded-xl bg-teal-800 hover:bg-teal-900 text-white text-xs font-bold shrink-0 transition"
                >
                  Увійти →
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-3.5 rounded-2xl bg-[#faf6ef] border border-line text-xs text-stone-600">
            Зараз немає активної гри від учителя. Коли вчитель запустить гру на проєкторі — вона з’явиться тут автоматично, або введи 4-значний PIN кнопкою вище.
          </div>
        )}
      </section>
    </div>
  );
}
