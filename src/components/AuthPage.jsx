import { useState } from 'react';
import { supabase } from '../lib/supabase';
import { CLASS_LABELS } from './../lib/clioSession';

// Переклад типових помилок Supabase українською
function ukError(msg = '') {
  if (msg.includes('Invalid login credentials')) return 'Неправильна пошта або пароль.';
  if (msg.includes('already registered')) return 'Користувач із такою поштою вже існує. Спробуйте увійти.';
  if (msg.includes('Password should be')) return 'Пароль має містити щонайменше 6 символів.';
  if (msg.includes('valid email') || msg.includes('invalid')) return 'Перевірте правильність пошти.';
  if (msg.includes('rate limit')) return 'Забагато спроб. Зачекайте хвилину.';
  return msg;
}

export default function AuthPage({ onGoJoin, onGoNmt, initialTeacherOpen = false }) {
  const [showTeacherForm, setShowTeacherForm] = useState(initialTeacherOpen);
  const [mode, setMode] = useState('login'); // 'login' | 'signup'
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
    'w-full px-3.5 py-2.5 text-sm rounded-xl border border-stone-300 bg-white focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700';

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-paper">
      <div className="w-full max-w-md space-y-5">
        {/* Брендинг Clio.UA */}
        <div className="text-center space-y-2">
          <div className="mx-auto w-16 h-16 rounded-2xl bg-gradient-to-br from-teal-800 to-amber-700 text-amber-100 flex items-center justify-center text-3xl shadow-md">
            🧭
          </div>
          <h1 className="font-editorial text-3xl font-bold text-stone-900 tracking-tight">Clio.UA</h1>
          <p className="text-sm text-stone-500">
            Історія • Громадянська освіта • Мистецтво • 5–11 класи
          </p>
        </div>

        {/* Головний фокус: 1 велика акцентна кнопка для учня */}
        <div className="warm-card p-6 sm:p-7 space-y-4">
          <div className="text-center space-y-1">
            <h2 className="font-editorial text-lg font-bold text-stone-900">Вхід на урок</h2>
            <p className="text-xs text-stone-500">
              Без пошти й реєстрації — за 4-значним кодом класу та секретним PIN
            </p>
          </div>
          <button
            type="button"
            onClick={onGoJoin}
            className="w-full py-4 px-4 rounded-2xl bg-teal-800 hover:bg-teal-900 text-white text-base font-extrabold flex items-center justify-center gap-2.5 transition shadow-sm"
          >
            <span>🎒</span>
            <span>Я учень — увійти за кодом класу</span>
          </button>
        </div>

        {/* Два компактні вторинні посилання */}
        <div className="flex flex-col gap-2">
          {onGoNmt && (
            <button
              type="button"
              onClick={onGoNmt}
              className="w-full py-3 px-4 rounded-2xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950 text-sm font-bold flex items-center justify-center gap-2 transition"
            >
              <span>⚡</span>
              <span>Відкрита діагностика НМТ-2027 (без входу)</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setShowTeacherForm((v) => !v);
              setError('');
            }}
            className="w-full py-2.5 px-4 rounded-2xl border border-line bg-white/80 hover:bg-white text-stone-700 text-sm font-semibold flex items-center justify-center gap-2 transition"
          >
            <span>👩‍🏫</span>
            <span>Вхід для вчителя</span>
            <span className="text-[11px] opacity-60">{showTeacherForm ? '▲' : '▼'}</span>
          </button>
        </div>

        {/* Компактна форма вчителя — розгортається лише за кліком */}
        {showTeacherForm && (
          <div className="warm-card p-5 space-y-4">
            <button
              type="button"
              onClick={signInWithGoogle}
              className="w-full py-2.5 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-sm font-semibold text-stone-800 flex items-center justify-center gap-2.5 transition shadow-sm"
            >
              <svg viewBox="0 0 48 48" className="w-5 h-5">
                <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
                <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
                <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
                <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
              </svg>
              Увійти через Google
            </button>

            <div className="flex items-center gap-3 text-[11px] text-stone-400">
              <div className="flex-1 h-px bg-line" /> або пошта та пароль <div className="flex-1 h-px bg-line" />
            </div>

            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#efe7da]">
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
                  className={`py-2 rounded-lg text-sm font-semibold transition ${
                    mode === m ? 'bg-white shadow-sm text-stone-900' : 'text-stone-600'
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
                    <label className="block text-xs font-semibold text-stone-600 mb-1">Прізвище та ім’я</label>
                    <input
                      className={input}
                      value={form.fullName}
                      onChange={set('fullName')}
                      placeholder="Напр. Ткаченко Софія"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-600 mb-1">Клас</label>
                    <select className={input} value={form.className} onChange={set('className')}>
                      {CLASS_LABELS.map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                </>
              )}
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">Електронна пошта</label>
                <input
                  className={input}
                  type="email"
                  value={form.email}
                  onChange={set('email')}
                  autoComplete="email"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">Пароль</label>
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
                <p className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-2.5">
                  {error}
                </p>
              )}

              <button
                disabled={busy}
                className="w-full py-2.5 rounded-xl bg-teal-800 hover:bg-teal-900 disabled:opacity-60 text-white text-sm font-bold transition shadow-sm"
              >
                {busy ? 'Зачекайте…' : mode === 'login' ? 'Увійти' : 'Зареєструватися'}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
