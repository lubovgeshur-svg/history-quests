import { useEffect, useState } from 'react';
import { supabase } from './lib/supabase';
import AuthPage from './components/AuthPage';
import CompleteProfile from './components/CompleteProfile';
import QuestView from './components/QuestView';
import TeacherDashboard from './components/TeacherDashboard';
import QuestEditor from './components/QuestEditor';
import StudentJoinPage from './components/StudentJoinPage';
import StudentTopicsPage from './components/StudentTopicsPage';
import LessonPage from './components/LessonPage';
import LiveHostPage from './components/live/LiveHostPage';
import LiveJoinPage from './components/live/LiveJoinPage';
import LivePlayPage from './components/live/LivePlayPage';
import NmtDiagnosticPage from './pages/NmtDiagnosticPage';
import WarmupViewer from './components/WarmupViewer';
import ClioWorldShell from './components/world/ClioWorldShell';
import StudentLayout from './components/StudentLayout';
import WarmupsSection from './components/WarmupsSection';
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
import { parseWarmupRoute } from './data/warmupsRegistry';
import { parseWorldRoute } from './data/clioWorldZones';

function isJoinRoute() {
  return window.location.pathname === '/join' || Boolean(getCodeFromUrl());
}

function isNmtRoute() {
  const p = window.location.pathname;
  return p === '/nmt-2027' || p === '/nmt-2027/';
}

