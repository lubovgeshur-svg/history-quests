import { useState } from 'react';
import { BookOpen, ClipboardList, Disc3, Map, Monitor, Mountain, Plane, Swords, Trophy, Zap } from 'lucide-react';
import TeacherJournalTab from './TeacherJournalTab';
import TeacherActivitiesTab from './TeacherActivitiesTab';
import TeacherWorldProjectorTab from './world/TeacherWorldProjectorTab';
import ClassWheelOfChoice from './projector/ClassWheelOfChoice';
import OlympicCeremony from './OlympicCeremony';
import ChronoExpeditionGame from './ChronoExpeditionGame';
import ChronoStormGame from './ChronoStormGame';
import BastionDuelGame from './BastionDuelGame';
import ChronoFlightGame from './ChronoFlightGame';
import { OLYMPIC_DEMO_DATA } from '../utils/olympicDemoData';

const TEACHER_TABS = [
  { key: 'journal', label: 'Журнал', Icon: ClipboardList },
  { key: 'activities', label: 'Уроки та активності', shortLabel: 'Уроки', Icon: BookOpen },
  { key: 'projector', label: 'Проєктор', Icon: Monitor },
];

export default function TeacherDashboard({
  teacherId,
  quests,
  onToggleQuest,
  onOpenQuest,
  onEditQuest,
  onCreateQuest,
  onOpenProjector,
  onStartLive,
  onOpenWarmup,
  onOpenWarmupProjector,
}) {
  const [tab, setTab] = useState('journal'); // 'journal' | 'activities' | 'projector'
  const [projectorTool, setProjectorTool] = useState('map'); // 'map' | 'wheel'
  const [olympicDemoOpen, setOlympicDemoOpen] = useState(false);
  const [expeditionOpen, setExpeditionOpen] = useState(false);
  const [stormOpen, setStormOpen] = useState(false);
  const [duelOpen, setDuelOpen] = useState(false);
  const [flightOpen, setFlightOpen] = useState(false);

  return (
    <div className="space-y-5 pb-20 md:pb-4">
      {/* Десктопна навігація: 3 чисті вкладки */}
      <div
        role="tablist"
        aria-label="Розділи кабінету учителя"
        className="hidden md:inline-flex p-1 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-sm gap-1"
      >
        {TEACHER_TABS.map(({ key, label, Icon }) => {
          const active = tab === key;
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(key)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition ${
                active
                  ? 'bg-emerald-600 dark:bg-emerald-500 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-50 hover:bg-slate-100 dark:hover:bg-slate-700/60'
              }`}
            >
              <Icon size={17} strokeWidth={1.75} />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* Вміст обраної вкладки */}
      {tab === 'journal' ? (
        <TeacherJournalTab teacherId={teacherId} quests={quests} />
      ) : tab === 'activities' ? (
        <TeacherActivitiesTab
          teacherId={teacherId}
          quests={quests}
          onToggleQuest={onToggleQuest}
          onOpenQuest={onOpenQuest}
          onEditQuest={onEditQuest}
          onCreateQuest={onCreateQuest}
          onOpenProjector={onOpenProjector}
          onStartLive={onStartLive}
          onOpenWarmup={onOpenWarmup}
          onOpenWarmupProjector={onOpenWarmupProjector}
        />
      ) : (
        <div className="space-y-4">
          {/* Перемикач інструментів проєктора: 3D-карта | Колесо вибору + Демо Олімпійського Фіналу */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 gap-1">
              <button
                type="button"
                onClick={() => setProjectorTool('map')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition ${
                  projectorTool === 'map'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-50 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-50'
                }`}
              >
                <Map size={15} strokeWidth={1.75} />
                <span>3D-карта</span>
              </button>
              <button
                type="button"
                onClick={() => setProjectorTool('wheel')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition ${
                  projectorTool === 'wheel'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-50 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-50'
                }`}
              >
                <Disc3 size={15} strokeWidth={1.75} />
                <span>Колесо вибору</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setFlightOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white text-xs sm:text-sm font-semibold transition shadow-sm"
              >
                <Plane size={15} strokeWidth={1.75} />
                <span>Хроно-Політ</span>
              </button>

              <button
                type="button"
                onClick={() => setDuelOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 dark:bg-rose-500 dark:hover:bg-rose-400 text-white text-xs sm:text-sm font-semibold transition shadow-sm"
              >
                <Swords size={15} strokeWidth={1.75} />
                <span>Дуель Бастіонів</span>
              </button>

              <button
                type="button"
                onClick={() => setStormOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 dark:bg-sky-500 dark:hover:bg-sky-400 text-white text-xs sm:text-sm font-semibold transition shadow-sm"
              >
                <Zap size={15} strokeWidth={1.75} />
                <span>Хроно-Шторм</span>
              </button>

              <button
                type="button"
                onClick={() => setExpeditionOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white text-xs sm:text-sm font-semibold transition shadow-sm"
              >
                <Mountain size={15} strokeWidth={1.75} />
                <span>Хроно-Експедиція</span>
              </button>

              <button
                type="button"
                onClick={() => setOlympicDemoOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-500/15 dark:hover:bg-amber-500/25 border border-amber-300 dark:border-amber-500/40 text-amber-800 dark:text-amber-300 text-xs sm:text-sm font-semibold transition"
              >
                <Trophy size={15} strokeWidth={1.75} />
                <span>Демо Олімпійського Фіналу</span>
              </button>
            </div>
          </div>

          {flightOpen && (
            <ChronoFlightGame mode="projector" onClose={() => setFlightOpen(false)} />
          )}

          {duelOpen && (
            <BastionDuelGame
              mode="projector"
              teacherId={teacherId}
              onClose={() => setDuelOpen(false)}
            />
          )}

          {stormOpen && (
            <ChronoStormGame mode="projector" onClose={() => setStormOpen(false)} />
          )}

          {expeditionOpen && (
            <ChronoExpeditionGame onClose={() => setExpeditionOpen(false)} />
          )}

          {olympicDemoOpen && (
            <OlympicCeremony
              {...OLYMPIC_DEMO_DATA}
              onClose={() => setOlympicDemoOpen(false)}
            />
          )}

          {projectorTool === 'wheel' ? (
            <ClassWheelOfChoice teacherId={teacherId} />
          ) : (
            <TeacherWorldProjectorTab teacherId={teacherId} />
          )}
        </div>
      )}

      {/* Мобільна нижня панель: 3 вкладки без обрізання */}
      <nav
        aria-label="Навігація кабінету учителя"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-slate-800/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-700 grid grid-cols-3"
      >
        {TEACHER_TABS.map(({ key, label, shortLabel, Icon }) => {
          const active = tab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`py-2.5 px-2 flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition ${
                active
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon size={20} strokeWidth={1.75} />
              <span className="truncate max-w-full">{shortLabel || label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
