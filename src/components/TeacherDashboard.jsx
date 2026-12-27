import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  CircleDot,
  ClipboardList,
  ExternalLink,
  Mountain,
  Pencil,
  Plus,
  RefreshCw,
  School,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { riskFlag } from '../lib/grading';
import { formatGradeLabel } from '../lib/clioSession';
import TeacherClassesTab from './TeacherClassesTab';
import TeacherTrafficLightTab from './TeacherTrafficLightTab';
import TeacherWorldProjectorTab from './world/TeacherWorldProjectorTab';
import WarmupsSection from './WarmupsSection';

function darkGradeBadgeClass(g) {
  if (g >= 10) return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
  if (g >= 7) return 'bg-sky-500/15 text-sky-300 border-sky-500/30';
  if (g >= 4) return 'bg-amber-400/15 text-amber-300 border-amber-400/30';
  return 'bg-rose-500/15 text-rose-300 border-rose-500/30';
}

const TEACHER_TABS = [
  { key: 'classes', label: 'Мої класи', Icon: School },
  { key: 'traffic', label: 'Світлофор', Icon: Activity },
  { key: 'world', label: 'Всесвіт (Проєктор)', Icon: Mountain },
  { key: 'quests', label: 'Квести та оцінки', Icon: ClipboardList },
];

