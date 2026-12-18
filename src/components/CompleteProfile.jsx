import { useState } from 'react';
import { supabase } from '../lib/supabase';

export const CLASSES = [
  ...['5', '6', '7', '8', '9'].flatMap((n) => [`${n}-А`, `${n}-Б`, `${n}-В`]),
  '10',
  ...['11'].flatMap((n) => [`${n}-А`, `${n}-Б`, `${n}-В`]),
];

// Показується один раз після першого входу через Google: уточнюємо ім'я та клас
export default function CompleteProfile({ profile, onSaved }) {
  const [fullName, setFullName] = useState(profile.full_name || '');
  const [className, setClassName] = useState('9-А');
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

  const input = 'w-full px-3.5 py-2.5 text-sm rounded-xl border border-stone-300 bg-white focus:outline-none focus:ring-2 focus:ring-teal-700/20';

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <form onSubmit={save} className="warm-card p-6 w-full max-w-sm space-y-4">
        <h1 className="font-editorial text-xl font-bold">Ще один крок 👋</h1>
        <p className="text-sm text-stone-600">Перевір своє ім’я та вибери клас, щоб учитель бачив твої результати.</p>
        <div>
          <label className="block text-xs font-semibold text-stone-600 mb-1">Прізвище та ім’я</label>
          <input className={input} value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Напр. Ткаченко Софія" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-stone-600 mb-1">Клас</label>
          <select className={input} value={className} onChange={(e) => setClassName(e.target.value)}>
            {CLASSES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
        {error && <p className="text-sm text-rose-700">{error}</p>}
        <button disabled={busy} className="w-full py-2.5 rounded-xl bg-teal-800 hover:bg-teal-900 text-white text-sm font-bold disabled:opacity-60">
          {busy ? 'Зберігаємо…' : 'Продовжити'}
        </button>
        <button type="button" onClick={() => supabase.auth.signOut()} className="w-full text-xs text-stone-500 hover:text-stone-800">
          Увійти під іншим акаунтом
        </button>
      </form>
    </div>
  );
}
