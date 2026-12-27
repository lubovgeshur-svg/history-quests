import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Award,
  RefreshCw,
  Target,
  X,
} from 'lucide-react';
import { supabase } from '../lib/supabase';

const TEACHER_BADGES = [
  'Чудовий прогрес!',
  'Молодець, не здався!',
  'Підійди — розберемо разом',
];

const REFLECTION_META = {
  easy: { dotCls: 'bg-emerald-400', label: 'Легко, можу пояснити другу' },
  practice: { dotCls: 'bg-amber-400', label: 'Зрозумів, але ще потренуюсь' },
  help: { dotCls: 'bg-orange-400', label: 'Потрібна підказка вчителя' },
};

function getCellStatus(prog) {
  if (!prog) {
    return {
      dotCls: 'bg-emerald-200/30',
      cls: 'bg-[#08130F] border-emerald-500/15 text-emerald-200/50',
      label: 'Не починав',
    };
  }
  const score = Number(prog.quiz_score ?? 0);
  const doneCount = Array.isArray(prog.completed_stations) ? prog.completed_stations.length : 0;

  if (prog.reflection === 'help' || (doneCount > 0 && score < 45 && prog.quiz_score !== null)) {
    return {
      dotCls: 'bg-rose-400',
      cls: 'bg-rose-950/50 border-rose-500/30 text-rose-200',
      label: 'Потребує уваги',
    };
  }
  if (score >= 75 && doneCount >= 4) {
    return {
      dotCls: 'bg-emerald-400',
      cls: 'bg-emerald-950/60 border-emerald-500/30 text-emerald-200',
      label: 'Впевнено',
    };
  }
  return {
    dotCls: 'bg-amber-400',
    cls: 'bg-amber-950/45 border-amber-400/30 text-amber-200',
    label: 'У процесі',
  };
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
      <div className="clio-dark-card p-6 text-center text-sm text-emerald-200/75">
        Спочатку створіть клас у вкладці «Мої класи», щоб бачити Світлофор класу.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Вибір класу */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-xs font-bold text-emerald-200/75">Клас:</label>
          <select
            value={selectedClassId}
            onChange={(e) => setSelectedClassId(e.target.value)}
            className="px-3.5 py-2 text-sm font-semibold rounded-xl bg-[#060E0B] text-emerald-50 border border-emerald-500/20 focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400/40"
          >
            {classes.map((c) => (
              <option key={c.id} value={c.id} className="bg-[#0D1915]">
                {c.name} • {c.subject}
              </option>
            ))}
          </select>
        </div>
        <button
          type="button"
          onClick={() => loadClassData(selectedClassId)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0D1915] border border-emerald-500/20 hover:bg-emerald-500/10 text-xs font-semibold text-emerald-100 transition"
        >
          <RefreshCw size={14} strokeWidth={1.75} />
          <span>Оновити світлофор</span>
        </button>
      </div>

      {error && (
        <div className="p-3.5 rounded-2xl text-sm text-rose-200 bg-rose-950/60 border border-rose-500/30">
          {error}
        </div>
      )}

      {/* Топ-3 прогалини класу */}
      <section className="clio-dark-card p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="inline-flex items-center gap-2 font-editorial text-base sm:text-lg font-bold text-white">
            <Target size={18} strokeWidth={1.75} className="text-rose-400" />
            <span>Топ-3 прогалини класу {selectedClass ? `(${selectedClass.name})` : ''}</span>
          </h2>
          <span className="text-[11px] text-emerald-200/60">Для розбору на початку наступного уроку</span>
        </div>

        {loading ? (
          <p className="text-xs text-emerald-200/75">Аналізуємо відповіді…</p>
        ) : gaps.length === 0 ? (
          <p className="text-xs text-emerald-200/75">
            Поки що немає зафіксованих помилок у цьому класі. Щойно учні пройдуть станції, тут з’являться 3 найскладніші запитання.
          </p>
        ) : (
          <div className="grid sm:grid-cols-3 gap-3">
            {gaps.map((g, idx) => {
              const pct = Math.round((g.mistakes / Math.max(1, g.attempts)) * 100);
              return (
                <div
                  key={g.id}
                  className="p-4 rounded-2xl bg-rose-950/40 border border-rose-500/25 space-y-2 flex flex-col justify-between"
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-1 text-[11px]">
                      <span className="font-bold text-rose-300">#{idx + 1} • {g.station || 'Станція'}</span>
                      <span className="font-extrabold font-mono text-rose-200">{pct}% помилок</span>
                    </div>
                    <p className="text-xs font-semibold text-emerald-50 leading-snug line-clamp-3">
                      {g.question_text || g.question_id}
                    </p>
                  </div>
                  <div className="text-[11px] text-emerald-200/70">
                    Помилок: <strong className="text-rose-200">{g.mistakes}</strong> із {g.attempts} спроб
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Матриця Світлофор класу: Учні × Теми */}
      <section className="clio-dark-card p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="inline-flex items-center gap-2 font-editorial text-base sm:text-lg font-bold text-white">
            <Activity size={18} strokeWidth={1.75} className="text-emerald-400" />
            <span>Світлофор класу</span>
          </h2>
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-emerald-200/75">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
              ≥75% (4/4)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
              45–74% або в процесі
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-400" />
              &lt;45% або потрібна допомога
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-200/30" />
              не починав
            </span>
          </div>
        </div>

        {loading ? (
          <p className="text-xs text-emerald-200/75">Завантаження матриці…</p>
        ) : students.length === 0 || topics.length === 0 ? (
          <p className="text-xs text-emerald-200/75">
            Додайте хоча б одну тему та запросіть учнів у клас, щоб побачити матрицю прогресу.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-emerald-500/15">
            <table className="w-full text-xs border-collapse">
              <thead className="bg-[#08130F]">
                <tr className="border-b border-emerald-500/15 text-emerald-200/75">
                  <th className="py-2.5 px-3 text-left sticky left-0 bg-[#08130F] z-10">Учень</th>
                  {topics.map((t) => (
                    <th key={t.id} className="py-2.5 px-2 text-center min-w-[116px] font-semibold">
                      <div className="truncate max-w-[136px] mx-auto" title={t.title}>
                        {t.sort_order}. {t.title}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-emerald-500/10">
                {students.map((st) => (
                  <tr key={st.id} className="hover:bg-emerald-500/5 transition">
                    <td className="py-2 px-3 font-semibold text-emerald-50 whitespace-nowrap sticky left-0 bg-[#0D1915] z-10">
                      {st.display_name}
                    </td>
                    {topics.map((t) => {
                      const prog = progressMap[`${st.id}::${t.topic_id}`] || null;
                      const cell = getCellStatus(prog);
                      const refMeta = prog?.reflection ? REFLECTION_META[prog.reflection] : null;
                      return (
                        <td key={t.id} className="py-1.5 px-1.5 text-center">
                          <button
                            type="button"
                            onClick={() => setActiveCell({ student: st, topic: t, prog })}
                            className={`w-full px-2 py-2 rounded-xl border text-xs font-bold transition hover:scale-[1.03] flex items-center justify-center gap-1.5 ${cell.cls}`}
                            title={`${st.display_name} • ${t.title}: ${cell.label}`}
                          >
                            <span className={`w-2 h-2 rounded-full shrink-0 ${cell.dotCls}`} />
                            {prog?.quiz_score !== null && prog?.quiz_score !== undefined && (
                              <span className="font-mono">{prog.quiz_score}%</span>
                            )}
                            {refMeta && (
                              <span
                                className={`w-2 h-2 rounded-full ring-1 ring-black/40 shrink-0 ${refMeta.dotCls}`}
                                title={`Рефлексія: ${refMeta.label}`}
                              />
                            )}
                            {prog?.teacher_badge && (
                              <Award
                                size={13}
                                strokeWidth={1.75}
                                className="text-amber-400 shrink-0"
                                title={prog.teacher_badge}
                              />
                            )}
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
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setActiveCell(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="clio-dark-card border-emerald-500/25 shadow-2xl max-w-sm w-full p-5 space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-editorial text-lg font-bold text-white">
                  {activeCell.student.display_name}
                </div>
                <div className="text-xs text-emerald-200/75">{activeCell.topic.title}</div>
              </div>
              <button
                type="button"
                aria-label="Закрити"
                onClick={() => setActiveCell(null)}
                className="p-1.5 rounded-xl bg-[#08130F] hover:bg-emerald-500/15 border border-emerald-500/15 text-emerald-200 transition"
              >
                <X size={16} strokeWidth={1.75} />
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-[#08130F] border border-emerald-500/15 text-xs space-y-1.5 text-emerald-100">
              <div>
                <strong className="text-emerald-200/75">Результат:</strong>{' '}
                {activeCell.prog?.quiz_score !== null && activeCell.prog?.quiz_score !== undefined
                  ? `${activeCell.prog.quiz_score}%`
                  : 'ще не завершено'}
              </div>
              <div>
                <strong className="text-emerald-200/75">Пройдено станцій:</strong>{' '}
                {Array.isArray(activeCell.prog?.completed_stations)
                  ? `${activeCell.prog.completed_stations.length} / 4`
                  : '0 / 4'}
              </div>
              {activeCell.prog?.reflection && REFLECTION_META[activeCell.prog.reflection] && (
                <div className="flex items-center gap-1.5">
                  <strong className="text-emerald-200/75">Рефлексія:</strong>
                  <span
                    className={`w-2 h-2 rounded-full ${REFLECTION_META[activeCell.prog.reflection].dotCls}`}
                  />
                  <span>{REFLECTION_META[activeCell.prog.reflection].label}</span>
                </div>
              )}
              {activeCell.prog?.teacher_badge && (
                <div className="inline-flex items-center gap-1.5 text-amber-300 font-bold pt-1">
                  <Award size={13} strokeWidth={1.75} />
                  <span>Надіслано: {activeCell.prog.teacher_badge}</span>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <div className="text-xs font-bold text-emerald-200/80">
                Надіслати бейдж підтримки (1 клік):
              </div>
              {TEACHER_BADGES.map((b) => {
                const selected = activeCell.prog?.teacher_badge === b;
                return (
                  <button
                    key={b}
                    type="button"
                    disabled={savingBadge}
                    onClick={() => sendTeacherBadge(b)}
                    className={`w-full px-3.5 py-2.5 rounded-xl border text-left text-xs font-bold inline-flex items-center gap-2 transition ${
                      selected
                        ? 'bg-amber-400 text-[#060E0B] border-amber-300'
                        : 'bg-[#08130F] border-emerald-500/20 text-emerald-100 hover:bg-emerald-950/60 hover:border-amber-400/40'
                    }`}
                  >
                    <Award size={14} strokeWidth={1.75} />
                    <span>{b}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
