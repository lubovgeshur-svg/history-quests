import { formatGradeLabel } from '../lib/clioSession';

export const STUDENT_TABS = [
  { key: 'tasks', path: '/', icon: '📚', label: 'Завдання' },
  { key: 'map', path: '/world', icon: '🏔', label: 'Карта' },
  { key: 'campfire', path: '/world/campfire', icon: '🔥', label: 'Вогнище' },
  { key: 'workshop', path: '/world/workshop', icon: '🎨', label: 'Майстерня' },
  { key: 'tent', path: '/world/tent', icon: '⛺', label: 'Мій Намет' },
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
    <div className="min-h-screen flex flex-col bg-paper">
      {/* Верхня єдина шапка Clio.UA (на ПК — із 5 вкладками) */}
      <header className="bg-[#fffdf9]/95 backdrop-blur border-b border-line sticky top-0 z-40">
        <div className="max-w-5xl mx-auto px-3 sm:px-4 h-14 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="flex items-center gap-2 text-left shrink-0"
          >
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-teal-800 to-amber-700 text-amber-100 flex items-center justify-center text-sm shadow-sm">
              🧭
            </div>
            <span className="font-editorial text-sm sm:text-base font-bold text-stone-900">
              Clio.UA
            </span>
          </button>

          {/* Навігація для ПК: 5 вкладок */}
          <nav className="hidden md:flex items-center gap-1" aria-label="Меню учня">
            {STUDENT_TABS.map((t) => {
              const active = activeTab === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => onNavigate(t.path)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition flex items-center gap-1.5 ${
                    active
                      ? 'bg-teal-800 text-white shadow-sm'
                      : 'text-stone-700 hover:bg-[#f5efe6]'
                  }`}
                >
                  <span>{t.icon}</span>
                  <span>{t.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Ім'я • X клас (чисто без А/Б) + Вийти */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <span className="px-2.5 sm:px-3 py-1 rounded-full text-xs font-semibold border border-line bg-[#f5efe6] max-w-[155px] sm:max-w-[220px] truncate">
              {studentName}
              {gradeLabel ? ` • ${gradeLabel}` : ''}
            </span>
            <button
              type="button"
              onClick={onLogout}
              className="px-2.5 sm:px-3 py-1.5 rounded-lg bg-stone-200 hover:bg-stone-300 text-xs font-semibold text-stone-800 transition"
            >
              Вийти
            </button>
          </div>
        </div>
      </header>

      {/* Основний контент (з відступом знизу для фіксованої панелі на смартфоні) */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-3 sm:px-4 py-5 pb-24 md:pb-8">
        {children}
      </main>

      {/* Фіксована нижня панель на смартфоні (5 вкладок) */}
      <nav
        aria-label="Мобільне меню учня"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#fffdf9]/95 backdrop-blur border-t border-line shadow-[0_-4px_16px_rgba(0,0,0,0.06)]"
      >
        <div className="grid grid-cols-5 h-16">
          {STUDENT_TABS.map((t) => {
            const active = activeTab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => onNavigate(t.path)}
                className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold transition ${
                  active ? 'text-teal-800' : 'text-stone-500'
                }`}
              >
                <span className={`text-lg leading-none ${active ? 'scale-110' : ''} transition-transform`}>
                  {t.icon}
                </span>
                <span className="truncate max-w-[68px]">{t.label}</span>
                {active && <span className="w-4 h-0.5 rounded-full bg-teal-800 mt-0.5" />}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
