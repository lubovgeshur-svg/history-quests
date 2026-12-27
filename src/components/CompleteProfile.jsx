import { useState } from 'react';
import { AlertCircle, UserCheck } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { CLASS_LABELS } from '../lib/clioSession';

export const CLASSES = CLASS_LABELS;

// Показується один раз після першого входу через Google: уточнюємо ім'я та клас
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
    'w-full min-h-[44px] px-3.5 py-2.5 text-sm rounded-xl bg-[#060E0B] text-emerald-50 placeholder:text-emerald-200/40 border border-emerald-500/20 focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400/40 transition';

  return (
    <div
      className="min-h-screen flex items-center justify-center p-4 bg-[#060E0B] text-emerald-50"
      style={{
        backgroundImage:
          'radial-gradient(ellipse 75% 45% at 50% 0%, rgba(16, 185, 129, 0.16), transparent 65%)',
      }}
    >
      <form onSubmit={save} className="clio-dark-card p-6 w-full max-w-sm space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-400/15 border border-amber-400/30 text-amber-400 flex items-center justify-center shrink-0">
            <UserCheck size={20} strokeWidth={1.75} />
          </div>
          <h1 className="font-editorial text-xl font-bold text-white">Ще один крок</h1>
        </div>

        <p className="text-sm text-emerald-200/75 leading-relaxed">
          Перевір своє ім’я та вибери клас, щоб учитель бачив твої результати.
        </p>

        <div>
          <label className="block text-xs font-semibold text-emerald-200/75 mb-1">
            Прізвище та ім’я
          </label>
          <input
            className={input}
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Напр. Ткаченко Софія"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-emerald-200/75 mb-1">Клас</label>
          <select className={input} value={className} onChange={(e) => setClassName(e.target.value)}>
            {CLASSES.map((c) => (
              <option key={c} value={c} className="bg-[#0D1915] text-emerald-50">
                {c}
              </option>
            ))}
          </select>
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 text-sm text-rose-200 bg-rose-950/60 border border-rose-500/30 rounded-xl p-3"
          >
            <AlertCircle size={16} strokeWidth={1.75} className="text-rose-400 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <button
          disabled={busy}
          className="w-full min-h-[44px] py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#060E0B] text-sm font-bold disabled:opacity-60 transition"
        >
          {busy ? 'Зберігаємо…' : 'Продовжити'}
        </button>

        <button
          type="button"
          onClick={() => supabase.auth.signOut()}
          className="w-full min-h-[36px] text-xs text-emerald-200/75 hover:text-emerald-50 transition"
        >
          Увійти під іншим акаунтом
        </button>
      </form>
    </div>
  );
}
