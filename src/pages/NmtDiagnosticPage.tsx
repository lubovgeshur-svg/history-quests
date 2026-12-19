import React, { useEffect, useMemo, useState } from 'react';
import {
  ChronoColKey,
  ERAS,
  MatchColKey,
  MatchRowKey,
  NMT_2027_QUESTIONS,
  NmtQuestion,
  scoreChronoUceqa,
  SingleLetter,
  toGrade12,
  toNmtScale,
  TOTAL_MAX_POINTS,
} from '../data/nmt2027Diagnostic';

type ScalePct = 100 | 130 | 160;
type ThemeMode = 'light' | 'dark';
type Screen = 'start' | 'test' | 'result';

type UserAnswer =
  | SingleLetter
  | Partial<Record<MatchRowKey, MatchColKey>>
  | (ChronoColKey | null)[]
  | number[];

const INITIAL_SECONDS = 600; // 10:00
const LS_THEME = 'clio_nmt_theme';
const LS_SCALE = 'clio_nmt_scale';

function loadPrefs(): { theme: ThemeMode; scale: ScalePct } {
  let theme: ThemeMode = 'light';
  let scale: ScalePct = 100;
  try {
    const t = window.localStorage.getItem(LS_THEME);
    if (t === 'dark' || t === 'light') theme = t;
    const s = Number(window.localStorage.getItem(LS_SCALE));
    if (s === 100 || s === 130 || s === 160) scale = s;
  } catch {
    // Ігноруємо обмеження localStorage
  }
  return { theme, scale };
}