export default function TeacherDashboard({
  teacherId,
  quests,
  onToggleQuest,
  onOpenQuest,
  onEditQuest,
  onCreateQuest,
  onOpenProjector,
  onStartLive,
  onOpenWarmup,
}) {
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

  const selectCls =
    'px-3 py-1.5 text-xs font-medium rounded-xl bg-[#060E0B] text-emerald-50 border border-emerald-500/20 focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400/40';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-white tracking-tight">
          Кабінет учителя
        </h1>
        {tab === 'quests' && (
          <button
            type="button"
            onClick={loadAttempts}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0D1915] border border-emerald-500/20 hover:bg-emerald-500/10 text-xs font-semibold text-emerald-100 transition"
          >
            <RefreshCw size={14} strokeWidth={1.75} />
            <span>Оновити результати</span>
          </button>
        )}
      </div>

      {/* 4 чисті вкладки кабінету вчителя */}
      <div
        role="tablist"
        aria-label="Розділи кабінету учителя"
        className="inline-flex flex-wrap p-1 rounded-2xl bg-[#08130F] border border-emerald-500/15 gap-1"
      >
        {TEACHER_TABS.map(({ key, label, Icon }) => {
          const active = tab === key;
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(key)}
              className={`inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition ${
                active
                  ? 'bg-amber-400 text-[#060E0B] font-bold shadow-sm'
                  : 'text-emerald-200/75 hover:text-emerald-50 hover:bg-emerald-500/10'
              }`}
            >
              <Icon size={16} strokeWidth={1.75} />
              <span>{label}</span>
            </button>
          );
        })}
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
            <div className="clio-dark-card p-4 space-y-1">
              <div className="text-xs text-emerald-200/75">Усього спроб</div>
              <div className="text-2xl font-extrabold text-white font-mono">{filtered.length}</div>
            </div>
            <div className="clio-dark-card p-4 space-y-1">
              <div className="text-xs text-emerald-200/75">Середня оцінка</div>
              <div className="text-2xl font-extrabold text-emerald-400 font-mono">{avgGrade}</div>
            </div>
            <div className="clio-dark-card p-4 space-y-1">
              <div className="text-xs text-emerald-200/75">Позначка ризику</div>
              <div className={`text-2xl font-extrabold font-mono ${riskCount > 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                {riskCount}
              </div>
            </div>
          </div>

          {/* Актуалізації до уроку (Dark Emerald) */}
          <WarmupsSection dark onOpenWarmup={onOpenWarmup} />

          {/* Керування квестами */}
          <section className="clio-dark-card p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-editorial text-base sm:text-lg font-bold text-white">
                Квести ({quests.length})
              </h2>
              <button
                type="button"
                onClick={onCreateQuest}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#060E0B] text-xs font-bold transition"
              >
                <Plus size={15} strokeWidth={2} />
                <span>Новий квест</span>
              </button>
            </div>
            <div className="divide-y divide-emerald-500/10">
              {quests.map((q) => (
                <div key={q.id} className="py-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold text-emerald-50">{q.title}</div>
                    <div className="text-xs text-emerald-200/75">{q.grade} клас • {q.subject}</div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onToggleQuest(q)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition ${
                        q.is_active
                          ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/25'
                          : 'bg-[#08130F] border-emerald-500/15 text-emerald-200/65 hover:text-emerald-100'
                      }`}
                    >
                      <CircleDot size={12} strokeWidth={2} />
                      <span>{q.is_active ? 'Активний' : 'Чернетка'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onEditQuest(q)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#08130F] border border-emerald-500/15 hover:bg-emerald-500/10 text-emerald-100 text-xs font-semibold transition"
                    >
                      <Pencil size={13} strokeWidth={1.75} />
                      <span>Редагувати</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenQuest(q)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/25 hover:bg-emerald-500/25 text-emerald-200 text-xs font-semibold transition"
                    >
                      <ExternalLink size={13} strokeWidth={1.75} />
                      <span>Відкрити</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Журнал оцінок */}
          <section className="clio-dark-card p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-editorial text-base sm:text-lg font-bold text-white">Оцінки учнів</h2>
              <div className="flex flex-wrap gap-2">
                <select value={classFilter} onChange={(e) => setClassFilter(e.target.value)} className={selectCls}>
                  <option value="ALL" className="bg-[#0D1915]">Усі класи</option>
                  {classes.map((c) => (
                    <option key={c} value={c} className="bg-[#0D1915]">{c}</option>
                  ))}
                </select>
                <select value={questFilter} onChange={(e) => setQuestFilter(e.target.value)} className={selectCls}>
                  <option value="ALL" className="bg-[#0D1915]">Усі квести</option>
                  {quests.map((q) => (
                    <option key={q.id} value={q.id} className="bg-[#0D1915]">{q.title}</option>
                  ))}
                </select>
              </div>
            </div>

            {error && (
              <p className="text-xs text-rose-200 bg-rose-950/60 border border-rose-500/30 rounded-xl p-3">
                {error}
              </p>
            )}
            {loading ? (
              <p className="text-xs text-emerald-200/75">Завантаження…</p>
            ) : filtered.length === 0 ? (
              <p className="text-xs text-emerald-200/75">Поки що немає збережених спроб.</p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-emerald-500/15">
                <table className="w-full text-xs text-left border-collapse">
                  <thead className="bg-[#08130F]">
                    <tr className="border-b border-emerald-500/15 text-emerald-200/75">
                      <th className="py-2.5 px-3">Учень</th>
                      <th className="py-2.5 px-3">Клас</th>
                      <th className="py-2.5 px-3">Модуль</th>
                      <th className="py-2.5 px-3">ГР1 / ГР2 / ГР3</th>
                      <th className="py-2.5 px-3">Оцінка</th>
                      <th className="py-2.5 px-3">Час / Вкладки</th>
                      <th className="py-2.5 px-3">Ризик</th>
                      <th className="py-2.5 px-3">Дата</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-emerald-500/10">
                    {filtered.map((a) => {
                      const flag = a.details?.risk_flag || riskFlag(a.duration_sec, a.tab_switches);
                      const isRisk = flag !== 'OK';
                      return (
                        <tr key={a.id} className="hover:bg-emerald-500/5 transition">
                          <td className="py-2.5 px-3 font-semibold text-emerald-50 whitespace-nowrap">
                            {a.profiles?.full_name || 'Без імені'}
                          </td>
                          <td className="py-2.5 px-3 text-emerald-200/80 whitespace-nowrap">
                            {formatGradeLabel(a.profiles?.class_name) || a.profiles?.class_name || '—'}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-semibold text-emerald-50">{a.details?.track || '—'}</div>
                            <div className="text-[11px] text-emerald-200/60">{a.quests?.title}</div>
                          </td>
                          <td className="py-2.5 px-3 text-emerald-200/80 font-mono whitespace-nowrap">
                            {a.score_gr1 ?? '—'} / {a.score_gr2 ?? '—'} / {a.score_gr3 ?? '—'}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span className={`font-extrabold font-mono px-2 py-0.5 rounded-full border ${darkGradeBadgeClass(a.grade12)}`}>
                              {a.grade12}/12
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-emerald-200/80 font-mono whitespace-nowrap">
                            {a.duration_sec}с • {a.tab_switches}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span
                              className={`px-2 py-0.5 rounded-full font-semibold border ${
                                isRisk
                                  ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                                  : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                              }`}
                            >
                              {flag}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-emerald-200/65 whitespace-nowrap font-mono">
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
