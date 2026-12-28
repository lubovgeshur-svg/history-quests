import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Castle,
  CheckCircle2,
  Crown,
  Gamepad2,
  Loader2,
  Play,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { getLivePinFromUrl, pickBalancedTeam, saveLivePlayer } from '../../lib/liveGame';

export default function LiveJoinPage({ initialPin = '', studentSession = null, onJoined, onBack }) {
  const urlPin = getLivePinFromUrl() || String(initialPin || '').replace(/\D/g, '').trim().slice(0, 4);

  const [pin, setPin] = useState(urlPin);
  const [name, setName] = useState(studentSession?.displayName || '');
  const [foundSession, setFoundSession] = useState(null);
  const [roomStatus, setRoomStatus] = useState(urlPin.length === 4 ? 'loading' : 'idle'); // 'idle' | 'loading' | 'found' | 'not_found' | 'error'
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const autoJoinedRef = useRef(false);

  async function findActiveSession(rawPin) {
    const cleanPin = String(rawPin || '').replace(/\D/g, '').trim();
    if (cleanPin.length !== 4) {
      setFoundSession(null);
      setRoomStatus('idle');
      return { session: null, err: null };
    }

    setRoomStatus('loading');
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
        const isRls = sErr?.code === '42501' || /row-level security/i.test(sErr?.message || '');
        setFoundSession(null);
        setRoomStatus('error');
        setError(
          isRls
            ? 'Немає доступу до пошуку кімнати (перевірте RLS-політики в Supabase для anon).'
            : `Помилка пошуку гри: ${sErr?.message || 'спробуй ще раз'}`
        );
        return { session: null, err: sErr };
      }

      if (!session) {
        setFoundSession(null);
        setRoomStatus('not_found');
        setError(`Активну гру з кодом ${cleanPin} не знайдено. Перевір цифри на проєкторі або введи код вручну.`);
        return { session: null, err: null };
      }

      setFoundSession(session);
      setRoomStatus('found');
      return { session, err: null };
    } catch (e) {
      setFoundSession(null);
      setRoomStatus('error');
      setError(`Не вдалося перевірити код гри: ${e?.message || 'помилка мережі'}`);
      return { session: null, err: e };
    }
  }

  async function joinFoundSession(session, rawName) {
    if (!session?.id) {
      setRoomStatus('not_found');
      setError('Кімнату гри не знайдено. Введи 4-значний код повторно.');
      return;
    }

    const cleanName = String(rawName || '').trim();
    if (cleanName.length < 2) {
      setError('Впиши своє ім’я (хоча б 2 літери).');
      return;
    }

    setBusy(true);
    setError('');
    try {
      let team = 'class';
      if (session?.mode === 'tower') {
        const { data: existingPlayers } = await supabase
          .from('clio_live_players')
          .select('id, team')
          .eq('session_id', session.id);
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
        const isRls = pErr?.code === '42501' || /row-level security/i.test(pErr?.message || '');
        setError(
          isRls
            ? 'Немає дозволу приєднатися як гість (перевірте RLS-політику INSERT на clio_live_players).'
            : `Не вдалося приєднатися до гри: ${pErr?.message || 'спробуй ще раз'}`
        );
        setBusy(false);
        return;
      }

      const playerObj = {
        sessionId: session.id,
        playerId: player?.id || null,
        displayName: player?.display_name || cleanName,
        team: player?.team || team,
      };

      saveLivePlayer(playerObj);
      onJoined?.(session.id, playerObj);
    } catch (err) {
      setError(err?.message || 'Не вдалося приєднатися до гри.');
      setBusy(false);
    }
  }

  // Автопідстановка й автопошук при переході за QR-кодом
  useEffect(() => {
    const detected = getLivePinFromUrl() || String(initialPin || '').replace(/\D/g, '').trim().slice(0, 4);
    if (detected.length !== 4) return;
    setPin(detected);

    let cancelled = false;
    (async () => {
      const { session } = await findActiveSession(detected);
      if (cancelled) return;
      if (session && studentSession?.displayName && !autoJoinedRef.current) {
        autoJoinedRef.current = true;
        await joinFoundSession(session, studentSession.displayName);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [initialPin, studentSession?.displayName]);

  async function handleSubmit(e) {
    e.preventDefault();
    const cleanPin = String(pin || '').replace(/\D/g, '').trim();
    if (cleanPin.length !== 4) {
      setError('Введи 4-значний PIN-код гри з проєктора.');
      return;
    }

    let targetSession = foundSession?.pin_code === cleanPin ? foundSession : null;
    if (!targetSession) {
      const res = await findActiveSession(cleanPin);
      if (!res?.session) return;
      targetSession = res.session;
    }
    await joinFoundSession(targetSession, name);
  }

  const isChecking = roomStatus === 'loading';

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-[#F6F8F7] dark:bg-slate-900 text-[#0F172A] dark:text-slate-50">
      <div className="w-full max-w-sm space-y-5">
        <div className="text-center space-y-2">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-emerald-600 dark:bg-emerald-500 text-white flex items-center justify-center shadow-sm">
            <Gamepad2 size={28} strokeWidth={1.75} />
          </div>
          <h1 className="text-2xl font-bold text-[#0F172A] dark:text-slate-50">Жива гра Clio.UA</h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {foundSession
              ? foundSession.mode === 'boss'
                ? 'Спільний Бос теми — кімнату знайдено'
                : 'Командна вежа — кімнату знайдено'
              : 'Введи 4-значний PIN із проєктора'}
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-sm p-6 space-y-4"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              PIN-код гри (4 цифри)
            </label>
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
                  setRoomStatus('idle');
                }
              }}
              placeholder="1234"
              autoFocus={!urlPin}
              className="w-full px-4 py-3 text-center text-3xl font-mono font-extrabold tracking-[0.35em] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-[#0F172A] dark:text-slate-50 focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-600"
            />
          </div>

          {isChecking && (
            <div className="flex items-center justify-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5">
              <Loader2 size={14} strokeWidth={1.75} className="animate-spin text-emerald-600 dark:text-emerald-400" />
              <span>{busy ? 'Приєднуємо до кімнати…' : 'Перевіряємо активну гру…'}</span>
            </div>
          )}

          {foundSession && !isChecking && (
            <div className="flex items-center justify-center gap-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 rounded-xl p-2.5">
              <CheckCircle2 size={15} strokeWidth={1.75} />
              <span>Гру знайдено:</span>
              {foundSession.mode === 'boss' ? (
                <span className="inline-flex items-center gap-1">
                  <Crown size={14} strokeWidth={1.75} />
                  <span>Бос теми</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1">
                  <Castle size={14} strokeWidth={1.75} />
                  <span>Командна вежа</span>
                </span>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Твоє ім’я
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError('');
              }}
              placeholder="Наприклад: Максим"
              autoFocus={Boolean(urlPin) && !name}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-[#0F172A] dark:text-slate-50 focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-600"
            />
          </div>

          {error && (
            <div className="flex items-start gap-2 text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 rounded-xl p-3">
              <AlertCircle size={15} strokeWidth={1.75} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={busy || isChecking}
            className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 disabled:opacity-50 text-white text-base font-semibold transition shadow-sm"
          >
            {busy ? (
              <>
                <Loader2 size={18} strokeWidth={1.75} className="animate-spin" />
                <span>Приєднуємось…</span>
              </>
            ) : (
              <>
                <Play size={17} strokeWidth={1.75} />
                <span>Увійти в гру</span>
              </>
            )}
          </button>
        </form>

        <div className="text-center">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-slate-100 transition"
          >
            <ArrowLeft size={14} strokeWidth={1.75} />
            <span>Повернутися назад</span>
          </button>
        </div>
      </div>
    </div>
  );
}
