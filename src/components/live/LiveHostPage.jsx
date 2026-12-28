import { useEffect, useMemo, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  Activity,
  ArrowLeft,
  Castle,
  Check,
  Copy,
  Crown,
  Flag,
  Play,
  Table2,
  Users,
  X,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { extractLiveQuestions, TEAM_IDS, TEAM_META } from '../../lib/liveGame';
import { playDing } from '../../lib/sfx';
import OlympicCeremony from '../OlympicCeremony';
import BossArenaCard from './BossArenaCard';
import {
  computeLivePlayerMetrics,
  LiveActivityRadarPanel,
  LiveResultsModal,
} from './LiveActivityComponents';

export default function LiveHostPage({ sessionId, onExit }) {
  const [session, setSession] = useState(null);
  const [topicTitle, setTopicTitle] = useState('');
  const [totalQuestions, setTotalQuestions] = useState(0);
  const [players, setPlayers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [lastHit, setLastHit] = useState(null);
  const [radarOpen, setRadarOpen] = useState(false);
  const [resultsOpen, setResultsOpen] = useState(false);
  const [localActivityMap, setLocalActivityMap] = useState({});
  const [nowMs, setNowMs] = useState(() => Date.now());

  const prevHpRef = useRef(null);
  const finishTimerRef = useRef(null);

  async function loadAll() {
    const [sRes, pRes] = await Promise.all([
      supabase.from('clio_live_sessions').select('*').eq('id', sessionId).maybeSingle(),
      supabase
        .from('clio_live_players')
        .select('id, session_id, student_id, display_name, team, correct_count, answered_count, score, last_active_at, created_at')
        .eq('session_id', sessionId)
        .order('created_at', { ascending: true })
        .then(async (res) => {
          if (!res.error) return res;
          return supabase
            .from('clio_live_players')
            .select('id, session_id, student_id, display_name, team, correct_count, created_at')
            .eq('session_id', sessionId)
            .order('created_at', { ascending: true });
        }),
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
        .select('title, pack_json')
        .eq('topic_id', sRes.data.topic_id)
        .maybeSingle();
      if (packRow?.title) setTopicTitle(packRow.title);
      if (packRow?.pack_json) {
        const qs = extractLiveQuestions(packRow.pack_json);
        setTotalQuestions(Array.isArray(qs) ? qs.length : 0);
      }
    }
    setLoading(false);
  }

  useEffect(() => {
    loadAll();
  }, [sessionId]);

  useEffect(() => {
    return () => {
      if (finishTimerRef.current) window.clearTimeout(finishTimerRef.current);
    };
  }, []);

  // Періодичне оновлення часу для статусу «Пауза (> 30 с)» у Радарі активності
  useEffect(() => {
    if (session?.status !== 'playing') return undefined;
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 5000);
    return () => window.clearInterval(id);
  }, [session?.status]);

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
              playDing(true);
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
            setPlayers((prev) => {
              const existing = prev.find((p) => p.id === payload.new.id);
              const prevCorrect = existing?.correct_count || 0;
              const nextCorrect = payload.new.correct_count || 0;
              const prevAnswered = existing?.answered_count || 0;
              const nextAnswered = payload.new.answered_count || 0;
              const ts = Date.now();
              if (nextCorrect > prevCorrect && payload.new.display_name) {
                setLastHit({ playerName: payload.new.display_name, ts });
              }
              if (nextCorrect > prevCorrect || nextAnswered > prevAnswered) {
                setLocalActivityMap((m) => ({ ...m, [payload.new.id]: ts }));
              }
              return prev.map((p) => (p.id === payload.new.id ? payload.new : p));
            });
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

  // Автозавершення, якщо HP Боса впало до 0 (коротка пауза для банера «Боса подолано!»)
  useEffect(() => {
    if (session?.mode === 'boss' && session.status === 'playing' && (session.boss_hp ?? 1) <= 0) {
      if (finishTimerRef.current) window.clearTimeout(finishTimerRef.current);
      finishTimerRef.current = window.setTimeout(() => {
        updateStatus('finished');
      }, 2800);
    }
    return () => {
      if (finishTimerRef.current) {
        window.clearTimeout(finishTimerRef.current);
        finishTimerRef.current = null;
      }
    };
  }, [session?.boss_hp, session?.status, session?.mode]);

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

  const activeCount = useMemo(
    () =>
      players.filter((p) => {
        const m = computeLivePlayerMetrics(p, {
          totalQuestions,
          nowMs,
          localLastActiveMs: localActivityMap[p.id] || null,
        });
        return m.liveStatus.key === 'active';
      }).length,
    [players, totalQuestions, nowMs, localActivityMap]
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
      <div className="fixed inset-0 bg-[#111827] text-[#F1F5F9] flex items-center justify-center text-lg">
        Завантажуємо живу гру…
      </div>
    );
  }

  if (error || !session) {
    return (
      <div className="fixed inset-0 bg-[#111827] text-[#F1F5F9] flex flex-col items-center justify-center p-6 gap-4">
        <p className="text-rose-400 text-lg">{error || 'Помилка завантаження гри.'}</p>
        <button
          type="button"
          onClick={onExit}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1E293B] border border-slate-700/70 hover:bg-slate-700 text-[#F1F5F9] font-semibold transition"
        >
          <ArrowLeft size={16} strokeWidth={1.75} />
          <span>Назад у кабінет</span>
        </button>
      </div>
    );
  }

  const maxFloors = Math.max(5, ...teamStats.map((t) => t.floors));

  return (
    <div className="fixed inset-0 z-50 bg-[#111827] text-[#F1F5F9] flex flex-col justify-between p-4 sm:px-7 sm:py-4 gap-3 overflow-y-auto">
      {/* Верхня панель */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 shrink-0">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold uppercase tracking-wider text-amber-400">
            {session.mode === 'boss' ? (
              <Crown size={15} strokeWidth={1.75} />
            ) : (
              <Castle size={15} strokeWidth={1.75} />
            )}
            <span>
              Clio.UA • Жива гра • {session.mode === 'boss' ? 'Спільний Бос теми' : 'Командна вежа'}
            </span>
          </div>
          <h1 className="font-editorial text-xl sm:text-2xl font-bold text-[#F1F5F9] truncate">
            {topicTitle || session.topic_id}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span className="px-3.5 py-1.5 rounded-xl bg-[#1E293B] border border-slate-700/70 font-mono text-sm font-extrabold text-amber-300 tabular-nums">
            PIN: {session.pin_code}
          </span>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1E293B] border border-slate-700/70 text-xs font-bold text-[#F1F5F9]">
            <Users size={14} strokeWidth={1.75} className="text-emerald-400" />
            <span className="tabular-nums">
              {session.status === 'playing'
                ? `Активні: ${activeCount} / ${players.length}`
                : `Гравців: ${players.length}`}
            </span>
          </span>
          {session.status === 'playing' && (
            <button
              type="button"
              onClick={() => setRadarOpen((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white transition"
            >
              <Activity size={14} strokeWidth={1.75} />
              <span>Деталі по учнях</span>
            </button>
          )}
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#1E293B] border border-slate-700/70 hover:bg-slate-700 text-sm font-bold text-[#F1F5F9] transition"
          >
            <span>Вийти</span>
            <X size={15} strokeWidth={1.75} />
          </button>
        </div>
      </div>

      {/* Стан 1: ЛОБІ */}
      {session.status === 'lobby' && (
        <div className="flex-1 grid lg:grid-cols-2 gap-6 items-center my-2 max-w-6xl w-full mx-auto">
          <div className="bg-[#fffdf9] text-slate-900 rounded-2xl p-6 sm:p-7 flex flex-col items-center text-center gap-4 shadow-2xl">
            <div className="text-xs sm:text-sm font-bold text-teal-800 uppercase tracking-wide">
              Скануй QR-код або вводь PIN на /live/join
            </div>
            <div className="p-3.5 bg-white rounded-2xl border-2 border-slate-900">
              <QRCodeSVG value={joinUrl} size={220} level="M" />
            </div>
            <div
              className="font-mono font-extrabold tracking-[0.25em] text-teal-900 leading-none"
              style={{ fontSize: 'clamp(44px, 5.5vw, 72px)' }}
            >
              {session.pin_code}
            </div>
            <button
              type="button"
              onClick={copyLink}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-teal-800 hover:bg-teal-900 text-white text-sm font-bold transition"
            >
              {copied ? (
                <>
                  <Check size={16} strokeWidth={1.75} />
                  <span>Посилання скопійовано!</span>
                </>
              ) : (
                <>
                  <Copy size={16} strokeWidth={1.75} />
                  <span>Скопіювати посилання</span>
                </>
              )}
            </button>
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-editorial text-2xl font-bold text-[#F1F5F9]">
                Учні в лобі ({players.length})
              </h2>
              <span className="inline-flex items-center gap-1.5 text-xs text-emerald-400 font-bold">
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                <span>Live</span>
              </span>
            </div>

            <div className="min-h-[180px] max-h-[300px] overflow-y-auto p-4 rounded-2xl bg-[#1E293B]/80 border border-slate-700/70 flex flex-wrap content-start gap-2.5">
              {players.length === 0 ? (
                <div className="w-full text-center text-slate-400 py-10 text-sm">
                  Очікуємо перших гравців…
                </div>
              ) : (
                players.map((p) => {
                  const tm = TEAM_META[p.team];
                  return (
                    <span
                      key={p.id}
                      className="px-3.5 py-2 rounded-xl bg-slate-800 border border-slate-600/60 text-sm font-bold text-[#F1F5F9] flex items-center gap-2"
                    >
                      {session.mode === 'tower' && tm && (
                        <span className={`w-2.5 h-2.5 rounded-full ${tm.bg}`} />
                      )}
                      <span>{p.display_name}</span>
                    </span>
                  );
                })
              )}
            </div>

            <button
              type="button"
              onClick={() => updateStatus('playing')}
              className="w-full py-3.5 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-lg font-extrabold shadow-xl transition inline-flex items-center justify-center gap-2"
            >
              <Play size={20} strokeWidth={2} />
              <span>Почати гру!</span>
            </button>
          </div>
        </div>
      )}

      {/* Стан 2: АКТИВНА ГРА */}
      {session.status === 'playing' && (
        <div className="flex-1 flex flex-col items-center justify-center min-h-0 max-w-6xl w-full mx-auto gap-3">
          {session.mode === 'boss' ? (
            <BossArenaCard
              hp={session.boss_hp ?? 0}
              maxHp={session.boss_max_hp ?? 1000}
              hitsCount={totalHits}
              bossName={session.boss_name}
              bossId={session.boss_id}
              lastHit={lastHit}
            />
          ) : (
            /* Режим «Командна вежа» */
            <div className="w-full bg-[#1E293B]/80 border border-slate-700/70 rounded-2xl p-5 sm:p-7 shadow-2xl">
              <div className="grid grid-cols-3 gap-6 items-end h-[360px] pt-6">
                {teamStats.map((t) => {
                  const pct = Math.max(10, Math.round((t.floors / maxFloors) * 100));
                  return (
                    <div key={t.id} className="flex flex-col items-center justify-end h-full gap-3">
                      <div className="text-2xl sm:text-3xl font-extrabold font-mono text-amber-300 tabular-nums">
                        {t.floors} <span className="text-sm font-sans text-slate-300">пов.</span>
                      </div>
                      <div className="w-full max-w-[160px] flex-1 bg-slate-900/70 rounded-t-3xl flex items-end overflow-hidden border border-slate-700/70 p-1">
                        <div
                          className={`w-full rounded-t-2xl bg-gradient-to-t ${t.bar} transition-all duration-500 flex items-start justify-center pt-3 text-white`}
                          style={{ height: `${pct}%` }}
                        >
                          <Castle size={22} strokeWidth={1.75} />
                        </div>
                      </div>
                      <div className="text-center">
                        <div className="inline-flex items-center gap-2 text-base sm:text-lg font-extrabold text-[#F1F5F9]">
                          <span className={`w-3 h-3 rounded-full ${t.bg}`} />
                          <span>{t.label}</span>
                        </div>
                        <div className="text-xs text-slate-400">Учнів: {t.members.length}</div>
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
            className="shrink-0 inline-flex items-center gap-2 px-6 py-2.5 rounded-2xl bg-[#1E293B] border border-slate-700/70 hover:bg-slate-700 text-[#F1F5F9] text-sm sm:text-base font-bold transition"
          >
            <Flag size={16} strokeWidth={1.75} className="text-amber-300" />
            <span>Завершити гру і показати переможців</span>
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
          <>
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

            <button
              type="button"
              onClick={() => setResultsOpen(true)}
              className="fixed bottom-4 left-4 z-[60] inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1E2430] hover:bg-[#1E293B] border border-amber-400/50 text-[#F1F5F9] text-sm font-bold shadow-2xl transition"
            >
              <Table2 size={16} strokeWidth={1.75} className="text-amber-300" />
              <span>Індивідуальні результати ({players.length})</span>
            </button>
          </>
        );
      })()}

      <LiveActivityRadarPanel
        open={radarOpen}
        onClose={() => setRadarOpen(false)}
        players={players}
        totalQuestions={totalQuestions}
        nowMs={nowMs}
        localActivityMap={localActivityMap}
        mode={session.mode}
      />

      <LiveResultsModal
        open={resultsOpen}
        onClose={() => setResultsOpen(false)}
        title={topicTitle || session.topic_id || 'Жива гра'}
        mode={session.mode}
        createdAt={session.created_at}
        players={players}
        totalQuestions={totalQuestions}
        theme="dark"
      />

      <div className="shrink-0 text-center text-[11px] text-slate-500">
        Clio.UA 2.0 • Supabase Realtime
      </div>
    </div>
  );
}
