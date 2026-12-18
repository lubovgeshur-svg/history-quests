import { useState } from 'react';
import { supabase } from '../lib/supabase';

const TRACKS = [
  { id: 'basic', label: 'Базовий', desc: 'Автоматичні підказки, коротший фокус, підсвічена озвучка 🔊' },
  { id: 'standard', label: 'Стандарт', desc: 'Основний маршрут уроку за замовчуванням' },
  { id: 'pro', label: 'Профі', desc: 'Додаткові розширені пояснення та фокус на ГР' },
];

export default function TopicAccessModal({ topic, students = [], onSaved, onClose }) {
  const [trackLevel, setTrackLevel] = useState(topic.track_level || 'standard');
  const [scope, setScope] = useState(Array.isArray(topic.target_student_ids) ? 'selected' : 'all');
  const [selectedIds, setSelectedIds] = useState(
    Array.isArray(topic.target_student_ids) ? topic.target_student_ids : []
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  function toggleStudent(id) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function handleSave(e) {
    e.preventDefault();
    if (scope === 'selected' && selectedIds.length === 0) {
      setError('Оберіть хоча б одного учня або перемкніть на «Весь клас».');
      return;
    }
    setBusy(true);
    setError('');
    const target = scope === 'all' ? null : selectedIds;
    const { data, error: err } = await supabase
      .from('clio_topic_access')
      .update({ track_level: trackLevel, target_student_ids: target })
      .eq('id', topic.id)
      .select('id, class_id, topic_id, title, sort_order, is_unlocked, track_level, target_student_ids')
      .single();

    setBusy(false);
    if (err) {
      setError(err.message);
      return;
    }
    onSaved(data);
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-stone-900/55 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <form
        onSubmit={handleSave}
        className="bg-[#fffdf9] rounded-3xl border border-line shadow-2xl max-w-lg w-full p-6 space-y-5 max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="font-editorial text-lg font-bold text-stone-900">Налаштувати доступ</h3>
            <p className="text-xs text-stone-500 mt-0.5">{topic.title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-2.5 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 text-xs font-bold text-stone-600"
          >
            ✕
          </button>
        </div>

        {/* Рівень / маршрут */}
        <div className="space-y-2">
          <div className="text-xs font-bold text-stone-700">Маршрут / рівень</div>
          <div className="space-y-2">
            {TRACKS.map((t) => (
              <label
                key={t.id}
                className={`flex items-start gap-3 p-3 rounded-2xl border cursor-pointer transition ${
                  trackLevel === t.id
                    ? 'border-teal-700 bg-teal-50/60'
                    : 'border-line bg-white hover:bg-[#faf6ef]'
                }`}
              >
                <input
                  type="radio"
                  name="track_level"
                  checked={trackLevel === t.id}
                  onChange={() => setTrackLevel(t.id)}
                  className="mt-1"
                />
                <div>
                  <div className="text-sm font-bold text-stone-900">{t.label}</div>
                  <div className="text-xs text-stone-500">{t.desc}</div>
                </div>
              </label>
            ))}
          </div>
        </div>

        {/* Кому відкрити */}
        <div className="space-y-2.5 pt-2 border-t border-line">
          <div className="text-xs font-bold text-stone-700">Кому відкрити тему</div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => { setScope('all'); setError(''); }}
              className={`py-2.5 rounded-xl text-xs font-bold border transition ${
                scope === 'all'
                  ? 'bg-teal-800 text-white border-teal-800'
                  : 'bg-white text-stone-700 border-line hover:bg-[#faf6ef]'
              }`}
            >
              👥 Весь клас
            </button>
            <button
              type="button"
              onClick={() => { setScope('selected'); setError(''); }}
              className={`py-2.5 rounded-xl text-xs font-bold border transition ${
                scope === 'selected'
                  ? 'bg-teal-800 text-white border-teal-800'
                  : 'bg-white text-stone-700 border-line hover:bg-[#faf6ef]'
              }`}
            >
              🎯 Обрані учні ({selectedIds.length})
            </button>
          </div>

          {scope === 'selected' && (
            <div className="border border-line rounded-2xl bg-white p-3 max-h-48 overflow-y-auto space-y-1.5">
              {students.length === 0 ? (
                <p className="text-xs text-stone-400">У цьому класі ще немає учнів.</p>
              ) : (
                students.map((st) => (
                  <label
                    key={st.id}
                    className="flex items-center gap-2.5 px-2 py-1.5 rounded-xl hover:bg-[#faf6ef] cursor-pointer text-sm text-stone-800"
                  >
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(st.id)}
                      onChange={() => toggleStudent(st.id)}
                      className="rounded"
                    />
                    <span>{st.display_name}</span>
                  </label>
                ))
              )}
            </div>
          )}
        </div>

        {error && (
          <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-3">
            {error}
          </div>
        )}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-white border border-line text-xs font-semibold text-stone-700"
          >
            Скасувати
          </button>
          <button
            type="submit"
            disabled={busy}
            className="px-5 py-2 rounded-xl bg-teal-800 hover:bg-teal-900 disabled:opacity-50 text-white text-xs font-bold"
          >
            {busy ? 'Зберігаємо…' : 'Зберегти доступ'}
          </button>
        </div>
      </form>
    </div>
  );
}
