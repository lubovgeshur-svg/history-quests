import { useEffect, useMemo, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { supabase } from '../../lib/supabase';
import { TEAM_IDS, TEAM_META } from '../../lib/liveGame';
import { playDing } from '../../lib/sfx';
import OlympicCeremony from '../OlympicCeremony';

function BossSvg({ hit }) {
  return (
    <svg viewBox="0 0 180 180" className={`w-48 h-48 sm:w-56 sm:h-56 transition-transform ${hit ? 'animate-shake scale-95' : 'mascot-idle'}`}>
      {/* Золота корона */}
      <polygon points="48,50 60,18 82,42 90,14 98,42 120,18 132,50" fill="#facc15" stroke="#b45309" strokeWidth="3.5" strokeLinejoin="round" />
      <circle cx="90" cy="14" r="5" fill="#ef4444" />
      <circle cx="60" cy="18" r="4" fill="#38bdf8" />
      <circle cx="120" cy="18" r="4" fill="#38bdf8" />
      {/* Хмара-тіло «Хаосу Дат» */}
      <ellipse cx="90" cy="108" rx="60" ry="52" fill={hit ? '#ef4444' : '#581c87'} stroke="#fbbf24" strokeWidth="4" />
      <circle cx="44" cy="105" r="24" fill={hit ? '#dc2626' : '#6b21a8'} />
      <circle cx="136" cy="105" r="24" fill={hit ? '#dc2626' : '#6b21a8'} />
      {/* Годинникові руни на лобі */}
      <text x="90" y="76" textAnchor="middle" fill="#fde68a" fontSize="14" fontWeight="bold" fontFamily="monospace">
        1789? 988? 1648?
      </text>
      {/* Очі */}
      <ellipse cx="68" cy="102" rx="12" ry="10" fill="#fef3c7" />
      <ellipse cx="112" cy="102" rx="12" ry="10" fill="#fef3c7" />
      {hit ? (
        <g stroke="#991b1b" strokeWidth="4" strokeLinecap="round">
          <line x1="62" y1="96" x2="74" y2="108" />
          <line x1="74" y1="96" x2="62" y2="108" />
          <line x1="106" y1="96" x2="118" y2="108" />
          <line x1="118" y1="96" x2="106" y2="108" />
        </g>
      ) : (
        <g>
          <circle cx="70" cy="102" r="5" fill="#1c1917" />
          <circle cx="110" cy="102" r="5" fill="#1c1917" />
          <path d="M54 88 L80 95" stroke="#fde047" strokeWidth="4" strokeLinecap="round" />
          <path d="M126 88 L100 95" stroke="#fde047" strokeWidth="4" strokeLinecap="round" />
        </g>
      )}
      {/* Рот */}
      <path d={hit ? 'M70 132 Q90 120 110 132' : 'M66 126 Q90 142 114 126'} fill="none" stroke="#fef3c7" strokeWidth="4.5" strokeLinecap="round" />
    </svg>
  );
}

export default function LiveHostPage({ sessionId, onExit }) {
  const [session, setSession] = useState(null);
  const [topicTitle, setTopicTitle] = useState('');
  const [players, setPlayers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [bossHit, setBossHit] = useState(false);

  const prevHpRef = useRef(null);

  async function loadAll() {
    const [sRes, pRes] = await Promise.all([
      supabase.from('clio_live_sessions').select('*').eq('id', sessionId).maybeSingle(),
      supabase.from('clio_live_players').select('*').eq('session_id', sessionId).order('created_at', { ascending: true }),
    ]);
    if (sRes.error) {
      setError(sRes.error.message);
      setLoading(false);
      return;
    }
    if (!sRes.data) {
      setError('Сесію живої гри не знайдено.');
      setLoading(false);
      return;
    }
    setSession(sRes.data);
    prevHpRef.current = sRes.data.boss_hp;
    setPlayers(pRes.data || []);

    if (sRes.data.topic_id) {
      const { data: packRow } = await supabase
        .from('clio_lesson_packs')
        .select('title')
        .eq('topic_id', sRes.data.topic_id)
        .maybeSingle();
      if (packRow?.title) setTopicTitle(packRow.title);
    }
    setLoading(false);
  }

  useEffect(() => {
    loadAll();
  }, [sessionId]);

  // Supabase Realtime підписка на clio_live_sessions та clio_live_players
  useEffect(() => {
    const channel = supabase
      .channel(`clio-live-host-${sessionId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'clio_live_sessions', filter: `id=eq.${sessionId}` },
        (payload) => {
          if (payload.new) {
            const next = payload.new;
            if (prevHpRef.current !== null && next.boss_hp < prevHpRef.current) {
              setBossHit(true);
              playDing(true);
              setTimeout(() => setBossHit(false), 450);
            }
            prevHpRef.current = next.boss_hp;
            setSession(next);
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'clio_live_players', filter: `session_id=eq.${sessionId}` },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            setPlayers((prev) => (prev.some((p) => p.id === payload.new.id) ? prev : [...prev, payload.new]));
          } else if (payload.eventType === 'UPDATE') {
            setPlayers((prev) => prev.map((p) => (p.id === payload.new.id ? payload.new : p)));
          } else if (payload.eventType === 'DELETE') {
            setPlayers((prev) => prev.filter((p) => p.id !== payload.old.id));
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [sessionId]);

  // Автозавершення, якщо HP Боса впало до 0
  useEffect(() => {
    if (session?.mode === 'boss' && session.status === 'playing' && (session.boss_hp ?? 1) <= 0) {
      updateStatus('finished');
    }
  }, [session?.boss_hp, session?.status, session?.mode]);

  // Фінальна церемонія «Олімпійський Фінал» запускає власні фанфари та золотий спалах на <canvas>

  async function updateStatus(nextStatus) {
    const { data, error: err } = await supabase
      .from('clio_live_sessions')
      .update({ status: nextStatus })
      .eq('id', sessionId)
      .select('*')
      .single();
    if (err) setError(err.message);
    else if (data) setSession(data);
  }

  const cleanHostPin = session ? String(session.pin_code || '').replace(/\D/g, '').trim() : '';
  const joinUrl = session ? `${window.location.origin}/live/join?pin=${encodeURIComponent(cleanHostPin)}` : '';

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(`${joinUrl} (Код: ${session.pin_code})`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Ігноруємо
    }
  }

  const totalHits = useMemo(
    () => players.reduce((acc, p) => acc + (p.correct_count || 0), 0),
    [players]
  );

  const top3Players = useMemo(
    () => [...players].sort((a, b) => (b.correct_count || 0) - (a.correct_count || 0)).slice(0, 3),
    [players]
  );

  const teamStats = useMemo(() => {
    return TEAM_IDS.map((tid) => {
      const members = players.filter((p) => p.team === tid);
      const floors = members.reduce((acc, p) => acc + (p.correct_count || 0), 0);
      return { ...TEAM_META[tid], members, floors };
    });
  }, [players]);

  const sortedTeams = useMemo(
    () => [...teamStats].sort((a, b) => b.floors - a.floors),
    [teamStats]
  );

  if (loading) {
    return (
      <div className="fixed inset-0 bg-stone-950 text-white flex items-center justify-center text-lg">
        Завантажуємо живу гру…
      </div>
    );
  }

  if (error || !session) {
    return (
      <div className="fixed inset-0 bg-stone-950 text-white flex flex-col items-center justify-center p-6 gap-4">
        <p className="text-rose-400 text-lg">{error || 'Помилка завантаження гри.'}</p>
        <button onClick={onExit} className="px-5 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 font-bold">
          ← Назад у кабінет
        </button>
      </div>
    );
  }

  const hpPct = session.boss_max_hp > 0
    ? Math.max(0, Math.round(((session.boss_hp ?? 0) / session.boss_max_hp) * 100))
    : 0;
  const maxFloors = Math.max(5, ...teamStats.map((t) => t.floors));

  return (
    <div className="fixed inset-0 z-50 bg-[#0d1021] text-white flex flex-col justify-between p-5 sm:p-8 overflow-y-auto">
      {/* Верхня панель */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-xs sm:text-sm font-bold uppercase tracking-wider text-amber-400">
            Clio.UA • Жива гра • {session.mode === 'boss' ? '🐉 Спільний Бос теми' : '🏰 Командна вежа'}
          </div>
          <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-white">
            {topicTitle || session.topic_id}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <span className="px-3.5 py-2 rounded-xl bg-white/10 font-mono text-sm font-extrabold text-amber-300">
            PIN: {session.pin_code}
          </span>
          <span className="px-3 py-2 rounded-xl bg-white/10 text-xs font-bold">
            👥 Гравців: {players.length}
          </span>
          <button
            type="button"
            onClick={onExit}
            className="px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-sm font-bold transition"
          >
            Вийти ✕
          </button>
        </div>
      </div>

      {/* Стан 1: ЛОБІ */}
      {session.status === 'lobby' && (
        <div className="flex-1 grid lg:grid-cols-2 gap-8 items-center my-6 max-w-6xl w-full mx-auto">
          <div className="bg-[#fffdf9] text-stone-900 rounded-3xl p-6 sm:p-8 flex flex-col items-center text-center gap-4 shadow-2xl">
            <div className="text-sm font-bold text-teal-800 uppercase tracking-wide">
              Скануй QR-код або вводь PIN на /live/join
            </div>
            <div className="p-4 bg-white rounded-2xl border-2 border-stone-900">
              <QRCodeSVG value={joinUrl} size={230} level="M" />
            </div>
            <div
              className="font-mono font-extrabold tracking-[0.25em] text-teal-900 leading-none"
              style={{ fontSize: 'clamp(48px, 6vw, 76px)' }}
            >
              {session.pin_code}
            </div>
            <button
              type="button"
              onClick={copyLink}
              className="px-5 py-2.5 rounded-xl bg-teal-800 hover:bg-teal-900 text-white text-sm font-bold transition"
            >
              {copied ? '✓ Посилання скопійовано!' : '📋 Скопіювати посилання'}
            </button>
          </div>

          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="font-editorial text-2xl font-bold">
                Учні в лобі ({players.length})
              </h2>
              <span className="text-xs text-emerald-400 font-bold">● Live</span>
            </div>

            <div className="min-h-[180px] max-h-[300px] overflow-y-auto p-4 rounded-3xl bg-white/5 border border-white/15 flex flex-wrap content-start gap-2.5">
              {players.length === 0 ? (
                <div className="w-full text-center text-white/50 py-10 text-sm">
                  Очікуємо перших гравців…
                </div>
              ) : (
                players.map((p) => {
                  const tm = TEAM_META[p.team];
                  return (
                    <span
                      key={p.id}
                      className="px-3.5 py-2 rounded-xl bg-white/10 border border-white/15 text-sm font-bold flex items-center gap-1.5"
                    >
                      {session.mode === 'tower' && tm && <span>{tm.emoji}</span>}
                      <span>{p.display_name}</span>
                    </span>
                  );
                })
              )}
            </div>

            <button
              type="button"
              onClick={() => updateStatus('playing')}
              className="w-full py-4 rounded-2xl bg-amber-400 hover:bg-amber-300 text-stone-950 text-xl font-extrabold shadow-xl transition"
            >
              🚀 Почати гру!
            </button>
          </div>
        </div>
      )}

      {/* Стан 2: АКТИВНА ГРА */}
      {session.status === 'playing' && (
        <div className="flex-1 flex flex-col items-center justify-center my-4 max-w-5xl w-full mx-auto gap-6">
          {session.mode === 'boss' ? (
            <div className="w-full bg-white/5 border border-white/15 rounded-3xl p-6 sm:p-10 flex flex-col items-center gap-6 relative overflow-hidden">
              {bossHit && (
                <div className="pointer-events-none absolute top-6 right-8 text-3xl sm:text-4xl font-extrabold text-amber-300 animate-combo">
                  -100 💥
                </div>
              )}

              <div className="text-center space-y-1">
                <div className="text-xs uppercase tracking-widest text-rose-400 font-extrabold">
                  Бос теми
                </div>
                <h2 className="font-editorial text-3xl sm:text-4xl font-bold text-amber-300">
                  👑 Хаос Дат
                </h2>
              </div>

              <BossSvg hit={bossHit} />

              {/* Широка смужка HP */}
              <div className="w-full max-w-2xl space-y-2">
                <div className="flex items-center justify-between text-sm sm:text-base font-extrabold">
                  <span className="text-rose-300">❤️ Здоров’я Боса</span>
                  <span className="font-mono text-amber-300">
                    {session.boss_hp} / {session.boss_max_hp} HP ({hpPct}%)
                  </span>
                </div>
                <div className="h-7 rounded-full bg-stone-900 border-2 border-amber-400/50 overflow-hidden p-0.5">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-rose-600 via-orange-500 to-amber-400 transition-all duration-300"
                    style={{ width: `${hpPct}%` }}
                  />
                </div>
              </div>

              <div className="text-sm text-white/75">
                Влучань класу: <strong className="text-amber-300 text-lg">{totalHits}</strong>
              </div>
            </div>
          ) : (
            /* Режим «Командна вежа» */
            <div className="w-full bg-white/5 border border-white/15 rounded-3xl p-6 sm:p-8">
              <div className="grid grid-cols-3 gap-6 items-end h-[360px] pt-8">
                {teamStats.map((t) => {
                  const pct = Math.max(10, Math.round((t.floors / maxFloors) * 100));
                  return (
                    <div key={t.id} className="flex flex-col items-center justify-end h-full gap-3">
                      <div className="text-2xl sm:text-3xl font-extrabold font-mono text-amber-300">
                        {t.floors} <span className="text-sm font-sans text-white/70">пов.</span>
                      </div>
                      <div className="w-full max-w-[160px] flex-1 bg-white/10 rounded-t-3xl flex items-end overflow-hidden border border-white/15 p-1">
                        <div
                          className={`w-full rounded-t-2xl bg-gradient-to-t ${t.bar} transition-all duration-500 flex items-start justify-center pt-3`}
                          style={{ height: `${pct}%` }}
                        >
                          <span className="text-2xl">🏰</span>
                        </div>
                      </div>
                      <div className="text-center">
                        <div className="text-base sm:text-lg font-extrabold">
                          {t.emoji} {t.label}
                        </div>
                        <div className="text-xs text-white/60">Учнів: {t.members.length}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => updateStatus('finished')}
            className="px-7 py-3 rounded-2xl bg-white/15 hover:bg-white/25 text-white text-sm sm:text-base font-bold transition"
          >
            🏁 Завершити гру і показати переможців
          </button>
        </div>
      )}

      {/* Стан 3: ФІНІШ — Олімпійський Фінал із реальними даними сесії */}
      {session.status === 'finished' && (() => {
        const isBossMode = session.mode === 'boss';
        const bossDefeated = (session.boss_hp ?? 0) <= 0;
        const maxPossibleHits = Math.max(1, players.length * 6);
        const accuracyPct = isBossMode && session.boss_max_hp > 0
          ? Math.min(100, Math.round(((session.boss_max_hp - Math.max(0, session.boss_hp ?? 0)) / session.boss_max_hp) * 100))
          : Math.min(100, Math.round((totalHits / maxPossibleHits) * 100));

        const podiumData = isBossMode
          ? top3Players.map((p, i) => ({
              rank: i + 1,
              name: p.display_name,
              scoreLabel: `${p.correct_count || 0} влучань`,
              highlight: i === 0 ? 'Найпотужніший внесок у перемогу' : 'Точні відповіді у вирішальний момент',
            }))
          : sortedTeams.slice(0, 3).map((t, i) => ({
              rank: i + 1,
              name: t.label,
              scoreLabel: `${t.floors} пов.`,
              highlight: `Учасників у команді: ${t.members.length}`,
            }));

        const leaderName = top3Players[0]?.display_name || (sortedTeams[0]?.label ?? 'Клас');
        const runnerUpName = top3Players[1]?.display_name || leaderName;
        const nominationsData = [
          {
            id: 'live-n1',
            title: 'Залізна точність',
            winnerName: leaderName,
            metric: `${top3Players[0]?.correct_count || 0} точних відповідей`,
            icon: 'target',
            accent: 'emerald',
          },
          {
            id: 'live-n2',
            title: 'Прорив дня',
            winnerName: runnerUpName,
            metric: 'Високий темп упродовж гри',
            icon: 'trending',
            accent: 'sky',
          },
          {
            id: 'live-n3',
            title: 'Рятівник експедиції',
            winnerName: sortedTeams[0]?.label || 'Весь клас',
            metric: `${totalHits} спільних влучань`,
            icon: 'handshake',
            accent: 'amber',
          },
        ];

        return (
          <OlympicCeremony
            title={topicTitle || session.topic_id || 'Жива гра Clio.UA'}
            subtitle={isBossMode ? 'Спільний Бос теми · Live' : 'Командна вежа · Live'}
            themeId={isBossMode ? 'cossack' : 'olympic'}
            variant="projector"
            classStats={{
              totalElevation: totalHits * 100,
              accuracyPercent: accuracyPct,
              participantsLabel: isBossMode
                ? `Учасників: ${players.length}`
                : `${sortedTeams.length} команди · ${players.length} учнів`,
            }}
            podium={podiumData}
            nominations={nominationsData}
            pedagogySummary={{
              strongest: {
                label: isBossMode
                  ? (bossDefeated ? 'Боса теми «Хаос Дат» повністю переможено' : 'Клас дав потужний спільний бій')
                  : `Команда «${sortedTeams[0]?.label || 'Переможці'}» очолила вежу`,
                stat: `${totalHits} точних відповідей класу`,
              },
              hardestBoss: {
                question: 'Підсумок живої сесії',
                answer: `Загалом зафіксовано ${totalHits} правильних відповідей від ${players.length} гравців.`,
                memoryAnchor: 'Натисніть «Завершити», щоб повернутися в кабінет учителя й переглянути Журнал.',
              },
            }}
            onClose={onExit}
          />
        );
      })()}

      <div className="text-center text-xs text-white/40">
        Clio.UA 2.0 • Supabase Realtime
      </div>
    </div>
  );
}
