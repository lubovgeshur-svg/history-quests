import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Image,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { supabase } from '../lib/supabase';

const SUBJECTS = [
  'Всесвітня історія',
  'Історія України',
  'Громадянська освіта',
  'Правознавство',
  'Вступ до історії України та громадянської освіти',
  'Досліджуємо історію і суспільство',
];

const EMPTY_Q = {
  id: null,
  module: 'ГР1',
  stage: 'practice',
  variant: 1,
  question_type: 'single_choice',
  question_text: '',
  image_url: '',
  image_caption: '',
  source_ref: '',
  explanation: '',
  // single_choice / case
  options: ['', '', '', ''],
  correct_idx: 0,
  // fact_check
  is_fake: false,
  fixes: ['', '', ''],
  correct_fix: 0,
  // case
  case_title: '',
  case_source: '',
  open_prompt: '',
  open_keywords: '',
  model_answer: '',
};

function questionToForm(q) {
  const isFact = q.question_type === 'fact_check';
  const isCase = q.question_type === 'case';
  const opts = Array.isArray(q.options) ? q.options : [];
  const ex = q.extra || {};
  return {
    id: q.id,
    module: q.module,
    stage: q.stage,
    variant: q.variant || 1,
    question_type: q.question_type,
    question_text: q.question_text || '',
    image_url: q.image_url || '',
    image_caption: q.image_caption || '',
    source_ref: q.source_ref || '',
    explanation: q.explanation || '',
    options: !isFact ? [opts[0] || '', opts[1] || '', opts[2] || '', opts[3] || ''] : ['', '', '', ''],
    correct_idx: typeof q.correct_answer === 'number' ? q.correct_answer : (q.correct_answer?.q1 ?? 0),
    is_fake: isFact ? !!q.correct_answer?.is_fake : false,
    fixes: isFact ? [opts[0] || '', opts[1] || '', opts[2] || ''] : ['', '', ''],
    correct_fix: isFact && q.correct_answer?.fix >= 0 ? q.correct_answer.fix : 0,
    case_title: isCase ? ex.title || '' : '',
    case_source: isCase ? ex.source || '' : '',
    open_prompt: isCase ? ex.open_prompt || '' : '',
    open_keywords: isCase && Array.isArray(ex.open_keywords) ? ex.open_keywords.join(', ') : '',
    model_answer: isCase ? ex.model_answer || q.explanation || '' : '',
  };
}

