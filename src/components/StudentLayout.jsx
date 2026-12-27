import { BookOpen, Compass, Flame, LogOut, Mountain, Palette, Tent } from 'lucide-react';
import { formatGradeLabel } from '../lib/clioSession';

export const STUDENT_TABS = [
  { key: 'tasks', path: '/', Icon: BookOpen, label: 'Завдання' },
  { key: 'map', path: '/world', Icon: Mountain, label: 'Карта' },
  { key: 'campfire', path: '/world/campfire', Icon: Flame, label: 'Вогнище' },
  { key: 'workshop', path: '/world/workshop', Icon: Palette, label: 'Майстерня' },
  { key: 'tent', path: '/world/tent', Icon: Tent, label: 'Мій Намет' },
];

export default function StudentLayout({
  activeTab = 'tasks',
  studentName,
  grade,
  onNavigate,
  onLogout,
  children,
}) {
  const gradeLabel = formatGradeLabel(grade);

  return (
    <div className="min-h-screen flex flex-col bg-[#060E0B] text-slate-50">
      {/* Верхня єдина шапка Clio.UA (Dark Emerald) */}
      <header className="bg-[#060E0B]/92 backdrop-blur-md border-b border-emerald-500/15 sticky top-0 z-40">
        <div className="max-w-5xl mx-auto px-3 sm:px-5 h-14 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="flex items-center gap-2.5 text-left shrink-0 group"
          >
            <div className="w-8 h-8 rounded-xl bg-amber-400/15 border border-amber-400/30 text-amber-400 flex items-center justify-center group-hover:bg-amber-400/20 transition">
              <Compass size={18} strokeWidth={1.75} />
            </div>
            <span className="font-editorial text-sm sm:text-base font-bold text-slate-50 tracking-tight">
              Clio.UA
            </span>
          </button>

          {/* Навігація для ПК: 5 вкладок */}
          <nav className="hidden md:flex items-center gap-1" aria-label="Меню учня">
            {STUDENT_TABS.map(({ key, path, Icon, label }) => {
              const active = activeTab === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => onNavigate(path)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition flex items-center gap-1.5 border ${
                    active
                      ? 'bg-amber-400/12 border-amber-400/30 text-amber-400'
                      : 'border-transparent text-slate-400 hover:text-slate-100 hover:bg-emerald-500/10'
                  }`}
                >
                  <Icon size={15} strokeWidth={1.75} />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>

          {/* Ім'я • X клас (без А/Б) + Вийти */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <span className="px-2.5 sm:px-3 py-1 rounded-full text-xs font-medium border border-emerald-500/15 bg-[#0D1915] text-slate-200 max-w-[148px] sm:max-w-[220px] truncate">
              {studentName}
              {gradeLabel ? ` • ${gradeLabel}` : ''}
            </span>
            <button
              type="button"
              onClick={onLogout}
              aria-label="Вийти"
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-[#0D1915] hover:bg-emerald-500/10 border border-emerald-500/15 text-xs font-medium text-slate-300 hover:text-slate-50 transition"
            >
              <LogOut size={14} strokeWidth={1.75} />
              <span className="hidden sm:inline">Вийти</span>
            </button>
          </div>
        </div>
      </header>

      {/* Основний контент */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-3 sm:px-5 py-5 pb-24 md:pb-10">
        {children}
      </main>

      {/* Фіксована нижня панель на смартфоні (Dark Emerald) */}
      <nav
        aria-label="Мобільне меню учня"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#08130F]/95 backdrop-blur-md border-t border-emerald-500/15"
      >
        <div className="grid grid-cols-5 h-16">
          {STUDENT_TABS.map(({ key, path, Icon, label }) => {
            const active = activeTab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => onNavigate(path)}
                className={`flex flex-col items-center justify-center gap-1 text-[10px] font-semibold transition ${
                  active ? 'text-amber-400' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon size={20} strokeWidth={1.75} />
                <span className="truncate max-w-[68px] leading-none">{label}</span>
                <span
                  className={`w-4 h-0.5 rounded-full transition-opacity ${
                    active ? 'bg-amber-400 opacity-100' : 'opacity-0'
                  }`}
                />
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
