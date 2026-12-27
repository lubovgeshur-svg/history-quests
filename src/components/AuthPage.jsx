import { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Compass,
  GraduationCap,
  KeyRound,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { CLASS_LABELS } from '../lib/clioSession';
import ThemeToggleButton from './ThemeToggleButton';

function ukError(msg = '') {
  if (msg.includes('Invalid login credentials')) return 'Неправильна пошта або пароль.';
  if (msg.includes('already registered')) return 'Користувач із такою поштою вже існує. Спробуйте увійти.';
  if (msg.includes('Password should be')) return 'Пароль має містити щонайменше 6 символів.';
  if (msg.includes('valid email') || msg.includes('invalid')) return 'Перевірте правильність пошти.';
  if (msg.includes('rate limit')) return 'Забагато спроб. Зачекайте хвилину.';
  return msg;
}

export default function AuthPage({ onGoJoin, onGoNmt, initialTeacherOpen = false }) {
  const [activeRole, setActiveRole] = useState(initialTeacherOpen ? 'teacher' : 'student');
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ fullName: '', className: '9 клас', email: '', password: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function signInWithGoogle() {
    setError('');
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin, queryParams: { prompt: 'select_account' } },
    });
    if (error) setError(ukError(error.message));
  }

  async function submit(e) {
    e.preventDefault();
    setError('');
    if (mode === 'signup' && form.fullName.trim().split(/\s+/).length < 2) {
      setError('Впишіть прізвище та ім’я (два слова).');
      return;
    }
    setBusy(true);
    const email = form.email.trim().toLowerCase();
    const { error } =
      mode === 'login'
        ? await supabase.auth.signInWithPassword({ email, password: form.password })
        : await supabase.auth.signUp({
            email,
            password: form.password,
            options: { data: { full_name: form.fullName.trim(), class_name: form.className } },
          });
    setBusy(false);
    if (error) setError(ukError(error.message));
  }

  const input =
    'w-full min-h-[44px] px-3.5 py-2.5 text-sm rounded-xl bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 placeholder:text-slate-400 border border-slate-300 dark:border-slate-600 focus:outline-none focus:border-emerald-600 dark:focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 transition';

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F8F7] dark:bg-slate-900 text-slate-900 dark:text-slate-50 transition-colors">
      <div className="flex justify-end p-4">
        <ThemeToggleButton />
      </div>

      <div className="flex-1 flex items-center justify-center p-4 pb-14">
        <div className="w-full max-w-md space-y-6">
          <div className="text-center space-y-2">
            <div className="mx-auto w-14 h-14 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-sm">
              <Compass size={28} strokeWidth={1.75} />
            </div>
            <h1 className="font-editorial text-3xl font-bold text-slate-900 dark:text-slate-50 tracking-tight">
              Clio.UA
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Історія · Громадянська освіта · 5–11 класи
            </p>
          </div>

          <div className="clio-surface p-5 sm:p-6 space-y-5">
            <div
              role="tablist"
              aria-label="Режим входу"
              className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900/60"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeRole === 'student'}
                onClick={() => {
                  setActiveRole('student');
                  setError('');
                }}
                className={`min-h-[44px] rounded-lg text-sm font-semibold flex items-center justify-center gap-2 transition ${
                  activeRole === 'student'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-50 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <GraduationCap size={17} strokeWidth={1.75} />
                <span>Учень</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeRole === 'teacher'}
                onClick={() => {
                  setActiveRole('teacher');
                  setError('');
                }}
                className={`min-h-[44px] rounded-lg text-sm font-semibold flex items-center justify-center gap-2 transition ${
                  activeRole === 'teacher'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-50 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <ShieldCheck size={17} strokeWidth={1.75} />
                <span>Учитель</span>
              </button>
            </div>

            {activeRole === 'student' ? (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={onGoJoin}
                  className="w-full min-h-[50px] py-3.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white text-base font-bold flex items-center justify-center gap-2 transition shadow-sm"
                >
                  <KeyRound size={18} strokeWidth={1.75} />
                  <span>Увійти за кодом класу</span>
                  <ArrowRight size={17} strokeWidth={1.75} />
                </button>

                {onGoNmt && (
                  <button
                    type="button"
                    onClick={onGoNmt}
                    className="w-full min-h-[44px] py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-sm font-semibold flex items-center justify-center gap-2 transition"
                  >
                    <Zap size={16} strokeWidth={1.75} className="text-amber-600 dark:text-amber-400" />
                    <span>Діагностика НМТ-2027</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                <button
                  type="button"
                  onClick={signInWithGoogle}
                  className="w-full min-h-[44px] py-2.5 px-4 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-700 text-sm font-semibold text-slate-900 dark:text-slate-50 flex items-center justify-center gap-2.5 transition"
                >
                  <svg viewBox="0 0 48 48" className="w-5 h-5 shrink-0" aria-hidden="true">
                    <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
                    <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
                    <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
                    <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
                  </svg>
                  <span>Увійти через Google</span>
                </button>

                <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                  <div className="flex-1 h-px bg-slate-200 dark:bg-slate-700" />
                  <span>або пошта</span>
                  <div className="flex-1 h-px bg-slate-200 dark:bg-slate-700" />
                </div>

                <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900/60">
                  {[
                    ['login', 'Вхід'],
                    ['signup', 'Реєстрація'],
                  ].map(([m, label]) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setMode(m);
                        setError('');
                      }}
                      className={`min-h-[40px] rounded-lg text-sm font-semibold transition ${
                        mode === m
                          ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-50 shadow-sm'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <form onSubmit={submit} className="space-y-3">
                  {mode === 'signup' && (
                    <>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          Прізвище та ім’я
                        </label>
                        <input
                          className={input}
                          value={form.fullName}
                          onChange={set('fullName')}
                          placeholder="Ткаченко Софія"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          Клас
                        </label>
                        <select className={input} value={form.className} onChange={set('className')}>
                          {CLASS_LABELS.map((c) => (
                            <option key={c} value={c}>{c}</option>
                          ))}
                        </select>
                      </div>
                    </>
                  )}
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      Електронна пошта
                    </label>
                    <input
                      className={input}
                      type="email"
                      value={form.email}
                      onChange={set('email')}
                      autoComplete="email"
                      placeholder="name@school.ua"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      Пароль
                    </label>
                    <input
                      className={input}
                      type="password"
                      minLength={6}
                      value={form.password}
                      onChange={set('password')}
                      autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                      required
                    />
                  </div>

                  {error && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 text-sm text-rose-700 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-500/40 rounded-xl p-3"
                    >
                      <AlertCircle size={17} strokeWidth={1.75} className="shrink-0 mt-0.5" />
                      <span>{error}</span>
                    </div>
                  )}

                  <button
                    disabled={busy}
                    className="w-full min-h-[46px] py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 disabled:opacity-60 text-white text-sm font-bold transition shadow-sm"
                  >
                    {busy ? 'Зачекайте…' : mode === 'login' ? 'Увійти' : 'Зареєструватися'}
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
