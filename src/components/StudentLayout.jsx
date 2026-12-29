import { BookOpen, Compass, Home, LogOut, TrendingUp, User } from 'lucide-react';
import { formatGradeLabel } from '../lib/clioSession';
import ThemeToggleButton from './ThemeToggleButton';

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

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F8F7] dark:bg-slate-900 text-slate-900 dark:text-slate-50 transition-colors">
      {/* Мінімалістична шапка учня */}
      <header className="bg-white/95 dark:bg-slate-800/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-700 sticky top-0 z-40">
        <div className="max-w-4xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="flex items-center gap-2 text-left shrink-0"
          >
            <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-sm">
              <Compass size={18} strokeWidth={1.75} />
            </div>
            <span className="font-editorial text-base font-bold text-slate-900 dark:text-slate-50 tracking-tight">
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
                    active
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
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300 max-w-[130px] sm:max-w-[200px] truncate">
              {studentName}
              {gradeLabel ? ` · ${gradeLabel}` : ''}
            </span>
            <ThemeToggleButton />
            <button
              type="button"
              onClick={onLogout}
              aria-label="Вийти"
              title="Вийти"
              className="w-9 h-9 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center transition"
            >
              <LogOut size={16} strokeWidth={1.75} />
            </button>
          </div>
        </div>
      </header>

      {/* Контент */}
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 py-5 pb-24 md:pb-10">
        {children}
      </main>

      {/* Нижнє меню на смартфоні: 4 вкладки */}
      <nav
        aria-label="Мобільне меню учня"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-slate-800/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-700"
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
                  active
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
