import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

/** Витягує плоский список елементів уроку, до яких можна прикріпити image_url */
function extractItems(pack) {
  const list = [];
  (pack.warmup?.odd_one_out || []).forEach((it, i) => {
    list.push({
      section: 'odd',
      index: i,
      badge: '✨ Іскра Мозку (Зайве)',
      label: (it.items || []).join(' • '),
      image_url: it.image_url || '',
    });
  });
  (pack.warmup?.three_clues || []).forEach((it, i) => {
    list.push({
      section: 'clues',
      index: i,
      badge: '✨ Іскра Мозку (3 підказки)',
      label: it.answer || (it.clues || [])[0] || `Підказка ${i + 1}`,
      image_url: it.image_url || '',
    });
  });
  (pack.flashcards || []).forEach((it, i) => {
    list.push({
      section: 'flashcards',
      index: i,
      badge: '🦉 Скарбниця Пам’яті',
      label: it.front,
      image_url: it.image_url || '',
    });
  });
  (pack.factcheck || []).forEach((it, i) => {
    list.push({
      section: 'factcheck',
      index: i,
      badge: '🔍 Фактчекінг',
      label: it.statement,
      image_url: it.image_url || '',
    });
  });
  (pack.quick_quiz || []).forEach((it, i) => {
    list.push({
      section: 'quick_quiz',
      index: i,
      badge: '⚡ Мінітест',
      label: it.question,
      image_url: it.image_url || '',
    });
  });
  return list;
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
    setSavedMsg('✓ Збережено в уроці');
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
      className="fixed inset-0 z-50 bg-stone-900/55 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-[#fffdf9] rounded-3xl border border-line shadow-2xl max-w-2xl w-full p-6 space-y-4 max-h-[90vh] flex flex-col">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="font-editorial text-lg font-bold text-stone-900">🖼️ Додати фото до уроку</h3>
            <p className="text-xs text-stone-500">{topicTitle}</p>
          </div>
          <div className="flex items-center gap-2">
            {savedMsg && <span className="text-xs font-bold text-emerald-700">{savedMsg}</span>}
            <button
              type="button"
              onClick={onClose}
              className="px-2.5 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 text-xs font-bold text-stone-600"
            >
              ✕
            </button>
          </div>
        </div>

        {error && (
          <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-3">
            {error}
          </div>
        )}

        <div className="flex-1 overflow-y-auto space-y-3 pr-1">
          {loading ? (
            <p className="text-sm text-stone-500">Завантажуємо елементи уроку…</p>
          ) : items.length === 0 ? (
            <p className="text-sm text-stone-500">У цьому пакеті немає карток чи запитань.</p>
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
    <div className="p-3.5 rounded-2xl bg-white border border-line space-y-2.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[11px] font-bold text-teal-800">{item.badge}</div>
          <div className="text-xs sm:text-sm font-semibold text-stone-900 line-clamp-2">{item.label}</div>
        </div>
        {item.image_url && (
          <img
            src={item.image_url}
            alt="Мініатюра"
            className="w-16 h-12 rounded-lg object-contain border border-line bg-[#faf6ef] shrink-0"
          />
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <input
          type="url"
          value={urlInput}
          onChange={(e) => setUrlInput(e.target.value)}
          placeholder="Вставте URL картинки (https://...)"
          className="flex-1 min-w-[180px] px-3 py-1.5 text-xs rounded-xl border border-stone-300 bg-white focus:outline-none focus:ring-2 focus:ring-teal-700/20"
        />
        <button
          type="button"
          disabled={isBusy || urlInput.trim() === item.image_url}
          onClick={() => onSaveUrl(urlInput)}
          className="px-3 py-1.5 rounded-xl bg-teal-800 hover:bg-teal-900 disabled:opacity-40 text-white text-xs font-bold"
        >
          {isBusy ? '…' : 'Зберегти URL'}
        </button>
        <label className="px-3 py-1.5 rounded-xl bg-[#f5efe6] hover:bg-[#e7e0d4] text-stone-800 text-xs font-bold cursor-pointer">
          {isBusy ? 'Завантаження…' : '📁 Фото з ПК'}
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
            className="px-2 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold"
            title="Прибрати фото"
          >
            ✕
          </button>
        )}
      </div>
    </div>
  );
}
