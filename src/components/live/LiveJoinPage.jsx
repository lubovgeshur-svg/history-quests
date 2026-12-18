import { useState } from 'react';
import { supabase } from '../../lib/supabase';
import { pickBalancedTeam, saveLivePlayer } from '../../lib/liveGame';

export default function LiveJoinPage({ initialPin = '', studentSession, onJoined, onBack }) {
  const [pin, setPin] = useState(initialPin);
  const [name, setName] = useState(studentSession?.displayName || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handleJoin(e) {
    e.preventDefault();
    const cleanPin = pin.replace(/\D/g, '').slice(0, 4);
    const cleanName = name.trim();

    if (cleanPin.length !== 4) {
      setError('Введи 4-значний PIN-код гри з проєктора.');
      return;
    }
    if (cleanName.length < 2) {
      setError('Впиши своє ім’я (хоча б 2 літери).');
      return;
    }

    setBusy(true);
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

      if (sErr) throw sErr;
      if (!session) {
        setError(`Активну гру з кодом ${cleanPin} не знайдено. Перевір цифри на проєкторі.`);
        setBusy(false);
        return;
      }

      let team = 'class';
      if (session.mode === 'tower') {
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

      if (pErr) throw pErr;

      saveLivePlayer({
        sessionId: session.id,
        playerId: player.id,
        displayName: player.display_name,
        team: player.team,
      });

      onJoined(session.id);
    } catch (err) {
      setError(err.message || 'Не вдалося приєднатися до гри.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-paper">
      <div className="w-full max-w-sm space-y-5">
        <div className="text-center space-y-1.5">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-gradient-to-br from-teal-800 to-amber-600 text-white flex items-center justify-center text-2xl shadow">
            🎮
          </div>
          <h1 className="font-editorial text-2xl font-bold text-stone-900">Жива гра Clio.UA</h1>
          <p className="text-sm text-stone-500">Введи 4-значний PIN із проєктора</p>
        </div>

        <form onSubmit={handleJoin} className="warm-card p-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">PIN-код гри (4 цифри)</label>
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={4}
              value={pin}
              onChange={(e) => {
                setPin(e.target.value.replace(/\D/g, '').slice(0, 4));
                setError('');
              }}
              placeholder="1234"
              autoFocus={!initialPin}
              className="w-full px-4 py-3 text-center text-3xl font-mono font-extrabold tracking-[0.35em] rounded-2xl border border-stone-300 bg-white focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
            />
          </div>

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
              autoFocus={Boolean(initialPin) && !name}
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
            disabled={busy}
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