export default function QuestEditor({ quest, onSaved, onDeleted, onBack }) {
  const isNew = !quest?.id;
  const [meta, setMeta] = useState({
    title: quest?.title || '',
    grade: quest?.grade || 9,
    subject: quest?.subject || SUBJECTS[0],
    description: quest?.description || '',
    cover_url: quest?.cover_url || '',
    is_active: quest?.is_active ?? false,
  });
  const [questId, setQuestId] = useState(quest?.id || null);
  const [questions, setQuestions] = useState([]);
  const [modFilter, setModFilter] = useState('ALL');
  const [editingQ, setEditingQ] = useState(null); // null або об'єкт форми
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [confirmDeleteQuest, setConfirmDeleteQuest] = useState(false);
  const [confirmDeleteQuestionId, setConfirmDeleteQuestionId] = useState(null);

  async function loadQuestions(id) {
    if (!id) return;
    const { data, error } = await supabase.rpc('teacher_questions', { p_quest_id: id });
    if (error) setError(error.message);
    else setQuestions(data || []);
  }

  useEffect(() => { loadQuestions(questId); }, [questId]);

  async function saveQuestMeta(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setMsg('');
    const payload = {
      title: meta.title.trim(),
      grade: Number(meta.grade),
      subject: meta.subject,
      description: meta.description.trim() || null,
      cover_url: meta.cover_url.trim() || null,
      is_active: meta.is_active,
    };
    const res = questId
      ? await supabase.from('quests').update(payload).eq('id', questId).select().single()
      : await supabase.from('quests').insert(payload).select().single();
    setBusy(false);
    if (res.error) return setError(res.error.message);
    setQuestId(res.data.id);
    setMsg('Квест збережено');
    onSaved(res.data);
  }

  async function deleteQuest() {
    if (!questId) return;
    const { error } = await supabase.from('quests').delete().eq('id', questId);
    if (error) return setError(error.message);
    setConfirmDeleteQuest(false);
    onDeleted(questId);
  }

  async function saveQuestion(e) {
    e.preventDefault();
    if (!questId) return setError('Спочатку збережіть сам квест.');
    setBusy(true);
    setError('');

    const f = editingQ;
    let options = [];
    let correct_answer = 0;
    let extra = {};
    let explanation = f.explanation.trim() || null;

    if (f.question_type === 'single_choice') {
      options = f.options.map((s) => s.trim()).filter(Boolean);
      correct_answer = Math.min(Number(f.correct_idx), Math.max(0, options.length - 1));
    } else if (f.question_type === 'fact_check') {
      options = f.fixes.map((s) => s.trim()).filter(Boolean);
      correct_answer = { is_fake: f.is_fake, fix: f.is_fake && options.length ? Number(f.correct_fix) : -1 };
    } else if (f.question_type === 'case') {
      options = f.options.map((s) => s.trim()).filter(Boolean);
      correct_answer = Math.min(Number(f.correct_idx), Math.max(0, options.length - 1));
      extra = {
        title: f.case_title.trim(),
        source: f.case_source.trim(),
        open_prompt: f.open_prompt.trim(),
        open_keywords: f.open_keywords.split(',').map((s) => s.trim()).filter(Boolean),
        model_answer: f.model_answer.trim(),
      };
      if (!explanation) explanation = f.model_answer.trim() || null;
    }

    const row = {
      quest_id: questId,
      module: f.module,
      stage: f.stage,
      variant: Number(f.variant) || 1,
      position: f.id ? undefined : questions.length + 1,
      question_type: f.question_type,
      question_text: f.question_text.trim(),
      image_url: f.image_url.trim() || null,
      image_caption: f.image_caption.trim() || null,
      source_ref: f.source_ref.trim() || null,
      options,
      correct_answer,
      explanation,
      extra,
    };
    if (row.position === undefined) delete row.position;

    const res = f.id
      ? await supabase.from('questions').update(row).eq('id', f.id)
      : await supabase.from('questions').insert(row);
    setBusy(false);
    if (res.error) return setError(res.error.message);
    setEditingQ(null);
    await loadQuestions(questId);
  }

  async function deleteQuestion(id) {
    const { error } = await supabase.from('questions').delete().eq('id', id);
    if (error) return setError(error.message);
    setConfirmDeleteQuestionId(null);
    setQuestions((prev) => prev.filter((q) => q.id !== id));
  }

  const input =
    'w-full px-3 py-2 text-sm rounded-xl bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 placeholder:text-slate-400 border border-slate-300 dark:border-slate-600 focus:outline-none focus:border-emerald-600 dark:focus:border-emerald-500 focus:ring-2 focus:ring-emerald-600/20 transition';

  const filteredQuestions = questions.filter((q) => {
    if (modFilter === 'ALL') return true;
    if (modFilter === 'SUMMATIVE') return q.stage === 'summative';
    return q.stage === 'practice' && q.module === modFilter;
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-50 transition"
        >
          <ArrowLeft size={16} strokeWidth={1.75} />
          <span>Кабінет учителя</span>
        </button>

        {questId && (
          confirmDeleteQuest ? (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-xs">
              <span className="text-rose-700 dark:text-rose-300 font-semibold">Видалити квест?</span>
              <button
                type="button"
                onClick={deleteQuest}
                className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold"
              >
                Так
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteQuest(false)}
                className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold"
              >
                Ні
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDeleteQuest(true)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:text-rose-700 dark:hover:text-rose-300 transition"
            >
              <Trash2 size={14} strokeWidth={1.75} />
              <span>Видалити квест</span>
            </button>
          )
        )}
      </div>

      {error && (
        <div className="flex items-start gap-2 p-3.5 rounded-2xl text-sm text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30">
          <AlertCircle size={16} strokeWidth={1.75} className="shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}
      {msg && (
        <div className="flex items-center gap-2 p-3.5 rounded-2xl text-sm text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 font-semibold">
          <CheckCircle2 size={16} strokeWidth={1.75} className="shrink-0" />
          <span>{msg}</span>
        </div>
      )}

      {/* Форма налаштувань квесту */}
      <form onSubmit={saveQuestMeta} className="clio-surface p-5 space-y-3.5">
        <h2 className="text-lg font-bold text-slate-900 dark:text-slate-50">
          {isNew && !questId ? 'Новий квест' : 'Налаштування квесту'}
        </h2>
        <div className="grid sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Назва квесту *</label>
            <input className={input} required value={meta.title} onChange={(e) => setMeta({ ...meta, title: e.target.value })} placeholder="Напр. Українська революція 1917–1921 рр." />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Клас</label>
            <select className={input} value={meta.grade} onChange={(e) => setMeta({ ...meta, grade: Number(e.target.value) })}>
              {[5, 6, 7, 8, 9, 10, 11].map((g) => (
                <option key={g} value={g}>{g} клас</option>
              ))}
            </select>
          </div>
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Предмет</label>
            <select className={input} value={meta.subject} onChange={(e) => setMeta({ ...meta, subject: e.target.value })}>
              {SUBJECTS.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Обкладинка (URL зображення, необов’язково)</label>
            <input className={input} value={meta.cover_url} onChange={(e) => setMeta({ ...meta, cover_url: e.target.value })} placeholder="https://..." />
          </div>
        </div>
        {meta.cover_url && (
          <img src={meta.cover_url} alt="Обкладинка" className="h-32 rounded-xl object-cover border border-slate-200 dark:border-slate-700" />
        )}
        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Короткий опис</label>
          <textarea rows={2} className={input} value={meta.description} onChange={(e) => setMeta({ ...meta, description: e.target.value })} />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
            <input type="checkbox" checked={meta.is_active} onChange={(e) => setMeta({ ...meta, is_active: e.target.checked })} className="rounded accent-emerald-600" />
            Активний (видимий для учнів)
          </label>
          <button disabled={busy} className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 text-white text-xs font-semibold disabled:opacity-50 transition">
            {busy ? 'Зберігаємо…' : 'Зберегти квест'}
          </button>
        </div>
      </form>

      {/* Питання квесту */}
      {questId && (
        <section className="clio-surface p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-50">Питання ({questions.length})</h2>
            <button
              type="button"
              onClick={() => setEditingQ({ ...EMPTY_Q })}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 text-white text-xs font-semibold transition"
            >
              <Plus size={15} strokeWidth={2} />
              <span>Додати питання</span>
            </button>
          </div>

          {/* Форма додавання/редагування питання */}
          {editingQ && (
            <form onSubmit={saveQuestion} className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-emerald-300 dark:border-emerald-500/40 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-slate-900 dark:text-slate-50">{editingQ.id ? 'Редагування питання' : 'Нове питання'}</span>
                <button
                  type="button"
                  onClick={() => setEditingQ(null)}
                  className="inline-flex items-center gap-1 text-xs text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-50"
                >
                  <span>Скасувати</span>
                  <X size={14} strokeWidth={1.75} />
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Модуль</label>
                  <select className={input} value={editingQ.module} onChange={(e) => setEditingQ({ ...editingQ, module: e.target.value })}>
                    <option value="ГР1">ГР1</option>
                    <option value="ГР2">ГР2</option>
                    <option value="ГР3">ГР3</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Тип</label>
                  <select className={input} value={editingQ.question_type} onChange={(e) => setEditingQ({ ...editingQ, question_type: e.target.value })}>
                    <option value="single_choice">Тест (1 з 4)</option>
                    <option value="fact_check">Фактчекінг</option>
                    <option value="case">Кейс (джерело)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Спроба / Варіант</label>
                  <input type="number" min={1} max={5} className={input} value={editingQ.variant} onChange={(e) => setEditingQ({ ...editingQ, variant: Number(e.target.value) })} />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Параграф</label>
                  <input className={input} value={editingQ.source_ref} onChange={(e) => setEditingQ({ ...editingQ, source_ref: e.target.value })} placeholder="§ 4, с. 32" />
                </div>
              </div>

              {editingQ.question_type === 'case' && (
                <div className="space-y-2">
                  <input className={input} value={editingQ.case_title} onChange={(e) => setEditingQ({ ...editingQ, case_title: e.target.value })} placeholder="Заголовок кейсу" />
                  <textarea rows={3} className={input} value={editingQ.case_source} onChange={(e) => setEditingQ({ ...editingQ, case_source: e.target.value })} placeholder="Текст історичного джерела…" />
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  {editingQ.question_type === 'fact_check' ? 'Текст твердження *' : 'Текст питання *'}
                </label>
                <textarea rows={2} required className={input} value={editingQ.question_text} onChange={(e) => setEditingQ({ ...editingQ, question_text: e.target.value })} />
              </div>

              {/* Зображення */}
              <div className="grid sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Зображення (URL, необов’язково)</label>
                  <input className={input} value={editingQ.image_url} onChange={(e) => setEditingQ({ ...editingQ, image_url: e.target.value })} placeholder="https://upload.wikimedia.org/..." />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Підпис до зображення</label>
                  <input className={input} value={editingQ.image_caption} onChange={(e) => setEditingQ({ ...editingQ, image_caption: e.target.value })} placeholder="Напр. Штурм Бастилії, 1789 р." />
                </div>
              </div>
              {editingQ.image_url && (
                <img src={editingQ.image_url} alt={editingQ.image_caption || 'Перегляд'} className="max-h-40 rounded-xl border border-slate-200 dark:border-slate-700 object-contain bg-white dark:bg-slate-800" />
              )}

              {/* Варіанти відповідей */}
              {editingQ.question_type !== 'fact_check' ? (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Варіанти відповідей (позначте правильний):</div>
                  {editingQ.options.map((opt, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="correct_idx"
                        className="accent-emerald-600"
                        checked={editingQ.correct_idx === i}
                        onChange={() => setEditingQ({ ...editingQ, correct_idx: i })}
                      />
                      <input
                        className={input}
                        value={opt}
                        onChange={(e) => {
                          const next = [...editingQ.options];
                          next[i] = e.target.value;
                          setEditingQ({ ...editingQ, options: next });
                        }}
                        placeholder={`Варіант ${i + 1}`}
                      />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="space-y-2">
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-amber-700 dark:text-amber-400">
                    <input type="checkbox" className="accent-emerald-600" checked={editingQ.is_fake} onChange={(e) => setEditingQ({ ...editingQ, is_fake: e.target.checked })} />
                    Це твердження — ФЕЙК
                  </label>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300">Варіанти виправлення (необов’язково; якщо фейк — позначте правильний):</div>
                  {editingQ.fixes.map((fx, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="correct_fix"
                        className="accent-emerald-600"
                        checked={editingQ.correct_fix === i}
                        onChange={() => setEditingQ({ ...editingQ, correct_fix: i })}
                      />
                      <input
                        className={input}
                        value={fx}
                        onChange={(e) => {
                          const next = [...editingQ.fixes];
                          next[i] = e.target.value;
                          setEditingQ({ ...editingQ, fixes: next });
                        }}
                        placeholder={`Виправлення ${i + 1}`}
                      />
                    </div>
                  ))}
                </div>
              )}

              {editingQ.question_type === 'case' && (
                <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-700">
                  <input className={input} value={editingQ.open_prompt} onChange={(e) => setEditingQ({ ...editingQ, open_prompt: e.target.value })} placeholder="Відкрите запитання (2 речення)" />
                  <input className={input} value={editingQ.open_keywords} onChange={(e) => setEditingQ({ ...editingQ, open_keywords: e.target.value })} placeholder="Ключові слова через кому: прав, свобод, закон, терор" />
                  <textarea rows={2} className={input} value={editingQ.model_answer} onChange={(e) => setEditingQ({ ...editingQ, model_answer: e.target.value })} placeholder="Зразок ідеальної відповіді…" />
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Пояснення після помилки</label>
                <textarea rows={2} className={input} value={editingQ.explanation} onChange={(e) => setEditingQ({ ...editingQ, explanation: e.target.value })} />
              </div>

              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setEditingQ(null)} className="px-4 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Скасувати
                </button>
                <button disabled={busy} className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 text-white text-xs font-semibold disabled:opacity-50 transition">
                  {busy ? 'Зберігаємо…' : 'Зберегти питання'}
                </button>
              </div>
            </form>
          )}

          {/* Фільтр питань */}
          <div className="flex flex-wrap gap-1.5">
            {[['ALL', 'Усі'], ['ГР1', 'ГР1'], ['ГР2', 'ГР2'], ['ГР3', 'ГР3'], ['SUMMATIVE', 'Підсумкова']].map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setModFilter(k)}
                className={`px-3 py-1 rounded-full text-xs font-semibold border transition ${
                  modFilter === k
                    ? 'bg-emerald-600 dark:bg-emerald-500 text-white border-emerald-600 dark:border-emerald-500'
                    : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-50'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-700">
            {filteredQuestions.map((q, i) => (
              <div key={q.id} className="py-3 flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="font-bold px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-500/30">{q.module}</span>
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200">
                      {q.stage === 'summative' ? `Підсумкова В-${q.variant}` : `Спроба ${q.variant}`}
                    </span>
                    {q.image_url && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-500/30">
                        <Image size={11} strokeWidth={1.75} />
                        <span>Фото</span>
                      </span>
                    )}
                    {q.source_ref && <span className="text-slate-500 dark:text-slate-400">{q.source_ref}</span>}
                  </div>
                  <p className="text-sm text-slate-900 dark:text-slate-50 line-clamp-2">{i + 1}. {q.question_text}</p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setEditingQ(questionToForm(q))}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-100 text-xs font-semibold transition"
                  >
                    <Pencil size={12} strokeWidth={1.75} />
                    <span>Змінити</span>
                  </button>
                  {confirmDeleteQuestionId === q.id ? (
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => deleteQuestion(q.id)}
                        className="px-2 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold"
                      >
                        Так
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteQuestionId(null)}
                        className="px-2 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold"
                      >
                        Ні
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      aria-label="Видалити питання"
                      onClick={() => setConfirmDeleteQuestionId(q.id)}
                      className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 dark:hover:bg-rose-500/25 border border-rose-200 dark:border-rose-500/30 text-rose-600 dark:text-rose-400 transition"
                    >
                      <Trash2 size={13} strokeWidth={1.75} />
                    </button>
                  )}
                </div>
              </div>
            ))}
            {filteredQuestions.length === 0 && (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-3">У цьому розділі ще немає питань.</p>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
