import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { levelLabel } from '../lib/grading';
import { gradeBadgeClass } from '../lib/questUtils';
import Track1Module from './Track1Module';
import Track2Module from './Track2Module';
import Track3Module from './Track3Module';
import SummativeModule from './SummativeModule';

export default function QuestView({ quest, studentId, clioStudentId = null, onElevationAwarded, onBack }) {
  const [questions, setQuestions] = useState([]);
  const [attempts, setAttempts] = useState([]);
  const [active, setActive] = useState(null); // null | 'gr1' | 'gr2' | 'gr3' | 'summative'
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      setLoading(true);
      setError('');
      const [qRes, aRes] = await Promise.all([
        supabase.rpc('get_quest_questions', { p_quest_id: quest.id }),
        supabase
          .from('attempts')
          .select('*')
          .eq('quest_id', quest.id)
          .eq('student_id', studentId)
          .order('created_at', { ascending: false }),
      ]);
      if (qRes.error) setError(qRes.error.message);
      setQuestions(qRes.data || []);
      setAttempts(aRes.data || []);
      setLoading(false);
    })();
  }, [quest.id, studentId]);

  const bestFor = (trackName) => {
    const list = attempts.filter((a) => a.details?.track === trackName).map((a) => a.grade12);
    return list.length ? Math.max(...list) : null;
  };

  const bestGr1 = bestFor('ГР1');
  const bestGr2 = bestFor('ГР2');
  const bestGr3 = bestFor('ГР3');
  const bestSum = bestFor('Підсумкова');

  const onComplete = (saved) => setAttempts((prev) => [saved, ...prev]);

  if (loading) return <p className="text-sm text-stone-500">Завантажуємо завдання…</p>;
  if (error) {
    return (
      <div className="warm-card p-5 space-y-3">
        <p className="text-sm text-rose-700">Помилка завантаження питань: {error}</p>
        <p className="text-xs text-stone-600">Якщо бачите «Could not find the function get_quest_questions», виконайте у Supabase SQL Editor файл <code>supabase/fix_03_quest_rpc.sql</code>.</p>
        <button onClick={onBack} className="text-sm font-semibold text-teal-800">← Назад</button>
      </div>
    );
  }

  if (active === 'gr1') {
    return <Track1Module quest={quest} questions={questions} studentId={studentId} clioStudentId={clioStudentId} onElevationAwarded={onElevationAwarded} prevBest={bestGr1} onBack={() => setActive(null)} onComplete={onComplete} />;
  }
  if (active === 'gr2') {
    return <Track2Module quest={quest} questions={questions} studentId={studentId} clioStudentId={clioStudentId} onElevationAwarded={onElevationAwarded} prevBest={bestGr2} onBack={() => setActive(null)} onComplete={onComplete} />;
  }
  if (active === 'gr3') {
    return <Track3Module quest={quest} questions={questions} studentId={studentId} clioStudentId={clioStudentId} onElevationAwarded={onElevationAwarded} onBack={() => setActive(null)} onComplete={onComplete} />;
  }
  if (active === 'summative') {
    return <SummativeModule quest={quest} questions={questions} studentId={studentId} clioStudentId={clioStudentId} onElevationAwarded={onElevationAwarded} onBack={() => setActive(null)} onComplete={onComplete} />;
  }

  const modules = quest.settings?.modules || {};
  const moduleSubs = quest.settings?.module_subtitles || {};
  const sections = quest.settings?.sections || [];
  const tiles = [
    { key: 'gr1', icon: '🧭', gr: 'ГР1', title: modules['ГР1'] || 'Час і простір', sub: moduleSubs['ГР1'] || '10 запитань • 2 спроби + бонус', grade: bestGr1 },
    { key: 'gr2', icon: '🔍', gr: 'ГР2', title: modules['ГР2'] || 'Фактчекінг джерел', sub: moduleSubs['ГР2'] || 'Знайди 4 фейки з 8 • 2 спроби', grade: bestGr2 },
    { key: 'gr3', icon: '📜', gr: 'ГР3', title: modules['ГР3'] || 'Історичні кейси', sub: moduleSubs['ГР3'] || 'Аналіз джерел + коротка відповідь', grade: bestGr3 },
    { key: 'summative', icon: '🏆', gr: '1–12', title: 'Підсумкова робота', sub: moduleSubs.summative || '5 варіантів • 4 блоки (24 бали)', grade: bestSum },
  ];

  return (
    <div className="space-y-5">
      <button onClick={onBack} className="text-sm font-semibold text-stone-600 hover:text-stone-900">← Усі квести</button>

      <div className="warm-card overflow-hidden">
        {quest.cover_url && (
          <img src={quest.cover_url} alt={quest.title} className="w-full h-44 object-cover border-b border-line" />
        )}
        <div className="p-6 space-y-2">
          <div className="text-xs font-semibold text-teal-800">
            {quest.grade} клас • {quest.subject}
            {quest.settings?.textbook ? ` • ${quest.settings.textbook}` : ''}
          </div>
          <h1 className="font-editorial text-2xl font-bold text-stone-900">{quest.title}</h1>
          {quest.description && <p className="text-sm text-stone-600 leading-relaxed">{quest.description}</p>}
          {sections.length > 0 && (
            <details className="pt-2 text-xs text-stone-600">
              <summary className="cursor-pointer font-semibold text-teal-800 hover:text-teal-900 select-none">
                Програма квесту: розділи й параграфи
              </summary>
              <div className="mt-2.5 grid sm:grid-cols-2 gap-2.5">
                {sections.map((sec, idx) => (
                  <div key={idx} className="p-3 rounded-xl bg-[#faf6ef] border border-line space-y-1">
                    <div className="font-bold text-stone-800">{sec.section}</div>
                    <ul className="space-y-0.5 list-disc list-inside text-stone-600">
                      {(sec.paragraphs || []).map((p, pi) => (
                        <li key={pi}>{p}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </details>
          )}
        </div>
      </div>

      <div className="grid sm:grid-cols-2 gap-3">
        {tiles.map((t) => (
          <button
            key={t.key}
            onClick={() => setActive(t.key)}
            className="warm-card p-5 text-left hover:border-amber-400 hover:-translate-y-0.5 transition space-y-2.5"
          >
            <div className="flex items-center justify-between">
              <span className="text-2xl">{t.icon}</span>
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#f5efe6] text-stone-700">{t.gr}</span>
                {t.grade !== null && (
                  <span className={`text-xs font-extrabold px-2 py-0.5 rounded-full border ${gradeBadgeClass(t.grade)}`}>
                    {t.grade}/12
                  </span>
                )}
              </div>
            </div>
            <div>
              <div className="font-editorial text-base font-bold text-stone-900">{t.title}</div>
              <div className="text-xs text-stone-500 mt-0.5">{t.sub}</div>
            </div>
          </button>
        ))}
      </div>

      {attempts.length > 0 && (
        <div className="warm-card p-5 space-y-2.5">
          <h2 className="font-editorial text-base font-bold text-stone-900">Твої останні спроби</h2>
          <div className="divide-y divide-line text-xs">
            {attempts.slice(0, 6).map((a) => (
              <div key={a.id} className="py-2 flex items-center justify-between gap-2">
                <div>
                  <span className="font-bold text-stone-800">{a.details?.track || 'Квест'}</span>
                  {a.details?.attempt && <span className="text-stone-500"> • спроба {a.details.attempt}</span>}
                  {a.details?.variant && <span className="text-stone-500"> • варіант {a.details.variant}</span>}
                  <span className="text-stone-400"> • {new Date(a.created_at).toLocaleString('uk-UA')}</span>
                </div>
                <span className={`font-extrabold px-2 py-0.5 rounded-full border ${gradeBadgeClass(a.grade12)}`}>
                  {a.grade12}/12 ({levelLabel(a.grade12)})
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
