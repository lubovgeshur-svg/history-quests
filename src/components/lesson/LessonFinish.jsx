import { useEffect, useState } from 'react';
import confetti from 'canvas-confetti';

const REFLECTIONS = [
  { key: 'easy', emoji: '🟢', label: 'Легко, можу пояснити другу', cls: 'border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-950' },
  { key: 'practice', emoji: '🟡', label: 'Зрозумів, але ще потренуюсь', cls: 'border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950' },
  { key: 'help', emoji: '🟠', label: 'Потрібна підказка вчителя', cls: 'border-orange-300 bg-orange-50 hover:bg-orange-100 text-orange-950' },
];

export default function LessonFinish({ title, quizPct, badge, savedReflection, onSelectReflection, onBack }) {
  const [picked, setPicked] = useState(savedReflection || null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    try {
      confetti({ particleCount: 90, spread: 75, origin: { y: 0.65 } });
    } catch {
      // Ігноруємо помилки canvas у headless-середовищі
    }
  }, []);

  async function choose(key) {
    setPicked(key);
    setSaving(true);
    await onSelectReflection(key);
    setSaving(false);
  }

  return (
    <div className="warm-card p-6 sm:p-8 text-center space-y-6">
      <div className="space-y-2">
        <div className="text-5xl">🏆</div>
        <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-stone-900">
          Урок пройдено!
        </h1>
        <p className="text-sm text-stone-500">{title}</p>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3">
        <div className="px-5 py-3 rounded-2xl bg-[#faf6ef] border border-line">
          <div className="text-xs text-stone-500">Результат</div>
          <div className="text-3xl font-extrabold text-teal-900">{quizPct}%</div>
        </div>
        <div className="px-5 py-3 rounded-2xl bg-amber-50 border border-amber-200">
          <div className="text-xs text-amber-800">Твій мікробейдж</div>
          <div className="text-base sm:text-lg font-extrabold text-amber-950">{badge}</div>
        </div>
      </div>

      {/* 1-клікова формувальна рефлексія */}
      <div className="pt-2 border-t border-line space-y-3 text-left max-w-md mx-auto">
        <div className="text-sm font-bold text-stone-800 text-center">
          Як тобі сьогоднішня тема? (натисни 1 кнопку)
        </div>
        <div className="space-y-2.5">
          {REFLECTIONS.map((r) => {
            const active = picked === r.key;
            return (
              <button
                key={r.key}
                type="button"
                disabled={saving}
                onClick={() => choose(r.key)}
                className={`w-full px-4 py-3.5 rounded-2xl border text-left text-sm font-bold flex items-center justify-between gap-3 transition ${r.cls} ${
                  active ? 'ring-2 ring-teal-700 scale-[1.01]' : ''
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <span className="text-lg">{r.emoji}</span>
                  <span>{r.label}</span>
                </span>
                {active && <span className="text-xs font-extrabold text-teal-800">✓ Збережено</span>}
              </button>
            );
          })}
        </div>
      </div>

      <div className="pt-2">
        <button
          type="button"
          onClick={onBack}
          className="px-6 py-3 rounded-2xl bg-teal-800 hover:bg-teal-900 text-white text-sm font-bold transition shadow-sm"
        >
          ← Повернутися до карти тем
        </button>
      </div>
    </div>
  );
}
