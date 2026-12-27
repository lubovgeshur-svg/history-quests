import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Compass,
  Delete,
  Gamepad2,
  GraduationCap,
  Lock,
  RotateCcw,
  UserPlus,
  Zap,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import {
  clearStudentSession,
  formatGradeLabel,
  getCodeFromUrl,
  hashPin,
  saveStudentSession,
} from '../lib/clioSession';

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
          setError('Вчитель скинув твій PIN — придумай нові 4 цифри.');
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
    <div
      className="min-h-screen flex items-center justify-center p-4 bg-[#060E0B] text-emerald-50"
      style={{
        backgroundImage:
          'radial-gradient(ellipse 75% 45% at 50% 0%, rgba(16, 185, 129, 0.16), transparent 65%)',
      }}
    >
      <div className="w-full max-w-md space-y-5">
        <div className="text-center space-y-2">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-amber-400/15 border border-amber-400/30 text-amber-400 flex items-center justify-center shadow-lg">
            <Compass size={26} strokeWidth={1.75} />
          </div>
          <h1 className="font-editorial text-2xl font-bold text-white tracking-tight">
            Clio.UA • Вхід у клас
          </h1>
          <p className="text-sm text-emerald-200/75">
            {step === 1
              ? 'Введи код, який показав учитель'
              : `${formatGradeLabel(classInfo?.grade || classInfo?.name)} • ${classInfo?.subject}`}
          </p>
        </div>

        {/* КРОК 1: Код класу (4 цифри) */}
        {step === 1 && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              lookupClass(codeInput);
            }}
            className="clio-dark-card p-5 sm:p-6 space-y-4"
          >
            <div>
              <label className="block text-xs font-semibold text-emerald-200/75 mb-2">
                Код класу (4 цифри)
              </label>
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
                className="w-full min-h-[60px] px-4 py-3 text-center text-3xl font-mono font-extrabold tracking-[0.35em] rounded-xl bg-[#060E0B] text-emerald-50 placeholder:text-emerald-200/30 border border-emerald-500/20 focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400/40 transition"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 text-sm text-rose-200 bg-rose-950/60 border border-rose-500/30 rounded-xl p-3"
              >
                <AlertCircle size={17} strokeWidth={1.75} className="text-rose-400 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[48px] py-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-[#060E0B] text-base font-bold flex items-center justify-center gap-2 transition shadow-sm"
            >
              <span>{busy ? 'Шукаємо клас…' : 'Увійти в клас'}</span>
              {!busy && <ArrowRight size={17} strokeWidth={1.75} />}
            </button>
          </form>
        )}

        {/* КРОК 2: Вибір учня + Прихований 4-значний PIN */}
        {step === 2 && classInfo && (
          <div className="clio-dark-card p-5 sm:p-6 space-y-4">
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
                className="inline-flex items-center gap-1.5 min-h-[36px] text-xs font-semibold text-emerald-200/75 hover:text-emerald-50 transition"
              >
                <ArrowLeft size={14} strokeWidth={1.75} />
                <span>{mode !== 'list' ? 'До списку учнів' : 'Інший код класу'}</span>
              </button>
              <span className="text-xs font-mono font-bold px-2.5 py-0.5 rounded-full bg-amber-400/15 border border-amber-400/30 text-amber-300">
                {classInfo.join_code}
              </span>
            </div>

            {mode === 'list' && (
              <div className="space-y-3.5">
                <h2 className="font-editorial text-lg font-bold text-white">Хто ти?</h2>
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
                          className="min-h-[48px] px-3.5 py-3 rounded-xl border border-emerald-500/15 bg-[#08130F] hover:border-amber-400/50 hover:bg-emerald-950/60 text-left text-sm font-semibold text-emerald-50 transition flex items-center justify-between gap-1.5"
                        >
                          <span className="truncate">{st.display_name}</span>
                          {locked && (
                            <Lock
                              size={14}
                              strokeWidth={1.75}
                              className="text-rose-400 shrink-0"
                              aria-label="Тимчасово заблоковано"
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-sm text-emerald-200/75">
                    У цьому класі ще немає учнів — будь першим!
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
                  className="w-full min-h-[46px] py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#060E0B] text-sm font-bold flex items-center justify-center gap-2 transition shadow-sm"
                >
                  <UserPlus size={16} strokeWidth={1.75} />
                  <span>Я тут уперше (додати ім’я)</span>
                </button>
              </div>
            )}

            {(mode === 'existing' || mode === 'new') && (
              <div className="space-y-4">
                {mode === 'new' ? (
                  <div>
                    <label className="block text-xs font-semibold text-emerald-200/75 mb-1.5">
                      Твоє ім’я та прізвище
                    </label>
                    <input
                      type="text"
                      value={newName}
                      onChange={(e) => {
                        setNewName(e.target.value);
                        setError('');
                      }}
                      placeholder="Напр. Софія Ткаченко"
                      autoFocus
                      className="w-full min-h-[44px] px-3.5 py-2.5 text-sm rounded-xl bg-[#060E0B] text-emerald-50 placeholder:text-emerald-200/40 border border-emerald-500/20 focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400/40 transition"
                    />
                  </div>
                ) : (
                  <div className="p-3.5 rounded-xl bg-[#08130F] border border-emerald-500/15">
                    <div className="text-[11px] font-medium text-emerald-200/60">Учень</div>
                    <div className="font-bold text-white">{selectedStudent?.display_name}</div>
                    {!selectedStudent?.pin_set && (
                      <div className="text-xs text-amber-300 mt-1">
                        Перший вхід або PIN скинуто вчителем — задай свій 4-значний секретний PIN.
                      </div>
                    )}
                  </div>
                )}

                {lockText ? (
                  <div
                    role="alert"
                    className="p-4 rounded-2xl bg-rose-950/60 border border-rose-500/30 text-sm text-rose-200 space-y-1.5 text-center"
                  >
                    <div className="mx-auto w-10 h-10 rounded-full bg-rose-500/15 border border-rose-500/30 text-rose-400 flex items-center justify-center">
                      <Lock size={20} strokeWidth={1.75} />
                    </div>
                    <div className="font-bold text-rose-100">Вхід тимчасово заблоковано</div>
                    <p className="text-xs text-rose-200/85">
                      Зачекай {lockText} або попроси вчителя скинути PIN.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-emerald-100">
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
                          className="inline-flex items-center gap-1 text-xs text-emerald-200/75 hover:text-amber-300"
                        >
                          <RotateCcw size={12} strokeWidth={1.75} />
                          <span>Спочатку</span>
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
                                ? 'border-amber-400 bg-amber-400/15 text-amber-300'
                                : 'border-dashed border-emerald-500/25 bg-[#060E0B] text-emerald-500/30'
                            }`}
                          >
                            {filled ? '•' : ''}
                          </div>
                        );
                      })}
                    </div>

                    {/* Зручна цифрова клавіатура (мінімум 48px висоти) */}
                    <div className="grid grid-cols-3 gap-2 max-w-[264px] mx-auto">
                      {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                        <button
                          key={d}
                          type="button"
                          disabled={busy || pin.length >= 4}
                          onClick={() => pressDigit(d)}
                          className="h-12 rounded-xl border border-emerald-500/20 bg-[#08130F] hover:bg-emerald-950/70 hover:border-amber-400/50 active:scale-95 disabled:opacity-45 text-xl font-bold text-white transition"
                        >
                          {d}
                        </button>
                      ))}
                      <button
                        type="button"
                        disabled={busy || pin.length === 0}
                        onClick={clearPin}
                        className="h-12 rounded-xl border border-emerald-500/15 bg-[#060E0B] hover:bg-emerald-950/50 disabled:opacity-40 text-xs font-semibold text-emerald-200/75 transition"
                      >
                        Очистити
                      </button>
                      <button
                        type="button"
                        disabled={busy || pin.length >= 4}
                        onClick={() => pressDigit('0')}
                        className="h-12 rounded-xl border border-emerald-500/20 bg-[#08130F] hover:bg-emerald-950/70 hover:border-amber-400/50 active:scale-95 disabled:opacity-45 text-xl font-bold text-white transition"
                      >
                        0
                      </button>
                      <button
                        type="button"
                        disabled={busy || pin.length === 0}
                        onClick={backspacePin}
                        aria-label="Стерти цифру"
                        className="h-12 rounded-xl border border-emerald-500/15 bg-[#060E0B] hover:bg-emerald-950/50 disabled:opacity-40 text-emerald-200/80 flex items-center justify-center transition"
                      >
                        <Delete size={19} strokeWidth={1.75} />
                      </button>
                    </div>

                    {/* Опція «Запам'ятати цей пристрій» */}
                    <label className="flex items-center justify-center gap-2.5 min-h-[44px] text-xs text-emerald-200/80 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={rememberDevice}
                        onChange={(e) => setRememberDevice(e.target.checked)}
                        className="w-4 h-4 rounded border-emerald-500/30 bg-[#060E0B] text-amber-400 focus:ring-amber-400/40"
                      />
                      <span>Запам’ятати цей пристрій</span>
                    </label>
                  </div>
                )}

                {error && (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 text-sm text-rose-200 bg-rose-950/60 border border-rose-500/30 rounded-xl p-3"
                  >
                    <AlertCircle size={17} strokeWidth={1.75} className="text-rose-400 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                {!lockText && (
                  <button
                    type="button"
                    disabled={busy || pin.length !== 4}
                    onClick={handlePinSubmit}
                    className="w-full min-h-[48px] py-3 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-[#060E0B] text-sm font-bold flex items-center justify-center gap-2 transition shadow-sm"
                  >
                    <span>
                      {busy
                        ? 'Перевіряємо…'
                        : isSettingNewPin
                          ? firstPin
                            ? 'Зберегти PIN і увійти'
                            : 'Далі (підтвердити PIN)'
                          : 'Увійти в клас'}
                    </span>
                    {!busy && <ArrowRight size={16} strokeWidth={1.75} />}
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
            className="w-full min-h-[44px] py-2.5 px-4 rounded-xl border border-emerald-500/20 bg-[#0D1915] hover:bg-emerald-950/60 text-emerald-100 text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition"
          >
            <Zap size={16} strokeWidth={1.75} className="text-amber-400" />
            <span>Відкрита діагностика НМТ-2027 (без входу)</span>
          </button>
        )}

        <div className="flex flex-wrap items-center justify-center gap-3">
          {onGoLiveJoin && (
            <button
              type="button"
              onClick={onGoLiveJoin}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/20 text-emerald-300 text-xs font-semibold transition"
            >
              <Gamepad2 size={15} strokeWidth={1.75} />
              <span>Увійти в живу гру</span>
            </button>
          )}
          <button
            type="button"
            onClick={onTeacherLogin}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-2 text-xs text-emerald-200/75 hover:text-amber-300 transition"
          >
            <GraduationCap size={14} strokeWidth={1.75} />
            <span>Вхід для вчителя</span>
          </button>
        </div>
      </div>
    </div>
  );
}
