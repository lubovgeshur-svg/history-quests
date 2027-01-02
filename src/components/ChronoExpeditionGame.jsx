import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Anchor,
  ArrowRight,
  CheckCircle2,
  Compass,
  Flame,
  Mountain,
  Play,
  Radio,
  RotateCcw,
  Shield,
  Sparkles,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import ArenaBackdrop, { ARENA_THEMES } from './ArenaBackdrop';
import LessonMedia from './LessonMedia';
import OlympicCeremony from './OlympicCeremony';
import { matchesGrade } from '../lib/clioSession';
import {
  buildExpeditionCeremonyData,
  buildExpeditionPools,
  countPoolQuestions,
  EXPEDITION_ROUTES,
  fetchExpeditionPacks,
  pickNextQuestion,
  TEAM_PRESETS,
} from '../utils/expeditionAdapter';
import {
  getOlympicMuted,
  playCorrect,
  playWrong,
  setOlympicMuted,
  unlockOlympicAudio,
} from '../utils/olympicAudio';

const SAVE_KEY = 'clio_chrono_expedition_save';
const GRADE_FILTERS = ['ALL', 5, 6, 7, 8, 9, 10, 11];
const ROUND_OPTIONS = [
  { value: 3, label: '3' },
  { value: 4, label: '4' },
  { value: 5, label: '5' },
  { value: 0, label: 'Усі' },
];
const OPTION_LETTERS = ['А', 'Б', 'В', 'Г'];

const GLASS_CARD =
  'bg-[#0D1915]/85 backdrop-blur-xl border border-white/10 shadow-[0_20px_50px_-20px_rgba(0,0,0,0.75)]';
const GOLD_TEXT =
  'bg-gradient-to-b from-amber-50 via-amber-300 to-amber-600 bg-clip-text text-transparent';

function createInitialTeams(count, names) {
  return Array.from({ length: count }, (_, idx) => ({
    id: `t-${idx + 1}`,
    name: (names[idx] || TEAM_PRESETS[idx] || `Команда ${idx + 1}`).trim() || TEAM_PRESETS[idx],
    elevation: 0,
    correct: 0,
    answered: 0,
    streak: 0,
    bestStreak: 0,
    hardPoints: 0,
    avalancheAttempts: 0,
    radioAssists: 0,
    hookUsed: false,
    radioUsed: false,
  }));
}

