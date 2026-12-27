import { useEffect, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  ImagePlus,
  Search,
  Sparkles,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import { supabase } from '../lib/supabase';

function extractItems(pack) {
  const list = [];
  (pack.warmup?.odd_one_out || []).forEach((it, i) => {
    list.push({
      section: 'odd',
      index: i,
      badge: 'Іскра Мозку (Зайве)',
      iconKey: 'sparkles',
      label: (it.items || []).join(' • '),
      image_url: it.image_url || '',
    });
  });
  (pack.warmup?.three_clues || []).forEach((it, i) => {
    list.push({
      section: 'clues',
      index: i,
      badge: 'Іскра Мозку (3 підказки)',
      iconKey: 'sparkles',
      label: it.answer || (it.clues || [])[0] || `Підказка ${i + 1}`,
      image_url: it.image_url || '',
    });
  });
  (pack.flashcards || []).forEach((it, i) => {
    list.push({
      section: 'flashcards',
      index: i,
      badge: 'Скарбниця Пам’яті',
      iconKey: 'book',
      label: it.front,
      image_url: it.image_url || '',
    });
  });
  (pack.factcheck || []).forEach((it, i) => {
    list.push({
      section: 'factcheck',
      index: i,
      badge: 'Фактчекінг',
      iconKey: 'search',
      label: it.statement,
      image_url: it.image_url || '',
    });
  });
  (pack.quick_quiz || []).forEach((it, i) => {
    list.push({
      section: 'quick_quiz',
      index: i,
      badge: 'Мінітест',
      iconKey: 'zap',
      label: it.question,
      image_url: it.image_url || '',
    });
  });
  return list;
}

function SectionIcon({ iconKey }) {
  if (iconKey === 'sparkles') return <Sparkles size={12} strokeWidth={1.75} />;
  if (iconKey === 'book') return <BookOpen size={12} strokeWidth={1.75} />;
  if (iconKey === 'search') return <Search size={12} strokeWidth={1.75} />;
  return <Zap size={12} strokeWidth={1.75} />;
}

function applyImageUrl(pack, section, index, url) {
  const next = JSON.parse(JSON.stringify(pack));
  const cleanUrl = url.trim() || undefined;
  if (section === 'odd' && next.warmup?.odd_one_out?.[index]) {
    next.warmup.odd_one_out[index].image_url = cleanUrl;
  } else if (section === 'clues' && next.warmup?.three_clues?.[index]) {
    next.warmup.three_clues[index].image_url = cleanUrl;
  } else if (section === 'flashcards' && next.flashcards?.[index]) {
    next.flashcards[index].image_url = cleanUrl;
  } else if (section === 'factcheck' && next.factcheck?.[index]) {
    next.factcheck[index].image_url = cleanUrl;
  } else if (section === 'quick_quiz' && next.quick_quiz?.[index]) {
    next.quick_quiz[index].image_url = cleanUrl;
  }
  return next;
}

export default function LessonMediaModal({ topicId, topicTitle, onClose }) {
  const [pack, setPack] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState(null);
  const [error, setError] = useState('');
  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    (async () => {
      setLoading(true);
      const { data, error: err } = await supabase
        .from('clio_lesson_packs')
        .select('pack_json')
        .eq('topic_id', topicId)
        .maybeSingle();

      if (err) setError(err.message);
      else setPack(data?.pack_json || null);
      setLoading(false);
    })();
  }, [topicId]);

  async function savePack(nextPack, keyLabel) {
    setBusyKey(keyLabel);
    setError('');
    const { error: err } = await supabase
      .from('clio_lesson_packs')
      .update({ pack_json: nextPack })
      .eq('topic_id', topicId);

    setBusyKey(null);
    if (err) {
      setError(err.message);
      return;
    }
    setPack(nextPack);
    setSavedMsg('Збережено');
    setTimeout(() => setSavedMsg(''), 2200);
  }

  async function handleFileUpload(file, section, index) {
    if (!file || !pack) return;
    const key = `${section}-${index}`;
    setBusyKey(key);
    setError('');
    try {
      const ext = (file.name.split('.').pop() || 'png').toLowerCase().replace(/[^a-z0-9]/g, '');
      const safeTopic = topicId.replace(/[^a-zA-Z0-9_-]/g, '_');
      const path = `${safeTopic}/${section}_${index}_${Date.now()}.${ext}`;

      const { error: upErr } = await supabase.storage
        .from('clio-media')
        .upload(path, file, { upsert: true, contentType: file.type || 'image/png' });

      if (upErr) throw upErr;

      const { data: urlData } = supabase.storage.from('clio-media').getPublicUrl(path);
      const publicUrl = urlData?.publicUrl;
      if (!publicUrl) throw new Error('Не вдалося отримати посилання на файл.');

      const nextPack = applyImageUrl(pack, section, index, publicUrl);
      await savePack(nextPack, key);
    } catch (e) {
      setError(e.message || 'Помилка завантаження файлу в clio-media.');
      setBusyKey(null);
    }
  }

  const items = pack ? extractItems(pack) : [];

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="clio-surface shadow-xl max-w-2xl w-full p-6 space-y-4 max-h-[90vh] flex flex-col"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="inline-flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-slate-50">
              <ImagePlus size={19} strokeWidth={1.75} className="text-amber-600 dark:text-amber-400" />
              <span>Додати фото до уроку</span>
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{topicTitle}</p>
          </div>
          <div className="flex items-center gap-2">
            {savedMsg && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                <Check size={14} strokeWidth={2} />
                <span>{savedMsg}</span>
              </span>
            )}
            <button
              type="button"
              aria-label="Закрити"
              onClick={onClose}
              className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 transition"
            >
              <X size={16} strokeWidth={1.75} />
            </button>
          </div>
        </div>

        {error && (
          <div className="flex items-start gap-2 text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 rounded-xl p-3">
            <AlertCircle size={15} strokeWidth={1.75} className="shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex-1 overflow-y-auto space-y-3 pr-1">
          {loading ? (
            <p className="text-sm text-slate-600 dark:text-slate-300">Завантажуємо елементи уроку…</p>
          ) : items.length === 0 ? (
            <p className="text-sm text-slate-600 dark:text-slate-300">У цьому пакеті немає карток чи запитань.</p>
          ) : (
            items.map((item) => {
              const key = `${item.section}-${item.index}`;
              const isBusy = busyKey === key;
              return (
                <MediaRow
                  key={key}
                  item={item}
                  isBusy={isBusy}
                  onSaveUrl={(url) => savePack(applyImageUrl(pack, item.section, item.index, url), key)}
                  onUploadFile={(file) => handleFileUpload(file, item.section, item.index)}
                />
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

function MediaRow({ item, isBusy, onSaveUrl, onUploadFile }) {
  const [urlInput, setUrlInput] = useState(item.image_url);

  useEffect(() => {
    setUrlInput(item.image_url);
  }, [item.image_url]);

  return (
    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 space-y-2.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
            <SectionIcon iconKey={item.iconKey} />
            <span>{item.badge}</span>
          </div>
          <div className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-50 line-clamp-2 mt-0.5">
            {item.label}
          </div>
        </div>
        {item.image_url && (
          <img
            src={item.image_url}
            alt="Мініатюра"
            className="w-16 h-12 rounded-lg object-contain border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 shrink-0"
          />
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <input
          type="url"
          value={urlInput}
          onChange={(e) => setUrlInput(e.target.value)}
          placeholder="Вставте URL картинки (https://...)"
          className="flex-1 min-w-[180px] px-3 py-1.5 text-xs rounded-xl bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 placeholder:text-slate-400 border border-slate-300 dark:border-slate-600 focus:outline-none focus:border-emerald-600 dark:focus:border-emerald-500"
        />
        <button
          type="button"
          disabled={isBusy || urlInput.trim() === item.image_url}
          onClick={() => onSaveUrl(urlInput)}
          className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-semibold transition"
        >
          {isBusy ? '…' : 'Зберегти URL'}
        </button>
        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer transition">
          <Upload size={13} strokeWidth={1.75} />
          <span>{isBusy ? 'Завантаження…' : 'Фото з ПК'}</span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={isBusy}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onUploadFile(f);
              e.target.value = '';
            }}
            className="hidden"
          />
        </label>
        {item.image_url && (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onSaveUrl('')}
            className="p-1.5 rounded-xl bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 dark:hover:bg-rose-500/25 border border-rose-200 dark:border-rose-500/30 text-rose-600 dark:text-rose-400 transition"
            title="Прибрати фото"
            aria-label="Прибрати фото"
          >
            <X size={14} strokeWidth={1.75} />
          </button>
        )}
      </div>
    </div>
  );
}
