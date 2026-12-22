import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { EMOJI_GRID, getCodeFromUrl, saveStudentSession } from '../lib/clioSession';
import WarmupsSection from './WarmupsSection';

export default function StudentJoinPage({ onJoined, onTeacherLogin, onGoLiveJoin, onGoNmt, onOpenWarmup }) {
  const [step, setStep] = useState(1); // 1 = код класу, 2 = вибір учня + 2-емодзі PIN
  const [codeInput, setCodeInput] = useState('');
  const [classInfo, setClassInfo] = useState(null);
  const [students, setStudents] = useState([]);

  const [mode, setMode] = useState('list'); // 'list' | 'existing' | 'new'
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [newName, setNewName] = useState('');
  const [pin, setPin] = useState([]); // масив до 2 емодзі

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
        setError(`Клас із кодом «${clean}» не знайдено. Перевір літери й цифри.`);
        return;
      }

      const { data: stList, error: stErr } = await supabase
        .from('clio_students')
        .select('id, class_id, display_name, emoji_pin')
        .eq('class_id', cls.id)
        .order('display_name');

      if (stErr) throw stErr;

      setClassInfo(cls);
      setStudents(stList || []);
      setMode('list');
      setSelectedStudent(null);
      setPin([]);
      setNewName('');
      setStep(2);
    } catch (e) {
      setError(e.message || 'Не вдалося перевірити код класу.');
    } finally {
      setBusy(false);
    }
  }

  // Якщо прийшли за QR-посиланням /join?code=CLIO6 — підставляємо код і відкриваємо Крок 2
  useEffect(() => {
    const urlCode = getCodeFromUrl();
    if (urlCode) {
      setCodeInput(urlCode);
      lookupClass(urlCode);
    }
  }, []);

  function pickEmoji(emoji) {
    setError('');
    if (pin.length >= 2) return;
    setPin((prev) => [...prev, emoji]);
  }

  function clearPin() {
    setPin([]);
    setError('');
  }

  function finishLogin(student) {
    const sessionData = {
      studentId: student.id,
      displayName: student.display_name,
      classId: classInfo.id,
      className: classInfo.name,
      grade: classInfo.grade,
      subject: classInfo.subject,
      joinCode: classInfo.join_code,
    };
    saveStudentSession(sessionData);
    onJoined(sessionData);
  }

  async function handlePinConfirm() {
    if (pin.length !== 2) {
      setError('Обери рівно 2 емодзі.');
      return;
    }
    const pinStr = pin.join('');
    setError('');
    setBusy(true);

    try {
      if (mode === 'new') {
        const cleanName = newName.trim();
        if (cleanName.length < 2) {
          setError('Впиши своє ім’я (хоча б 2 літери).');
          setBusy(false);
          return;
        }
        const { data, error: insErr } = await supabase
          .from('clio_students')
          .insert({
            class_id: classInfo.id,
            display_name: cleanName,
            emoji_pin: pinStr,
          })
          .select('id, class_id, display_name, emoji_pin')
          .single();

        if (insErr) throw insErr;
        finishLogin(data);
        return;
      }

      if (mode === 'existing' && selectedStudent) {
        // Якщо вчитель скинув PIN (порожній або null) — зберігаємо новий PIN
        if (!selectedStudent.emoji_pin) {
          const { data, error: updErr } = await supabase
            .from('clio_students')
            .update({ emoji_pin: pinStr })
            .eq('id', selectedStudent.id)
            .select('id, class_id, display_name, emoji_pin')
            .single();

          if (updErr) throw updErr;
          finishLogin(data);
          return;
        }

        if (selectedStudent.emoji_pin !== pinStr) {
          setError('Неправильний емодзі-PIN. Спробуй ще раз або попроси вчителя скинути PIN.');
          setPin([]);
          setBusy(false);
          return;
        }

        finishLogin(selectedStudent);
      }
    } catch (e) {
      setError(e.message || 'Помилка входу. Спробуй ще раз.');
    } finally {
      setBusy(false);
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

        {/* КРОК 1: Код класу */}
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

        {/* КРОК 2: Вибір учня + 2-емодзі PIN */}
        {step === 2 && classInfo && (
          <div className="warm-card p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  if (mode !== 'list') {
                    setMode('list');
                    setSelectedStudent(null);
                    setPin([]);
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
                    {students.map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => {
                          setSelectedStudent(st);
                          setMode('existing');
                          setPin([]);
                          setError('');
                        }}
                        className="px-3.5 py-3 rounded-xl border border-line bg-white hover:border-teal-700 hover:bg-teal-50/50 text-left text-sm font-semibold text-stone-800 transition truncate"
                      >
                        {st.display_name}
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-stone-500">У цьому класі ще немає учнів — будь першим!</p>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setMode('new');
                    setSelectedStudent(null);
                    setPin([]);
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
                    {!selectedStudent?.emoji_pin && (
                      <div className="text-xs text-amber-800 mt-1">
                        Вчитель скинув твій PIN — обери 2 нових емодзі!
                      </div>
                    )}
                  </div>
                )}

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-stone-600">
                      {mode === 'new' || !selectedStudent?.emoji_pin
                        ? 'Придумай свій 2-емодзі PIN'
                        : 'Введи свій 2-емодзі PIN'}
                    </span>
                    {pin.length > 0 && (
                      <button type="button" onClick={clearPin} className="text-xs text-stone-500 hover:text-stone-900">
                        Очистити
                      </button>
                    )}
                  </div>

                  {/* Слоти вибраних емодзі */}
                  <div className="flex items-center justify-center gap-3 py-1">
                    {[0, 1].map((slot) => (
                      <div
                        key={slot}
                        className={`w-16 h-16 rounded-2xl border-2 flex items-center justify-center text-3xl transition ${
                          pin[slot]
                            ? 'border-teal-700 bg-teal-50/70'
                            : 'border-dashed border-stone-300 bg-[#faf6ef]'
                        }`}
                      >
                        {pin[slot] || ''}
                      </div>
                    ))}
                  </div>

                  {/* Сітка 12 великих кнопок */}
                  <div className="grid grid-cols-4 gap-2 pt-1">
                    {EMOJI_GRID.map((em) => (
                      <button
                        key={em}
                        type="button"
                        disabled={pin.length >= 2 || busy}
                        onClick={() => pickEmoji(em)}
                        className="h-14 rounded-2xl border border-line bg-white hover:bg-[#faf6ef] hover:border-amber-400 active:scale-95 disabled:opacity-45 text-3xl flex items-center justify-center transition shadow-sm"
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                </div>

                {error && (
                  <div className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-3">
                    {error}
                  </div>
                )}

                <button
                  type="button"
                  disabled={busy || pin.length !== 2}
                  onClick={handlePinConfirm}
                  className="w-full py-3 rounded-2xl bg-teal-800 hover:bg-teal-900 disabled:opacity-50 text-white text-sm font-bold transition shadow-sm"
                >
                  {busy
                    ? 'Входимо…'
                    : mode === 'new'
                      ? 'Запам’ятати PIN і увійти'
                      : 'Увійти в клас'}
                </button>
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
