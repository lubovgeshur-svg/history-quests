import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { formatGradeLabel } from '../../lib/clioSession';
import WorldScrollMap from './WorldScrollMap';
import WorldCampfire from './WorldCampfire';
import WorldWorkshop from './WorldWorkshop';
import WorldTent from './WorldTent';

export default function ClioWorldShell({
  space,
  studentSession,
  onNavigate,
  onOpenLesson,
  onGoLiveJoin,
}) {
  const [students, setStudents] = useState([]);
  const [classesMap, setClassesMap] = useState({});
  const [progressList, setProgressList] = useState([]);
  const [topics, setTopics] = useState([]);
  const [liveSessions, setLiveSessions] = useState([]);
  const [todayActiveIds, setTodayActiveIds] = useState(() => new Set());
  const [elevationLogs, setElevationLogs] = useState([]);
  const [questTitleMap, setQuestTitleMap] = useState({});
  const [liveGameHistory, setLiveGameHistory] = useState([]);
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
            .select('topic_id, completed_stations, quiz_score, grade_12, tab_switches, duration_sec, reflection, badge, teacher_badge')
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

        let progressRows = prRes.data || [];
        if (prRes.error) {
          const fbRes = await supabase
            .from('clio_lesson_progress')
            .select('topic_id, completed_stations, quiz_score, reflection, badge, teacher_badge')
            .eq('student_id', studentSession.studentId);
          progressRows = fbRes.data || [];
        }

        if (stRes.error) throw stRes.error;
        if (clsRes.error) throw clsRes.error;

        const cMap = {};
        (clsRes.data || []).forEach((c) => {
          cMap[c.id] = c;
        });

        let activeSet = new Set();
        let recentLogs = [];
        let qTitleMap = {};
        let myLiveGames = [];
        try {
          const [logRes, myLogRes, qRes, lpRes] = await Promise.all([
            supabase
              .from('clio_elevation_log')
              .select('student_id, created_at')
              .gte('created_at', startOfToday.toISOString()),
            supabase
              .from('clio_elevation_log')
              .select('id, quest_id, meters_awarded, base_meters, honesty_multiplier, tab_switches, is_rematch, activity_type, source_title, created_at')
              .eq('student_id', studentSession.studentId)
              .order('created_at', { ascending: false })
              .limit(5)
              .then(async (res) => {
                if (!res.error) return res;
                return supabase
                  .from('clio_elevation_log')
                  .select('id, quest_id, meters_awarded, base_meters, honesty_multiplier, tab_switches, is_rematch, created_at')
                  .eq('student_id', studentSession.studentId)
                  .order('created_at', { ascending: false })
                  .limit(5);
              }),
            supabase.from('quests').select('id, title'),
            supabase
              .from('clio_live_players')
              .select('id, session_id, correct_count, team, created_at')
              .eq('student_id', studentSession.studentId)
              .order('created_at', { ascending: false })
              .limit(10),
          ]);
          activeSet = new Set((logRes.data || []).map((r) => r.student_id));
          recentLogs = myLogRes.data || [];
          (qRes.data || []).forEach((q) => {
            qTitleMap[q.id] = q.title;
          });

          const lpRows = lpRes.data || [];
          if (lpRows.length > 0) {
            const sIds = [...new Set(lpRows.map((r) => r.session_id).filter(Boolean))];
            const { data: sRows } = await supabase
              .from('clio_live_sessions')
              .select('id, topic_id, mode, created_at')
              .in('id', sIds);
            const sMap = {};
            (sRows || []).forEach((s) => {
              sMap[s.id] = s;
            });
            myLiveGames = lpRows.map((r) => {
              const s = sMap[r.session_id];
              return {
                id: r.id,
                topicId: s?.topic_id || '',
                mode: s?.mode || 'boss',
                correctCount: Number(r.correct_count ?? 0),
                createdAt: s?.created_at || r.created_at || null,
              };
            });
          }
        } catch {
          // Якщо таблиця порожня або недоступна — не ламаємо простори Clio.UA
        }

        if (cancelled) return;
        setClassesMap(cMap);
        setStudents(stRes.data || []);
        setProgressList(progressRows);
        setTopics(tpRes.data || []);
        setLiveSessions(liveRes.data || []);
        setTodayActiveIds(activeSet);
        setElevationLogs(recentLogs);
        setQuestTitleMap(qTitleMap);
        setLiveGameHistory(myLiveGames);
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
      const gradeVal = cls?.grade ?? studentSession.grade ?? null;
      return {
        ...st,
        grade: gradeVal,
        classLabel: formatGradeLabel(gradeVal || cls?.name),
      };
    });
  }, [students, classesMap, studentSession.grade]);

  const classStudents = useMemo(
    () => enrichedStudents.filter((s) => s.class_id === studentSession.classId),
    [enrichedStudents, studentSession.classId]
  );

  const currentStudent = useMemo(() => {
    const found = enrichedStudents.find((s) => s.id === studentSession.studentId);
    const localElev = Number(studentSession.elevationM ?? 0);
    const localStreak = Number(studentSession.streakDays ?? 0);
    if (found) {
      return {
        ...found,
        elevation_m: Math.min(5000, Math.max(Number(found.elevation_m ?? 0), localElev)),
        streak_days: Math.max(Number(found.streak_days ?? 0), localStreak),
      };
    }
    return {
      id: studentSession.studentId,
      class_id: studentSession.classId,
      display_name: studentSession.displayName,
      grade: studentSession.grade,
      elevation_m: Math.min(5000, localElev),
      streak_days: localStreak,
      streak_freeze_left: 0,
      avatar_id: null,
    };
  }, [enrichedStudents, studentSession]);

  function handleAvatarUpdated(newAvatarId) {
    setStudents((prev) =>
      prev.map((s) => (s.id === studentSession.studentId ? { ...s, avatar_id: newAvatarId } : s))
    );
  }

  return (
    <div className="space-y-4">
      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-500/40 text-sm text-rose-700 dark:text-rose-200">
          {error}
        </div>
      )}

      {loading ? (
        <div className="clio-surface p-10 text-center text-sm text-slate-600 dark:text-slate-300">
          Завантажуємо…
        </div>
      ) : (
        <>
          {space === 'map' && (
            <WorldScrollMap
              currentStudent={currentStudent}
              classStudents={classStudents}
              allStudents={enrichedStudents}
              classNameLabel={formatGradeLabel(currentStudent.grade || studentSession.className)}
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
              liveGameHistory={liveGameHistory}
              elevationLogs={elevationLogs}
              questTitleMap={questTitleMap}
              onAvatarUpdated={handleAvatarUpdated}
              onOpenLesson={onOpenLesson}
            />
          )}
        </>
      )}
    </div>
  );
}
