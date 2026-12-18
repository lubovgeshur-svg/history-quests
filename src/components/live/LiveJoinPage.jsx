import { useEffect, useRef, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { getLivePinFromUrl, pickBalancedTeam, saveLivePlayer } from '../../lib/liveGame';

export default function LiveJoinPage({ initialPin = '', studentSession, onJoined, onBack }) {
  const urlPin = getLivePinFromUrl() || String(initialPin || '').replace(/\D/g, '').trim().slice(0, 4);

  const [pin, setPin] = useState(urlPin);
  const [name, setName] = useState(studentSession?.displayName || '');
  const [foundSession, setFoundSession] = useState(null);
  const [checkingPin, setCheckingPin] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const autoJoinedRef = useRef(false);

  async function findActiveSession(rawPin) {
    const cleanPin = String(rawPin || '').replace(/\D/g, '').trim();
    if (cleanPin.length !== 4) {
      setFoundSession(null);
      return { session: null, err: null };
    }

    setCheckingPin(true);
    setError('');
    try {
      const { data: session, error: sErr } = await supabase
        .from('clio_live_sessions')
        .select('*')
        .eq('pin_code', cleanPin)
        .in('status', ['lobby', 'playing'])
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (sErr) {
        console.error('Помилка пошуку сесії clio_live_sessions:', sErr);
        setFoundSession(null);
        setError(`Помилка пошуку гри: ${sErr.message}`);
        return { session: null, err: sErr };
      }

      if (!session) {
        setFoundSession(null);
        setError(`Активну гру з кодом ${cleanPin} не знайдено. Перевір цифри на проєкторі.`);
        return { session: null, err: null };
      }

      setFoundSession(session);
      return { session, err: null };
    } catch (e) {
      console.error('Неочікувана помилка пошуку гри:', e);
      setFoundSession(null);
      setError(`Не вдалося перевірити код гри: ${e.message || 'помилка мережі'}`);
      return { session: null, err: e };
    } finally {
      setCheckingPin(false);
    }
  }

  async function joinFoundSession(session, rawName) {
    const cleanName = String(rawName || '').trim();
    if (cleanName.length < 2) {
      setError('Впиши своє ім’я (хоча б 2 літери).');
      return;
    }

    setBusy(true);
    setError('');
    try {
      let team = 'class';
      if (session.mode === 'tower') {
        const { data: existingPlayers, error: plErr } = await supabase
          .from('clio_live_players')
          .select('id, team')
          .eq('session_id', session.id);
        if (plErr) console.error('Помилка читання гравців:', plErr);
        team = pickBalancedTeam(existingPlayers || []);
      }

      const { data: player, error: pErr } = await supabase
        .from('clio_live_players')
        .insert({
          session_id: session.id,
          student_id: studentSession?.studentId || null,
          display_name: cleanName,
          team,
          correct_count: 0,
        })
        .select('*')
        .single();

      if (pErr) {
        console.error('Помилка додавання гравця в clio_live_players:', pErr);
        setError(`Не вдалося приєднатися до гри: ${pErr.message}`);
        setBusy(false);
        return;
      }

      saveLivePlayer({
        sessionId: session.id,
        playerId: player.id,
        displayName: player.display_name,
        team: player.team,
      });

      onJoined(session.id);
    } catch (err) {
      console.error('Помилка входу в живу гру:', err);
      setError(err.message || 'Не вдалося приєднатися до гри.');
      setBusy(false);
    }
  }

  // Автопідстановка й автопошук (та автовхід, якщо ім'я вже є в clio_student_session) при вході за QR-кодом
  useEffect(() => {
    const detected = getLivePinFromUrl() || String(initialPin || '').replace(/\D/g, '').trim().slice(0, 4);
    if (detected.length !== 4) return;
    setPin(detected);

    (async () => {
      const { session } = await findActiveSession(detected);
      if (session && studentSession?.displayName && !autoJoinedRef.current) {
        autoJoinedRef.current = true;
        await joinFoundSession(session, studentSession.displayName);
      }
    })();
  }, [initialPin]);

  async function handleSubmit(e) {
    e.preventDefault();
    const cleanPin = String(pin || '').replace(/\D/g, '').trim();
    if (cleanPin.length !== 4) {
      setError('Введи 4-значний PIN-код гри з проєктора.');
      return;
    }

    let targetSession = foundSession && foundSession.pin_code === cleanPin ? foundSession : null;
    if (!targetSession) {
      const res = await findActiveSession(cleanPin);
      if (!res.session) return;
      targetSession = res.session;
    }
    await joinFoundSession(targetSession, name);
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-paper">
      <div className="w-full max-w-sm space-y-5">
        <div className="text-center space-y-1.5">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-gradient-to-br from-teal-800 to-amber-600 text-white flex items-center justify-center text-2xl shadow">
            🎮
          </div>
          <h1 className="font-editorial text-2xl font-bold text-stone-900">Жива гра Clio.UA</h1>
          <p className="text-sm text-stone-500">
            {foundSession
              ? foundSession.mode === 'boss'
                ? '🐉 Спільний Бос теми — гру знайдено!'
                : '🏰 Командна вежа — гру знайдено!'
              : 'Введи 4-значний PIN із проєктора'}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="warm-card p-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">PIN-код гри (4 цифри)</label>
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={4}
              value={pin}
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, '').trim().slice(0, 4);
                setPin(digits);
                setError('');
                if (digits.length === 4) {
                  findActiveSession(digits);
                } else {
                  setFoundSession(null);
                }
              }}
              placeholder="1234"
              autoFocus={!urlPin}
              className="w-full px-4 py-3 text-center text-3xl font-mono font-extrabold tracking-[0.35em] rounded-2xl border border-stone-300 bg-white focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
            />
          </div>

          {checkingPin && (
            <div className="text-xs text-center text-stone-500">Шукаємо активну гру…</div>
          )}

          {foundSession && !checkingPin && (
            <div className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl p-2.5 text-center font-semibold">
              ✓ Гру знайдено ({foundSession.mode === 'boss' ? '🐉 Бос теми' : '🏰 Командна вежа'})
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">Твоє ім’я</label>
            <input
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError('');
              }}
              placeholder="Напр. Максим"
              autoFocus={Boolean(urlPin) && !name}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-stone-300 bg-white focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
            />
          </div>

          {error && (
            <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-3">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={busy || checkingPin}
            className="w-full py-3.5 rounded-2xl bg-teal-800 hover:bg-teal-900 disabled:opacity-50 text-white text-base font-bold transition shadow-sm"
          >
            {busy ? 'Приєднуємось…' : '🚀 Увійти в гру'}
          </button>
        </form>

        <div className="text-center">
          <button
            type="button"
            onClick={onBack}
            className="text-xs text-stone-500 hover:text-stone-800 underline underline-offset-2"
          >
            ← Повернутися назад
          </button>
        </div>
      </div>
    </div>
  );
}
