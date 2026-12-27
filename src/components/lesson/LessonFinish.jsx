import { useEffect, useState } from 'react';
import confetti from 'canvas-confetti';
import ClioMascot from '../ClioMascot';
import { playFanfare } from '../../lib/sfx';
import { calculateGrade12, getGradeTone } from '../../lib/grading';

const REFLECTIONS = [
  { key: 'easy', emoji: '🟢', label: 'Легко, можу пояснити другу', cls: 'border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-950' },
  { key: 'practice', emoji: '🟡', label: 'Зрозумів, але ще потренуюсь', cls: 'border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950' },
  { key: 'help', emoji: '🟠', label: 'Потрібна підказка вчителя', cls: 'border-orange-300 bg-orange-50 hover:bg-orange-100 text-orange-950' },
];

export default function LessonFinish({
  title,
  quizPct,
  grade12 = null,
  badge,
  maxCombo = 0,
  sfxEnabled = true,
  savedReflection,
  elevationResult,
  onStartRematch,
  onSelectReflection,
  onBack,
}) {
  const [picked, setPicked] = useState(savedReflection || null);
  const [saving, setSaving] = useState(false);

  const finalGrade12 =
    grade12 !== null && grade12 !== undefined ? Number(grade12) : calculateGrade12(quizPct, 100);
  const gradeTone = getGradeTone(finalGrade12);

  useEffect(() => {
    playFanfare(sfxEnabled);
    try {
      confetti({ particleCount: 95, spread: 80, origin: { y: 0.62 } });
      setTimeout(() => {
        confetti({ particleCount: 55, spread: 100, origin: { y: 0.55 } });
      }, 320);
    } catch {
      // Ігноруємо помилки canvas
    }
  }, []);

  async function choose(key) {
    setPicked(key);
    setSaving(true);
    await onSelectReflection(key);
    setSaving(false);
  }

  return (
    <div className="clio-card p-6 sm:p-8 text-center space-y-6">
      <div className="flex justify-center">
        <ClioMascot
          type="owl"
          mood="celebrate"
          size={88}
          compact
          name="Совеня Кліо"
          speech="Ура! Усі 4 портали уроку пройдено — пишаюся тобою!"
        />
      </div>

      <div className="space-y-1">
        <h1 className="font-editorial text-2xl sm:text-3xl font-bold">Урок пройдено!</h1>
        <p className="text-sm opacity-70">{title}</p>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3">
        {finalGrade12 !== null && (
          <div className={`px-5 py-3 rounded-2xl border-2 shadow-sm ${gradeTone.badgeCls}`}>
            <div className="text-xs font-semibold opacity-85">Твоя оцінка</div>
            <div className="text-3xl font-extrabold font-mono leading-tight">
              {finalGrade12} / 12
            </div>
            <div className="text-[11px] font-semibold opacity-85">{gradeTone.label} рівень</div>
          </div>
        )}
        <div className="clio-card-soft px-5 py-3">
          <div className="text-xs opacity-70">Точність</div>
          <div className="text-3xl font-extrabold font-mono">{quizPct}%</div>
        </div>
        <div className="px-5 py-3 rounded-2xl bg-amber-50 border-2 border-amber-300 text-amber-950 animate-combo shadow-sm">
          <div className="text-xs text-amber-800 font-semibold">Твій мікробейдж</div>
          <div className="text-base sm:text-lg font-extrabold">{badge}</div>
        </div>
        {maxCombo >= 2 && (
          <div className="px-4 py-3 rounded-2xl bg-orange-50 border border-orange-200 text-orange-900">
            <div className="text-xs opacity-75">Макс. комбо</div>
            <div className="text-2xl font-extrabold">🔥 x{maxCombo}</div>
          </div>
        )}
      </div>

      {/* Нарахована висота, бейдж чесності та 24-годинне право на реванш */}
      {elevationResult && (
        <div className="clio-card-soft p-4 max-w-md mx-auto space-y-3">
          {elevationResult.loading ? (
            <p className="text-xs opacity-75">Нараховуємо висоту сходження…</p>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-teal-50 border border-teal-200 text-teal-900 text-sm font-extrabold font-mono">
                  🏔 +{elevationResult.awardedMeters} м до висоти
                </span>
                {elevationResult.honestyInfo && (
                  <span
                    className={`inline-flex items-center gap-1 px-3 py-1 rounded-full border text-xs font-bold ${elevationResult.honestyInfo.badgeClass}`}
                  >
                    <span>{elevationResult.honestyInfo.icon}</span>
                    <span>{elevationResult.honestyInfo.label}</span>
                  </span>
                )}
              </div>
              {elevationResult.isRematch && (
                <p className="text-[11px] opacity-75">
                  Реванш зараховано: додано лише позитивний приріст метрів (висота не зменшується).
                </p>
              )}
              {quizPct < 100 && elevationResult.rematchAvailable && onStartRematch && (
                <div className="pt-1 space-y-1">
                  <button
                    type="button"
                    onClick={onStartRematch}
                    className="w-full py-2.5 px-4 rounded-xl bg-amber-400 hover:bg-amber-500 text-stone-950 text-xs sm:text-sm font-extrabold transition shadow-sm"
                  >
                    ⚔️ Право на реванш (24 год)
                  </button>
                  <p className="text-[11px] opacity-70">
                    Покращи результат — додамо різницю метрів, висота ніколи не зменшується.
                  </p>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* 1-клікова формувальна рефлексія */}
      <div className="pt-3 border-t border-black/10 space-y-3 text-left max-w-md mx-auto">
        <div className="text-sm font-bold text-center">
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
          className="px-6 py-3 rounded-2xl clio-accent-btn text-sm font-bold transition shadow-sm"
        >
          ← Повернутися до карти тем
        </button>
      </div>
    </div>
  );
}
