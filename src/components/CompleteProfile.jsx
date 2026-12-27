import { useState } from 'react';
import { AlertCircle, UserCheck } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { CLASS_LABELS } from '../lib/clioSession';
import ThemeToggleButton from './ThemeToggleButton';

export const CLASSES = CLASS_LABELS;

export default function CompleteProfile({ profile, onSaved }) {
  const [fullName, setFullName] = useState(profile.full_name || '');
  const [className, setClassName] = useState('9 клас');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save(e) {
    e.preventDefault();
    if (fullName.trim().split(/\s+/).length < 2) return setError('Впишіть прізвище та ім’я (два слова).');
    setBusy(true);
    const { data, error } = await supabase
      .from('profiles')
      .update({ full_name: fullName.trim(), class_name: className })
      .eq('id', profile.id)
      .select()
      .single();
    setBusy(false);
    if (error) return setError(error.message);
    onSaved(data);
  }

  const input =
    'w-full min-h-[44px] px-3.5 py-2.5 text-sm rounded-xl bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 placeholder:text-slate-400 border border-slate-300 dark:border-slate-600 focus:outline-none focus:border-emerald-600 dark:focus:border-emerald-500 transition';

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F8F7] dark:bg-slate-900 text-slate-900 dark:text-slate-50 transition-colors">
      <div className="flex justify-end p-4">
        <ThemeToggleButton />
      </div>

      <div className="flex-1 flex items-center justify-center p-4 pb-12">
        <form onSubmit={save} className="clio-surface p-6 w-full max-w-sm space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <UserCheck size={20} strokeWidth={1.75} />
            </div>
            <h1 className="font-editorial text-xl font-bold text-slate-900 dark:text-slate-50">
              Ще один крок
            </h1>
          </div>

          <p className="text-sm text-slate-600 dark:text-slate-300">
            Перевір своє ім’я та вибери клас.
          </p>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Прізвище та ім’я
            </label>
            <input className={input} value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Ткаченко Софія" />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Клас
            </label>
            <select className={input} value={className} onChange={(e) => setClassName(e.target.value)}>
              {CLASSES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 text-sm text-rose-700 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-500/40 rounded-xl p-3"
            >
              <AlertCircle size={16} strokeWidth={1.75} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <button
            disabled={busy}
            className="w-full min-h-[46px] py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 text-white text-sm font-bold disabled:opacity-60 transition"
          >
            {busy ? 'Зберігаємо…' : 'Продовжити'}
          </button>

          <button
            type="button"
            onClick={() => supabase.auth.signOut()}
            className="w-full text-xs text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
          >
            Увійти під іншим акаунтом
          </button>
        </form>
      </div>
    </div>
  );
}
