import { Compass, Crown, Flame, KeyRound, ScrollText, Shield, Stamp } from 'lucide-react';

const ARTIFACT_FRAMES = [
  { id: 1, title: 'Перший літопис', Icon: ScrollText },
  { id: 2, title: 'Щит правди', Icon: Shield },
  { id: 3, title: 'Компас століть', Icon: Compass },
  { id: 4, title: 'Ключ першоджерел', Icon: KeyRound },
  { id: 5, title: 'Хронолампа', Icon: Flame },
  { id: 6, title: 'Печатка громади', Icon: Stamp },
  { id: 7, title: 'Корона часу', Icon: Crown },
];

export default function WorldWorkshop({ topics = [], progressList = [] }) {
  const totalTopics = topics.length;
  const unlockedTopics = topics.filter((t) => t.is_unlocked).length;
  const completedTopics = progressList.filter(
    (p) => Array.isArray(p.completed_stations) && p.completed_stations.length >= 4
  ).length;

  return (
    <div className="space-y-4">
      {/* Чистий 16:9 банер Майстерні (без фіксованої висоти min-h!) */}
      <div
        className="relative w-full aspect-video rounded-2xl overflow-hidden border border-emerald-500/20 shadow-2xl bg-[#060E0B] bg-cover bg-center flex items-end p-4 sm:p-6"
        style={{
          backgroundImage:
            "url('/clio-world/spaces/workshop.jpg'), linear-gradient(135deg, #1b2a24 0%, #0D1915 55%, #060E0B 100%)",
        }}
      >
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#060E0B]/90 via-[#060E0B]/25 to-transparent" />

        <div className="relative z-10 w-full flex flex-wrap items-end justify-between gap-3">
          <div className="space-y-0.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
              Майстерня Артефактів
            </div>
            <h1 className="font-editorial text-xl sm:text-3xl font-bold text-slate-50 leading-tight">
              Стіна артефактів скоро відкриється
            </h1>
          </div>

          <div className="inline-flex flex-wrap items-center gap-3 px-3.5 py-2 rounded-xl bg-[#060E0B]/85 border border-emerald-500/20 backdrop-blur-md text-xs font-medium text-slate-300">
            <span>
              Тем: <strong className="font-mono text-slate-50">{totalTopics}</strong>
            </span>
            <span>
              Відкрито: <strong className="font-mono text-emerald-400">{unlockedTopics}</strong>
            </span>
            <span>
              Пройдено: <strong className="font-mono text-amber-400">{completedTopics}</strong>
            </span>
          </div>
        </div>
      </div>

      {/* Сітка 7 рам артефактів — окремий адаптивний блок, нічого не обрізається */}
      <section className="clio-dark-card p-5 space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {ARTIFACT_FRAMES.map(({ id, title, Icon }) => (
            <div
              key={id}
              className="p-4 rounded-2xl border border-dashed border-amber-400/35 bg-[#060E0B] flex flex-col items-center justify-center text-center gap-2.5 min-h-[112px]"
            >
              <div className="w-10 h-10 rounded-xl bg-amber-400/10 border border-amber-400/25 text-amber-400/80 flex items-center justify-center">
                <Icon size={20} strokeWidth={1.75} />
              </div>
              <span className="text-xs font-semibold text-slate-200 leading-tight">
                {title}
              </span>
            </div>
          ))}
        </div>

        <p className="text-xs sm:text-sm text-slate-400 text-center">
          Кожна завершена тема класу наповнюватиме ці 7 рам унікальними історичними артефактами у наступному оновленні.
        </p>
      </section>
    </div>
  );
}
