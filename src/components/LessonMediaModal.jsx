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

/** Витягує плоский список елементів уроку, до яких можна прикріпити image_url */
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
    setSavedMsg('Збережено в уроці');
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
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="clio-dark-card border-emerald-500/25 shadow-2xl max-w-2xl w-full p-6 space-y-4 max-h-[90vh] flex flex-col">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="inline-flex items-center gap-2 font-editorial text-lg font-bold text-white">
              <ImagePlus size={19} strokeWidth={1.75} className="text-amber-400" />
              <span>Додати фото до уроку</span>
            </h3>
            <p className="text-xs text-emerald-200/75 mt-0.5">{topicTitle}</p>
          </div>
          <div className="flex items-center gap-2">
            {savedMsg && (
              <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-400">
                <Check size={14} strokeWidth={2} />
                <span>{savedMsg}</span>
              </span>
            )}
            <button
              type="button"
              aria-label="Закрити"
              onClick={onClose}
              className="p-1.5 rounded-xl bg-[#08130F] hover:bg-emerald-500/15 border border-emerald-500/15 text-emerald-200 transition"
            >
              <X size={16} strokeWidth={1.75} />
            </button>
          </div>
        </div>

        {error && (
          <div className="flex items-start gap-2 text-xs text-rose-200 bg-rose-950/60 border border-rose-500/30 rounded-xl p-3">
            <AlertCircle size={15} strokeWidth={1.75} className="text-rose-400 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex-1 overflow-y-auto space-y-3 pr-1">
          {loading ? (
            <p className="text-sm text-emerald-200/75">Завантажуємо елементи уроку…</p>
          ) : items.length === 0 ? (
            <p className="text-sm text-emerald-200/75">У цьому пакеті немає карток чи запитань.</p>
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
    <div className="p-3.5 rounded-xl bg-[#08130F] border border-emerald-500/15 space-y-2.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-400">
            <SectionIcon iconKey={item.iconKey} />
            <span>{item.badge}</span>
          </div>
          <div className="text-xs sm:text-sm font-semibold text-emerald-50 line-clamp-2 mt-0.5">
            {item.label}
          </div>
        </div>
        {item.image_url && (
          <img
            src={item.image_url}
            alt="Мініатюра"
            className="w-16 h-12 rounded-lg object-contain border border-emerald-500/20 bg-[#060E0B] shrink-0"
          />
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <input
          type="url"
          value={urlInput}
          onChange={(e) => setUrlInput(e.target.value)}
          placeholder="Вставте URL картинки (https://...)"
          className="flex-1 min-w-[180px] px-3 py-1.5 text-xs rounded-xl bg-[#060E0B] text-emerald-50 placeholder:text-emerald-200/40 border border-emerald-500/20 focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400/40"
        />
        <button
          type="button"
          disabled={isBusy || urlInput.trim() === item.image_url}
          onClick={() => onSaveUrl(urlInput)}
          className="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-[#060E0B] text-xs font-bold transition"
        >
          {isBusy ? '…' : 'Зберегти URL'}
        </button>
        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0D1915] hover:bg-emerald-500/15 border border-emerald-500/20 text-emerald-100 text-xs font-bold cursor-pointer transition">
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
            className="p-1.5 rounded-xl bg-rose-950/60 hover:bg-rose-900/60 border border-rose-500/30 text-rose-300 transition"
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