export default function App() {
  const [session, setSession] = useState(undefined); // undefined = ще перевіряємо
  const [studentSession, setStudentSession] = useState(() => loadStudentSession());
  const [joinView, setJoinView] = useState(() => isJoinRoute());
  const [nmtView, setNmtView] = useState(() => isNmtRoute());
  const [warmupId, setWarmupId] = useState(() => parseWarmupRoute());
  const [worldSpace, setWorldSpace] = useState(() => parseWorldRoute());
  const [lessonRoute, setLessonRoute] = useState(() => parseLessonRoute());
  const [liveRoute, setLiveRoute] = useState(() => parseLiveRoute());
  const [teacherAuthView, setTeacherAuthView] = useState(false);
  const [profile, setProfile] = useState(null);
  const [quests, setQuests] = useState([]);
  const [selectedQuest, setSelectedQuest] = useState(null);
  const [editingQuest, setEditingQuest] = useState(undefined); // undefined = не редагуємо, null = новий, obj = редагуємо
  const [error, setError] = useState('');

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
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

  function handleElevationAwarded(deltaMeters) {
    const delta = Math.max(0, Number(deltaMeters) || 0);
    if (delta <= 0) return;
    setStudentSession((prev) => {
      if (!prev) return prev;
      const next = { ...prev, elevationM: Number(prev.elevationM ?? 0) + delta };
      saveStudentSession(next);
      return next;
    });
  }

  // Повністю публічний гостьовий маршрут /warmup/:id (без авторизації, зокрема для переходу з «ДзвінОК»)
  if (warmupId) {
    return <WarmupViewer warmupId={warmupId} onBack={() => navigateTo('/')} />;
  }

  // Повністю публічний гостьовий маршрут /nmt-2027 (без авторизації та без очікування сесії)
  if (nmtView) {
    return <NmtDiagnosticPage onGoHome={() => navigateTo('/')} />;
  }

  if (session === undefined) return <p className="p-6 text-stone-500">Завантаження…</p>;

  // Маршрути живих ігор: /live/host/:id, /live/join, /live/play/:id
  if (liveRoute) {
    if (liveRoute.view === 'host') {
      return <LiveHostPage sessionId={liveRoute.sessionId} onExit={() => navigateTo('/')} />;
    }
    if (liveRoute.view === 'join') {
      return (
        <LiveJoinPage
          initialPin={liveRoute.pin}
          studentSession={studentSession}
          onJoined={(sid) => navigateTo(`/live/play/${encodeURIComponent(sid)}`)}
          onBack={() => navigateTo(studentSession ? '/' : '/join')}
        />
      );
    }
    if (liveRoute.view === 'play') {
      return <LivePlayPage sessionId={liveRoute.sessionId} onExit={() => navigateTo('/')} />;
    }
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
        onBack={() => navigateTo('/')}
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
      const activeTab = worldSpace || 'tasks';
      return (
        <StudentLayout
          activeTab={activeTab}
          studentName={studentSession.displayName}
          grade={studentSession.grade || studentSession.className}
          onNavigate={navigateTo}
          onLogout={handleStudentLogout}
        >
          {worldSpace ? (
            <ClioWorldShell
              space={worldSpace}
              studentSession={studentSession}
              onNavigate={navigateTo}
              onGoLiveJoin={() => navigateTo('/live/join')}
              onOpenLesson={(tid, track, opts) => {
                const params = new URLSearchParams();
                if (track && track !== 'standard') params.set('track', track);
                if (opts?.rematch) params.set('rematch', '1');
                const qs = params.toString();
                navigateTo(`/lesson/${encodeURIComponent(tid)}${qs ? `?${qs}` : ''}`);
              }}
            />
          ) : (
            <StudentTopicsPage
              studentSession={studentSession}
              onGoLiveJoin={() => navigateTo('/live/join')}
              onOpenWarmup={(id) => navigateTo(`/warmup/${encodeURIComponent(id)}`)}
              onOpenTeacherLogin={() => {
                setTeacherAuthView(true);
                navigateTo('/');
              }}
              onOpenLesson={(tid, track, opts) => {
                const params = new URLSearchParams();
                if (track && track !== 'standard') params.set('track', track);
                if (opts?.rematch) params.set('rematch', '1');
                const qs = params.toString();
                navigateTo(`/lesson/${encodeURIComponent(tid)}${qs ? `?${qs}` : ''}`);
              }}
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
    <div className="min-h-screen flex flex-col">
      <header className="bg-[#fffdf9]/95 backdrop-blur border-b border-line sticky top-0 z-30">
        <div className="max-w-4xl mx-auto px-4 h-14 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => { setSelectedQuest(null); setEditingQuest(undefined); }}
            className="flex items-center gap-2.5 text-left"
          >
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-teal-800 to-amber-700 text-amber-100 flex items-center justify-center">🧭</div>
            <span className="font-editorial text-sm sm:text-base font-bold text-stone-900">Clio.UA</span>
          </button>
          <div className="flex items-center gap-2">
            <span className="px-3 py-1.5 rounded-full text-xs font-semibold border border-line bg-[#f5efe6] max-w-[200px] truncate">
              {profile?.full_name || session.user.email}
              {profileGradeLabel && !isTeacher ? ` • ${profileGradeLabel}` : ''}
            </span>
            {isTeacher && (
              <span className="px-2 py-1 rounded-full bg-amber-100 text-amber-900 text-[11px] font-bold">Учитель</span>
            )}
            <button
              onClick={() => supabase.auth.signOut()}
              className="px-3 py-1.5 rounded-lg bg-stone-200 hover:bg-stone-300 text-xs font-semibold"
            >
              Вийти
            </button>
          </div>
        </div>
      </header>

      <main className={`flex-1 w-full mx-auto px-4 py-6 space-y-4 ${isTeacher ? 'max-w-6xl' : 'max-w-4xl'}`}>
        {error && <div className="warm-card p-4 text-rose-700 text-sm">{error}</div>}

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
            onOpenProjector={(tid) => navigateTo(`/lesson/${encodeURIComponent(tid)}?mode=projector`)}
            onStartLive={(sid) => navigateTo(`/live/host/${encodeURIComponent(sid)}`)}
            onOpenWarmup={(id) => navigateTo(`/warmup/${encodeURIComponent(id)}`)}
          />
        ) : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h1 className="font-editorial text-2xl font-bold">
                Вітаємо, {profile?.full_name?.split(' ')[1] || 'учню'}!
              </h1>
              {profileGradeLabel && (
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-teal-50 text-teal-900 border border-teal-200">
                  {profileGradeLabel}
                </span>
              )}
            </div>
            <div className="grid gap-3">
              {visibleQuestsForAuthStudent.map((q) => (
                <button
                  key={q.id}
                  onClick={() => setSelectedQuest(q)}
                  className="warm-card p-5 text-left hover:border-amber-400 hover:-translate-y-0.5 transition flex items-start justify-between gap-3"
                >
                  <div>
                    <div className="font-editorial text-lg font-bold text-stone-900">{q.title}</div>
                    <div className="text-xs text-stone-500 mb-2">
                      {q.grade} клас • {q.subject}
                      {q.settings?.textbook ? ` • ${q.settings.textbook}` : ''}
                    </div>
                    <p className="text-sm text-stone-600">{q.description}</p>
                  </div>
                  <span className="shrink-0 px-3.5 py-1.5 rounded-xl bg-teal-800 text-white text-xs font-bold">
                    Почати →
                  </span>
                </button>
              ))}
              {visibleQuestsForAuthStudent.length === 0 && !error && (
                <p className="text-sm text-stone-500">Поки що немає активних квестів для {profileGradeLabel || 'твого класу'}.</p>
              )}
            </div>
            <WarmupsSection grade={profileGradeNum} onOpenWarmup={(id) => navigateTo(`/warmup/${encodeURIComponent(id)}`)} />
          </div>
        )}
      </main>
    </div>
  );
}
