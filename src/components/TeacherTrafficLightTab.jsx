import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';

const TEACHER_BADGES = [
  '🌟 Чудовий прогрес!',
  '💪 Молодець, не здався!',
  '🤝 Підійди — розберемо разом',
];

const REFLECTION_EMOJI = {
  easy: '🟢',
  practice: '🟡',
  help: '🟠',
};

function getCellStatus(prog) {
  if (!prog) return { dot: '⚪', cls: 'bg-stone-50 border-line text-stone-400', label: 'Не починав' };
  const score = Number(prog.quiz_score ?? 0);
  const doneCount = Array.isArray(prog.completed_stations) ? prog.completed_stations.length : 0;

  if (prog.reflection === 'help' || (doneCount > 0 && score < 45 && prog.quiz_score !== null)) {
    return { dot: '🔴', cls: 'bg-rose-50 border-rose-200 text-rose-900', label: 'Потребує уваги' };
  }
  if (score >= 75 && doneCount >= 4) {
    return { dot: '🟢', cls: 'bg-emerald-50 border-emerald-200 text-emerald-900', label: 'Впевнено' };
  }
  return { dot: '🟡', cls: 'bg-amber-50 border-amber-200 text-amber-900', label: 'У процесі' };
}

export default function TeacherTrafficLightTab({ teacherId }) {
  const [classes, setClasses] = useState([]);
  const [selectedClassId, setSelectedClassId] = useState('');
  const [students, setStudents] = useState([]);
  const [topics, setTopics] = useState([]);
  const [progressMap, setProgressMap] = useState({}); // `${studentId}::${topicId}` -> row
  const [gaps, setGaps] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Мініпопап для кліку по комірці
  const [activeCell, setActiveCell] = useState(null); // { student, topic, prog }
  const [savingBadge, setSavingBadge] = useState(false);

  useEffect(() => {
    (async () => {
      const { data, error: err } = await supabase
        .from('clio_classes')
        .select('id, name, grade, subject')
        .eq('teacher_id', teacherId)
        .order('grade', { ascending: true });
      if (err) {
        setError(err.message);
        setLoading(false);
        return;
      }
      const list = data || [];
      setClasses(list);
      if (list.length > 0) setSelectedClassId(list[0].id);
      else setLoading(false);
    })();
  }, [teacherId]);

  async function loadClassData(classId) {
    if (!classId) return;
    setLoading(true);
    setError('');
    try {
      const [sRes, tRes, gRes] = await Promise.all([
        supabase
          .from('clio_students')
          .select('id, display_name')
          .eq('class_id', classId)
          .order('display_name', { ascending: true }),
        supabase
          .from('clio_topic_access')
          .select('id, topic_id, title, sort_order')
          .eq('class_id', classId)
          .order('sort_order', { ascending: true }),
        supabase
          .from('clio_question_stats')
          .select('id, topic_id, station, question_id, question_text, attempts, mistakes')
          .eq('class_id', classId),
      ]);

      if (sRes.error) throw sRes.error;
      if (tRes.error) throw tRes.error;

      const stList = sRes.data || [];
      const tpList = tRes.data || [];
      setStudents(stList);
      setTopics(tpList);

      // Топ-3 прогалини за часткою/кількістю помилок
      const sortedGaps = (gRes.data || [])
        .filter((g) => (g.mistakes || 0) > 0 && (g.attempts || 0) > 0)
        .sort((a, b) => {
          const rateDiff = b.mistakes / b.attempts - a.mistakes / a.attempts;
          return rateDiff !== 0 ? rateDiff : b.mistakes - a.mistakes;
        })
        .slice(0, 3);
      setGaps(sortedGaps);

      if (stList.length > 0) {
        const { data: pData, error: pErr } = await supabase
          .from('clio_lesson_progress')
          .select('student_id, topic_id, completed_stations, quiz_score, reflection, badge, teacher_badge')
          .in('student_id', stList.map((s) => s.id));
        if (pErr) throw pErr;
        const map = {};
        (pData || []).forEach((row) => {
          map[`${row.student_id}::${row.topic_id}`] = row;
        });
        setProgressMap(map);
      } else {
        setProgressMap({});
      }
    } catch (e) {
      setError(e.message || 'Не вдалося завантажити дані класу.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (selectedClassId) loadClassData(selectedClassId);
  }, [selectedClassId]);

  async function sendTeacherBadge(badgeText) {
    if (!activeCell) return;
    setSavingBadge(true);
    setError('');
    const { student, topic, prog } = activeCell;
    const payload = {
      class_id: selectedClassId,
      student_id: student.id,
      topic_id: topic.topic_id,
      completed_stations: prog?.completed_stations || [],
      quiz_score: prog?.quiz_score ?? null,
      reflection: prog?.reflection ?? null,
      badge: prog?.badge ?? null,
      teacher_badge: badgeText,
    };

    const { data, error: err } = await supabase
      .from('clio_lesson_progress')
      .upsert(payload, { onConflict: 'student_id,topic_id' })
      .select('student_id, topic_id, completed_stations, quiz_score, reflection, badge, teacher_badge')
      .single();

    setSavingBadge(false);
    if (err) {
      setError(err.message);
      return;
    }
    const key = `${student.id}::${topic.topic_id}`;
    setProgressMap((prev) => ({ ...prev, [key]: data }));
    setActiveCell({ ...activeCell, prog: data });
  }

  const selectedClass = useMemo(
    () => classes.find((c) => c.id === selectedClassId),
    [classes, selectedClassId]
  );

  if (classes.length === 0 && !loading) {
    return (
      <div className="warm-card p-6 text-center text-sm text-stone-500">
        Спочатку створіть клас у вкладці «Мої класи та доступи», щоб бачити Світлофор класу.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Вибір класу */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-xs font-bold text-stone-600">Клас:</label>
          <select
            value={selectedClassId}
            onChange={(e) => setSelectedClassId(e.target.value)}
            className="px-3.5 py-2 text-sm font-semibold rounded-xl border border-stone-300 bg-white"
          >
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} • {c.subject}
              </option>
            ))}
          </select>
        </div>
        <button
          type="button"
          onClick={() => loadClassData(selectedClassId)}
          className="px-3.5 py-1.5 rounded-xl bg-white border border-line hover:bg-[#f5efe6] text-xs font-semibold"
        >
          ↻ Оновити світлофор
        </button>
      </div>

      {error && (
        <div className="warm-card p-3.5 text-sm text-rose-700 bg-rose-50 border-rose-200">{error}</div>
      )}

      {/* Топ-3 прогалини класу */}
      <section className="warm-card p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-editorial text-base font-bold text-stone-900">
            🎯 Топ-3 прогалини класу {selectedClass ? `(${selectedClass.name})` : ''}
          </h2>
          <span className="text-[11px] text-stone-400">Для розбору на початку наступного уроку</span>
        </div>

        {loading ? (
          <p className="text-xs text-stone-500">Аналізуємо відповіді…</p>
        ) : gaps.length === 0 ? (
          <p className="text-xs text-stone-500">
            Поки що немає зафіксованих помилок у цьому класі. Щойно учні пройдуть станції, тут з’являться 3 найскладніші запитання.
          </p>
        ) : (
          <div className="grid sm:grid-cols-3 gap-3">
            {gaps.map((g, idx) => {
              const pct = Math.round((g.mistakes / Math.max(1, g.attempts)) * 100);
              return (
                <div key={g.id} className="p-4 rounded-2xl bg-rose-50/70 border border-rose-200 space-y-2 flex flex-col justify-between">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-1 text-[11px]">
                      <span className="font-bold text-rose-800">#{idx + 1} • {g.station || 'Станція'}</span>
                      <span className="font-extrabold text-rose-700">{pct}% помилок</span>
                    </div>
                    <p className="text-xs font-semibold text-stone-900 leading-snug line-clamp-3">
                      {g.question_text || g.question_id}
                    </p>
                  </div>
                  <div className="text-[11px] text-stone-600">
                    Помилок: <strong>{g.mistakes}</strong> із {g.attempts} спроб
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Матриця Світлофор класу: Учні × Теми */}
      <section className="warm-card p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-editorial text-base font-bold text-stone-900">🚦 Світлофор класу</h2>
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-stone-500">
            <span>🟢 ≥75% (4/4)</span>
            <span>🟡 45–74% або в процесі</span>
            <span>🔴 &lt;45% або 🟠 потрібна допомога</span>
            <span>⚪ не починав</span>
          </div>
        </div>

        {loading ? (
          <p className="text-xs text-stone-500">Завантаження матриці…</p>
        ) : students.length === 0 || topics.length === 0 ? (
          <p className="text-xs text-stone-500">
            Додайте хоча б одну тему та запросіть учнів у клас, щоб побачити матрицю прогресу.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-line text-stone-500">
                  <th className="py-2 pr-3 text-left sticky left-0 bg-white">Учень</th>
                  {topics.map((t) => (
                    <th key={t.id} className="py-2 px-2 text-center min-w-[110px] font-semibold">
                      <div className="truncate max-w-[130px] mx-auto" title={t.title}>
                        {t.sort_order}. {t.title}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {students.map((st) => (
                  <tr key={st.id} className="hover:bg-[#faf6ef]/60">
                    <td className="py-2 pr-3 font-semibold text-stone-900 whitespace-nowrap sticky left-0 bg-white">
                      {st.display_name}
                    </td>
                    {topics.map((t) => {
                      const prog = progressMap[`${st.id}::${t.topic_id}`] || null;
                      const cell = getCellStatus(prog);
                      const refEmoji = prog?.reflection ? REFLECTION_EMOJI[prog.reflection] : '';
                      return (
                        <td key={t.id} className="py-1.5 px-1.5 text-center">
                          <button
                            type="button"
                            onClick={() => setActiveCell({ student: st, topic: t, prog })}
                            className={`w-full px-2 py-2 rounded-xl border text-xs font-bold transition hover:scale-[1.03] flex items-center justify-center gap-1 ${cell.cls}`}
                            title={`${st.display_name} • ${t.title}: ${cell.label}`}
                          >
                            <span>{cell.dot}</span>
                            {prog?.quiz_score !== null && prog?.quiz_score !== undefined && (
                              <span>{prog.quiz_score}%</span>
                            )}
                            {refEmoji && <span title={`Рефлексія: ${prog.reflection}`}>{refEmoji}</span>}
                            {prog?.teacher_badge && <span title={prog.teacher_badge}>🏅</span>}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Мініпопап для відправки бейджа підтримки */}
      {activeCell && (
        <div
          className="fixed inset-0 z-50 bg-stone-900/45 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setActiveCell(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#fffdf9] rounded-3xl border border-line shadow-2xl max-w-sm w-full p-5 space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-editorial text-lg font-bold text-stone-900">
                  {activeCell.student.display_name}
                </div>
                <div className="text-xs text-stone-500">{activeCell.topic.title}</div>
              </div>
              <button
                type="button"
                onClick={() => setActiveCell(null)}
                className="px-2.5 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 text-xs font-bold text-stone-600"
              >
                ✕
              </button>
            </div>

            <div className="p-3 rounded-2xl bg-[#faf6ef] border border-line text-xs space-y-1 text-stone-700">
              <div>
                <strong>Результат:</strong>{' '}
                {activeCell.prog?.quiz_score !== null && activeCell.prog?.quiz_score !== undefined
                  ? `${activeCell.prog.quiz_score}%`
                  : 'ще не завершено'}
              </div>
              <div>
                <strong>Пройдено станцій:</strong>{' '}
                {Array.isArray(activeCell.prog?.completed_stations)
                  ? `${activeCell.prog.completed_stations.length} / 4`
                  : '0 / 4'}
              </div>
              {activeCell.prog?.reflection && (
                <div>
                  <strong>Рефлексія учня:</strong> {REFLECTION_EMOJI[activeCell.prog.reflection]}{' '}
                  {activeCell.prog.reflection === 'easy'
                    ? 'Легко, можу пояснити другу'
                    : activeCell.prog.reflection === 'practice'
                      ? 'Зрозумів, але ще потренуюсь'
                      : 'Потрібна підказка вчителя'}
                </div>
              )}
              {activeCell.prog?.teacher_badge && (
                <div className="text-teal-800 font-bold pt-1">
                  🏅 Надіслано: {activeCell.prog.teacher_badge}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <div className="text-xs font-bold text-stone-700">Надіслати бейдж підтримки (1 клік):</div>
              {TEACHER_BADGES.map((b) => (
                <button
                  key={b}
                  type="button"
                  disabled={savingBadge}
                  onClick={() => sendTeacherBadge(b)}
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-left text-xs font-bold transition ${
                    activeCell.prog?.teacher_badge === b
                      ? 'bg-teal-800 text-white border-teal-800'
                      : 'bg-white border-line text-stone-800 hover:bg-[#f5efe6]'
                  }`}
                >
                  {b}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