function savePref(key: string, val: string) {
  try {
    window.localStorage.setItem(key, val);
  } catch {
    // Ігноруємо
  }
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function scoreQuestion(q: NmtQuestion, ans: UserAnswer | undefined): number {
  if (!ans) return 0;
  if (q.type === 'single') {
    return ans === q.correct ? 1 : 0;
  }
  if (q.type === 'matching') {
    const map = ans as Partial<Record<MatchRowKey, MatchColKey>>;
    let pts = 0;
    (['1', '2', '3', '4'] as MatchRowKey[]).forEach((rowKey) => {
      if (map[rowKey] && map[rowKey] === q.correct[rowKey]) pts += 1;
    });
    return pts;
  }
  if (q.type === 'chrono') {
    return scoreChronoUceqa(ans as (ChronoColKey | null)[], q.correctOrder);
  }
  if (q.type === 'multi3') {
    const picked = Array.isArray(ans) ? (ans as number[]) : [];
    return picked.filter((n) => q.correct.includes(n)).length;
  }
  return 0;
}

function hasAnyAnswer(q: NmtQuestion, ans: UserAnswer | undefined): boolean {
  if (!ans) return false;
  if (q.type === 'single') return typeof ans === 'string' && ans.length > 0;
  if (q.type === 'matching') return Object.keys(ans as object).length > 0;
  if (q.type === 'chrono') return (ans as (ChronoColKey | null)[]).some(Boolean);
  if (q.type === 'multi3') return (ans as number[]).length > 0;
  return false;
}

export default function NmtDiagnosticPage({ onGoHome }: { onGoHome: () => void }) {
  const initialPrefs = useMemo(() => loadPrefs(), []);
  const [theme, setTheme] = useState<ThemeMode>(initialPrefs.theme);
  const [scale, setScale] = useState<ScalePct>(initialPrefs.scale);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [screen, setScreen] = useState<Screen>('start');
  const [idx, setIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(INITIAL_SECONDS);
  const [paused, setPaused] = useState(false);

  const [answers, setAnswers] = useState<Record<number, UserAnswer>>({});
  const [checkedMap, setCheckedMap] = useState<Record<number, boolean>>({});
  const [hintOpenMap, setHintOpenMap] = useState<Record<number, boolean>>({});
  const [explOpenMap, setExplOpenMap] = useState<Record<number, boolean>>({});

  const q = NMT_2027_QUESTIONS[idx];
  const isChecked = Boolean(checkedMap[q.id]);
  const isHintOpen = Boolean(hintOpenMap[q.id]);
  const isExplOpen = Boolean(explOpenMap[q.id]);
  const curAns = answers[q.id];

  // Таймер зворотного відліку 10:00
  useEffect(() => {
    if (screen !== 'test' || paused || secondsLeft <= 0) return;
    const id = window.setInterval(() => {
      setSecondsLeft((s) => Math.max(0, s - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [screen, paused, secondsLeft]);

  // Відстеження виходу з повноекранного режиму
  useEffect(() => {
    const onFs = () => {
      try {
        setIsFullscreen(Boolean(document.fullscreenElement));
      } catch {
        setIsFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  function toggleTheme() {
    const next: ThemeMode = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    savePref(LS_THEME, next);
  }

  function changeScale(next: ScalePct) {
    setScale(next);
    savePref(LS_SCALE, String(next));
  }

  function toggleFullscreen() {
    try {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen?.();
      } else {
        document.exitFullscreen?.();
      }
    } catch {
      // Ігноруємо, якщо браузер блокує fullscreen
    }
  }

  function startTest() {
    setAnswers({});
    setCheckedMap({});
    setHintOpenMap({});
    setExplOpenMap({});
    setIdx(0);
    setSecondsLeft(INITIAL_SECONDS);
    setPaused(false);
    setScreen('test');
  }

  function checkCurrent() {
    if (checkedMap[q.id]) return;
    setCheckedMap((prev) => ({ ...prev, [q.id]: true }));
    // Пояснення НЕ відкриваємо автоматично — лише за кнопкою «Показати пояснення»
  }

  function finishAll() {
    // Позначаємо всі питання як перевірені для перегляду
    const allChecked: Record<number, boolean> = {};
    NMT_2027_QUESTIONS.forEach((item) => {
      allChecked[item.id] = true;
    });
    setCheckedMap(allChecked);
    setPaused(true);
    setScreen('result');
  }

  // Гарячі клавіші: ArrowLeft / ArrowRight, H (підказка), Enter (перевірити), E (пояснення)
  useEffect(() => {
    if (screen !== 'test') return;
    function onKeyDown(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setIdx((i) => Math.min(NMT_2027_QUESTIONS.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setIdx((i) => Math.max(0, i - 1));
      } else if (e.key === 'h' || e.key === 'H' || e.key === 'р' || e.key === 'Р') {
        if (!checkedMap[q.id]) {
          e.preventDefault();
          setHintOpenMap((prev) => ({ ...prev, [q.id]: !prev[q.id] }));
        }
      } else if (e.key === 'Enter') {
        if (!checkedMap[q.id] && hasAnyAnswer(q, answers[q.id])) {
          e.preventDefault();
          checkCurrent();
        }
      } else if (e.key === 'e' || e.key === 'E' || e.key === 'у' || e.key === 'У') {
        if (checkedMap[q.id]) {
          e.preventDefault();
          setExplOpenMap((prev) => ({ ...prev, [q.id]: !prev[q.id] }));
        }
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [screen, q, checkedMap, answers]);

  // Розрахунок підсумків і карти прогалин за 4 епохами
  const totalPoints = useMemo(
    () => NMT_2027_QUESTIONS.reduce((sum, item) => sum + scoreQuestion(item, answers[item.id]), 0),
    [answers]
  );

  const eraStats = useMemo(() => {
    return ERAS.map((era) => {
      const eraQs = NMT_2027_QUESTIONS.filter((item) => item.era === era);
      const max = eraQs.reduce((s, item) => s + item.maxPoints, 0);
      const earned = eraQs.reduce((s, item) => s + scoreQuestion(item, answers[item.id]), 0);
      const pct = max > 0 ? Math.round((earned / max) * 100) : 0;
      const status =
        pct >= 80
          ? { label: 'Сильна сторона', cls: 'bg-emerald-100 text-emerald-900 border-emerald-300', bar: 'bg-emerald-600' }
          : pct >= 50
            ? { label: 'Варто закріпити', cls: 'bg-amber-100 text-amber-900 border-amber-300', bar: 'bg-amber-500' }
            : { label: 'Зона росту', cls: 'bg-rose-100 text-rose-900 border-rose-300', bar: 'bg-rose-500' };
      return { era, earned, max, pct, status };
    });
  }, [answers]);

  const isDark = theme === 'dark';
  const rootCls = isDark
    ? 'bg-stone-950 text-stone-100'
    : 'bg-[#faf7f2] text-stone-900';
  const cardCls = isDark
    ? 'bg-stone-900 border-stone-700 text-stone-100'
    : 'bg-white border-[#e7e0d4] text-stone-900';
  const softCls = isDark
    ? 'bg-stone-800 border-stone-700 text-stone-200'
    : 'bg-[#f5efe6] border-[#e7e0d4] text-stone-800';
  const mutedText = isDark ? 'text-stone-400' : 'text-stone-500';

  const scaleFontSize = scale === 160 ? '1.32rem' : scale === 130 ? '1.14rem' : '1rem';

  // ===== СТАРТОВИЙ ЕКРАН =====
  if (screen === 'start') {
    return (
      <div className={`min-h-screen flex items-center justify-center p-4 sm:p-6 ${rootCls}`}>
        <div className={`w-full max-w-2xl rounded-3xl border p-6 sm:p-10 shadow-sm space-y-6 ${cardCls}`}>
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onGoHome}
              className={`text-xs sm:text-sm font-semibold hover:underline ${mutedText}`}
            >
              ← На головну Clio.UA
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className={`px-3 py-1.5 rounded-xl border text-xs font-bold ${softCls}`}
            >
              {isDark ? '☀️ Світла тема' : '🌙 Темна тема'}
            </button>
          </div>

          <div className="space-y-3">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-100 text-amber-950 text-xs font-extrabold border border-amber-300">
              <span>⚡</span>
              <span>Відкритий гостьовий доступ • Без реєстрації</span>
            </div>
            <h1 className="font-editorial text-2xl sm:text-4xl font-bold leading-tight">
              Відкрита діагностика НМТ-2027: Історія України за 10 хвилин
            </h1>
            <p className={`text-sm sm:text-base leading-relaxed ${mutedText}`}>
              Експрес-перевірка знань за всіма 4 офіційними форматами УЦОЯО: вибір 1 відповіді,
              відповідність («Бланк А»), хронологічна послідовність та вибір 3 з 7.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { v: '12', l: 'завдань' },
              { v: '22', l: 'тестові бали' },
              { v: '4', l: 'формати УЦОЯО' },
              { v: '10 хв', l: 'таймер' },
            ].map((item) => (
              <div key={item.l} className={`rounded-2xl border p-3.5 text-center ${softCls}`}>
                <div className="text-xl sm:text-2xl font-extrabold text-teal-700 dark:text-teal-400">
                  {item.v}
                </div>
                <div className={`text-xs mt-0.5 ${mutedText}`}>{item.l}</div>
              </div>
            ))}
          </div>

          <div className={`rounded-2xl border p-4 text-xs sm:text-sm space-y-1 ${softCls}`}>
            <div className="font-bold">Зручно для самоперевірки та класного проєктора:</div>
            <div className={mutedText}>
              • Масштаб 100% / 130% / 160%, світла й темна теми, повноекранний режим 16:9.
              <br />
              • Гарячі клавіші: <span className="font-mono">←/→</span> навігація, <span className="font-mono">H</span> підказка,{' '}
              <span className="font-mono">Enter</span> перевірити, <span className="font-mono">E</span> пояснення.
            </div>
          </div>

          <button
            type="button"
            onClick={startTest}
            className="w-full py-4 rounded-2xl bg-[#0f5c52] hover:bg-[#0b4740] text-white text-base sm:text-lg font-extrabold transition shadow-sm"
          >
            Почати діагностику →
          </button>
        </div>
      </div>
    );
  }

  // ===== ЕКРАН РЕЗУЛЬТАТІВ =====
  if (screen === 'result') {
    const nmtScore = toNmtScale(totalPoints);
    const grade12 = toGrade12(totalPoints);
    const elapsedSec = INITIAL_SECONDS - secondsLeft;

    return (
      <div className={`min-h-screen p-4 sm:p-6 ${rootCls}`}>
        <div className="max-w-3xl mx-auto space-y-5">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onGoHome}
              className={`text-xs sm:text-sm font-semibold hover:underline ${mutedText}`}
            >
              ← На головну Clio.UA
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className={`px-3 py-1.5 rounded-xl border text-xs font-bold ${softCls}`}
            >
              {isDark ? '☀️ Світла' : '🌙 Темна'}
            </button>
          </div>

          <div className={`rounded-3xl border p-6 sm:p-8 space-y-6 ${cardCls}`}>
            <div className="text-center space-y-2">
              <div className="text-4xl">📊</div>
              <h1 className="font-editorial text-2xl sm:text-3xl font-bold">
                Результати діагностики НМТ-2027
              </h1>
              <p className={`text-sm ${mutedText}`}>
                Витрачений час: <strong>{formatTime(elapsedSec)}</strong> із 10:00
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className={`rounded-2xl border p-4 text-center ${softCls}`}>
                <div className={`text-xs font-semibold ${mutedText}`}>Тестові бали</div>
                <div className="text-3xl font-extrabold mt-1">
                  {totalPoints} <span className={`text-base font-semibold ${mutedText}`}>/ {TOTAL_MAX_POINTS}</span>
                </div>
              </div>

              <div className="rounded-2xl border border-amber-300 bg-amber-50 text-amber-950 p-4 text-center">
                <div className="text-xs font-bold text-amber-800">Орієнтир НМТ (100–200)</div>
                <div className="text-3xl font-extrabold mt-1">
                  {nmtScore !== null ? nmtScore : 'Поріг не пройдено'}
                </div>
                {nmtScore === null && (
                  <div className="text-[11px] text-amber-800 mt-0.5">Потрібно мінімум 4 тестові бали</div>
                )}
              </div>

              <div className={`rounded-2xl border p-4 text-center ${softCls}`}>
                <div className={`text-xs font-semibold ${mutedText}`}>Шкільний орієнтир</div>
                <div className="text-3xl font-extrabold mt-1">
                  {grade12} <span className={`text-base font-semibold ${mutedText}`}>/ 12</span>
                </div>
              </div>
            </div>

            {/* Карта прогалин за 4 епохами */}
            <div className="space-y-3 pt-2 border-t border-black/10">
              <h2 className="font-editorial text-lg font-bold">Карта прогалин за 4 епохами</h2>
              <div className="space-y-3">
                {eraStats.map((e) => (
                  <div key={e.era} className={`rounded-2xl border p-4 space-y-2 ${softCls}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-sm sm:text-base">{e.era}</span>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono font-bold">
                          {e.earned}/{e.max} ({e.pct}%)
                        </span>
                        <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${e.status.cls}`}>
                          {e.status.label}
                        </span>
                      </div>
                    </div>
                    <div className="h-2.5 rounded-full bg-black/10 overflow-hidden">
                      <div className={`h-full rounded-full transition-all duration-500 ${e.status.bar}`} style={{ width: `${e.pct}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setIdx(0);
                  setScreen('test');
                }}
                className="px-5 py-3 rounded-2xl bg-[#0f5c52] hover:bg-[#0b4740] text-white text-sm font-bold transition"
              >
                Переглянути відповіді
              </button>
              <button
                type="button"
                onClick={startTest}
                className="px-5 py-3 rounded-2xl bg-amber-400 hover:bg-amber-500 text-stone-950 text-sm font-extrabold transition"
              >
                ↻ Пройти ще раз
              </button>
              <button
                type="button"
                onClick={onGoHome}
                className={`px-5 py-3 rounded-2xl border text-sm font-bold transition ${softCls}`}
              >
                На головну Clio.UA
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ===== ЕКРАН ТЕСТУ =====
  const earnedCur = isChecked ? scoreQuestion(q, curAns) : 0;
  const checkedCount = Object.keys(checkedMap).length;

  function setSingle(letter: SingleLetter) {
    if (isChecked) return;
    setAnswers((prev) => ({ ...prev, [q.id]: letter }));
  }

  function setMatchingCell(rowKey: MatchRowKey, colKey: MatchColKey) {
    if (isChecked) return;
    setAnswers((prev) => {
      const current = { ...((prev[q.id] as Partial<Record<MatchRowKey, MatchColKey>>) || {}) };
      if (current[rowKey] === colKey) {
        delete current[rowKey];
      } else {
        // 1-до-1 унікальність: звільняємо цю літеру, якщо вона була обрана в іншому рядку
        (['1', '2', '3', '4'] as MatchRowKey[]).forEach((r) => {
          if (current[r] === colKey) delete current[r];
        });
        current[rowKey] = colKey;
      }
      return { ...prev, [q.id]: current };
    });
  }

  function setChronoCell(posIdx: number, letter: ChronoColKey) {
    if (isChecked) return;
    setAnswers((prev) => {
      const current: (ChronoColKey | null)[] = Array.isArray(prev[q.id])
        ? [...(prev[q.id] as (ChronoColKey | null)[])]
        : [null, null, null, null];
      if (current[posIdx] === letter) {
        current[posIdx] = null;
      } else {
        // 1-до-1 унікальність у сітці хронології
        for (let i = 0; i < 4; i++) {
          if (current[i] === letter) current[i] = null;
        }
        current[posIdx] = letter;
      }
      return { ...prev, [q.id]: current };
    });
  }

  function toggleMulti3(num: number) {
    if (isChecked) return;
    setAnswers((prev) => {
      const current = Array.isArray(prev[q.id]) ? [...(prev[q.id] as number[])] : [];
      if (current.includes(num)) {
        return { ...prev, [q.id]: current.filter((n) => n !== num) };
      }
      if (current.length >= 3) return prev;
      return { ...prev, [q.id]: [...current, num].sort((a, b) => a - b) };
    });
  }

  return (
    <div className={`min-h-screen flex flex-col overflow-x-hidden ${rootCls}`}>
      {/* Верхня панель для учня та проєктора 16:9 */}
      <header className={`sticky top-0 z-30 border-b backdrop-blur ${isDark ? 'bg-stone-950/95 border-stone-800' : 'bg-[#fffdf9]/95 border-[#e7e0d4]'}`}>
        <div className="max-w-5xl mx-auto px-3 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onGoHome}
              className={`text-xs font-semibold hover:underline ${mutedText}`}
            >
              ← Clio.UA
            </button>
            <span className="text-xs sm:text-sm font-extrabold">НМТ-2027 • {idx + 1}/12</span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {/* Таймер 10:00 */}
            <div className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-xs font-mono font-extrabold ${
              secondsLeft <= 60 ? 'bg-rose-50 border-rose-300 text-rose-800' : softCls
            }`}>
              <span>⏱ {formatTime(secondsLeft)}</span>
              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                title={paused ? 'Продовжити таймер' : 'Пауза'}
                className="px-1.5 py-0.5 rounded-lg bg-black/10 hover:bg-black/20 text-[11px]"
              >
                {paused ? '▶' : '⏸'}
              </button>
            </div>

            {/* Масштаб 100% / 130% / 160% */}
            <div className={`inline-flex p-0.5 rounded-xl border ${softCls}`}>
              {([100, 130, 160] as ScalePct[]).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => changeScale(s)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-bold transition ${
                    scale === s ? 'bg-[#0f5c52] text-white' : 'opacity-70 hover:opacity-100'
                  }`}
                >
                  {s}%
                </button>
              ))}
            </div>

            {/* Світла / Темна тема */}
            <button
              type="button"
              onClick={toggleTheme}
              title="Перемкнути тему"
              className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold ${softCls}`}
            >
              {isDark ? '☀️' : '🌙'}
            </button>

            {/* Повний екран */}
            <button
              type="button"
              onClick={toggleFullscreen}
              title="На весь екран"
              className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold ${softCls}`}
            >
              {isFullscreen ? '⤢ Вийти' : '⛶ Екран'}
            </button>
          </div>
        </div>

        {/* Смуга швидкої навігації 1..12 */}
        <div className="max-w-5xl mx-auto px-3 sm:px-5 pb-2.5">
          <div className="grid grid-cols-12 gap-1">
            {NMT_2027_QUESTIONS.map((item, i) => {
              const done = Boolean(checkedMap[item.id]);
              const pts = done ? scoreQuestion(item, answers[item.id]) : 0;
              const isCur = i === idx;
              let dotCls = isDark ? 'bg-stone-800 text-stone-300' : 'bg-[#ede5d8] text-stone-700';
              if (done) {
                dotCls =
                  pts === item.maxPoints
                    ? 'bg-emerald-600 text-white'
                    : pts > 0
                      ? 'bg-amber-500 text-stone-950'
                      : 'bg-rose-500 text-white';
              }
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setIdx(i)}
                  className={`h-7 rounded-lg text-[11px] font-extrabold transition ${dotCls} ${
                    isCur ? 'ring-2 ring-amber-400 scale-105' : 'opacity-85 hover:opacity-100'
                  }`}
                >
                  {item.id}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Основна картка завдання з масштабуванням без горизонтального скролу */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-3 sm:px-5 py-5 space-y-4">
        {secondsLeft === 0 && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 text-amber-950 p-3.5 flex flex-wrap items-center justify-between gap-2 text-sm">
            <span>⏱ Час (10:00) вичерпано! Можеш спокійно переглянути відповіді або завершити діагностику.</span>
            <button
              type="button"
              onClick={finishAll}
              className="px-4 py-1.5 rounded-xl bg-[#0f5c52] text-white text-xs font-bold"
            >
              Переглянути підсумок →
            </button>
          </div>
        )}

        <div
          className={`rounded-3xl border p-5 sm:p-7 space-y-5 ${cardCls}`}
          style={{ fontSize: scaleFontSize }}
        >
          {/* Метадані питання */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full bg-teal-900/10 text-teal-800 dark:bg-teal-900/40 dark:text-teal-200 font-bold">
                Завдання {q.id} • {q.era}
              </span>
              <span className={`px-2.5 py-0.5 rounded-full border font-semibold ${softCls}`}>
                {q.type === 'single' && 'Вибір 1 з 4 (1 бал)'}
                {q.type === 'matching' && 'Відповідність 1–4 × А–Д (до 4 б.)'}
                {q.type === 'chrono' && 'Хронологія 1–4 × А–Г (до 3 б.)'}
                {q.type === 'multi3' && 'Вибір 3 з 7 (до 3 б.)'}
              </span>
            </div>
            {isChecked && (
              <span className={`px-3 py-1 rounded-full font-extrabold text-xs ${
                earnedCur === q.maxPoints
                  ? 'bg-emerald-100 text-emerald-900'
                  : earnedCur > 0
                    ? 'bg-amber-100 text-amber-900'
                    : 'bg-rose-100 text-rose-900'
              }`}>
                Бал: {earnedCur} / {q.maxPoints}
              </span>
            )}
          </div>

          {/* Текст завдання */}
          <h2 className="font-editorial font-bold leading-snug text-[1.15em]">{q.text}</h2>

          {/* ФОРМАТ 1: Single (А–Г) */}
          {q.type === 'single' && (
            <div className="space-y-2.5">
              {q.options.map((opt) => {
                const chosen = curAns === opt.k;
                const isRight = opt.k === q.correct;
                let cls = isDark
                  ? 'bg-stone-800 border-stone-700 hover:border-teal-500'
                  : 'bg-white border-[#e7e0d4] hover:border-teal-700 hover:bg-[#faf6ef]';
                if (isChecked) {
                  if (isRight) cls = 'bg-emerald-50 border-emerald-500 text-emerald-950 font-bold';
                  else if (chosen) cls = 'bg-rose-50 border-rose-400 text-rose-950';
                  else cls = isDark ? 'bg-stone-900 border-stone-800 opacity-50' : 'bg-stone-50 border-stone-200 opacity-55';
                } else if (chosen) {
                  cls = 'bg-[#0f5c52] border-[#0f5c52] text-white font-bold';
                }
                return (
                  <button
                    key={opt.k}
                    type="button"
                    disabled={isChecked}
                    onClick={() => setSingle(opt.k)}
                    className={`w-full text-left px-4 py-3 rounded-2xl border flex items-start gap-3 transition ${cls}`}
                  >
                    <span className="font-extrabold shrink-0">{opt.k}.</span>
                    <span className="leading-snug">{opt.t}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* ФОРМАТ 2: Matching (Бланк А 1–4 × А–Д) */}
          {q.type === 'matching' && (
            <div className="space-y-5">
              <div className="grid md:grid-cols-2 gap-4">
                <div className={`rounded-2xl border p-4 space-y-2 ${softCls}`}>
                  <div className="text-xs font-extrabold uppercase opacity-70">Завдання (1–4)</div>
                  {q.rows.map((r) => (
                    <div key={r.n} className="leading-snug">
                      <strong className="mr-1.5">{r.n}.</strong>
                      <span>{r.t}</span>
                    </div>
                  ))}
                </div>
                <div className={`rounded-2xl border p-4 space-y-2 ${softCls}`}>
                  <div className="text-xs font-extrabold uppercase opacity-70">Варіанти (А–Д)</div>
                  {q.cols.map((c) => (
                    <div key={c.k} className="leading-snug">
                      <strong className="mr-1.5">{c.k}.</strong>
                      <span>{c.t}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Інтерактивна сітка «Бланк А» */}
              <div className={`rounded-2xl border p-4 space-y-2 ${softCls}`}>
                <div className="text-xs font-extrabold uppercase opacity-75">
                  Бланк А — позначте відповідність (1-до-1)
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full max-w-md border-collapse text-center">
                    <thead>
                      <tr>
                        <th className="p-2 text-xs opacity-60">№</th>
                        {q.cols.map((c) => (
                          <th key={c.k} className="p-2 font-extrabold">{c.k}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {q.rows.map((r) => {
                        const ansMap = (curAns as Partial<Record<MatchRowKey, MatchColKey>>) || {};
                        const chosenCol = ansMap[r.n];
                        const correctCol = q.correct[r.n];
                        return (
                          <tr key={r.n}>
                            <td className="p-1.5 font-extrabold">{r.n}</td>
                            {q.cols.map((c) => {
                              const selected = chosenCol === c.k;
                              const isRightCell = isChecked && correctCol === c.k;
                              const isWrongSelected = isChecked && selected && correctCol !== c.k;
                              let cellCls = isDark
                                ? 'bg-stone-900 border-stone-600 hover:border-teal-400'
                                : 'bg-white border-stone-300 hover:border-teal-700';
                              if (isRightCell) cellCls = 'bg-emerald-500 border-emerald-600 text-white';
                              else if (isWrongSelected) cellCls = 'bg-rose-500 border-rose-600 text-white';
                              else if (selected) cellCls = 'bg-[#0f5c52] border-[#0f5c52] text-white';
                              return (
                                <td key={c.k} className="p-1.5">
                                  <button
                                    type="button"
                                    disabled={isChecked}
                                    onClick={() => setMatchingCell(r.n, c.k)}
                                    aria-label={`Рядок ${r.n}, варіант ${c.k}`}
                                    className={`w-10 h-10 rounded-xl border-2 font-extrabold transition inline-flex items-center justify-center ${cellCls}`}
                                  >
                                    {selected || isRightCell ? '✕' : ''}
                                  </button>
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ФОРМАТ 3: Chrono (Бланк А 1–4 × А–Г) */}
          {q.type === 'chrono' && (
            <div className="space-y-5">
              <div className={`rounded-2xl border p-4 space-y-2 ${softCls}`}>
                <div className="text-xs font-extrabold uppercase opacity-70">Події (А–Г)</div>
                {q.events.map((ev) => (
                  <div key={ev.k} className="leading-snug">
                    <strong className="mr-1.5">{ev.k}.</strong>
                    <span>{ev.t}</span>
                  </div>
                ))}
              </div>

              <div className={`rounded-2xl border p-4 space-y-2 ${softCls}`}>
                <div className="text-xs font-extrabold uppercase opacity-75">
                  Бланк А — хронологічний порядок (1 — найдавніша, 4 — найпізніша)
                </div>
                <table className="w-full max-w-sm border-collapse text-center">
                  <thead>
                    <tr>
                      <th className="p-2 text-xs opacity-60">Поз.</th>
                      {q.events.map((ev) => (
                        <th key={ev.k} className="p-2 font-extrabold">{ev.k}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {[0, 1, 2, 3].map((posIdx) => {
                      const arr = Array.isArray(curAns) ? (curAns as (ChronoColKey | null)[]) : [null, null, null, null];
                      const chosen = arr[posIdx];
                      const correctKey = q.correctOrder[posIdx];
                      return (
                        <tr key={posIdx}>
                          <td className="p-1.5 font-extrabold">{posIdx + 1}</td>
                          {q.events.map((ev) => {
                            const selected = chosen === ev.k;
                            const isRightCell = isChecked && correctKey === ev.k;
                            const isWrongSelected = isChecked && selected && correctKey !== ev.k;
                            let cellCls = isDark
                              ? 'bg-stone-900 border-stone-600 hover:border-teal-400'
                              : 'bg-white border-stone-300 hover:border-teal-700';
                            if (isRightCell) cellCls = 'bg-emerald-500 border-emerald-600 text-white';
                            else if (isWrongSelected) cellCls = 'bg-rose-500 border-rose-600 text-white';
                            else if (selected) cellCls = 'bg-[#0f5c52] border-[#0f5c52] text-white';
                            return (
                              <td key={ev.k} className="p-1.5">
                                <button
                                  type="button"
                                  disabled={isChecked}
                                  onClick={() => setChronoCell(posIdx, ev.k)}
                                  aria-label={`Позиція ${posIdx + 1}, подія ${ev.k}`}
                                  className={`w-10 h-10 rounded-xl border-2 font-extrabold transition inline-flex items-center justify-center ${cellCls}`}
                                >
                                  {selected || isRightCell ? '✕' : ''}
                                </button>
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ФОРМАТ 4: Multi3 (3 з 7) */}
          {q.type === 'multi3' && (
            <div className="space-y-2.5">
              <div className={`text-xs font-bold ${mutedText}`}>
                Обрано: {Array.isArray(curAns) ? (curAns as number[]).length : 0} / 3
              </div>
              {q.options.map((opt) => {
                const pickedArr = Array.isArray(curAns) ? (curAns as number[]) : [];
                const selected = pickedArr.includes(opt.n);
                const isRight = q.correct.includes(opt.n);
                let cls = isDark
                  ? 'bg-stone-800 border-stone-700 hover:border-teal-500'
                  : 'bg-white border-[#e7e0d4] hover:border-teal-700 hover:bg-[#faf6ef]';
                if (isChecked) {
                  if (isRight) cls = 'bg-emerald-50 border-emerald-500 text-emerald-950 font-bold';
                  else if (selected) cls = 'bg-rose-50 border-rose-400 text-rose-950';
                  else cls = isDark ? 'bg-stone-900 border-stone-800 opacity-50' : 'bg-stone-50 border-stone-200 opacity-55';
                } else if (selected) {
                  cls = 'bg-[#0f5c52] border-[#0f5c52] text-white font-bold';
                }
                return (
                  <button
                    key={opt.n}
                    type="button"
                    disabled={isChecked || (!selected && pickedArr.length >= 3)}
                    onClick={() => toggleMulti3(opt.n)}
                    className={`w-full text-left px-4 py-3 rounded-2xl border flex items-start gap-3 transition disabled:opacity-45 ${cls}`}
                  >
                    <span className="font-extrabold shrink-0">{opt.n}.</span>
                    <span className="leading-snug">{opt.t}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Педагогічна панель дій: Підказка / Перевірити / Пояснення (не відкривається автоматично!) */}
          <div className="pt-3 border-t border-black/10 space-y-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              {!isChecked ? (
                <>
                  <button
                    type="button"
                    onClick={() => setHintOpenMap((prev) => ({ ...prev, [q.id]: !prev[q.id] }))}
                    className="px-4 py-2.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950 text-xs sm:text-sm font-bold transition"
                  >
                    💡 {isHintOpen ? 'Сховати підказку' : 'Підказка (за потреби)'}
                  </button>
                  <button
                    type="button"
                    disabled={!hasAnyAnswer(q, curAns)}
                    onClick={checkCurrent}
                    className="px-6 py-2.5 rounded-xl bg-[#0f5c52] hover:bg-[#0b4740] disabled:opacity-40 text-white text-xs sm:text-sm font-extrabold transition shadow-sm"
                  >
                    ✓ Перевірити відповідь
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setExplOpenMap((prev) => ({ ...prev, [q.id]: !prev[q.id] }))}
                    className="px-4 py-2.5 rounded-xl border border-teal-400 bg-teal-50 hover:bg-teal-100 text-teal-950 text-xs sm:text-sm font-bold transition"
                  >
                    📖 {isExplOpen ? 'Сховати пояснення' : 'Показати пояснення'}
                  </button>
                  {idx < NMT_2027_QUESTIONS.length - 1 ? (
                    <button
                      type="button"
                      onClick={() => setIdx((i) => i + 1)}
                      className="px-6 py-2.5 rounded-xl bg-[#0f5c52] hover:bg-[#0b4740] text-white text-xs sm:text-sm font-extrabold transition"
                    >
                      Наступне завдання →
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={finishAll}
                      className="px-6 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-500 text-stone-950 text-xs sm:text-sm font-extrabold transition"
                    >
                      📊 Завершити і показати результат
                    </button>
                  )}
                </>
              )}
            </div>

            {!isChecked && isHintOpen && (
              <div className="p-4 rounded-2xl border border-amber-300 bg-amber-50 text-amber-950 text-xs sm:text-sm">
                <strong>💡 Підказка:</strong> {q.hint}
              </div>
            )}

            {isChecked && isExplOpen && (
              <div className="p-4 rounded-2xl border border-teal-300 bg-teal-50 text-teal-950 text-xs sm:text-sm leading-relaxed">
                <strong>📖 Пояснення:</strong> {q.explanation}
              </div>
            )}
          </div>
        </div>

        {/* Нижня навігація */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            disabled={idx === 0}
            onClick={() => setIdx((i) => Math.max(0, i - 1))}
            className={`px-4 py-2.5 rounded-xl border text-xs sm:text-sm font-bold disabled:opacity-35 ${softCls}`}
          >
            ← Попереднє
          </button>

          <button
            type="button"
            onClick={finishAll}
            className={`px-4 py-2.5 rounded-xl border text-xs sm:text-sm font-bold ${softCls}`}
          >
            Завершити ({checkedCount}/12)
          </button>

          <button
            type="button"
            disabled={idx >= NMT_2027_QUESTIONS.length - 1}
            onClick={() => setIdx((i) => Math.min(NMT_2027_QUESTIONS.length - 1, i + 1))}
            className={`px-4 py-2.5 rounded-xl border text-xs sm:text-sm font-bold disabled:opacity-35 ${softCls}`}
          >
            Наступне →
          </button>
        </div>
      </main>
    </div>
  );
}
