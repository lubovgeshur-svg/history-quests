const ARTIFACT_FRAMES = [
  { id: 1, title: 'Перший літопис' },
  { id: 2, title: 'Щит правди' },
  { id: 3, title: 'Компас століть' },
  { id: 4, title: 'Ключ першоджерел' },
  { id: 5, title: 'Хронолампа' },
  { id: 6, title: 'Печатка громади' },
  { id: 7, title: 'Корона часу' },
];

export default function WorldWorkshop({ topics = [], progressList = [] }) {
  const totalTopics = topics.length;
  const unlockedTopics = topics.filter((t) => t.is_unlocked).length;
  const completedTopics = progressList.filter(
    (p) => Array.isArray(p.completed_stations) && p.completed_stations.length >= 4
  ).length;

  return (
    <div className="space-y-4">
      <div
        className="relative w-full min-h-[420px] h-auto pb-6 rounded-3xl overflow-hidden border-2 border-[#4a3a2c] shadow-xl bg-cover bg-center flex flex-col justify-between gap-4 p-4 sm:p-6"
        style={{
          backgroundImage:
            "url('/clio-world/spaces/workshop.jpg'), linear-gradient(135deg, #2b2118 0%, #443426 50%, #1c2826 100%)",
        }}
      >
        <div className="pointer-events-none absolute inset-0 bg-stone-950/45" />

        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
          <div className="px-3.5 py-2 rounded-2xl bg-stone-950/75 border border-amber-300/40 text-white backdrop-blur-sm">
            <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
              Майстерня Артефактів
            </div>
            <h1 className="font-editorial text-lg sm:text-2xl font-bold">
              Стіна артефактів скоро відкриється
            </h1>
          </div>

          <div className="px-3.5 py-2 rounded-2xl bg-stone-950/75 border border-white/20 text-white backdrop-blur-sm text-xs font-semibold flex items-center gap-3">
            <span>Усього тем: <strong className="text-amber-300">{totalTopics}</strong></span>
            <span>Відкрито: <strong className="text-emerald-300">{unlockedTopics}</strong></span>
            <span>Пройдено: <strong className="text-sky-300">{completedTopics}</strong></span>
          </div>
        </div>

        {/* 7 стильних порожніх рам артефактів */}
        <div className="relative z-10 grid grid-cols-2 sm:grid-cols-4 gap-3 my-auto py-2">
          {ARTIFACT_FRAMES.map((frame) => (
            <div
              key={frame.id}
              className="min-h-[110px] sm:min-h-[130px] rounded-2xl border-2 border-dashed border-amber-300/60 bg-stone-950/55 backdrop-blur-sm flex flex-col items-center justify-center p-3 text-center gap-1.5 shadow-inner"
            >
              <span className="text-xl sm:text-2xl opacity-55">🏺</span>
              <span className="text-[11px] font-bold text-amber-100/85 leading-tight">
                {frame.title}
              </span>
            </div>
          ))}
        </div>

        <div className="relative z-10 text-center text-xs sm:text-sm text-amber-100/90 bg-stone-950/60 border border-white/15 rounded-2xl px-4 py-2.5 backdrop-blur-sm">
          Кожна завершена тема класу наповнюватиме ці 7 рам унікальними історичними артефактами у наступному оновленні!
        </div>
      </div>
    </div>
  );
}
