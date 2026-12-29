import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Compass, LogOut, ShieldCheck } from 'lucide-react';
import { supabase } from './lib/supabase';
import AuthPage from './components/AuthPage';
import CompleteProfile from './components/CompleteProfile';
import QuestView from './components/QuestView';
import TeacherDashboard from './components/TeacherDashboard';
import QuestEditor from './components/QuestEditor';
import StudentJoinPage from './components/StudentJoinPage';
import StudentTopicsPage from './components/StudentTopicsPage';
import StudentHomeTab from './components/student/StudentHomeTab';
import LessonPage from './components/LessonPage';
import LiveHostPage from './components/live/LiveHostPage';
import LiveJoinPage from './components/live/LiveJoinPage';
import LivePlayPage from './components/live/LivePlayPage';
import LiveGameErrorBoundary from './components/live/LiveGameErrorBoundary';
import NmtDiagnosticPage from './pages/NmtDiagnosticPage';
import WarmupViewer from './components/WarmupViewer';
import ClioWorldShell from './components/world/ClioWorldShell';
import StudentLayout from './components/StudentLayout';
import WarmupsSection from './components/WarmupsSection';
import ThemeToggleButton from './components/ThemeToggleButton';
import ClioSplashScreen from './components/ClioSplashScreen';
import {
  clearStudentSession,
  extractGradeNumber,
  formatGradeLabel,
  getCodeFromUrl,
  loadStudentSession,
  saveStudentSession,
} from './lib/clioSession';
import { parseLessonRoute } from './lib/lessonPack';
import { parseLiveRoute } from './lib/liveGame';
import { parseWarmupMode, parseWarmupRoute } from './data/warmupsRegistry';
import { parseWorldRoute } from './data/clioWorldZones';
import { buildTeacherUrl, loadSavedTeacherNav } from './lib/teacherNav';

function isJoinRoute() {
  return window.location.pathname === '/join' || Boolean(getCodeFromUrl());
}

function isNmtRoute() {
  const p = window.location.pathname;
  return p === '/nmt-2027' || p === '/nmt-2027/';
}

export default function App() {
  return (
    <>
      <ClioSplashScreen />
      <AppContent />
    </>
  );
}

