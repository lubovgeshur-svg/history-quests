import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import { riskFlag } from '../lib/grading';
import { gradeBadgeClass } from '../lib/questUtils';
import { formatGradeLabel } from '../lib/clioSession';
import TeacherClassesTab from './TeacherClassesTab';
import TeacherTrafficLightTab from './TeacherTrafficLightTab';
import TeacherWorldProjectorTab from './world/TeacherWorldProjectorTab';
import WarmupsSection from './WarmupsSection';

export default function TeacherDashboard({ teacherId, quests, onToggleQuest, onOpenQuest, onEditQuest, onCreateQuest, onOpenProjector, onStartLive, onOpenWarmup }) {
  const [tab, setTab] = useState('classes'); // 'classes' | 'traffic' | 'world' | 'quests'
  const [attempts, setAttempts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [classFilter, setClassFilter] = useState('ALL');
  const [questFilter, setQuestFilter] = useState('ALL');

  async function loadAttempts() {
    setLoading(true);
    setError('');
    const { data, error } = await supabase
      .from('attempts')
      .select('*, profiles(full_name, class_name), quests(title, grade)')
      .order('created_at', { ascending: false })
      .limit(200);
    if (error) setError(error.message);
    setAttempts(data || []);
    setLoading(false);
  }

  useEffect(() => { loadAttempts(); }, []);

  const classes = useMemo(() => {
    const s = new Set(
      attempts
        .map((a) => formatGradeLabel(a.profiles?.class_name) || a.profiles?.class_name)
        .filter(Boolean)
    );
    return [...s].sort();
  }, [attempts]);

  const filtered = useMemo(() => {
    return attempts.filter((a) => {
      const lbl = formatGradeLabel(a.profiles?.class_name) || a.profiles?.class_name;
      if (classFilter !== 'ALL' && lbl !== classFilter) return false;
      if (questFilter !== 'ALL' && a.quest_id !== questFilter) return false;
      return true;
    });
  }, [attempts, classFilter, questFilter]);

  const avgGrade = filtered.length
    ? (filtered.reduce((acc, a) => acc + (a.grade12 || 0), 0) / filtered.length).toFixed(1)
    : '—';

  const riskCount = filtered.filter((a) => riskFlag(a.duration_sec, a.tab_switches) !== 'OK').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="font-editorial text-2xl font-bold text-stone-900">Кабінет учителя</h1>
        {tab === 'quests' && (
          <button onClick={loadAttempts} className="px-3.5 py-1.5 rounded-xl bg-white border border-line hover:bg-[#f5efe6] text-xs font-semibold">
            ↻ Оновити результати
          </button>
        )}
      </div>

      {/* Вкладки кабінету вчителя */}
      <div className="inline-flex flex-wrap p-1 rounded-2xl bg-[#efe7da] gap-1">
        <button
          type="button"
          onClick={() => setTab('classes')}
          className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition ${
            tab === 'classes' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-600 hover:text-stone-900'
          }`}
        >
          🏫 Мої класи
        </button>
        <button
          type="button"
          onClick={() => setTab('traffic')}
          className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition ${
            tab === 'traffic' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-600 hover:text-stone-900'
          }`}
        >
          📊 Світлофор
        </button>
        <button
          type="button"
          onClick={() => setTab('world')}
          className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition ${
            tab === 'world' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-600 hover:text-stone-900'
          }`}
        >
          🏔 Всесвіт (Проєктор)
        </button>
        <button
          type="button"
          onClick={() => setTab('quests')}
          className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition ${
            tab === 'quests' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-600 hover:text-stone-900'
          }`}
        >
          📝 Квести та оцінки
        </button>
      </div>

      {tab === 'classes' ? (
        <TeacherClassesTab teacherId={teacherId} onOpenProjector={onOpenProjector} onStartLive={onStartLive} />
      ) : tab === 'traffic' ? (
        <TeacherTrafficLightTab teacherId={teacherId} />
      ) : tab === 'world' ? (
        <TeacherWorldProjectorTab teacherId={teacherId} />
      ) : (
        <>

      {/* Статистика */}
      <div className="grid grid-cols-3 gap-3">
        <div className="warm-card p-4">
          <div className="text-xs text-stone-500">Усього спроб</div>
          <div className="text-2xl font-extrabold text-stone-900">{filtered.length}</div>
        </div>
        <div className="warm-card p-4">
          <div className="text-xs text-stone-500">Середня оцінка</div>
          <div className="text-2xl font-extrabold text-teal-900">{avgGrade}</div>
        </div>
        <div className="warm-card p-4">
          <div className="text-xs text-stone-500">Позначка ризику</div>
          <div className={`text-2xl font-extrabold ${riskCount > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>{riskCount}</div>
        </div>
      </div>

      {/* Керування квестами */}
      <WarmupsSection onOpenWarmup={onOpenWarmup} />

      <section className="warm-card p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-editorial text-base font-bold text-stone-900">Квести ({quests.length})</h2>
          <button
            onClick={onCreateQuest}
            className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-stone-950 text-xs font-extrabold"
          >
            + Новий квест
          </button>
        </div>
        <div className="divide-y divide-line">
          {quests.map((q) => (
            <div key={q.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-bold text-stone-900">{q.title}</div>
                <div className="text-xs text-stone-500">{q.grade} клас • {q.subject}</div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => onToggleQuest(q)}
                  className={`px-3 py-1 rounded-full text-xs font-bold border ${q.is_active ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-stone-100 border-stone-200 text-stone-600'}`}
                >
                  {q.is_active ? '● Активний' : '○ Чернетка'}
                </button>
                <button
                  onClick={() => onEditQuest(q)}
                  className="px-3 py-1 rounded-xl bg-[#f5efe6] hover:bg-[#e7e0d4] text-stone-800 text-xs font-semibold"
                >
                  Редагувати
                </button>
                <button
                  onClick={() => onOpenQuest(q)}
                  className="px-3 py-1 rounded-xl bg-teal-800 hover:bg-teal-900 text-white text-xs font-semibold"
                >
                  Відкрити
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Журнал оцінок */}
      <section className="warm-card p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-editorial text-base font-bold text-stone-900">Оцінки учнів</h2>
          <div className="flex flex-wrap gap-2">
            <select value={classFilter} onChange={(e) => setClassFilter(e.target.value)} className="px-3 py-1.5 text-xs rounded-xl border border-stone-300 bg-white">
              <option value="ALL">Усі класи</option>
              {classes.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <select value={questFilter} onChange={(e) => setQuestFilter(e.target.value)} className="px-3 py-1.5 text-xs rounded-xl border border-stone-300 bg-white">
              <option value="ALL">Усі квести</option>
              {quests.map((q) => <option key={q.id} value={q.id}>{q.title}</option>)}
            </select>
          </div>
        </div>

        {error && <p className="text-xs text-rose-700">{error}</p>}
        {loading ? (
          <p className="text-xs text-stone-500">Завантаження…</p>
        ) : filtered.length === 0 ? (
          <p className="text-xs text-stone-500">Поки що немає збережених спроб.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b border-line text-stone-500">
                  <th className="py-2 pr-3">Учень</th>
                  <th className="py-2 pr-3">Клас</th>
                  <th className="py-2 pr-3">Модуль</th>
                  <th className="py-2 pr-3">ГР1 / ГР2 / ГР3</th>
                  <th className="py-2 pr-3">Оцінка</th>
                  <th className="py-2 pr-3">Час / Вкладки</th>
                  <th className="py-2 pr-3">Ризик</th>
                  <th className="py-2">Дата</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filtered.map((a) => {
                  const flag = a.details?.risk_flag || riskFlag(a.duration_sec, a.tab_switches);
                  const isRisk = flag !== 'OK';
                  return (
                    <tr key={a.id} className="hover:bg-[#faf6ef]">
                      <td className="py-2.5 pr-3 font-semibold text-stone-900">{a.profiles?.full_name || 'Без імені'}</td>
                      <td className="py-2.5 pr-3">{formatGradeLabel(a.profiles?.class_name) || a.profiles?.class_name || '—'}</td>
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold">{a.details?.track || '—'}</div>
                        <div className="text-[11px] text-stone-400">{a.quests?.title}</div>
                      </td>
                      <td className="py-2.5 pr-3 text-stone-600">
                        {a.score_gr1 ?? '—'} / {a.score_gr2 ?? '—'} / {a.score_gr3 ?? '—'}
                      </td>
                      <td className="py-2.5 pr-3">
                        <span className={`font-extrabold px-2 py-0.5 rounded-full border ${gradeBadgeClass(a.grade12)}`}>
                          {a.grade12}/12
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 text-stone-600">{a.duration_sec}с • {a.tab_switches}</td>
                      <td className="py-2.5 pr-3">
                        <span className={`px-2 py-0.5 rounded-full font-semibold ${isRisk ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-800'}`}>
                          {flag}
                        </span>
                      </td>
                      <td className="py-2.5 text-stone-500 whitespace-nowrap">
                        {new Date(a.created_at).toLocaleString('uk-UA')}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
        </>
      )}
    </div>
  );
}
