import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import {
  clearStudentSession,
  getCodeFromUrl,
  hashPin,
  saveStudentSession,
} from '../lib/clioSession';
import WarmupsSection from './WarmupsSection';

const MAX_FAILED_ATTEMPTS = 3;
const LOCK_MINUTES = 5;

function formatLockRemaining(isoString) {
  if (!isoString) return null;
  const diffMs = new Date(isoString).getTime() - Date.now();
  if (diffMs <= 0) return null;
  const mins = Math.ceil(diffMs / 60000);
  return mins === 1 ? '1 хвилину' : `${mins} хв`;
}

export default function StudentJoinPage({ onJoined, onTeacherLogin, onGoLiveJoin, onGoNmt, onOpenWarmup }) {
  const [step, setStep] = useState(1); // 1 = код класу, 2 = вибір учня + прихований 4-значний PIN
  const [codeInput, setCodeInput] = useState('');
  const [classInfo, setClassInfo] = useState(null);
  const [students, setStudents] = useState([]);

  const [mode, setMode] = useState('list'); // 'list' | 'existing' | 'new'
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [newName, setNewName] = useState('');

  // Прихований 4-значний PIN та подвійний ввід для створення PIN
  const [pin, setPin] = useState('');
  const [firstPin, setFirstPin] = useState(''); // коли задаємо PIN вперше (етап підтвердження)
  const [rememberDevice, setRememberDevice] = useState(true);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function lookupClass(rawCode) {
    const clean = (rawCode || '').toUpperCase().trim();
    if (!clean) {
      setError('Введи код класу.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const { data: cls, error: clsErr } = await supabase
        .from('clio_classes')
        .select('id, name, grade, subject, join_code')
        .eq('join_code', clean)
        .maybeSingle();

      if (clsErr) throw clsErr;
      if (!cls) {
        setError(`Клас із кодом «${clean}» не знайдено. Перевір цифри.`);
        return;
      }

      // НІКОЛИ не запитуємо pin_hash у публічному списку класу!
      const { data: stList, error: stErr } = await supabase
        .from('clio_students')
        .select('id, class_id, display_name, pin_set, pin_locked_until, session_version')
        .eq('class_id', cls.id)
        .order('display_name');

      if (stErr) throw stErr;

      setClassInfo(cls);
      setStudents(stList || []);
      setMode('list');
      setSelectedStudent(null);
      setPin('');
      setFirstPin('');
      setNewName('');
      setStep(2);
    } catch (e) {
      setError(e.message || 'Не вдалося перевірити код класу.');
    } finally {
      setBusy(false);
    }
  }

  // Якщо прийшли за QR-посиланням /join?code=XXXX — підставляємо код і відкриваємо Крок 2
  useEffect(() => {
    const urlCode = getCodeFromUrl();
    if (urlCode) {
      setCodeInput(urlCode);
      lookupClass(urlCode);
    }
  }, []);

  const isSettingNewPin =
    mode === 'new' || (mode === 'existing' && selectedStudent && !selectedStudent.pin_set);

  const lockText =
    mode === 'existing' && selectedStudent
      ? formatLockRemaining(selectedStudent.pin_locked_until)
      : null;

  function pressDigit(d) {
    if (busy || lockText) return;
    setError('');
    setPin((prev) => (prev.length < 4 ? prev + d : prev));
  }

  function backspacePin() {
    if (busy) return;
    setError('');
    setPin((prev) => prev.slice(0, -1));
  }

  function clearPin() {
    if (busy) return;
    setPin('');
    setError('');
  }

  // Підтримка введення 4 цифр із фізичної клавіатури
  useEffect(() => {
    if (step !== 2 || mode === 'list') return;
    function onKey(e) {
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        pressDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        backspacePin();
      } else if (e.key === 'Enter' && pin.length === 4) {
        e.preventDefault();
        handlePinSubmit();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  function finishLogin(student) {
    const sessionData = {
      studentId: student.id,
      displayName: student.display_name,
      classId: classInfo.id,
      className: classInfo.name,
      grade: classInfo.grade,
      subject: classInfo.subject,
      joinCode: classInfo.join_code,
      sessionVersion: Number(student.session_version ?? 1),
    };
    if (rememberDevice) {
      saveStudentSession(sessionData);
    } else {
      clearStudentSession();
    }
    onJoined(sessionData);
  }

  async function handlePinSubmit() {
    if (pin.length !== 4) {
      setError('Введи рівно 4 цифри PIN.');
      return;
    }
    setError('');

    // 1. Встановлення нового PIN (новий учень або після скидання вчителем) — подвійний ввід
    if (isSettingNewPin) {
      if (mode === 'new' && newName.trim().length < 2) {
        setError('Спочатку впиши своє ім’я (хоча б 2 літери).');
        return;
      }

      if (!firstPin) {
        setFirstPin(pin);
        setPin('');
        return;
      }

      if (firstPin !== pin) {
        setError('PIN-коди не збігаються. Придумай 4 цифри ще раз.');
        setFirstPin('');
        setPin('');
        return;
      }

      setBusy(true);
      try {
        if (mode === 'new') {
          const cleanName = newName.trim();
          const { data: created, error: insErr } = await supabase
            .from('clio_students')
            .insert({
              class_id: classInfo.id,
              display_name: cleanName,
              emoji_pin: '',
              pin_set: false,
              pin_failed_attempts: 0,
              pin_locked_until: null,
              session_version: 1,
            })
            .select('id, class_id, display_name, session_version')
            .single();

          if (insErr) throw insErr;

          const hashed = await hashPin(created.id, pin);
          const { error: updErr } = await supabase
            .from('clio_students')
            .update({
              pin_hash: hashed,
              pin_set: true,
              pin_failed_attempts: 0,
              pin_locked_until: null,
            })
            .eq('id', created.id);

          if (updErr) throw updErr;
          finishLogin(created);
          return;
        }

        if (mode === 'existing' && selectedStudent) {
          const hashed = await hashPin(selectedStudent.id, pin);
          const { data: updated, error: updErr } = await supabase
            .from('clio_students')
            .update({
              pin_hash: hashed,
              pin_set: true,
              pin_failed_attempts: 0,
              pin_locked_until: null,
            })
            .eq('id', selectedStudent.id)
            .select('id, class_id, display_name, session_version')
            .single();

          if (updErr) throw updErr;
          finishLogin(updated);
          return;
        }
      } catch (e) {
        setError(e.message || 'Не вдалося зберегти PIN.');
      } finally {
        setBusy(false);
      }
      return;
    }

    // 2. Перевірка існуючого PIN (точковий запит по id одного учня + анти-перебір)
    if (mode === 'existing' && selectedStudent) {
      setBusy(true);
      try {
        const { data: fresh, error: fErr } = await supabase
          .from('clio_students')
          .select('id, class_id, display_name, pin_hash, pin_set, pin_failed_attempts, pin_locked_until, session_version')
          .eq('id', selectedStudent.id)
          .single();

        if (fErr) throw fErr;

        // Перевірка активного блокування (5 хвилин після 3 невдалих спроб)
        const activeLock = formatLockRemaining(fresh.pin_locked_until);
        if (activeLock) {
          setSelectedStudent((prev) => ({ ...prev, pin_locked_until: fresh.pin_locked_until }));
          setError(`Вхід у цей профіль тимчасово заблоковано на ${activeLock}. Попроси вчителя скинути PIN.`);
          setPin('');
          setBusy(false);
          return;
        }

        // Якщо вчитель щойно скинув PIN
        if (!fresh.pin_set || !fresh.pin_hash) {
          setSelectedStudent((prev) => ({ ...prev, pin_set: false, pin_locked_until: null }));
          setFirstPin('');
          setPin('');
          setError('Вчитель скинув твій PIN — придумай нові 4 цифри!');
          setBusy(false);
          return;
        }

        const enteredHash = await hashPin(fresh.id, pin);
        if (enteredHash === fresh.pin_hash) {
          if ((fresh.pin_failed_attempts || 0) > 0 || fresh.pin_locked_until) {
            await supabase
              .from('clio_students')
              .update({ pin_failed_attempts: 0, pin_locked_until: null })
              .eq('id', fresh.id);
          }
          finishLogin(fresh);
          return;
        }

        // Неправильний PIN → лічильник спроб та блокування на 5 хв на 3-й помилці
        const nextFailed = (fresh.pin_failed_attempts || 0) + 1;
        if (nextFailed >= MAX_FAILED_ATTEMPTS) {
          const lockedUntil = new Date(Date.now() + LOCK_MINUTES * 60 * 1000).toISOString();
          await supabase
            .from('clio_students')
            .update({ pin_failed_attempts: 0, pin_locked_until: lockedUntil })
            .eq('id', fresh.id);

          setSelectedStudent((prev) => ({ ...prev, pin_locked_until: lockedUntil }));
          setStudents((prev) =>
            prev.map((s) => (s.id === fresh.id ? { ...s, pin_locked_until: lockedUntil } : s))
          );
          setError(`3 неправильні спроби поспіль. Профіль заблоковано на ${LOCK_MINUTES} хв. Попроси вчителя скинути PIN.`);
        } else {
          await supabase
            .from('clio_students')
            .update({ pin_failed_attempts: nextFailed })
            .eq('id', fresh.id);

          const left = MAX_FAILED_ATTEMPTS - nextFailed;
          setError(`Неправильний PIN. Залишилось спроб: ${left}.`);
        }
        setPin('');
      } catch (e) {
        setError(e.message || 'Помилка перевірки PIN.');
      } finally {
        setBusy(false);
      }
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-paper">
      <div className="w-full max-w-md space-y-5">
        <div className="text-center space-y-1.5">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-gradient-to-br from-teal-800 to-amber-700 text-amber-100 flex items-center justify-center text-2xl shadow-sm">
            🧭
          </div>
          <h1 className="font-editorial text-2xl font-bold text-stone-900">Clio.UA • Вхід у клас</h1>
          <p className="text-sm text-stone-500">
            {step === 1 ? 'Введи код, який показав учитель' : `${classInfo?.name} • ${classInfo?.subject}`}
          </p>
        </div>

        {/* КРОК 1: Код класу (4 цифри) */}
        {step === 1 && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              lookupClass(codeInput);
            }}
            className="warm-card p-6 space-y-4"
          >
            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1.5">Код класу (4 цифри)</label>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={4}
                value={codeInput}
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D/g, '').slice(0, 4);
                  setCodeInput(digits);
                  setError('');
                  if (digits.length === 4 && !busy) {
                    lookupClass(digits);
                  }
                }}
                placeholder="Напр. 6412"
                autoFocus
                className="w-full px-4 py-3.5 text-center text-3xl font-mono font-extrabold tracking-[0.35em] rounded-2xl border border-stone-300 bg-white focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
              />
            </div>

            {error && (
              <div className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-3">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full py-3.5 rounded-2xl bg-teal-800 hover:bg-teal-900 disabled:opacity-60 text-white text-base font-bold transition shadow-sm"
            >
              {busy ? 'Шукаємо клас…' : 'Увійти в клас'}
            </button>
          </form>
        )}

        {/* КРОК 2: Вибір учня + Прихований 4-значний PIN */}
        {step === 2 && classInfo && (
          <div className="warm-card p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  if (mode !== 'list') {
                    setMode('list');
                    setSelectedStudent(null);
                    setPin('');
                    setFirstPin('');
                    setError('');
                  } else {
                    setStep(1);
                    setError('');
                  }
                }}
                className="text-xs font-semibold text-stone-500 hover:text-stone-900"
              >
                ← {mode !== 'list' ? 'До списку учнів' : 'Інший код класу'}
              </button>
              <span className="text-xs font-mono font-bold px-2.5 py-0.5 rounded-full bg-[#f5efe6] text-stone-700">
                {classInfo.join_code}
              </span>
            </div>

            {mode === 'list' && (
              <div className="space-y-3">
                <h2 className="font-editorial text-lg font-bold text-stone-900">Хто ти?</h2>
                {students.length > 0 ? (
                  <div className="grid grid-cols-2 gap-2 max-h-64 overflow-y-auto pr-0.5">
                    {students.map((st) => {
                      const locked = Boolean(formatLockRemaining(st.pin_locked_until));
                      return (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => {
                            setSelectedStudent(st);
                            setMode('existing');
                            setPin('');
                            setFirstPin('');
                            setError('');
                          }}
                          className="px-3.5 py-3 rounded-xl border border-line bg-white hover:border-teal-700 hover:bg-teal-50/50 text-left text-sm font-semibold text-stone-800 transition flex items-center justify-between gap-1.5"
                        >
                          <span className="truncate">{st.display_name}</span>
                          {locked && <span className="text-xs shrink-0" title="Тимчасово заблоковано">🔒</span>}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-sm text-stone-500">У цьому класі ще немає учнів — будь першим!</p>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setMode('new');
                    setSelectedStudent(null);
                    setPin('');
                    setFirstPin('');
                    setNewName('');
                    setError('');
                  }}
                  className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-stone-950 text-sm font-extrabold transition shadow-sm"
                >
                  + Я тут уперше (додати ім’я)
                </button>
              </div>
            )}

            {(mode === 'existing' || mode === 'new') && (
              <div className="space-y-4">
                {mode === 'new' ? (
                  <div>
                    <label className="block text-xs font-semibold text-stone-600 mb-1">Твоє ім’я та прізвище</label>
                    <input
                      type="text"
                      value={newName}
                      onChange={(e) => {
                        setNewName(e.target.value);
                        setError('');
                      }}
                      placeholder="Напр. Софія Ткаченко"
                      autoFocus
                      className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-stone-300 bg-white focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                    />
                  </div>
                ) : (
                  <div className="p-3 rounded-xl bg-[#faf6ef] border border-line">
                    <div className="text-xs text-stone-500">Учень</div>
                    <div className="font-bold text-stone-900">{selectedStudent?.display_name}</div>
                    {!selectedStudent?.pin_set && (
                      <div className="text-xs text-amber-800 mt-1">
                        Перший вхід або PIN скинуто вчителем — задай свій 4-значний секретний PIN!
                      </div>
                    )}
                  </div>
                )}

                {lockText ? (
                  <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-sm text-rose-800 space-y-1 text-center">
                    <div className="text-2xl">🔒</div>
                    <div className="font-bold">Вхід тимчасово заблоковано</div>
                    <p className="text-xs">Зачекай {lockText} або попроси вчителя натиснути «🔑 Скинути PIN».</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-stone-700">
                        {isSettingNewPin
                          ? firstPin
                            ? 'Крок 2/2: Повтори 4 цифри для підтвердження'
                            : 'Крок 1/2: Придумай 4-значний PIN'
                          : 'Введи свій 4-значний PIN'}
                      </span>
                      {firstPin && (
                        <button
                          type="button"
                          onClick={() => {
                            setFirstPin('');
                            setPin('');
                            setError('');
                          }}
                          className="text-xs text-stone-500 hover:text-stone-900"
                        >
                          Спочатку
                        </button>
                      )}
                    </div>

                    {/* Маска • • • • */}
                    <div className="flex items-center justify-center gap-3 py-1" aria-label="Поле PIN">
                      {[0, 1, 2, 3].map((slot) => {
                        const filled = slot < pin.length;
                        return (
                          <div
                            key={slot}
                            className={`w-12 h-14 rounded-2xl border-2 flex items-center justify-center text-2xl font-extrabold transition ${
                              filled
                                ? 'border-teal-700 bg-teal-50 text-teal-900'
                                : 'border-dashed border-stone-300 bg-[#faf6ef] text-stone-300'
                            }`}
                          >
                            {filled ? '•' : ''}
                          </div>
                        );
                      })}
                    </div>

                    {/* Зручна цифрова клавіатура */}
                    <div className="grid grid-cols-3 gap-2 max-w-[260px] mx-auto">
                      {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                        <button
                          key={d}
                          type="button"
                          disabled={busy || pin.length >= 4}
                          onClick={() => pressDigit(d)}
                          className="h-12 rounded-2xl border border-line bg-white hover:bg-[#faf6ef] hover:border-teal-600 active:scale-95 disabled:opacity-45 text-xl font-extrabold text-stone-900 transition shadow-sm"
                        >
                          {d}
                        </button>
                      ))}
                      <button
                        type="button"
                        disabled={busy || pin.length === 0}
                        onClick={clearPin}
                        className="h-12 rounded-2xl border border-line bg-[#f5efe6] hover:bg-[#e7e0d4] disabled:opacity-40 text-xs font-bold text-stone-700 transition"
                      >
                        Очистити
                      </button>
                      <button
                        type="button"
                        disabled={busy || pin.length >= 4}
                        onClick={() => pressDigit('0')}
                        className="h-12 rounded-2xl border border-line bg-white hover:bg-[#faf6ef] hover:border-teal-600 active:scale-95 disabled:opacity-45 text-xl font-extrabold text-stone-900 transition shadow-sm"
                      >
                        0
                      </button>
                      <button
                        type="button"
                        disabled={busy || pin.length === 0}
                        onClick={backspacePin}
                        aria-label="Стерти цифру"
                        className="h-12 rounded-2xl border border-line bg-[#f5efe6] hover:bg-[#e7e0d4] disabled:opacity-40 text-lg font-bold text-stone-700 transition"
                      >
                        ⌫
                      </button>
                    </div>

                    {/* Опція «Запам'ятати цей пристрій» (увімкнена за замовчуванням) */}
                    <label className="flex items-center justify-center gap-2 text-xs text-stone-600 cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={rememberDevice}
                        onChange={(e) => setRememberDevice(e.target.checked)}
                        className="rounded border-stone-300 text-teal-800 focus:ring-teal-700"
                      />
                      <span>Запам’ятати цей пристрій</span>
                    </label>
                  </div>
                )}

                {error && (
                  <div className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-3">
                    {error}
                  </div>
                )}

                {!lockText && (
                  <button
                    type="button"
                    disabled={busy || pin.length !== 4}
                    onClick={handlePinSubmit}
                    className="w-full py-3 rounded-2xl bg-teal-800 hover:bg-teal-900 disabled:opacity-50 text-white text-sm font-bold transition shadow-sm"
                  >
                    {busy
                      ? 'Перевіряємо…'
                      : isSettingNewPin
                        ? firstPin
                          ? 'Зберегти PIN і увійти'
                          : 'Далі (підтвердити PIN) →'
                        : 'Увійти в клас'}
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {onGoNmt && (
          <button
            type="button"
            onClick={onGoNmt}
            className="w-full py-3 px-4 rounded-2xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950 text-sm font-extrabold flex items-center justify-center gap-2 transition shadow-sm"
          >
            <span>⚡ Відкрита діагностика НМТ-2027 (без коду)</span>
          </button>
        )}

        <WarmupsSection onOpenWarmup={onOpenWarmup} compact />

        <div className="flex items-center justify-center gap-4">
          {onGoLiveJoin && (
            <button
              type="button"
              onClick={onGoLiveJoin}
              className="px-3.5 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-950 text-xs font-extrabold transition"
            >
              🎮 Увійти в живу гру
            </button>
          )}
          <button
            type="button"
            onClick={onTeacherLogin}
            className="text-xs text-stone-500 hover:text-stone-800 underline underline-offset-2"
          >
            Вхід для вчителя
          </button>
        </div>
      </div>
    </div>
  );
}