function AppContent() {
  const [session, setSession] = useState(undefined); // undefined = ще перевіряємо
  const [studentSession, setStudentSession] = useState(() => loadStudentSession());
  const [joinView, setJoinView] = useState(() => isJoinRoute());
  const [nmtView, setNmtView] = useState(() => isNmtRoute());
  const [warmupId, setWarmupId] = useState(() => parseWarmupRoute());
  const [warmupMode, setWarmupMode] = useState(() => parseWarmupMode());
  const [worldSpace, setWorldSpace] = useState(() => parseWorldRoute());
  const [lessonRoute, setLessonRoute] = useState(() => parseLessonRoute());
  const [liveRoute, setLiveRoute] = useState(() => parseLiveRoute());
  const [livePlayer, setLivePlayer] = useState(null);
  const [teacherAuthView, setTeacherAuthView] = useState(false);
  const [profile, setProfile] = useState(null);
  const [quests, setQuests] = useState([]);
  const [selectedQuest, setSelectedQuest] = useState(null);
  const [editingQuest, setEditingQuest] = useState(undefined); // undefined = не редагуємо, null = новий, obj = редагуємо
  const [error, setError] = useState('');
  const returnTeacherUrlRef = useRef('/');

  useEffect(() => {
    supabase.auth
      .getSession()
      .then(({ data }) => setSession(data?.session ?? null))
      .catch(() => setSession(null));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub?.subscription?.unsubscribe?.();
  }, []);

  useEffect(() => {
    setError('');
    setSelectedQuest(null);
    if (!session) { setProfile(null); setQuests([]); return; }
    (async () => {
      const [p, q] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', session.user.id).single(),
        supabase.from('quests').select('id, title, grade, subject, description, cover_url, is_active, settings').order('grade'),
      ]);
      if (p.error) setError('Профіль: ' + p.error.message);
      if (q.error) setError('Квести: ' + q.error.message);
      setProfile(p.data);
      setQuests(q.data || []);
    })();
  }, [session]);

  async function toggleQuestActive(quest) {
    const { data, error } = await supabase
      .from('quests')
      .update({ is_active: !quest.is_active })
      .eq('id', quest.id)
      .select('id, title, grade, subject, description, cover_url, is_active, settings')
      .single();
    if (error) return setError(error.message);
    setQuests((prev) => prev.map((x) => (x.id === quest.id ? data : x)));
  }

  useEffect(() => {
    const onPop = () => {
      setJoinView(isJoinRoute());
      setNmtView(isNmtRoute());
      setWarmupId(parseWarmupRoute());
      setWarmupMode(parseWarmupMode());
      setWorldSpace(parseWorldRoute());
      setLessonRoute(parseLessonRoute());
      setLiveRoute(parseLiveRoute());
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Перевірка актуальності session_version довіреного пристрою: якщо вчитель скинув PIN → автоматичний вихід
  useEffect(() => {
    if (!studentSession?.studentId) return;
    let cancelled = false;
    (async () => {
      try {
        const { data, error: err } = await supabase
          .from('clio_students')
          .select('session_version')
          .eq('id', studentSession.studentId)
          .maybeSingle();
        if (cancelled || err) return;
        const localVer = Number(studentSession.sessionVersion ?? 1);
        const dbVer = data ? Number(data.session_version ?? 1) : null;
        if (!data || dbVer !== localVer) {
          clearStudentSession();
          setStudentSession(null);
          navigateTo('/join');
        }
      } catch {
        // Не викидаємо учня при тимчасовій відсутності мережі
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [studentSession?.studentId, studentSession?.sessionVersion]);

  function navigateTo(path) {
    try {
      window.history.pushState({}, '', path);
    } catch {
      // Ігноруємо обмеження history API
    }
    setJoinView(path.startsWith('/join'));
    setNmtView(path === '/nmt-2027' || path === '/nmt-2027/');
    setWarmupId(parseWarmupRoute());
    setWarmupMode(parseWarmupMode());
    setWorldSpace(parseWorldRoute());
    setLessonRoute(parseLessonRoute());
    setLiveRoute(parseLiveRoute());
  }

  function handleStudentJoined(data) {
    setStudentSession(data);
    setTeacherAuthView(false);
    navigateTo('/');
  }

  function handleStudentLogout() {
    clearStudentSession();
    setStudentSession(null);
    setTeacherAuthView(false);
    navigateTo('/join');
  }

  function handleElevationAwarded(payload) {
    setStudentSession((prev) => {
      if (!prev) return prev;
      const isObj = typeof payload === 'object' && payload !== null;
      const delta = isObj ? Math.max(0, Number(payload.delta) || 0) : Math.max(0, Number(payload) || 0);
      const nextElevRaw =
        isObj && payload.newElevation !== undefined && payload.newElevation !== null
          ? Number(payload.newElevation)
          : Number(prev.elevationM ?? 0) + delta;
      const nextElevation = Math.min(5000, Math.max(Number(prev.elevationM ?? 0), nextElevRaw));
      const nextStreak =
        isObj && payload.newStreak !== undefined && payload.newStreak !== null
          ? Math.max(0, Number(payload.newStreak))
          : prev.streakDays;

      const next = {
        ...prev,
        elevationM: nextElevation,
        ...(nextStreak !== undefined ? { streakDays: nextStreak } : {}),
      };
      saveStudentSession(next);
      return next;
    });
  }

  function openFromTeacher(targetPath) {
    try {
      if (window.location.pathname === '/') {
        returnTeacherUrlRef.current = `${window.location.pathname}${window.location.search}`;
      }
    } catch {
      // Ігноруємо
    }
    navigateTo(targetPath);
  }

  function exitToTeacherHome() {
    if (profile?.role === 'teacher') {
      const remembered = returnTeacherUrlRef.current;
      if (remembered && remembered.startsWith('/?')) {
        navigateTo(remembered);
        return;
      }
      navigateTo(buildTeacherUrl(loadSavedTeacherNav()));
      return;
    }
    navigateTo('/');
  }

  // Повністю публічний гостьовий маршрут /warmup/:id (без авторизації, зокрема для переходу з «ДзвінОК»)
  if (warmupId) {
    return (
      <WarmupViewer
        warmupId={warmupId}
        mode={warmupMode}
        studentSession={studentSession}
        onElevationAwarded={handleElevationAwarded}
        onBack={exitToTeacherHome}
      />
    );
  }

  // Повністю публічний гостьовий маршрут /nmt-2027 (без авторизації та без очікування сесії)
  if (nmtView) {
    return <NmtDiagnosticPage onGoHome={() => navigateTo('/')} />;
  }

  // Публічні гостьові маршрути живої гри /live/join і /live/play/:id (працюють без очікування auth-сесії!)
  if (liveRoute?.view === 'join') {
    return (
      <LiveGameErrorBoundary onGoHome={() => navigateTo('/')}>
        <LiveJoinPage
          initialPin={liveRoute.pin}
          studentSession={studentSession}
          onJoined={(sid, playerObj) => {
            setLivePlayer(playerObj || null);
            navigateTo(`/live/play/${encodeURIComponent(sid)}`);
          }}
          onBack={() => navigateTo(studentSession ? '/' : '/join')}
        />
      </LiveGameErrorBoundary>
    );
  }

  if (liveRoute?.view === 'play') {
    return (
      <LiveGameErrorBoundary onGoHome={() => navigateTo('/')}>
        <LivePlayPage
          sessionId={liveRoute.sessionId}
          studentSession={studentSession}
          initialPlayer={livePlayer}
          onElevationAwarded={handleElevationAwarded}
          onExit={() => navigateTo('/')}
        />
      </LiveGameErrorBoundary>
    );
  }

  if (session === undefined) {
    return (
      <div className="min-h-screen bg-[#F6F8F7] dark:bg-slate-900 flex items-center justify-center p-6 text-sm text-slate-600 dark:text-slate-300">
        Завантаження…
      </div>
    );
  }

  // Маршрут хоста живої гри: /live/host/:id
  if (liveRoute?.view === 'host') {
    return (
      <LiveGameErrorBoundary onGoHome={exitToTeacherHome}>
        <LiveHostPage sessionId={liveRoute.sessionId} onExit={exitToTeacherHome} />
      </LiveGameErrorBoundary>
    );
  }

  // Маршрут інтерактивного уроку: /lesson/:topicId або /lesson/:topicId?mode=projector
  if (lessonRoute) {
    return (
      <LessonPage
        topicId={lessonRoute.topicId}
        mode={lessonRoute.mode}
        trackLevel={lessonRoute.trackLevel}
        initialRematch={lessonRoute.isRematch}
        studentSession={studentSession}
        onElevationAwarded={handleElevationAwarded}
        onBack={exitToTeacherHome}
      />
    );
  }

  // Якщо користувач не ввійшов через Supabase Auth:
  if (!session) {
    if (teacherAuthView) {
      return (
        <AuthPage
          initialTeacherOpen
          onGoJoin={() => {
            setTeacherAuthView(false);
            navigateTo('/join');
          }}
          onGoNmt={() => {
            setTeacherAuthView(false);
            navigateTo('/nmt-2027');
          }}
        />
      );
    }
    if (joinView) {
      return (
        <StudentJoinPage
          onJoined={handleStudentJoined}
          onGoLiveJoin={() => navigateTo('/live/join')}
          onGoNmt={() => navigateTo('/nmt-2027')}
          onTeacherLogin={() => {
            setTeacherAuthView(true);
            navigateTo('/');
          }}
        />
      );
    }
    if (worldSpace && !studentSession) {
      return (
        <StudentJoinPage
          onJoined={(data) => {
            setStudentSession(data);
            setTeacherAuthView(false);
            navigateTo('/world');
          }}
          onGoLiveJoin={() => navigateTo('/live/join')}
          onGoNmt={() => navigateTo('/nmt-2027')}
          onTeacherLogin={() => {
            setTeacherAuthView(true);
            navigateTo('/');
          }}
        />
      );
    }
    if (studentSession) {
      const pathname = window.location.pathname || '/';
      const isLearnRoute =
        pathname === '/learn' || pathname.startsWith('/learn/') || worldSpace === 'campfire';
      const searchParams = new URLSearchParams(window.location.search || '');
      const rawSub = searchParams.get('sub') || '';
      const validSubs = ['lessons', 'warmups', 'games', 'assessments'];
      const learnSubTab = validSubs.includes(rawSub)
        ? rawSub
        : worldSpace === 'campfire'
          ? 'games'
          : 'lessons';
      const activeTab =
        worldSpace === 'tent'
          ? 'profile'
          : worldSpace === 'map'
            ? 'progress'
            : isLearnRoute
              ? 'learn'
              : 'home';
      const openLessonRoute = (tid, track, opts) => {
        const params = new URLSearchParams();
        if (track && track !== 'standard') params.set('track', track);
        if (opts?.rematch) params.set('rematch', '1');
        const qs = params.toString();
        navigateTo(`/lesson/${encodeURIComponent(tid)}${qs ? `?${qs}` : ''}`);
      };
      return (
        <StudentLayout
          activeTab={activeTab}
          studentName={studentSession.displayName}
          grade={studentSession.grade || studentSession.className}
          onNavigate={navigateTo}
          onLogout={handleStudentLogout}
        >
          {worldSpace === 'map' || worldSpace === 'tent' ? (
            <ClioWorldShell
              space={worldSpace}
              studentSession={studentSession}
              onNavigate={navigateTo}
              onGoLiveJoin={() => navigateTo('/live/join')}
              onOpenLesson={openLessonRoute}
            />
          ) : isLearnRoute ? (
            <StudentTopicsPage
              studentSession={studentSession}
              initialTab={learnSubTab}
              onElevationAwarded={handleElevationAwarded}
              onGoLiveJoin={() => navigateTo('/live/join')}
              onJoinLiveByPin={(pin) => navigateTo(`/live/join?pin=${encodeURIComponent(pin)}`)}
              onOpenWarmup={(id) => navigateTo(`/warmup/${encodeURIComponent(id)}`)}
              onOpenLesson={openLessonRoute}
            />
          ) : (
            <StudentHomeTab
              studentSession={studentSession}
              onOpenLearn={(sub) => navigateTo(`/learn?sub=${encodeURIComponent(sub || 'lessons')}`)}
              onOpenProgress={() => navigateTo('/world')}
              onOpenProfile={() => navigateTo('/world/tent')}
              onOpenLesson={openLessonRoute}
            />
          )}
        </StudentLayout>
      );
    }
    return (
      <AuthPage
        initialTeacherOpen={false}
        onGoJoin={() => navigateTo('/join')}
        onGoNmt={() => navigateTo('/nmt-2027')}
      />
    );
  }

  const isTeacher = profile?.role === 'teacher';
  const profileGradeNum = extractGradeNumber(profile?.class_name);
  const profileGradeLabel = formatGradeLabel(profile?.class_name);

  // Новий учень (напр. після входу через Google) ще не вказав клас
  if (profile && !isTeacher && !profile.class_name) {
    return <CompleteProfile profile={profile} onSaved={setProfile} />;
  }

  const visibleQuestsForAuthStudent = profileGradeNum
    ? quests.filter((q) => Number(q.grade) === profileGradeNum)
    : quests;

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F8F7] dark:bg-slate-900 text-slate-900 dark:text-slate-50 transition-colors">
      <header className="bg-white/95 dark:bg-slate-800/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-700 sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => { setSelectedQuest(null); setEditingQuest(undefined); }}
            className="flex items-center gap-2.5 text-left group min-w-0"
          >
            <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 transition">
              <Compass size={18} strokeWidth={1.75} />
            </div>
            <span className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-50 tracking-tight truncate">
              {isTeacher ? 'Clio.UA · Кабінет учителя' : 'Clio.UA'}
            </span>
          </button>
          <div className="flex items-center gap-2 shrink-0">
            {!isTeacher && (
              <span className="px-3 py-1.5 rounded-full text-xs font-medium border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-100 max-w-[160px] sm:max-w-[220px] truncate">
                {profile?.full_name || session.user.email}
                {profileGradeLabel ? ` • ${profileGradeLabel}` : ''}
              </span>
            )}
            <ThemeToggleButton />
            <button
              type="button"
              onClick={() => supabase.auth.signOut()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 transition"
            >
              <LogOut size={14} strokeWidth={1.75} />
              <span className="hidden sm:inline">Вийти</span>
            </button>
          </div>
        </div>
      </header>

      <main className={`flex-1 w-full mx-auto px-4 py-5 space-y-4 ${isTeacher ? 'max-w-6xl' : 'max-w-4xl'}`}>
        {error && (
          <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 text-sm">
            {error}
          </div>
        )}

        {editingQuest !== undefined && isTeacher ? (
          <QuestEditor
            quest={editingQuest}
            onSaved={(saved) => {
              setQuests((prev) => {
                const exists = prev.some((x) => x.id === saved.id);
                const next = exists ? prev.map((x) => (x.id === saved.id ? saved : x)) : [...prev, saved];
                return next.sort((a, b) => a.grade - b.grade);
              });
              setEditingQuest(saved);
            }}
            onDeleted={(id) => {
              setQuests((prev) => prev.filter((x) => x.id !== id));
              setEditingQuest(undefined);
            }}
            onBack={() => setEditingQuest(undefined)}
          />
        ) : selectedQuest ? (
          <QuestView
            quest={selectedQuest}
            studentId={session.user.id}
            clioStudentId={studentSession?.studentId || null}
            onElevationAwarded={handleElevationAwarded}
            onBack={() => setSelectedQuest(null)}
          />
        ) : isTeacher ? (
          <TeacherDashboard
            teacherId={session.user.id}
            quests={quests}
            onToggleQuest={toggleQuestActive}
            onOpenQuest={setSelectedQuest}
            onEditQuest={(q) => setEditingQuest(q)}
            onCreateQuest={() => setEditingQuest(null)}
            onOpenProjector={(tid) => openFromTeacher(`/lesson/${encodeURIComponent(tid)}?mode=projector`)}
            onStartLive={(sid) => openFromTeacher(`/live/host/${encodeURIComponent(sid)}`)}
            onOpenWarmup={(id) => openFromTeacher(`/warmup/${encodeURIComponent(id)}`)}
            onOpenWarmupProjector={(id) => openFromTeacher(`/warmup/${encodeURIComponent(id)}?mode=projector`)}
          />
        ) : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-50">
                Вітаємо, {profile?.full_name?.split(' ')[1] || 'учню'}!
              </h1>
              {profileGradeLabel && (
                <span className="px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/30">
                  {profileGradeLabel}
                </span>
              )}
            </div>
            <div className="grid gap-3">
              {visibleQuestsForAuthStudent.map((q) => (
                <button
                  key={q.id}
                  onClick={() => setSelectedQuest(q)}
                  className="clio-surface p-5 text-left hover:border-emerald-400 transition flex items-start justify-between gap-3"
                >
                  <div>
                    <div className="text-lg font-bold text-slate-900 dark:text-slate-50">{q.title}</div>
                    <div className="text-xs text-slate-600 dark:text-slate-300 mb-2">
                      {q.grade} клас • {q.subject}
                      {q.settings?.textbook ? ` • ${q.settings.textbook}` : ''}
                    </div>
                    <p className="text-sm text-slate-600 dark:text-slate-300">{q.description}</p>
                  </div>
                  <span className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 text-white text-xs font-semibold">
                    <span>Почати</span>
                    <ArrowRight size={14} strokeWidth={1.75} />
                  </span>
                </button>
              ))}
              {visibleQuestsForAuthStudent.length === 0 && !error && (
                <p className="text-sm text-slate-600 dark:text-slate-300">Поки що немає активних квестів для {profileGradeLabel || 'твого класу'}.</p>
              )}
            </div>
            <WarmupsSection grade={profileGradeNum} onOpenWarmup={(id) => navigateTo(`/warmup/${encodeURIComponent(id)}`)} />
          </div>
        )}
      </main>
    </div>
  );
}
