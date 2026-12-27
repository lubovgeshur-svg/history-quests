import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Compass,
  Delete,
  Gamepad2,
  Lock,
  RotateCcw,
  UserPlus,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import {
  clearStudentSession,
  formatGradeLabel,
  getCodeFromUrl,
  hashPin,
  saveStudentSession,
} from '../lib/clioSession';
import ThemeToggleButton from './ThemeToggleButton';

const MAX_FAILED_ATTEMPTS = 3;
const LOCK_MINUTES = 5;

function formatLockRemaining(isoString) {
  if (!isoString) return null;
  const diffMs = new Date(isoString).getTime() - Date.now();
  if (diffMs <= 0) return null;
  const mins = Math.ceil(diffMs / 60000);
  return mins === 1 ? '1 хвилину' : `${mins} хв`;
}

export default function StudentJoinPage({ onJoined, onTeacherLogin, onGoLiveJoin, onGoNmt }) {
  const [step, setStep] = useState(1);
  const [codeInput, setCodeInput] = useState('');
  const [classInfo, setClassInfo] = useState(null);
  const [students, setStudents] = useState([]);

  const [mode, setMode] = useState('list');
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [newName, setNewName] = useState('');

  const [pin, setPin] = useState('');
  const [firstPin, setFirstPin] = useState('');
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
        setError(`Клас із кодом «${clean}» не знайдено.`);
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
      setError('Введи 4 цифри PIN.');
      return;
    }
    setError('');

    if (isSettingNewPin) {
      if (mode === 'new' && newName.trim().length < 2) {
        setError('Впиши своє ім’я.');
        return;
      }

      if (!firstPin) {
        setFirstPin(pin);
        setPin('');
        return;
      }

      if (firstPin !== pin) {
        setError('PIN-коди не збігаються. Спробуй ще раз.');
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

    if (mode === 'existing' && selectedStudent) {
      setBusy(true);
      try {
        const { data: fresh, error: fErr } = await supabase
          .from('clio_students')
          .select('id, class_id, display_name, pin_hash, pin_set, pin_failed_attempts, pin_locked_until, session_version')
          .eq('id', selectedStudent.id)
          .single();

        if (fErr) throw fErr;

        const activeLock = formatLockRemaining(fresh.pin_locked_until);
        if (activeLock) {
          setSelectedStudent((prev) => ({ ...prev, pin_locked_until: fresh.pin_locked_until }));
          setError(`Профіль заблоковано на ${activeLock}. Попроси вчителя скинути PIN.`);
          setPin('');
          setBusy(false);
          return;
        }

        if (!fresh.pin_set || !fresh.pin_hash) {
          setSelectedStudent((prev) => ({ ...prev, pin_set: false, pin_locked_until: null }));
          setFirstPin('');
          setPin('');
          setError('Вчитель скинув твій PIN — задай нові 4 цифри.');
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
          setError(`3 помилки поспіль. Профіль заблоковано на ${LOCK_MINUTES} хв.`);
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
    <div className="min-h-screen flex flex-col bg-[#F6F8F7] dark:bg-slate-900 text-slate-900 dark:text-slate-50 transition-colors">
      <div className="flex justify-end p-4">
        <ThemeToggleButton />
      </div>

      <div className="flex-1 flex items-center justify-center p-4 pb-12">
        <div className="w-full max-w-md space-y-5">
          <div className="text-center space-y-2">
            <div className="mx-auto w-14 h-14 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-sm">
              <Compass size={26} strokeWidth={1.75} />
            </div>
            <h1 className="font-editorial text-2xl font-bold text-slate-900 dark:text-slate-50">
              Вхід у клас
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {step === 1
                ? 'Введи 4 цифри коду класу'
                : `${formatGradeLabel(classInfo?.grade || classInfo?.name)} · ${classInfo?.subject}`}
            </p>
          </div>

          {step === 1 && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                lookupClass(codeInput);
              }}
              className="clio-surface p-6 space-y-4"
            >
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
                placeholder="6412"
                autoFocus
                aria-label="Код класу (4 цифри)"
                className="w-full min-h-[64px] px-4 py-3 text-center text-3xl font-mono font-extrabold tracking-[0.35em] rounded-xl bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-50 placeholder:text-slate-300 dark:placeholder:text-slate-600 border border-slate-300 dark:border-slate-600 focus:outline-none focus:border-emerald-600 dark:focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
              />

              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2 text-sm text-rose-700 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-500/40 rounded-xl p-3"
                >
                  <AlertCircle size={17} strokeWidth={1.75} className="shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[50px] py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 disabled:opacity-60 text-white text-base font-bold flex items-center justify-center gap-2 transition"
              >
                <span>{busy ? 'Пошук…' : 'Увійти'}</span>
                {!busy && <ArrowRight size={17} strokeWidth={1.75} />}
              </button>
            </form>
          )}

          {step === 2 && classInfo && (
            <div className="clio-surface p-5 sm:p-6 space-y-4">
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
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                >
                  <ArrowLeft size={14} strokeWidth={1.75} />
                  <span>{mode !== 'list' ? 'До списку' : 'Інший код'}</span>
                </button>
                <span className="text-xs font-mono font-bold px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                  {classInfo.join_code}
                </span>
              </div>

              {mode === 'list' && (
                <div className="space-y-3.5">
                  <h2 className="font-editorial text-lg font-bold text-slate-900 dark:text-slate-50">
                    Хто ти?
                  </h2>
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
                            className="min-h-[48px] px-3.5 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50 hover:border-emerald-500 text-left text-sm font-semibold text-slate-900 dark:text-slate-50 transition flex items-center justify-between gap-1.5"
                          >
                            <span className="truncate">{st.display_name}</span>
                            {locked && <Lock size={14} strokeWidth={1.75} className="text-rose-500 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-sm text-slate-600 dark:text-slate-300">
                      У цьому класі ще немає учнів.
                    </p>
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
                    className="w-full min-h-[48px] py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white text-sm font-bold flex items-center justify-center gap-2 transition"
                  >
                    <UserPlus size={16} strokeWidth={1.75} />
                    <span>Я тут уперше</span>
                  </button>
                </div>
              )}

              {(mode === 'existing' || mode === 'new') && (
                <div className="space-y-4">
                  {mode === 'new' ? (
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                        Твоє ім’я та прізвище
                      </label>
                      <input
                        type="text"
                        value={newName}
                        onChange={(e) => {
                          setNewName(e.target.value);
                          setError('');
                        }}
                        placeholder="Софія Ткаченко"
                        autoFocus
                        className="w-full min-h-[46px] px-3.5 py-2.5 text-sm rounded-xl bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 placeholder:text-slate-400 border border-slate-300 dark:border-slate-600 focus:outline-none focus:border-emerald-600 dark:focus:border-emerald-500"
                      />
                    </div>
                  ) : (
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700">
                      <div className="font-bold text-slate-900 dark:text-slate-50">
                        {selectedStudent?.display_name}
                      </div>
                      {!selectedStudent?.pin_set && (
                        <div className="text-xs text-amber-700 dark:text-amber-300 mt-1">
                          Задай свій 4-значний секретний PIN.
                        </div>
                      )}
                    </div>
                  )}

                  {lockText ? (
                    <div
                      role="alert"
                      className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-500/40 text-sm text-rose-700 dark:text-rose-200 space-y-1 text-center"
                    >
                      <Lock size={20} strokeWidth={1.75} className="mx-auto" />
                      <div className="font-bold">Заблоковано на {lockText}</div>
                      <p className="text-xs">Попроси вчителя скинути PIN.</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                          {isSettingNewPin
                            ? firstPin
                              ? 'Повтори 4 цифри PIN'
                              : 'Придумай 4 цифри PIN'
                            : 'Введи 4 цифри PIN'}
                        </span>
                        {firstPin && (
                          <button
                            type="button"
                            onClick={() => {
                              setFirstPin('');
                              setPin('');
                              setError('');
                            }}
                            className="inline-flex items-center gap-1 text-xs text-slate-600 dark:text-slate-300"
                          >
                            <RotateCcw size={12} strokeWidth={1.75} />
                            <span>Спочатку</span>
                          </button>
                        )}
                      </div>

                      <div className="flex items-center justify-center gap-3 py-1" aria-label="Поле PIN">
                        {[0, 1, 2, 3].map((slot) => {
                          const filled = slot < pin.length;
                          return (
                            <div
                              key={slot}
                              className={`w-12 h-14 rounded-2xl border-2 flex items-center justify-center text-2xl font-extrabold transition ${
                                filled
                                  ? 'border-emerald-600 dark:border-emerald-400 bg-emerald-50 dark:bg-emerald-500/15 text-slate-900 dark:text-slate-50'
                                  : 'border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900'
                              }`}
                            >
                              {filled ? '•' : ''}
                            </div>
                          );
                        })}
                      </div>

                      <div className="grid grid-cols-3 gap-2 max-w-[264px] mx-auto">
                        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                          <button
                            key={d}
                            type="button"
                            disabled={busy || pin.length >= 4}
                            onClick={() => pressDigit(d)}
                            className="h-12 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-700 active:scale-95 disabled:opacity-45 text-xl font-bold text-slate-900 dark:text-slate-50 transition"
                          >
                            {d}
                          </button>
                        ))}
                        <button
                          type="button"
                          disabled={busy || pin.length === 0}
                          onClick={clearPin}
                          className="h-12 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-700 disabled:opacity-40 text-xs font-semibold text-slate-700 dark:text-slate-200 transition"
                        >
                          Очистити
                        </button>
                        <button
                          type="button"
                          disabled={busy || pin.length >= 4}
                          onClick={() => pressDigit('0')}
                          className="h-12 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-700 active:scale-95 disabled:opacity-45 text-xl font-bold text-slate-900 dark:text-slate-50 transition"
                        >
                          0
                        </button>
                        <button
                          type="button"
                          disabled={busy || pin.length === 0}
                          onClick={backspacePin}
                          aria-label="Стерти цифру"
                          className="h-12 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-700 disabled:opacity-40 text-slate-700 dark:text-slate-200 flex items-center justify-center transition"
                        >
                          <Delete size={19} strokeWidth={1.75} />
                        </button>
                      </div>

                      <label className="flex items-center justify-center gap-2 min-h-[44px] text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={rememberDevice}
                          onChange={(e) => setRememberDevice(e.target.checked)}
                          className="w-4 h-4 rounded accent-emerald-600"
                        />
                        <span>Запам’ятати цей пристрій</span>
                      </label>
                    </div>
                  )}

                  {error && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 text-sm text-rose-700 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-500/40 rounded-xl p-3"
                    >
                      <AlertCircle size={17} strokeWidth={1.75} className="shrink-0 mt-0.5" />
                      <span>{error}</span>
                    </div>
                  )}

                  {!lockText && (
                    <button
                      type="button"
                      disabled={busy || pin.length !== 4}
                      onClick={handlePinSubmit}
                      className="w-full min-h-[48px] py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 disabled:opacity-50 text-white text-sm font-bold flex items-center justify-center gap-2 transition"
                    >
                      <span>
                        {busy
                          ? 'Перевірка…'
                          : isSettingNewPin
                            ? firstPin
                              ? 'Зберегти і увійти'
                              : 'Далі'
                            : 'Увійти'}
                      </span>
                      {!busy && <ArrowRight size={16} strokeWidth={1.75} />}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-4 text-xs">
            {onGoLiveJoin && (
              <button
                type="button"
                onClick={onGoLiveJoin}
                className="inline-flex items-center gap-1.5 font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              >
                <Gamepad2 size={14} strokeWidth={1.75} />
                <span>Жива гра</span>
              </button>
            )}
            <button
              type="button"
              onClick={onTeacherLogin}
              className="text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            >
              Вхід для вчителя
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
