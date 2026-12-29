import { BookOpen, Compass, Home, LogOut, TrendingUp, User } from 'lucide-react';
import { formatGradeLabel } from '../lib/clioSession';
import { ENABLE_WINTER_2027 } from '../config/winterTheme';
import ThemeToggleButton from './ThemeToggleButton';

const WINTER_KNIT_BG = {
  backgroundImage:
    'repeating-linear-gradient(45deg, rgba(245, 241, 230, 0.05) 0px, rgba(245, 241, 230, 0.05) 2px, transparent 2px, transparent 10px), repeating-linear-gradient(-45deg, rgba(244, 197, 105, 0.04) 0px, rgba(244, 197, 105, 0.04) 2px, transparent 2px, transparent 10px)',
};

const WINTER_RIBBON_BG = {
  backgroundImage:
    'repeating-linear-gradient(90deg, #F4C569 0px, #F4C569 16px, #A64432 16px, #A64432 32px, #F5F1E6 32px, #F5F1E6 44px, #1B2F44 44px, #1B2F44 52px)',
};

export const STUDENT_TABS = [
  { key: 'home', path: '/', Icon: Home, label: 'Головна' },
  { key: 'learn', path: '/learn', Icon: BookOpen, label: 'Навчання' },
  { key: 'progress', path: '/world', Icon: TrendingUp, label: 'Прогрес' },
  { key: 'profile', path: '/world/tent', Icon: User, label: 'Профіль' },
];

export default function StudentLayout({
  activeTab = 'home',
  studentName,
  grade,
  onNavigate,
  onLogout,
  children,
}) {
  const gradeLabel = formatGradeLabel(grade);
  const isWinterHome = Boolean(ENABLE_WINTER_2027 && activeTab === 'home');

  return (
    <div
      style={isWinterHome ? WINTER_KNIT_BG : undefined}
      className={`min-h-screen flex flex-col transition-colors ${
        isWinterHome
          ? 'bg-[#233B54] text-[#F5F1E6]'
          : 'bg-[#F6F8F7] dark:bg-slate-900 text-slate-900 dark:text-slate-50'
      }`}
    >
      {/* Мінімалістична шапка учня */}
      <header
        className={`backdrop-blur-md border-b sticky top-0 z-40 ${
          isWinterHome
            ? 'bg-[#1B2F44]/95 border-[#F4C569]/20'
            : 'bg-white/95 dark:bg-slate-800/95 border-slate-200 dark:border-slate-700'
        }`}
      >
        <div className="max-w-4xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="flex items-center gap-2 text-left shrink-0"
          >
            <div
              className={`w-8 h-8 rounded-xl flex items-center justify-center shadow-sm ${
                isWinterHome
                  ? 'bg-[#A64432] text-white'
                  : 'bg-emerald-600 text-white'
              }`}
            >
              <Compass size={18} strokeWidth={1.75} />
            </div>
            <span
              className={`font-editorial text-base font-bold tracking-tight ${
                isWinterHome ? 'text-[#F5F1E6]' : 'text-slate-900 dark:text-slate-50'
              }`}
            >
              Clio.UA
            </span>
          </button>

          {/* ПК-навігація: 4 вкладки */}
          <nav className="hidden md:flex items-center gap-1" aria-label="Меню учня">
            {STUDENT_TABS.map(({ key, path, Icon, label }) => {
              const active = activeTab === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => onNavigate(path)}
                  className={`px-3.5 py-1.5 rounded-xl text-sm font-semibold whitespace-nowrap transition flex items-center gap-1.5 ${
                    isWinterHome
                      ? active
                        ? 'bg-[#F4C569]/15 text-[#F4C569]'
                        : 'text-[#F5F1E6]/75 hover:bg-[#2B4663]/70 hover:text-[#F5F1E6]'
                      : active
                        ? 'bg-emerald-600/10 dark:bg-emerald-500/15 text-emerald-700 dark:text-amber-400'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/60'
                  }`}
                >
                  <Icon size={16} strokeWidth={1.75} />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>

          {/* Ім'я/клас, перемикач теми та вихід */}
          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`text-xs font-medium max-w-[130px] sm:max-w-[200px] truncate ${
                isWinterHome ? 'text-[#F5F1E6]/85' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {studentName}
              {gradeLabel ? ` · ${gradeLabel}` : ''}
            </span>
            <ThemeToggleButton />
            <button
              type="button"
              onClick={onLogout}
              aria-label="Вийти"
              title="Вийти"
              className={`w-9 h-9 rounded-xl border flex items-center justify-center transition ${
                isWinterHome
                  ? 'bg-[#233B54] border-[#F4C569]/25 text-[#F5F1E6] hover:bg-[#2B4663]'
                  : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
              }`}
            >
              <LogOut size={16} strokeWidth={1.75} />
            </button>
          </div>
        </div>
        {isWinterHome && (
          <div className="h-1.5 w-full" style={WINTER_RIBBON_BG} aria-hidden="true" />
        )}
      </header>

      {/* Контент */}
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 py-5 pb-24 md:pb-10">
        {children}
      </main>

      {/* Нижнє меню на смартфоні: 4 вкладки */}
      <nav
        aria-label="Мобільне меню учня"
        className={`md:hidden fixed bottom-0 inset-x-0 z-40 backdrop-blur-md border-t ${
          isWinterHome
            ? 'bg-[#1B2F44]/95 border-[#F4C569]/20'
            : 'bg-white/95 dark:bg-slate-800/95 border-slate-200 dark:border-slate-700'
        }`}
      >
        <div className="grid grid-cols-4 h-16">
          {STUDENT_TABS.map(({ key, path, Icon, label }) => {
            const active = activeTab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => onNavigate(path)}
                className={`px-1 flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition ${
                  isWinterHome
                    ? active
                      ? 'text-[#F4C569]'
                      : 'text-[#F5F1E6]/65'
                    : active
                      ? 'text-emerald-600 dark:text-amber-400'
                      : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon size={20} strokeWidth={1.75} />
                <span className="leading-none truncate max-w-full">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
