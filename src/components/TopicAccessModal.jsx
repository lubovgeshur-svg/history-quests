import { useState } from 'react';
import { AlertCircle, Target, Users, Volume2, X } from 'lucide-react';
import { supabase } from '../lib/supabase';

const TRACKS = [
  { id: 'basic', label: 'Базовий', desc: 'Автоматичні підказки, коротший фокус, підсвічена озвучка' },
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
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <form
        onSubmit={handleSave}
        className="clio-dark-card border-emerald-500/25 shadow-2xl max-w-lg w-full p-6 space-y-5 max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="font-editorial text-lg font-bold text-white">Налаштувати доступ</h3>
            <p className="text-xs text-emerald-200/75 mt-0.5">{topic.title}</p>
          </div>
          <button
            type="button"
            aria-label="Закрити"
            onClick={onClose}
            className="p-1.5 rounded-xl bg-[#08130F] hover:bg-emerald-500/15 border border-emerald-500/15 text-emerald-200 transition"
          >
            <X size={16} strokeWidth={1.75} />
          </button>
        </div>

        {/* Рівень / маршрут */}
        <div className="space-y-2">
          <div className="text-xs font-bold text-emerald-200/80">Маршрут / рівень</div>
          <div className="space-y-2">
            {TRACKS.map((t) => (
              <label
                key={t.id}
                className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition ${
                  trackLevel === t.id
                    ? 'border-amber-400/50 bg-amber-400/10'
                    : 'border-emerald-500/15 bg-[#08130F] hover:border-emerald-500/30'
                }`}
              >
                <input
                  type="radio"
                  name="track_level"
                  checked={trackLevel === t.id}
                  onChange={() => setTrackLevel(t.id)}
                  className="mt-1 accent-amber-400"
                />
                <div>
                  <div className="text-sm font-bold text-emerald-50 inline-flex items-center gap-1.5">
                    <span>{t.label}</span>
                    {t.id === 'basic' && (
                      <Volume2 size={13} strokeWidth={1.75} className="text-emerald-400" />
                    )}
                  </div>
                  <div className="text-xs text-emerald-200/75">{t.desc}</div>
                </div>
              </label>
            ))}
          </div>
        </div>

        {/* Кому відкрити */}
        <div className="space-y-2.5 pt-3 border-t border-emerald-500/15">
          <div className="text-xs font-bold text-emerald-200/80">Кому відкрити тему</div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => { setScope('all'); setError(''); }}
              className={`inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold border transition ${
                scope === 'all'
                  ? 'bg-amber-400 text-[#060E0B] border-amber-300'
                  : 'bg-[#08130F] text-emerald-100 border-emerald-500/15 hover:border-emerald-500/30'
              }`}
            >
              <Users size={14} strokeWidth={1.75} />
              <span>Весь клас</span>
            </button>
            <button
              type="button"
              onClick={() => { setScope('selected'); setError(''); }}
              className={`inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold border transition ${
                scope === 'selected'
                  ? 'bg-amber-400 text-[#060E0B] border-amber-300'
                  : 'bg-[#08130F] text-emerald-100 border-emerald-500/15 hover:border-emerald-500/30'
              }`}
            >
              <Target size={14} strokeWidth={1.75} />
              <span>Обрані учні ({selectedIds.length})</span>
            </button>
          </div>

          {scope === 'selected' && (
            <div className="border border-emerald-500/15 rounded-xl bg-[#060E0B] p-3 max-h-48 overflow-y-auto space-y-1">
              {students.length === 0 ? (
                <p className="text-xs text-emerald-200/60">У цьому класі ще немає учнів.</p>
              ) : (
                students.map((st) => (
                  <label
                    key={st.id}
                    className="flex items-center gap-2.5 px-2 py-1.5 rounded-lg hover:bg-emerald-500/10 cursor-pointer text-sm text-emerald-50"
                  >
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(st.id)}
                      onChange={() => toggleStudent(st.id)}
                      className="rounded accent-amber-400"
                    />
                    <span>{st.display_name}</span>
                  </label>
                ))
              )}
            </div>
          )}
        </div>

        {error && (
          <div className="flex items-start gap-2 text-xs text-rose-200 bg-rose-950/60 border border-rose-500/30 rounded-xl p-3">
            <AlertCircle size={15} strokeWidth={1.75} className="text-rose-400 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-[#08130F] border border-emerald-500/15 hover:bg-emerald-500/10 text-xs font-semibold text-emerald-100 transition"
          >
            Скасувати
          </button>
          <button
            type="submit"
            disabled={busy}
            className="px-5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-[#060E0B] text-xs font-bold transition"
          >
            {busy ? 'Зберігаємо…' : 'Зберегти доступ'}
          </button>
        </div>
      </form>
    </div>
  );
}
