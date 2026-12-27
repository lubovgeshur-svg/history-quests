import { ArrowRight, Castle, Flame, Gamepad2, Swords, Users } from 'lucide-react';
import CharacterPin from './CharacterPin';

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
  const seated = classStudents
    .filter((st) => st.id === currentStudent?.id || todayActiveIds.has(st.id))
    .sort((a, b) => (a.id === currentStudent?.id ? -1 : b.id === currentStudent?.id ? 1 : 0))
    .slice(0, CAMPFIRE_SEATS.length);

  return (
    <div className="space-y-4">
      {/* Сцена 16:9 «Нічне Вогнище спільноти» (без фіксованого min-h на aspect-video) */}
      <div
        className="relative w-full aspect-video rounded-2xl overflow-hidden border border-emerald-500/20 shadow-2xl bg-[#060E0B] bg-cover bg-center"
        style={{
          backgroundImage:
            "url('/clio-world/spaces/campfire.jpg'), radial-gradient(circle at 50% 62%, #b45309 0%, #451a03 28%, #0D1915 70%, #060E0B 100%)",
        }}
      >
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#060E0B]/70 via-transparent to-[#060E0B]/35" />

        <div className="absolute top-3 left-3 sm:top-4 sm:left-4 z-20 px-3.5 py-2 rounded-xl bg-[#060E0B]/85 backdrop-blur-md border border-emerald-500/20 text-slate-50">
          <div className="inline-flex items-center gap-1.5 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-amber-400">
            <Flame size={13} strokeWidth={1.75} />
            <span>Нічне Вогнище</span>
          </div>
          <div className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-100 mt-0.5">
            <Users size={13} strokeWidth={1.75} className="text-emerald-400" />
            <span>Сьогодні поруч: {seated.length}</span>
          </div>
        </div>

        {/* Фігурки однокласників (приховані лише на дуже вузьких екранах, щоб не налізати) */}
        <div className="hidden sm:block">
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
      </div>

      {/* Активні живі ігри класу */}
      <section className="clio-dark-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="inline-flex items-center gap-2 font-editorial text-lg font-bold text-slate-50">
              <Gamepad2 size={19} strokeWidth={1.75} className="text-amber-400" />
              <span>Живі ігри твого класу</span>
            </h2>
            <p className="text-xs text-slate-400">
              Приєднуйся до командної вежі або битви з Босом теми разом з однокласниками.
            </p>
          </div>
          <button
            type="button"
            onClick={onGoLiveJoin}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs sm:text-sm font-bold transition shadow-sm"
          >
            <Gamepad2 size={16} strokeWidth={1.75} />
            <span>Увійти за PIN</span>
          </button>
        </div>

        {liveSessions.length > 0 ? (
          <div className="grid sm:grid-cols-2 gap-3">
            {liveSessions.map((ls) => {
              const isBoss = ls.mode === 'boss';
              return (
                <div
                  key={ls.id}
                  className="p-4 rounded-xl bg-[#060E0B] border border-amber-400/35 flex items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-amber-400/15 border border-amber-400/30 text-amber-400 flex items-center justify-center shrink-0">
                      {isBoss ? <Swords size={18} strokeWidth={1.75} /> : <Castle size={18} strokeWidth={1.75} />}
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-50 truncate">
                        {isBoss ? 'Спільний Бос теми' : 'Командна вежа'}
                      </div>
                      <div className="text-xs text-emerald-400 font-mono font-semibold">
                        PIN: {ls.pin_code} • {ls.status === 'playing' ? 'Триває' : 'Очікування'}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onJoinLiveByPin(ls.pin_code)}
                    className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold shrink-0 transition"
                  >
                    <span>Увійти</span>
                    <ArrowRight size={14} strokeWidth={1.75} />
                  </button>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="p-4 rounded-xl bg-[#060E0B] border border-emerald-500/15 text-xs text-slate-400 leading-relaxed">
            Зараз немає активної гри від учителя. Коли вчитель запустить гру на проєкторі — вона з’явиться тут автоматично, або введи 4-значний PIN кнопкою вище.
          </div>
        )}
      </section>
    </div>
  );
}
