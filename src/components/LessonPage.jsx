import { useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { pickEffortBadge } from '../lib/lessonPack';
import { loadSkin, saveSkin, SKINS, STATION_META } from '../lib/clioTheme';
import { loadSfxEnabled, playDing, playSoftMiss, saveSfxEnabled } from '../lib/sfx';
import { recordQuestionStat } from '../lib/questionStats';
import { checkRematchAvailable } from '../lib/elevation';
import { awardStudentElevation } from '../lib/elevationEngine';
import { useAntiCheat } from '../hooks/useAntiCheat';
import { calculateGrade12, getHonestyStatus, resolveGrade12 } from '../lib/grading';
import AntiCheatToast from './AntiCheatToast';
import Station1Warmup from './lesson/Station1Warmup';
import Station2Flashcards from './lesson/Station2Flashcards';
import Station3Pairs from './lesson/Station3Pairs';
import Station4Check from './lesson/Station4Check';
import LessonFinish from './lesson/LessonFinish';
import ProjectorLessonView from './lesson/ProjectorLessonView';
import SnowOverlay from './lesson/SkinEffects';
import LessonCoverBanner from './LessonCoverBanner';
import MarkerDetectorWarmup from './MarkerDetectorWarmup';
import VisualSniperWarmup from './VisualSniperWarmup';
import LogicPairsWarmup from './LogicPairsWarmup';
import { getBuiltinLessonPack } from '../data/builtinLessons';

export default function LessonPage({
  topicId,
  mode = 'student',
  trackLevel = 'standard',
  initialRematch = false,
  studentSession,
  onElevationAwarded,
  onBack,
}) {
  const [pack, setPack] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [skin, setSkin] = useState(() => loadSkin());
  const [skinMenuOpen, setSkinMenuOpen] = useState(false);
  const [sfxEnabled, setSfxEnabled] = useState(() => loadSfxEnabled());

  const [isRematch, setIsRematch] = useState(Boolean(initialRematch));
  const [runId, setRunId] = useState(0);
  const [elevationResult, setElevationResult] = useState(null);
  const awardedRunRef = useRef(-1);

  const [station, setStation] = useState(() => (initialRematch ? 4 : 1)); // 1..4 | 'finish'
  const [completed, setCompleted] = useState([]);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [stats, setStats] = useState({
    flashcardsRetries: 0,
    pairsPerfect: false,
    factPerfect: false,
    quizPct: 0,
    grade12: null,
    tabSwitches: 0,
    durationSec: null,
    badge: '',
    reflection: null,
  });

  const antiCheat = useAntiCheat(mode !== 'projector' && station === 4, runId);

  useEffect(() => {
    (async () => {
      setLoading(true);
      setError('');
      const builtin = getBuiltinLessonPack(topicId);
      try {
        const { data, error: err } = await supabase
          .from('clio_lesson_packs')
          .select('topic_id, pack_json')
          .eq('topic_id', topicId)
          .maybeSingle();

        if (data?.pack_json) {
          const merged =
            builtin?.meta?.cover && !data.pack_json?.meta?.cover
              ? {
                  ...data.pack_json,
                  meta: { ...(data.pack_json.meta || {}), cover: builtin.meta.cover },
                }
              : data.pack_json;
          setPack(merged);
        } else if (builtin) {
          setPack(builtin);
        } else if (err) {
          setError(err.message);
        } else {
          setError('Для цієї теми ще не завантажено JSON-урок.');
        }
      } catch (e) {
        if (builtin) {
          setPack(builtin);
        } else {
          setError(e?.message || 'Не вдалося завантажити урок.');
        }
      }
      setLoading(false);
    })();
  }, [topicId]);

  function changeSkin(nextSkin) {
    setSkin(nextSkin);
    saveSkin(nextSkin);
    setSkinMenuOpen(false);
  }

  function toggleSfx() {
    const next = !sfxEnabled;
    setSfxEnabled(next);
    saveSfxEnabled(next);
  }

  function handleHit() {
    playDing(sfxEnabled);
    setCombo((c) => {
      const next = c + 1;
      setMaxCombo((m) => Math.max(m, next));
      return next;
    });
  }

  function handleMiss() {
    playSoftMiss(sfxEnabled);
    setCombo(0);
  }

  function handleRecordStat(stat) {
    if (mode === 'projector' || !studentSession?.classId) return;
    recordQuestionStat({
      classId: studentSession.classId,
      topicId,
      ...stat,
    });
  }

  async function persistProgress(nextCompleted, nextStats) {
    if (!studentSession?.studentId) return;
    try {
      // Антисаботаж: зчитуємо наявний запис, щоб повторна гірша спроба не зменшила кращий результат чи elevation_m
      const { data: existing } = await supabase
        .from('clio_lesson_progress')
        .select('*')
        .eq('student_id', studentSession.studentId)
        .eq('topic_id', topicId)
        .maybeSingle();

      const prevStations = Array.isArray(existing?.completed_stations) ? existing.completed_stations : [];
      const mergedStations = Array.from(new Set([...prevStations, ...nextCompleted])).sort((a, b) => a - b);

      const prevScore = existing?.quiz_score ?? null;
      const incomingScore = nextStats.quizPct ?? null;
      const bestScore =
        prevScore === null && incomingScore === null
          ? null
          : Math.max(Number(prevScore ?? 0), Number(incomingScore ?? 0));

      const prevGrade12 = resolveGrade12(existing);
      const incomingGrade12 =
        nextStats.grade12 !== null && nextStats.grade12 !== undefined
          ? Number(nextStats.grade12)
          : incomingScore !== null
            ? calculateGrade12(incomingScore, 100)
            : null;
      const bestGrade12 =
        prevGrade12 === null && incomingGrade12 === null
          ? null
          : Math.max(Number(prevGrade12 ?? 0), Number(incomingGrade12 ?? 0));

      const basePayload = {
        class_id: studentSession.classId,
        student_id: studentSession.studentId,
        topic_id: topicId,
        completed_stations: mergedStations,
        quiz_score: bestScore,
        reflection: nextStats.reflection ?? existing?.reflection ?? null,
        badge: nextStats.badge || existing?.badge || null,
      };

      // Якщо в таблиці є колонка elevation_m — гарантуємо монотонне зростання (антисаботаж)
      if (existing && Object.prototype.hasOwnProperty.call(existing, 'elevation_m')) {
        const computedElevation = mergedStations.length * 100 + Number(bestScore ?? 0);
        basePayload.elevation_m = Math.max(Number(existing.elevation_m ?? 0), computedElevation);
      }

      const extendedPayload = {
        ...basePayload,
        grade_12: bestGrade12,
        tab_switches:
          nextStats.tabSwitches !== undefined && nextStats.tabSwitches !== null
            ? Number(nextStats.tabSwitches)
            : existing?.tab_switches ?? 0,
        duration_sec:
          nextStats.durationSec !== undefined && nextStats.durationSec !== null
            ? Number(nextStats.durationSec)
            : existing?.duration_sec ?? null,
      };

      // Graceful fallback: якщо нові колонки ще не додані SQL-міграцією — зберігаємо базовий payload
      const { error: upsertErr } = await supabase
        .from('clio_lesson_progress')
        .upsert(extendedPayload, { onConflict: 'student_id,topic_id' });

      if (upsertErr) {
        await supabase
          .from('clio_lesson_progress')
          .upsert(basePayload, { onConflict: 'student_id,topic_id' });
      }
    } catch {
      // Не блокуємо учня при тимчасовій помилці мережі
    }
  }

  async function awardLessonElevation(mergedStats, extraStats) {
    if (mode === 'projector' || awardedRunRef.current === runId) return;
    awardedRunRef.current = runId;

    const totalCount = Math.max(1, Number(extraStats.totalCount ?? 1));
    const tabSwitches = Number(mergedStats.tabSwitches ?? 0);
    const durationSec = mergedStats.durationSec ?? null;
    const grade12 = mergedStats.grade12 ?? calculateGrade12(mergedStats.quizPct ?? 0, 100);
    const honesty = getHonestyStatus(tabSwitches, durationSec, totalCount, grade12);
    const honestyStatus = honesty?.status || 'clean';

    setElevationResult({
      loading: true,
      awardedDelta: 0,
      newElevation: 0,
      leveledUp: false,
      newStation: null,
      isRepeatNoGain: false,
      isRematch,
      rematchAvailable: false,
    });

    try {
      const res = await awardStudentElevation({
        studentId: studentSession?.studentId || null,
        activityType: 'lesson',
        sourceId: topicId,
        sourceTitle: pack?.meta?.title || topicId,
        grade12,
        honestyStatus,
        tabSwitches,
        isRematch,
      });

      if (res.persisted && (res.awardedDelta > 0 || res.newElevation > 0)) {
        onElevationAwarded?.({
          delta: res.awardedDelta,
          newElevation: res.newElevation,
          newStreak: res.newStreak,
        });
      }

      const rematchAvailable = await checkRematchAvailable(studentSession?.studentId || null, topicId);

      setElevationResult({
        loading: false,
        awardedDelta: res.awardedDelta,
        newElevation: res.newElevation,
        leveledUp: res.leveledUp,
        newStation: res.newStation,
        isRepeatNoGain: res.isRepeatNoGain,
        isRematch,
        rematchAvailable,
      });
    } catch {
      setElevationResult({
        loading: false,
        awardedDelta: 0,
        newElevation: 0,
        leveledUp: false,
        newStation: null,
        isRepeatNoGain: true,
        isRematch,
        rematchAvailable: true,
      });
    }
  }

  function handleStartRematch() {
    setIsRematch(true);
    setRunId((r) => r + 1);
    setElevationResult(null);
    setCombo(0);
    setStation(4);
  }

  function markStationDone(num, extraStats = {}) {
    const nextCompleted = completed.includes(num) ? completed : [...completed, num];
    const merged = { ...stats, ...extraStats };

    if (num === 4) {
      const snap = antiCheat.getSnapshot();
      const computedGrade12 =
        extraStats.correctCount !== undefined && extraStats.totalCount !== undefined
          ? calculateGrade12(extraStats.correctCount, extraStats.totalCount)
          : calculateGrade12(extraStats.quizPct ?? merged.quizPct ?? 0, 100);
      merged.grade12 = computedGrade12;
      merged.tabSwitches = snap.tabSwitches;
      merged.durationSec = snap.durationSec;
      merged.badge = pickEffortBadge(merged);
      setCompleted(nextCompleted);
      setStats(merged);
      setStation('finish');
      (async () => {
        await persistProgress(nextCompleted, merged);
        await awardLessonElevation(merged, extraStats);
      })();
      return;
    }

    setCompleted(nextCompleted);
    setStats(merged);
    setStation(num + 1);
    persistProgress(nextCompleted, merged);
  }

  async function handleReflection(reflectionKey) {
    const merged = { ...stats, reflection: reflectionKey };
    setStats(merged);
    await persistProgress(completed, merged);
  }

  const curSkinObj = SKINS.find((s) => s.id === skin) || SKINS[0];

  if (loading) {
    return (
      <div className="clio-skin-root min-h-screen flex items-center justify-center p-6 text-sm opacity-70" data-skin={skin}>
        Завантажуємо урок…
      </div>
    );
  }

  if (error || !pack) {
    return (
      <div className="clio-skin-root min-h-screen flex items-center justify-center p-4" data-skin={skin}>
        <div className="clio-card p-6 max-w-md w-full space-y-4 text-center">
          <div className="text-3xl">📚</div>
          <p className="text-sm">{error || 'Урок не знайдено.'}</p>
          <button
            type="button"
            onClick={onBack}
            className="px-5 py-2.5 rounded-xl clio-accent-btn text-sm font-bold"
          >
            ← Повернутися назад
          </button>
        </div>
      </div>
    );
  }

  if (pack?.meta?.type === 'logic_pairs') {
    return (
      <LogicPairsWarmup
        pack={pack}
        mode={mode}
        studentSession={studentSession}
        onElevationAwarded={onElevationAwarded}
        onBack={onBack}
      />
    );
  }

  if (pack?.meta?.type === 'visual_sniper') {
    return (
      <VisualSniperWarmup
        pack={pack}
        mode={mode}
        studentSession={studentSession}
        onElevationAwarded={onElevationAwarded}
        onBack={onBack}
      />
    );
  }

  if (pack?.meta?.type === 'marker_detector') {
    return (
      <MarkerDetectorWarmup
        pack={pack}
        mode={mode}
        studentSession={studentSession}
        onElevationAwarded={onElevationAwarded}
        onBack={onBack}
      />
    );
  }

  if (mode === 'projector') {
    return (
      <ProjectorLessonView
        pack={pack}
        skin={skin}
        onChangeSkin={changeSkin}
        onExit={onBack}
      />
    );
  }

  const progressRatio = station === 'finish' ? 100 : Math.round((completed.length / 4) * 100);

  return (
    <div className="clio-skin-root min-h-screen flex flex-col relative" data-skin={skin}>
      <SnowOverlay active={skin === 'winter'} />

      <header
        className="backdrop-blur border-b sticky top-0 z-30"
        style={{ backgroundColor: 'var(--clio-header)', borderColor: 'var(--clio-border)' }}
      >
        <div className="max-w-3xl mx-auto px-4 py-3 space-y-3">
          {/* Верхній рядок: Назад, Назва, Комбо, Звук, Скін */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onBack}
              className="text-xs sm:text-sm font-semibold opacity-75 hover:opacity-100 shrink-0"
            >
              ← До тем
            </button>

            <div className="text-xs sm:text-sm font-bold truncate text-center flex-1 px-1">
              {pack.meta?.title}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {combo >= 2 && (
                <span
                  key={combo}
                  className="animate-combo px-2.5 py-1 rounded-full bg-orange-500 text-white text-xs font-extrabold shadow-sm"
                >
                  🔥 x{combo}
                </span>
              )}

              <button
                type="button"
                onClick={toggleSfx}
                title={sfxEnabled ? 'Вимкнути звукові ефекти' : 'Увімкнути звукові ефекти'}
                className="px-2.5 py-1 rounded-xl clio-card-soft text-xs font-bold transition hover:scale-105"
              >
                {sfxEnabled ? '🔊' : '🔇'}
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setSkinMenuOpen((o) => !o)}
                  title="Змінити скін"
                  className="px-2.5 py-1 rounded-xl clio-card-soft text-xs font-bold flex items-center gap-1 transition hover:scale-105"
                >
                  <span>{curSkinObj.emoji}</span>
                  <span className="hidden sm:inline">{curSkinObj.label.split(' ')[0]}</span>
                </button>
                {skinMenuOpen && (
                  <div className="absolute right-0 mt-1.5 w-48 clio-card p-1.5 shadow-xl z-40 space-y-1">
                    {SKINS.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => changeSkin(s.id)}
                        className={`w-full px-3 py-2 rounded-xl text-left text-xs font-bold flex items-center gap-2 transition ${
                          skin === s.id ? 'clio-accent-btn' : 'hover:bg-black/5'
                        }`}
                      >
                        <span>{s.emoji}</span>
                        <span>{s.label}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Горизонтальний анімований шлях із 4 порталами */}
          <div className="relative pt-1 pb-0.5">
            <div className="absolute top-5 left-8 right-8 h-1 rounded-full bg-black/10 overflow-hidden">
              <div
                className="h-full transition-all duration-500 rounded-full"
                style={{ width: `${progressRatio}%`, backgroundColor: 'var(--clio-gold)' }}
              />
            </div>

            <div className="grid grid-cols-4 gap-1 relative z-10">
              {STATION_META.map((st) => {
                const isCur = station === st.id;
                const isDone = completed.includes(st.id);
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setStation(st.id)}
                    className="flex flex-col items-center gap-1 group"
                  >
                    <div
                      className={`w-9 h-9 rounded-full flex items-center justify-center text-sm font-extrabold border-2 transition-transform duration-200 ${
                        isDone
                          ? 'bg-amber-400 border-amber-500 text-stone-950 shadow-[0_0_14px_rgba(251,191,36,0.65)] scale-105'
                          : isCur
                            ? 'clio-accent-btn border-amber-300 scale-110 shadow-md'
                            : 'clio-card-soft opacity-80 group-hover:scale-105'
                      }`}
                    >
                      {isDone ? '✓' : st.icon}
                    </div>
                    <span
                      className={`text-[10px] sm:text-xs font-bold leading-tight text-center truncate max-w-full ${
                        isCur ? 'opacity-100' : isDone ? 'text-amber-500' : 'opacity-65'
                      }`}
                    >
                      {st.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 py-6 relative z-20">
        {station === 1 && pack.meta?.cover && (
          <LessonCoverBanner
            src={pack.meta.cover}
            title={pack.meta?.title}
            paragraph={pack.meta?.paragraph}
            grade={pack.meta?.grade}
            subject={pack.meta?.subject}
            estimatedMinutes={pack.meta?.estimated_minutes}
            variant="hero"
          />
        )}
        {station === 1 && (
          <Station1Warmup
            warmup={pack.warmup}
            combo={combo}
            trackLevel={trackLevel}
            onHit={handleHit}
            onMiss={handleMiss}
            onRecordStat={handleRecordStat}
            onComplete={() => markStationDone(1)}
          />
        )}
        {station === 2 && (
          <Station2Flashcards
            flashcards={pack.flashcards}
            trackLevel={trackLevel}
            onHit={handleHit}
            onComplete={({ retries }) => markStationDone(2, { flashcardsRetries: retries })}
          />
        )}
        {station === 3 && (
          <Station3Pairs
            sequencePairs={pack.sequence_pairs}
            combo={combo}
            trackLevel={trackLevel}
            onHit={handleHit}
            onMiss={handleMiss}
            onRecordStat={handleRecordStat}
            onComplete={({ perfect }) => markStationDone(3, { pairsPerfect: perfect })}
          />
        )}
        {station === 4 && (
          <Station4Check
            key={runId}
            factcheck={pack.factcheck}
            quickQuiz={pack.quick_quiz}
            combo={combo}
            trackLevel={trackLevel}
            onHit={handleHit}
            onMiss={handleMiss}
            onRecordStat={handleRecordStat}
            onComplete={(res) => markStationDone(4, res)}
          />
        )}
        {station === 'finish' && (
          <LessonFinish
            title={pack.meta?.title}
            quizPct={stats.quizPct}
            grade12={stats.grade12}
            badge={stats.badge}
            maxCombo={maxCombo}
            sfxEnabled={sfxEnabled}
            savedReflection={stats.reflection}
            elevationResult={elevationResult}
            onStartRematch={handleStartRematch}
            onSelectReflection={handleReflection}
            onBack={onBack}
          />
        )}
      </main>
      <AntiCheatToast message={antiCheat.toastMessage} onDismiss={antiCheat.dismissToast} />
    </div>
  );
}