function loadSavedExpedition() {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.packTopicId || !Array.isArray(parsed.teams) || parsed.teams.length < 2) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function saveExpeditionState(state) {
  try {
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch {
    // Ігноруємо помилки quota / приватного режиму
  }
}

function clearSavedExpedition() {
  try {
    window.localStorage.removeItem(SAVE_KEY);
  } catch {
    // Ігноруємо
  }
}

function routeCardStyles(routeId) {
  if (routeId === 'avalanche') {
    return {
      border: 'border-rose-400/40 hover:border-rose-300/80',
      badge: 'bg-rose-500/20 text-rose-200 border-rose-400/40',
      icon: Zap,
      iconCls: 'text-rose-300 bg-rose-500/20 border-rose-400/40',
      metersCls: 'text-rose-300',
    };
  }
  if (routeId === 'rock') {
    return {
      border: 'border-amber-400/40 hover:border-amber-300/80',
      badge: 'bg-amber-500/20 text-amber-200 border-amber-400/40',
      icon: Mountain,
      iconCls: 'text-amber-300 bg-amber-500/20 border-amber-400/40',
      metersCls: 'text-amber-300',
    };
  }
  return {
    border: 'border-emerald-400/40 hover:border-emerald-300/80',
    badge: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40',
    icon: Shield,
    iconCls: 'text-emerald-300 bg-emerald-500/20 border-emerald-400/40',
    metersCls: 'text-emerald-300',
  };
}

export default function ChronoExpeditionGame({ activeClassId = '', activeClass = null, onClose }) {
  const [phase, setPhase] = useState('lobby'); // 'lobby' | 'playing' | 'ceremony'
  const [packs, setPacks] = useState([]);
  const [loadingPacks, setLoadingPacks] = useState(true);
  const [savedGame, setSavedGame] = useState(() => loadSavedExpedition());

  // Налаштування Лобі
  const [gradeFilter, setGradeFilter] = useState(() =>
    activeClass?.grade ? Number(activeClass.grade) : 'ALL'
  );
  const [selectedTopicId, setSelectedTopicId] = useState('');
  const [teamCount, setTeamCount] = useState(4);
  const [teamNames, setTeamNames] = useState(() => [...TEAM_PRESETS]);
  const [roundsPerTeam, setRoundsPerTeam] = useState(3);
  const [themeId, setThemeId] = useState('summit');
  const [muted, setMuted] = useState(() => getOlympicMuted());

  // Активний стан гри
  const [activePackEntry, setActivePackEntry] = useState(null);
  const [pools, setPools] = useState({ safe: [], rock: [], avalanche: [] });
  const [teams, setTeams] = useState([]);
  const [activeTeamIdx, setActiveTeamIdx] = useState(0);
  const [currentRound, setCurrentRound] = useState(1);
  const [usedIds, setUsedIds] = useState([]);
  const [turnLogs, setTurnLogs] = useState([]);

  // Стан ходу
  const [turnStep, setTurnStep] = useState('route'); // 'route' | 'question'
  const [selectedRoute, setSelectedRoute] = useState(null);
  const [currentQuestion, setCurrentQuestion] = useState(null);
  const [eliminatedIndices, setEliminatedIndices] = useState([]);
  const [radioPickerOpen, setRadioPickerOpen] = useState(false);
  const [radioAllyTeamId, setRadioAllyTeamId] = useState(null);
  const [pickedOption, setPickedOption] = useState(null);
  const [lastDeltaInfo, setLastDeltaInfo] = useState(null);
  const [spotlightBoost, setSpotlightBoost] = useState(0.28);
  const [burstSignal, setBurstSignal] = useState(0);

  // Дані церемонії
  const [ceremonyData, setCeremonyData] = useState(null);

  useEffect(() => {
    let active = true;
    setLoadingPacks(true);
    fetchExpeditionPacks().then((list) => {
      if (!active) return;
      setPacks(list);
      if (list.length > 0) {
        const preferred =
          gradeFilter !== 'ALL'
            ? list.find((p) => matchesGrade(p, gradeFilter)) || list[0]
            : list[0];
        setSelectedTopicId((prev) => prev || preferred.topicId);
      }
      setLoadingPacks(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const filteredPacks = useMemo(() => {
    if (gradeFilter === 'ALL') return packs;
    return packs.filter((p) => matchesGrade(p, gradeFilter));
  }, [packs, gradeFilter]);

  const selectedPackEntry = useMemo(
    () => packs.find((p) => p.topicId === selectedTopicId) || filteredPacks[0] || packs[0] || null,
    [packs, selectedTopicId, filteredPacks]
  );

  // Збереження прогресу після кожного завершеного ходу / зміни стану гри
  useEffect(() => {
    if (phase !== 'playing' || !activePackEntry || teams.length < 2) return;
    saveExpeditionState({
      packTopicId: activePackEntry.topicId,
      packTitle: activePackEntry.title,
      packGrade: activePackEntry.grade,
      themeId,
      roundsPerTeam,
      teams,
      activeTeamIdx,
      currentRound,
      usedIds,
      turnLogs,
    });
  }, [phase, activePackEntry, themeId, roundsPerTeam, teams, activeTeamIdx, currentRound, usedIds, turnLogs]);

  const finishToCeremony = useCallback(
    (finalTeams = teams, finalLogs = turnLogs) => {
      clearSavedExpedition();
      setSavedGame(null);
      const data = buildExpeditionCeremonyData({
        packMeta: activePackEntry?.pack?.meta || {
          title: activePackEntry?.title || 'Хроно-Експедиція',
          grade: activePackEntry?.grade,
          subject: activePackEntry?.subject,
        },
        themeId,
        teams: finalTeams,
        turnLogs: finalLogs,
      });
      setCeremonyData(data);
      setPhase('ceremony');
    },
    [teams, turnLogs, activePackEntry, themeId]
  );

  const startNewGame = useCallback(() => {
    if (!selectedPackEntry) return;
    unlockOlympicAudio();
    clearSavedExpedition();
    setSavedGame(null);
    const builtPools = buildExpeditionPools(selectedPackEntry.pack);
    setActivePackEntry(selectedPackEntry);
    setPools(builtPools);
    setTeams(createInitialTeams(teamCount, teamNames));
    setActiveTeamIdx(0);
    setCurrentRound(1);
    setUsedIds([]);
    setTurnLogs([]);
    setTurnStep('route');
    setSelectedRoute(null);
    setCurrentQuestion(null);
    setEliminatedIndices([]);
    setRadioPickerOpen(false);
    setRadioAllyTeamId(null);
    setPickedOption(null);
    setLastDeltaInfo(null);
    setPhase('playing');
  }, [selectedPackEntry, teamCount, teamNames]);

  const resumeSavedGame = useCallback(() => {
    if (!savedGame) return;
    const matchPack = packs.find((p) => p.topicId === savedGame.packTopicId);
    if (!matchPack) {
      clearSavedExpedition();
      setSavedGame(null);
      return;
    }
    unlockOlympicAudio();
    setActivePackEntry(matchPack);
    setPools(buildExpeditionPools(matchPack.pack));
    setThemeId(savedGame.themeId || 'summit');
    setRoundsPerTeam(savedGame.roundsPerTeam ?? 3);
    setTeams(savedGame.teams);
    setActiveTeamIdx(Math.min(savedGame.activeTeamIdx || 0, savedGame.teams.length - 1));
    setCurrentRound(savedGame.currentRound || 1);
    setUsedIds(Array.isArray(savedGame.usedIds) ? savedGame.usedIds : []);
    setTurnLogs(Array.isArray(savedGame.turnLogs) ? savedGame.turnLogs : []);
    setTurnStep('route');
    setSelectedRoute(null);
    setCurrentQuestion(null);
    setEliminatedIndices([]);
    setRadioPickerOpen(false);
    setRadioAllyTeamId(null);
    setPickedOption(null);
    setLastDeltaInfo(null);
    setPhase('playing');
  }, [savedGame, packs]);

  const handleDiscardSave = useCallback(() => {
    clearSavedExpedition();
    setSavedGame(null);
  }, []);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      setOlympicMuted(next);
      return next;
    });
  }, []);

  const activeTeam = teams[activeTeamIdx] || null;
  const maxTeamElevation = useMemo(
    () => Math.max(400, ...teams.map((t) => Math.max(0, Number(t.elevation) || 0))),
    [teams]
  );

  const handlePickRoute = useCallback(
    (route) => {
      if (!route) return;
      unlockOlympicAudio();
      const picked = pickNextQuestion(pools, route.id, usedIds);
      if (!picked?.question) {
        finishToCeremony();
        return;
      }
      setSelectedRoute(route);
      setCurrentQuestion(picked.question);
      setEliminatedIndices([]);
      setRadioPickerOpen(false);
      setRadioAllyTeamId(null);
      setPickedOption(null);
      setLastDeltaInfo(null);
      setTurnStep('question');
      setSpotlightBoost(route.id === 'avalanche' ? 0.65 : 0.35);
    },
    [pools, usedIds, finishToCeremony]
  );

  // Тактичний інструмент: «Страховий гак (50/50)»
  const handleUseHook = useCallback(() => {
    if (!activeTeam || activeTeam.hookUsed || !currentQuestion || pickedOption !== null) return;
    if ((currentQuestion.options || []).length !== 4) return;
    const wrongIndices = [0, 1, 2, 3].filter((i) => i !== currentQuestion.correct);
    const toHide = wrongIndices.sort(() => Math.random() - 0.5).slice(0, 2);
    setEliminatedIndices(toHide);
    setTeams((prev) =>
      prev.map((t, i) => (i === activeTeamIdx ? { ...t, hookUsed: true } : t))
    );
  }, [activeTeam, currentQuestion, pickedOption, activeTeamIdx]);

  // Тактичний інструмент: «Радіозв'язок (+50 м)»
  const handleConfirmRadioAlly = useCallback(
    (allyId) => {
      if (!activeTeam || activeTeam.radioUsed || pickedOption !== null) return;
      setRadioAllyTeamId(allyId);
      setRadioPickerOpen(false);
      setTeams((prev) =>
        prev.map((t, i) => (i === activeTeamIdx ? { ...t, radioUsed: true } : t))
      );
    },
    [activeTeam, pickedOption, activeTeamIdx]
  );

  // Відповідь команди
  const handleSelectOption = useCallback(
    (optionIdx) => {
      if (pickedOption !== null || !currentQuestion || !selectedRoute || !activeTeam) return;
      if (eliminatedIndices.includes(optionIdx)) return;

      unlockOlympicAudio();
      setPickedOption(optionIdx);
      const isCorrect = optionIdx === currentQuestion.correct;
      const baseDelta = isCorrect ? selectedRoute.winMeters : selectedRoute.loseMeters;
      const radioBonus = isCorrect && radioAllyTeamId ? 50 : 0;
      const totalDelta = baseDelta + radioBonus;

      if (isCorrect) {
        playCorrect();
        setSpotlightBoost(0.75);
        if (selectedRoute.id === 'avalanche') {
          setBurstSignal((s) => s + 1);
        }
      } else {
        playWrong();
      }

      const allyTeamObj = radioAllyTeamId
        ? teams.find((t) => t.id === radioAllyTeamId) || null
        : null;

      setLastDeltaInfo({
        isCorrect,
        delta: totalDelta,
        radioBonus,
        allyName: allyTeamObj?.name || null,
      });

      const nextTeams = teams.map((t, idx) => {
        if (idx === activeTeamIdx) {
          const nextStreak = isCorrect ? t.streak + 1 : 0;
          return {
            ...t,
            elevation: Math.max(0, t.elevation + totalDelta),
            correct: t.correct + (isCorrect ? 1 : 0),
            answered: t.answered + 1,
            streak: nextStreak,
            bestStreak: Math.max(t.bestStreak, nextStreak),
            hardPoints:
              t.hardPoints + (isCorrect && selectedRoute.id !== 'safe' ? selectedRoute.winMeters : 0),
            avalancheAttempts: t.avalancheAttempts + (selectedRoute.id === 'avalanche' ? 1 : 0),
          };
        }
        if (isCorrect && radioAllyTeamId && t.id === radioAllyTeamId) {
          return {
            ...t,
            elevation: Math.max(0, t.elevation + 50),
            radioAssists: t.radioAssists + 1,
          };
        }
        return t;
      });

      const nextUsedIds = usedIds.includes(currentQuestion.id)
        ? usedIds
        : [...usedIds, currentQuestion.id];

      const nextLogs = [
        ...turnLogs,
        {
          questionId: currentQuestion.id,
          question: currentQuestion.question,
          correctAnswer: currentQuestion.options[currentQuestion.correct] || '',
          anchor: currentQuestion.anchor || '',
          routeId: selectedRoute.id,
          teamName: activeTeam.name,
          correct: isCorrect,
          delta: totalDelta,
        },
      ];

      setTeams(nextTeams);
      setUsedIds(nextUsedIds);
      setTurnLogs(nextLogs);
    },
    [
      pickedOption,
      currentQuestion,
      selectedRoute,
      activeTeam,
      eliminatedIndices,
      radioAllyTeamId,
      teams,
      activeTeamIdx,
      usedIds,
      turnLogs,
    ]
  );

  // Перехід до наступної команди / завершення гри
  const handleNextTurn = useCallback(() => {
    if (pickedOption === null) return;
    const totalAvailable = countPoolQuestions(pools);
    if (usedIds.length >= totalAvailable) {
      finishToCeremony();
      return;
    }

    const nextIdx = activeTeamIdx + 1;
    if (nextIdx >= teams.length) {
      const nextRound = currentRound + 1;
      if (roundsPerTeam > 0 && nextRound > roundsPerTeam) {
        finishToCeremony();
        return;
      }
      setActiveTeamIdx(0);
      setCurrentRound(nextRound);
    } else {
      setActiveTeamIdx(nextIdx);
    }

    setTurnStep('route');
    setSelectedRoute(null);
    setCurrentQuestion(null);
    setEliminatedIndices([]);
    setRadioPickerOpen(false);
    setRadioAllyTeamId(null);
    setPickedOption(null);
    setLastDeltaInfo(null);
  }, [pickedOption, pools, usedIds.length, activeTeamIdx, teams.length, currentRound, roundsPerTeam, finishToCeremony]);

  // Клавіатурні скорочення (1–4, Enter/Space, M)
  useEffect(() => {
    if (phase !== 'playing') return undefined;
    function onKey(e) {
      if (e.defaultPrevented) return;
      if (e.code === 'KeyM' || String(e.key || '').toLowerCase() === 'm') {
        e.preventDefault();
        handleToggleMute();
        return;
      }
      if (turnStep === 'question' && currentQuestion) {
        if (pickedOption === null && ['1', '2', '3', '4'].includes(e.key)) {
          const optIdx = Number(e.key) - 1;
          if (optIdx < (currentQuestion.options || []).length && !eliminatedIndices.includes(optIdx)) {
            e.preventDefault();
            handleSelectOption(optIdx);
          }
          return;
        }
        if (pickedOption !== null && (e.key === 'Enter' || e.code === 'Space')) {
          e.preventDefault();
          handleNextTurn();
        }
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    phase,
    turnStep,
    currentQuestion,
    pickedOption,
    eliminatedIndices,
    handleToggleMute,
    handleSelectOption,
    handleNextTurn,
  ]);

  // ФАЗА 3: Олімпійський Фінал із реальними результатами
  if (phase === 'ceremony' && ceremonyData) {
    return <OlympicCeremony {...ceremonyData} onClose={onClose} />;
  }

  return (
    <div
      className="fixed inset-0 z-50 h-dvh w-screen overflow-hidden bg-[#050B09] text-slate-50 flex flex-col select-none font-sans"
      role="dialog"
      aria-modal="true"
      aria-label="Хроно-Експедиція: Штурм Вершини"
    >
      <ArenaBackdrop
        themeId={themeId}
        spotlightBoost={spotlightBoost}
        burstSignal={burstSignal}
      />

      {/* Шапка */}
      <header className="relative z-10 shrink-0 h-14 px-4 sm:px-6 border-b border-white/10 bg-[#050B09]/70 backdrop-blur-md flex items-center justify-between gap-3">
        <div className="min-w-0 flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-300 flex items-center justify-center shrink-0">
            <Mountain size={17} strokeWidth={1.75} />
          </div>
          <div className="min-w-0">
            <div className="font-display text-xs sm:text-sm font-black uppercase tracking-[0.14em] text-amber-300 truncate">
              Хроно-Експедиція
            </div>
            <div className="text-[11px] text-slate-300 truncate">
              {phase === 'playing'
                ? `${activePackEntry?.title || ''} · Раунд ${currentRound}${roundsPerTeam > 0 ? `/${roundsPerTeam}` : ''}`
                : 'Командний штурм вершини 16:9'}
            </div>
          </div>
        </div>

        <div className="shrink-0 flex items-center gap-2">
          {phase === 'playing' && (
            <button
              type="button"
              onClick={() => finishToCeremony()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/45 text-amber-200 text-xs font-bold transition"
            >
              <Trophy size={14} strokeWidth={1.75} />
              <span className="hidden sm:inline">До Олімпійського Фіналу</span>
              <span className="sm:hidden">Фінал</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={muted ? 'Увімкнути звук' : 'Вимкнути звук'}
            className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 text-xs transition"
          >
            {muted ? (
              <VolumeX size={15} strokeWidth={1.75} className="text-rose-300" />
            ) : (
              <Volume2 size={15} strokeWidth={1.75} className="text-emerald-300" />
            )}
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Вийти з гри"
            className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-white/10 hover:bg-rose-500/25 border border-white/10 transition"
          >
            <X size={16} strokeWidth={1.75} />
          </button>
        </div>
      </header>

      {/* ФАЗА 1: ЛОБІ НАЛАШТУВАНЬ */}
      {phase === 'lobby' && (
        <main className="relative z-10 flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-4 flex flex-col items-center">
          <div className="my-auto w-full max-w-6xl space-y-4">
            {/* Банер відновлення перерваної гри (лише для поточного класу, якщо активний клас задано) */}
            {savedGame &&
              packs.some((p) => p.topicId === savedGame.packTopicId) &&
              (!activeClass?.grade || matchesGrade(savedGame.packGrade, activeClass.grade)) && (
              <div className={`rounded-2xl p-3.5 border-amber-400/45 flex flex-wrap items-center justify-between gap-3 ${GLASS_CARD}`}>
                <div className="flex items-center gap-2.5 min-w-0">
                  <RotateCcw size={18} strokeWidth={1.75} className="text-amber-300 shrink-0" />
                  <div className="text-xs sm:text-sm min-w-0">
                    <span className="font-bold text-amber-200">Знайдено перервану гру:</span>{' '}
                    <span className="text-white truncate">{savedGame.packTitle}</span>{' '}
                    <span className="text-slate-300">
                      (Раунд {savedGame.currentRound}, команд: {savedGame.teams.length})
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleDiscardSave}
                    className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold transition"
                  >
                    Скинути
                  </button>
                  <button
                    type="button"
                    onClick={resumeSavedGame}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display text-xs font-extrabold transition"
                  >
                    <Play size={13} strokeWidth={2} />
                    <span>Продовжити перервану гру</span>
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-[1.15fr_1fr] gap-4">
              {/* Ліва колонка: вибір теми / пакета */}
              <div className={`rounded-3xl p-5 flex flex-col gap-3 ${GLASS_CARD}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="inline-flex items-center gap-2 font-display text-sm font-extrabold uppercase tracking-wider text-emerald-300">
                    <Compass size={16} strokeWidth={1.75} />
                    <span>1. Оберіть тему або розминку</span>
                  </h2>
                  <div className="flex flex-wrap gap-1">
                    {GRADE_FILTERS.map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setGradeFilter(g)}
                        className={`px-2 py-0.5 rounded-lg text-[11px] font-bold transition ${
                          gradeFilter === g
                            ? 'bg-emerald-500 text-slate-950'
                            : 'bg-white/10 text-slate-300 hover:bg-white/20'
                        }`}
                      >
                        {g === 'ALL' ? 'Усі' : g}
                      </button>
                    ))}
                  </div>
                </div>

                {loadingPacks ? (
                  <div className="py-10 text-center text-sm text-slate-300">
                    Завантажуємо пакети Clio.UA…
                  </div>
                ) : filteredPacks.length === 0 ? (
                  <div className="py-10 text-center text-sm text-slate-300">
                    Для цього класу ще немає завантажених JSON-пакетів.
                  </div>
                ) : (
                  <div className="max-h-[280px] overflow-y-auto space-y-2 pr-1">
                    {filteredPacks.map((entry) => {
                      const active = selectedPackEntry?.topicId === entry.topicId;
                      return (
                        <button
                          key={entry.topicId}
                          type="button"
                          onClick={() => setSelectedTopicId(entry.topicId)}
                          className={`w-full text-left p-3 rounded-2xl border transition flex items-center justify-between gap-3 ${
                            active
                              ? 'border-amber-400 bg-amber-500/15'
                              : 'border-white/10 bg-white/[0.03] hover:border-white/25'
                          }`}
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="font-display text-sm font-bold text-white truncate">
                              {entry.title}
                            </div>
                            <div className="text-[11px] text-slate-300">
                              {entry.grade ? `${entry.grade} клас · ` : ''}{entry.kindLabel}
                            </div>
                          </div>
                          <span className="shrink-0 px-2.5 py-1 rounded-lg bg-white/10 font-display text-xs font-black tabular-nums text-emerald-300">
                            {entry.questionCount} пит.
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Права колонка: команди, раунди, сюжетна сцена */}
              <div className={`rounded-3xl p-5 space-y-4 ${GLASS_CARD}`}>
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 font-display text-sm font-extrabold uppercase tracking-wider text-amber-300">
                      <Users size={16} strokeWidth={1.75} />
                      <span>2. Команди</span>
                    </span>
                    <div className="flex items-center gap-1">
                      {[2, 3, 4, 5, 6].map((cnt) => (
                        <button
                          key={cnt}
                          type="button"
                          onClick={() => setTeamCount(cnt)}
                          className={`w-7 h-7 rounded-lg font-display text-xs font-black transition ${
                            teamCount === cnt
                              ? 'bg-amber-400 text-slate-950'
                              : 'bg-white/10 text-slate-300 hover:bg-white/20'
                          }`}
                        >
                          {cnt}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {Array.from({ length: teamCount }, (_, i) => (
                      <input
                        key={i}
                        type="text"
                        value={teamNames[i] ?? TEAM_PRESETS[i]}
                        onChange={(e) =>
                          setTeamNames((prev) => {
                            const next = [...prev];
                            next[i] = e.target.value;
                            return next;
                          })
                        }
                        maxLength={24}
                        placeholder={TEAM_PRESETS[i]}
                        className="px-3 py-1.5 rounded-xl bg-white/[0.06] border border-white/15 text-xs sm:text-sm font-semibold text-white placeholder-slate-400 focus:outline-none focus:border-amber-400"
                      />
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 pt-1">
                  <span className="font-display text-xs font-extrabold uppercase tracking-wider text-slate-300">
                    Раундів на команду
                  </span>
                  <div className="flex items-center gap-1">
                    {ROUND_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setRoundsPerTeam(opt.value)}
                        className={`px-2.5 py-1 rounded-lg font-display text-xs font-bold transition ${
                          roundsPerTeam === opt.value
                            ? 'bg-emerald-500 text-slate-950'
                            : 'bg-white/10 text-slate-300 hover:bg-white/20'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Живий вибір 5 сюжетних сцен */}
                <div className="space-y-2 pt-1">
                  <div className="font-display text-xs font-extrabold uppercase tracking-wider text-slate-300">
                    3. Сюжетна сцена (живе прев’ю)
                  </div>
                  <div className="grid grid-cols-5 gap-1.5">
                    {ARENA_THEMES.map((th) => {
                      const active = themeId === th.id;
                      return (
                        <button
                          key={th.id}
                          type="button"
                          onClick={() => setThemeId(th.id)}
                          title={th.label}
                          className={`p-2 rounded-xl border text-center transition space-y-1 ${
                            active
                              ? 'border-amber-400 bg-white/15 text-white'
                              : 'border-white/10 bg-white/[0.04] text-slate-300 hover:border-white/25'
                          }`}
                        >
                          <div className={`h-2.5 w-full rounded-full bg-gradient-to-r ${th.swatch}`} />
                          <div className="text-[10px] font-bold truncate">{th.shortLabel}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!selectedPackEntry}
                  onClick={startNewGame}
                  className="w-full py-3.5 rounded-2xl bg-amber-400 hover:bg-amber-300 disabled:opacity-45 text-slate-950 font-display text-base font-black uppercase tracking-wider transition flex items-center justify-center gap-2 shadow-[0_12px_32px_-12px_rgba(245,158,11,0.75)]"
                >
                  <Play size={18} strokeWidth={2.2} />
                  <span>Почати штурм</span>
                </button>
              </div>
            </div>
          </div>
        </main>
      )}

      {/* ФАЗА 2: ІГРОВА АРЕНА 16:9 */}
      {phase === 'playing' && activeTeam && (
        <>
          {/* Верхній HUD команд */}
          <div className="relative z-10 shrink-0 px-4 sm:px-6 pt-3 pb-1">
            <div className={`max-w-7xl mx-auto grid gap-2 ${teams.length <= 3 ? 'grid-cols-3' : teams.length === 4 ? 'grid-cols-2 lg:grid-cols-4' : 'grid-cols-3 lg:grid-cols-6'}`}>
              {teams.map((t, i) => {
                const isActive = i === activeTeamIdx;
                const pct = Math.min(100, Math.round((t.elevation / maxTeamElevation) * 100));
                return (
                  <div
                    key={t.id}
                    className={`rounded-2xl p-2.5 sm:p-3 transition border backdrop-blur-xl ${
                      isActive
                        ? 'border-amber-400 bg-amber-500/15 shadow-[0_0_28px_-8px_rgba(245,158,11,0.65)]'
                        : 'border-white/10 bg-[#0D1915]/80'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className={`font-display text-xs sm:text-sm font-extrabold truncate ${isActive ? 'text-amber-200' : 'text-white'}`}>
                        {t.name}
                      </span>
                      <span className="font-display text-xs sm:text-sm font-black tabular-nums text-amber-300 shrink-0">
                        {t.elevation} м
                      </span>
                    </div>

                    <div className="h-1.5 rounded-full bg-white/10 overflow-hidden my-1.5">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          isActive ? 'bg-gradient-to-r from-amber-400 to-emerald-400' : 'bg-emerald-500/80'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-between gap-1 text-[10px] text-slate-300">
                      <span className="inline-flex items-center gap-1 font-mono font-bold">
                        <Flame size={11} strokeWidth={2} className={t.streak > 0 ? 'text-amber-400' : 'text-slate-500'} />
                        <span>{t.streak}</span>
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span
                          title="Страховий гак (50/50)"
                          className={`inline-flex items-center gap-0.5 ${t.hookUsed ? 'opacity-30 line-through' : 'text-sky-300'}`}
                        >
                          <Anchor size={11} strokeWidth={2} />
                        </span>
                        <span
                          title="Радіозв’язок (+50 м)"
                          className={`inline-flex items-center gap-0.5 ${t.radioUsed ? 'opacity-30 line-through' : 'text-emerald-300'}`}
                        >
                          <Radio size={11} strokeWidth={2} />
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Основна ігрова сцена */}
          <main className="relative z-10 flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-3 flex flex-col items-center">
            <div className="my-auto w-full max-w-6xl">
              {/* Екран вибору маршруту */}
              {turnStep === 'route' && (
                <div className="olympic-card-in space-y-5">
                  <div className="text-center space-y-1">
                    <div className="font-display text-xs font-extrabold uppercase tracking-[0.22em] text-amber-300">
                      Хід команди · Раунд {currentRound}
                    </div>
                    <h2 className={`font-display text-3xl sm:text-5xl font-black tracking-tight ${GOLD_TEXT}`}>
                      {activeTeam.name}
                    </h2>
                    <p className="text-sm text-slate-300">Оберіть маршрут штурму</p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
                    {EXPEDITION_ROUTES.map((route) => {
                      const st = routeCardStyles(route.id);
                      const Icon = st.icon;
                      return (
                        <button
                          key={route.id}
                          type="button"
                          onClick={() => handlePickRoute(route)}
                          className={`text-left rounded-3xl p-6 flex flex-col justify-between gap-5 transition hover:-translate-y-1 ${GLASS_CARD} border-2 ${st.border}`}
                        >
                          <div className="space-y-3">
                            <div className="flex items-center justify-between gap-2">
                              <div className={`w-12 h-12 rounded-2xl border flex items-center justify-center ${st.iconCls}`}>
                                <Icon size={24} strokeWidth={1.75} />
                              </div>
                              <span className={`px-2.5 py-1 rounded-full border text-[11px] font-bold ${st.badge}`}>
                                {route.riskLabel}
                              </span>
                            </div>

                            <h3 className="font-display text-xl lg:text-2xl font-black text-white leading-tight">
                              {route.title}
                            </h3>

                            <p className="text-sm text-slate-300 leading-snug">
                              {route.subtitle}
                            </p>
                          </div>

                          <div className={`font-display text-2xl lg:text-3xl font-black tabular-nums ${st.metersCls}`}>
                            {route.badgeLabel}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Екран запитання */}
              {turnStep === 'question' && currentQuestion && selectedRoute && (
                <div className={`olympic-card-in rounded-3xl p-5 lg:p-6 space-y-4 ${GLASS_CARD}`}>
                  {/* Верхній рядок запитання + тактичні інструменти */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-400/40 font-display text-xs font-extrabold text-amber-300">
                        {activeTeam.name}
                      </span>
                      <span className="px-2.5 py-1 rounded-lg bg-white/10 text-xs font-semibold text-slate-200">
                        {selectedRoute.title} ({selectedRoute.badgeLabel})
                      </span>
                      {currentQuestion.category && (
                        <span className="hidden sm:inline text-xs text-slate-400">
                          {currentQuestion.category}
                        </span>
                      )}
                    </div>

                    {/* 2 тактичні інструменти */}
                    <div className="flex flex-wrap items-center gap-2">
                      {currentQuestion.options.length === 4 && (
                        <button
                          type="button"
                          disabled={activeTeam.hookUsed || pickedOption !== null || eliminatedIndices.length > 0}
                          onClick={handleUseHook}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 text-xs font-bold disabled:opacity-35 transition"
                        >
                          <Anchor size={14} strokeWidth={1.75} />
                          <span>Страховий гак (50/50)</span>
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={activeTeam.radioUsed || pickedOption !== null || Boolean(radioAllyTeamId)}
                        onClick={() => setRadioPickerOpen((o) => !o)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-xs font-bold disabled:opacity-35 transition"
                      >
                        <Radio size={14} strokeWidth={1.75} />
                        <span>
                          {radioAllyTeamId ? 'Радіо активовано (+50 м)' : 'Радіозв’язок (+50 м)'}
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Вибір команди-помічника для Радіозв'язку */}
                  {radioPickerOpen && !radioAllyTeamId && pickedOption === null && (
                    <div className="rounded-2xl border border-emerald-400/35 bg-emerald-500/10 p-3 flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-emerald-200 mr-1">
                        Оберіть команду-помічника:
                      </span>
                      {teams
                        .filter((t) => t.id !== activeTeam.id)
                        .map((ally) => (
                          <button
                            key={ally.id}
                            type="button"
                            onClick={() => handleConfirmRadioAlly(ally.id)}
                            className="px-3 py-1.5 rounded-xl bg-emerald-500/25 hover:bg-emerald-500/40 border border-emerald-400/40 text-xs font-bold text-white transition"
                          >
                            {ally.name}
                          </button>
                        ))}
                    </div>
                  )}

                  {/* Основний контент: 2 колонки з фото або широкий центрований */}
                  <div
                    className={
                      currentQuestion.image
                        ? 'grid grid-cols-1 lg:grid-cols-[40%_1fr] gap-6 items-center'
                        : 'space-y-4 max-w-4xl mx-auto w-full'
                    }
                  >
                    {currentQuestion.image && (
                      <div className="min-w-0">
                        <LessonMedia
                          src={currentQuestion.image}
                          caption={pickedOption !== null ? currentQuestion.imageCaption || null : null}
                          alt={currentQuestion.category || 'Ілюстрація питання'}
                          variant="projector"
                          maxHeight="max-h-[46vh]"
                        />
                      </div>
                    )}

                    <div className="min-w-0 space-y-4">
                      {currentQuestion.contextText && (
                        <blockquote className="rounded-2xl border-l-4 border-amber-400 bg-white/[0.05] px-4 py-3 text-sm sm:text-base text-slate-200 leading-relaxed">
                          {currentQuestion.contextText}
                        </blockquote>
                      )}

                      <h2 className="font-display text-xl sm:text-2xl lg:text-3xl font-extrabold text-white leading-snug">
                        {currentQuestion.question}
                      </h2>

                      <div
                        className={`grid gap-3 ${
                          currentQuestion.options.length === 2
                            ? 'grid-cols-1 sm:grid-cols-2'
                            : 'grid-cols-1 sm:grid-cols-2'
                        }`}
                      >
                        {currentQuestion.options.map((opt, idx) => {
                          const isEliminated = eliminatedIndices.includes(idx);
                          const isCorrectOpt = idx === currentQuestion.correct;
                          const isPicked = pickedOption === idx;
                          const answered = pickedOption !== null;

                          let btnCls =
                            'bg-white/[0.06] hover:bg-white/[0.12] border-white/15 text-white';
                          if (isEliminated && !answered) {
                            btnCls = 'opacity-20 border-white/5 text-slate-500 line-through pointer-events-none';
                          } else if (answered) {
                            if (isCorrectOpt) {
                              btnCls = 'bg-emerald-500/25 border-emerald-400 text-emerald-100 font-bold';
                            } else if (isPicked) {
                              btnCls = 'bg-rose-500/25 border-rose-400 text-rose-100';
                            } else {
                              btnCls = 'opacity-40 bg-white/[0.03] border-white/10 text-slate-400';
                            }
                          }

                          return (
                            <button
                              key={idx}
                              type="button"
                              disabled={answered || isEliminated}
                              onClick={() => handleSelectOption(idx)}
                              className={`min-h-[56px] w-full text-left px-4 py-3 rounded-2xl border-2 transition flex items-start gap-3 text-sm sm:text-base lg:text-lg leading-snug ${btnCls}`}
                            >
                              <span className="shrink-0 mt-0.5 w-7 h-7 rounded-lg bg-white/10 font-display text-xs font-black flex items-center justify-center">
                                {OPTION_LETTERS[idx] || idx + 1}
                              </span>
                              <span className="flex-1">{opt}</span>
                              {answered && isCorrectOpt && (
                                <CheckCircle2 size={20} strokeWidth={2} className="shrink-0 text-emerald-300 mt-0.5" />
                              )}
                              {answered && isPicked && !isCorrectOpt && (
                                <XCircle size={20} strokeWidth={2} className="shrink-0 text-rose-300 mt-0.5" />
                              )}
                            </button>
                          );
                        })}
                      </div>

                      {/* Результат відповіді + якір + кнопка «Наступна команда» */}
                      {pickedOption !== null && lastDeltaInfo && (
                        <div className="space-y-3 pt-1">
                          <div
                            className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 ${
                              lastDeltaInfo.isCorrect
                                ? 'border-emerald-400/40 bg-emerald-500/15'
                                : 'border-rose-400/40 bg-rose-500/15'
                            }`}
                          >
                            <div className="space-y-1 min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2 font-display text-sm sm:text-base font-black tabular-nums">
                                <span className={lastDeltaInfo.isCorrect ? 'text-emerald-300' : 'text-rose-300'}>
                                  {lastDeltaInfo.isCorrect
                                    ? `+${lastDeltaInfo.delta} м!`
                                    : lastDeltaInfo.delta < 0
                                      ? `${lastDeltaInfo.delta} м (Лавина)`
                                      : '0 м'}
                                </span>
                                {lastDeltaInfo.radioBonus > 0 && lastDeltaInfo.allyName && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-200 text-xs font-bold">
                                    <Sparkles size={12} strokeWidth={2} />
                                    <span>+{lastDeltaInfo.radioBonus} м команді «{lastDeltaInfo.allyName}»</span>
                                  </span>
                                )}
                              </div>
                              {currentQuestion.anchor && (
                                <p className="text-xs sm:text-sm text-slate-200 leading-snug">
                                  {currentQuestion.anchor}
                                </p>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={handleNextTurn}
                              className="shrink-0 inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display text-xs sm:text-sm font-black transition"
                            >
                              <span>Наступна команда</span>
                              <ArrowRight size={15} strokeWidth={2.2} />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </main>
        </>
      )}
    </div>
  );
}
