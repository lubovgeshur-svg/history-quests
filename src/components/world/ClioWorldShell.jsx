import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../../lib/supabase';
import WorldScrollMap from './WorldScrollMap';
import WorldCampfire from './WorldCampfire';
import WorldWorkshop from './WorldWorkshop';
import WorldTent from './WorldTent';

const WORLD_TABS = [
  { key: 'map', path: '/world', label: '🗺️ Шлях угору' },
  { key: 'campfire', path: '/world/campfire', label: '🔥 Вогнище' },
  { key: 'workshop', path: '/world/workshop', label: '🏺 Майстерня' },
  { key: 'tent', path: '/world/tent', label: '⛺ Мій Намет' },
];

export default function ClioWorldShell({
  space,
  studentSession,
  onNavigate,
  onBackToTopics,
  onOpenLesson,
  onGoLiveJoin,
}) {
  const [students, setStudents] = useState([]);
  const [classesMap, setClassesMap] = useState({});
  const [progressList, setProgressList] = useState([]);
  const [topics, setTopics] = useState([]);
  const [liveSessions, setLiveSessions] = useState([]);
  const [todayActiveIds, setTodayActiveIds] = useState(() => new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    async function loadWorld() {
      setLoading(true);
      setError('');
      try {
        const startOfToday = new Date();
        startOfToday.setHours(0, 0, 0, 0);

        // НІКОЛИ не витягуємо pin_hash у запитах для Всесвіту Clio!
        const [stRes, clsRes, prRes, tpRes, liveRes] = await Promise.all([
          supabase
            .from('clio_students')
            .select('id, class_id, display_name, avatar_id, elevation_m, streak_days, streak_freeze_left, pinned_badges'),
          supabase.from('clio_classes').select('id, name, grade, subject'),
          supabase
            .from('clio_lesson_progress')
            .select('topic_id, completed_stations, quiz_score, reflection, badge, teacher_badge')
            .eq('student_id', studentSession.studentId),
          supabase
            .from('clio_topic_access')
            .select('id, topic_id, title, is_unlocked, track_level')
            .eq('class_id', studentSession.classId)
            .order('sort_order', { ascending: true }),
          supabase
            .from('clio_live_sessions')
            .select('id, topic_id, mode, pin_code, status')
            .eq('class_id', studentSession.classId)
            .in('status', ['lobby', 'playing']),
        ]);

        if (stRes.error) throw stRes.error;
        if (clsRes.error) throw clsRes.error;

        const cMap = {};
        (clsRes.data || []).forEach((c) => {
          cMap[c.id] = c;
        });

        let activeSet = new Set();
        try {
          const { data: logData } = await supabase
            .from('clio_elevation_log')
            .select('student_id, created_at')
            .gte('created_at', startOfToday.toISOString());
          activeSet = new Set((logData || []).map((r) => r.student_id));
        } catch {
          // Якщо таблиця порожня або недоступна — не ламаємо простір Вогнища
        }

        if (cancelled) return;
        setClassesMap(cMap);
        setStudents(stRes.data || []);
        setProgressList(prRes.data || []);
        setTopics(tpRes.data || []);
        setLiveSessions(liveRes.data || []);
        setTodayActiveIds(activeSet);
      } catch (e) {
        if (!cancelled) setError(e.message || 'Не вдалося завантажити Всесвіт Clio.UA.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadWorld();
    return () => {
      cancelled = true;
    };
  }, [studentSession.studentId, studentSession.classId]);

  const enrichedStudents = useMemo(() => {
    return students.map((st) => {
      const cls = classesMap[st.class_id];
      return {
        ...st,
        grade: cls?.grade ?? studentSession.grade ?? null,
        classLabel: cls?.name || '',
      };
    });
  }, [students, classesMap, studentSession.grade]);

  const classStudents = useMemo(
    () => enrichedStudents.filter((s) => s.class_id === studentSession.classId),
    [enrichedStudents, studentSession.classId]
  );

  const currentStudent = useMemo(() => {
    return (
      enrichedStudents.find((s) => s.id === studentSession.studentId) || {
        id: studentSession.studentId,
        class_id: studentSession.classId,
        display_name: studentSession.displayName,
        grade: studentSession.grade,
        elevation_m: 0,
        streak_days: 0,
        streak_freeze_left: 0,
        avatar_id: null,
      }
    );
  }, [enrichedStudents, studentSession]);

  function handleAvatarUpdated(newAvatarId) {
    setStudents((prev) =>
      prev.map((s) => (s.id === studentSession.studentId ? { ...s, avatar_id: newAvatarId } : s))
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-paper">
      <header className="bg-[#fffdf9]/95 backdrop-blur border-b border-line sticky top-0 z-40">
        <div className="max-w-5xl mx-auto px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onBackToTopics}
              className="px-3 py-1.5 rounded-xl bg-[#f5efe6] hover:bg-[#e7e0d4] text-stone-800 text-xs font-bold transition"
            >
              ← До тем
            </button>
            <span className="font-editorial text-sm sm:text-base font-bold text-stone-900 hidden md:inline">
              🏔 Всесвіт Clio
            </span>
          </div>

          <nav className="flex items-center gap-1 overflow-x-auto max-w-full">
            {WORLD_TABS.map((t) => {
              const active = space === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => onNavigate(t.path)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition ${
                    active
                      ? 'bg-teal-800 text-white shadow-sm'
                      : 'bg-white border border-line text-stone-700 hover:bg-[#faf6ef]'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-3 sm:px-4 py-5 space-y-4">
        {error && (
          <div className="warm-card p-4 text-sm text-rose-700 bg-rose-50 border-rose-200">
            {error}
          </div>
        )}

        {loading ? (
          <div className="warm-card p-8 text-center text-sm text-stone-500">
            Відкриваємо портал Всесвіту Clio.UA…
          </div>
        ) : (
          <>
            {space === 'map' && (
              <WorldScrollMap
                currentStudent={currentStudent}
                classStudents={classStudents}
                allStudents={enrichedStudents}
                classNameLabel={studentSession.className || `${currentStudent.grade} клас`}
                onOpenTent={() => onNavigate('/world/tent')}
              />
            )}
            {space === 'campfire' && (
              <WorldCampfire
                currentStudent={currentStudent}
                classStudents={classStudents}
                todayActiveIds={todayActiveIds}
                liveSessions={liveSessions}
                onJoinLiveByPin={(pin) => onNavigate(`/live/join?pin=${encodeURIComponent(pin)}`)}
                onGoLiveJoin={onGoLiveJoin}
              />
            )}
            {space === 'workshop' && (
              <WorldWorkshop topics={topics} progressList={progressList} />
            )}
            {space === 'tent' && (
              <WorldTent
                currentStudent={currentStudent}
                progressList={progressList}
                topics={topics}
                onAvatarUpdated={handleAvatarUpdated}
                onOpenLesson={onOpenLesson}
              />
            )}
          </>
        )}
      </main>
    </div>
  );
}
