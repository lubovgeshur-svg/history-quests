import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  FileText,
  Loader2,
  Shuffle,
  X,
  XCircle,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import LessonMedia from '../LessonMedia';
import {
  buildAssessmentVariant,
  fetchPacksByIds,
} from '../../utils/assessmentEngine';

const LETTERS = ['А', 'Б', 'В', 'Г', 'Д', 'Е'];

const BLOCK_DEFS = [
  { key: 'chronology', title: 'Блок 1. Хронологія', gr: 'ГР1' },
  { key: 'matching', title: 'Блок 2. Відповідності', gr: 'ГР2' },
  { key: 'factcheck', title: 'Блок 3. Фейки / Правда', gr: 'ГР2' },
  { key: 'quiz', title: 'Блок 4. Тести', gr: 'ГР3' },
];

function hasItemMedia(media) {
  if (!media || typeof media !== 'object') return false;
  return Boolean(
    media.image ||
      media.image_url ||
      (Array.isArray(media.images) && media.images.length > 0) ||
      media.sourceText
  );
}

function PreviewMediaBlock({ media, alt, showKeys, onLightboxChange }) {
  if (!hasItemMedia(media)) return null;

  const list = [];
  const seen = new Set();
  const primary = media.image || media.image_url || '';
  if (primary) {
    seen.add(primary);
    list.push({ src: primary, caption: media.imageCaption || null });
  }
  if (Array.isArray(media.images)) {
    media.images.forEach((img) => {
      const src = typeof img === 'string' ? img : img?.src;
      if (src && !seen.has(src)) {
        seen.add(src);
        list.push({
          src,
          caption: (typeof img === 'object' ? img?.caption : null) || null,
        });
      }
    });
  }

  return (
    <div className="space-y-2.5" onClick={(e) => e.stopPropagation()}>
      {media.sourceText && (
        <div className="border-l-4 border-amber-500 bg-slate-50 dark:bg-slate-900/50 px-3.5 py-2.5 rounded-r-xl space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-400">
            <FileText size={13} strokeWidth={1.75} />
            <span>Історичне джерело</span>
          </div>
          <p className="italic text-sm leading-relaxed text-slate-700 dark:text-slate-200 whitespace-normal break-words">
            {media.sourceText}
          </p>
        </div>
      )}

      {list.map((img, i) => (
        <LessonMedia
          key={`${img.src.slice(0, 48)}_${i}`}
          src={img.src}
          caption={img.caption}
          alt={alt}
          variant="student"
          hideCaption={!showKeys}
          onLightboxChange={onLightboxChange}
        />
      ))}
    </div>
  );
}

export default function AssessmentPreviewModal({ assessment, onClose }) {
  const [variantNum, setVariantNum] = useState(1);
  const [showKeys, setShowKeys] = useState(true);
  const [packs, setPacks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const lightboxOpenRef = useRef(false);

  const handleLightboxChange = useCallback((isOpen) => {
    lightboxOpenRef.current = Boolean(isOpen);
  }, []);

  useEffect(() => {
    if (!assessment) return undefined;
    let cancelled = false;

    setVariantNum(1);
    setShowKeys(true);
    setError('');
    setLoading(true);

    async function loadPacks() {
      try {
        const fetched = await fetchPacksByIds(supabase, assessment.pack_ids || []);
        if (cancelled) return;
        setPacks(fetched);
      } catch (e) {
        if (cancelled) return;
        setError(e?.message || 'Не вдалося завантажити пакети завдань.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadPacks();
    return () => {
      cancelled = true;
    };
  }, [assessment?.id]);

  useEffect(() => {
    if (!assessment) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    function onKey(e) {
      if (e.key === 'Escape' && !lightboxOpenRef.current) {
        onClose?.();
      }
    }

    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [assessment, onClose]);

  const variant = useMemo(() => {
    if (!assessment || loading) return null;
    return buildAssessmentVariant(packs, assessment.config || {}, `preview-${variantNum}`);
  }, [assessment, loading, packs, variantNum]);

  const groupedBlocks = useMemo(() => {
    const qs = Array.isArray(variant?.questions) ? variant.questions : [];
    return BLOCK_DEFS.map((def) => ({
      ...def,
      questions: qs.filter((q) => q.block === def.key),
    })).filter((b) => b.questions.length > 0);
  }, [variant]);

  if (!assessment) return null;

  const modalContent = (
    <div
      className="fixed inset-0 z-[90] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Перегляд контрольної роботи"
      onClick={() => onClose?.()}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden rounded-2xl sm:rounded-3xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-700 shadow-2xl text-[#0F172A] dark:text-slate-50"
      >
        {/* Липка шапка модалки */}
        <header className="shrink-0 sticky top-0 z-10 bg-white dark:bg-[#1E293B] border-b border-slate-200 dark:border-slate-700 px-4 sm:px-6 py-3.5 sm:py-4 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30">
                <Eye size={12} strokeWidth={1.75} />
                <span>Перегляд учителя · Варіант #{variantNum}</span>
              </span>
              <h2 className="mt-1 text-base sm:text-lg font-bold text-[#0F172A] dark:text-slate-50 leading-snug break-words">
                {assessment.title}
              </h2>
            </div>

            <button
              type="button"
              onClick={() => onClose?.()}
              aria-label="Закрити"
              className="shrink-0 w-9 h-9 rounded-xl flex items-center justify-center bg-slate-100 dark:bg-slate-700/70 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-600 dark:text-slate-200 transition"
            >
              <X size={18} strokeWidth={1.75} />
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {variant && !loading
                ? `Завдань: ${variant.questions.length} · Макс.: ${variant.maxPoints} б.`
                : 'Режим лише для читання'}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={loading}
                onClick={() => setVariantNum((n) => n + 1)}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/60 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50 text-slate-700 dark:text-slate-100 text-xs font-semibold transition"
              >
                <Shuffle size={14} strokeWidth={1.75} />
                <span>Інший варіант</span>
              </button>

              <button
                type="button"
                aria-pressed={showKeys}
                onClick={() => setShowKeys((prev) => !prev)}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition ${
                  showKeys
                    ? 'bg-emerald-600 dark:bg-emerald-500 border-emerald-600 dark:border-emerald-500 text-white hover:bg-emerald-700 dark:hover:bg-emerald-400'
                    : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
                }`}
              >
                {showKeys ? (
                  <Eye size={14} strokeWidth={1.75} />
                ) : (
                  <EyeOff size={14} strokeWidth={1.75} />
                )}
                <span>Показати ключі</span>
              </button>
            </div>
          </div>
        </header>

        {/* Прокручуване тіло з 4 блоками */}
        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-4 sm:px-6 py-4 sm:py-5 space-y-6">
          {loading ? (
            <div className="py-12 text-center space-y-3">
              <Loader2
                size={24}
                strokeWidth={1.75}
                className="mx-auto animate-spin text-emerald-600 dark:text-emerald-400"
              />
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                Завантажуємо завдання контрольної…
              </p>
            </div>
          ) : error ? (
            <div className="py-10 text-center space-y-3">
              <AlertTriangle
                size={26}
                strokeWidth={1.75}
                className="mx-auto text-rose-600 dark:text-rose-400"
              />
              <p className="text-sm font-medium text-rose-700 dark:text-rose-300 break-words">
                {error}
              </p>
            </div>
          ) : !variant?.questions?.length ? (
            <div className="py-10 text-center space-y-3">
              <AlertTriangle
                size={26}
                strokeWidth={1.75}
                className="mx-auto text-amber-600 dark:text-amber-400"
              />
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                У цій контрольній поки немає завдань для перегляду.
              </p>
            </div>
          ) : (
            groupedBlocks.map((block) => (
              <section key={block.key} className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-700">
                  <div className="flex items-center gap-2 min-w-0">
                    <h3 className="text-sm sm:text-base font-bold text-[#0F172A] dark:text-slate-50">
                      {block.title}
                    </h3>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                      {block.gr}
                    </span>
                  </div>
                  <span className="text-xs font-mono font-semibold text-slate-500 dark:text-slate-400">
                    {block.questions.length} завд.
                  </span>
                </div>

                <div className="space-y-3">
                  {/* Блок 1: Хронологія */}
                  {block.key === 'chronology' &&
                    block.questions.map((q, qIdx) => {
                      const rankById = {};
                      (q.correctOrder || []).forEach((id, idx) => {
                        rankById[id] = idx + 1;
                      });
                      const itemById = {};
                      (q.items || []).forEach((it) => {
                        itemById[it.id] = it;
                      });
                      const orderedCorrect = (q.correctOrder || [])
                        .map((id) => itemById[id])
                        .filter(Boolean);

                      return (
                        <article
                          key={q.id}
                          className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/40 p-4 space-y-3"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-sm font-semibold text-[#0F172A] dark:text-slate-50 leading-snug break-words">
                              {qIdx + 1}. {q.prompt}
                            </p>
                            <span className="shrink-0 text-xs font-mono font-semibold text-slate-500 dark:text-slate-400">
                              {q.maxPoints} б.
                            </span>
                          </div>

                          <div className="space-y-2">
                            {(q.items || []).map((item) => {
                              const rank = rankById[item.id];
                              return (
                                <div
                                  key={item.id}
                                  className={`p-3 rounded-xl border flex items-start gap-2.5 ${
                                    showKeys
                                      ? 'bg-emerald-50/80 dark:bg-emerald-500/10 border-emerald-300 dark:border-emerald-500/40'
                                      : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                                  }`}
                                >
                                  <span
                                    className={`shrink-0 w-6 h-6 rounded-full flex items-center justify-center text-xs font-mono font-bold ${
                                      showKeys
                                        ? 'bg-emerald-600 dark:bg-emerald-500 text-white'
                                        : 'bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-300'
                                    }`}
                                  >
                                    {showKeys ? rank : '·'}
                                  </span>
                                  <div className="min-w-0 flex-1 space-y-1">
                                    <p className="text-sm text-[#0F172A] dark:text-slate-100 leading-snug break-words">
                                      {item.text}
                                    </p>
                                    {showKeys && item.dateLabel && (
                                      <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-mono font-semibold bg-amber-100/90 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30">
                                        {item.dateLabel}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                          {showKeys && orderedCorrect.length > 0 && (
                            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/35 p-3 space-y-1.5">
                              <div className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
                                Правильна послідовність
                              </div>
                              <ol className="space-y-1 text-xs sm:text-sm text-slate-800 dark:text-slate-100">
                                {orderedCorrect.map((item, idx) => (
                                  <li key={item.id} className="break-words leading-snug">
                                    <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300">
                                      {idx + 1}.
                                    </span>{' '}
                                    {item.dateLabel ? (
                                      <span className="font-mono font-semibold text-amber-700 dark:text-amber-300">
                                        [{item.dateLabel}]{' '}
                                      </span>
                                    ) : null}
                                    <span>{item.text}</span>
                                  </li>
                                ))}
                              </ol>
                            </div>
                          )}
                        </article>
                      );
                    })}

                  {/* Блок 2: Відповідності */}
                  {block.key === 'matching' &&
                    block.questions.map((q, qIdx) => {
                      const leftItems = q.leftItems || [];
                      const rightItems = q.rightItems || [];
                      const rightLetterById = {};
                      const rightById = {};
                      rightItems.forEach((r, idx) => {
                        rightLetterById[r.id] = LETTERS[idx] || String(idx + 1);
                        rightById[r.id] = r;
                      });
                      const leftNumById = {};
                      leftItems.forEach((l, idx) => {
                        leftNumById[l.id] = idx + 1;
                      });
                      const leftNumByRightId = {};
                      Object.entries(q.correctMap || {}).forEach(([lId, rId]) => {
                        if (leftNumById[lId]) leftNumByRightId[rId] = leftNumById[lId];
                      });

                      return (
                        <article
                          key={q.id}
                          className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/40 p-4 space-y-3"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-sm font-semibold text-[#0F172A] dark:text-slate-50 leading-snug break-words">
                              {qIdx + 1}. {q.prompt}
                            </p>
                            <span className="shrink-0 text-xs font-mono font-semibold text-slate-500 dark:text-slate-400">
                              {q.maxPoints} б.
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="space-y-2 min-w-0">
                              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                                Термін / дата
                              </div>
                              {leftItems.map((left, idx) => {
                                const mappedRightId = q.correctMap?.[left.id];
                                const mappedLetter = mappedRightId
                                  ? rightLetterById[mappedRightId]
                                  : null;
                                return (
                                  <div
                                    key={left.id}
                                    className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 flex items-start gap-2 min-w-0"
                                  >
                                    <span className="shrink-0 w-6 h-6 rounded-full bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-mono font-bold flex items-center justify-center">
                                      {idx + 1}
                                    </span>
                                    <span className="min-w-0 flex-1 text-sm text-[#0F172A] dark:text-slate-100 leading-snug break-words pt-0.5">
                                      {left.text}
                                    </span>
                                    {showKeys && mappedLetter && (
                                      <span className="shrink-0 px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs font-mono font-bold">
                                        → {mappedLetter}
                                      </span>
                                    )}
                                  </div>
                                );
                              })}
                            </div>

                            <div className="space-y-2 min-w-0">
                              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                                Відповідник
                              </div>
                              {rightItems.map((right, idx) => {
                                const letter = LETTERS[idx] || String(idx + 1);
                                const linkedNum = leftNumByRightId[right.id];
                                return (
                                  <div
                                    key={right.id}
                                    className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 flex items-start gap-2 min-w-0"
                                  >
                                    <span className="shrink-0 w-6 h-6 rounded-full bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center justify-center">
                                      {letter}
                                    </span>
                                    <span className="min-w-0 flex-1 text-sm text-[#0F172A] dark:text-slate-100 leading-snug break-words pt-0.5">
                                      {right.text}
                                    </span>
                                    {showKeys && linkedNum && (
                                      <span className="shrink-0 px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs font-mono font-bold">
                                        ← {linkedNum}
                                      </span>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>

                          {showKeys && (
                            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/35 p-3 space-y-1.5">
                              <div className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
                                Правильні пари
                              </div>
                              <ul className="space-y-1.5 text-xs sm:text-sm text-slate-800 dark:text-slate-100">
                                {leftItems.map((left, idx) => {
                                  const rId = q.correctMap?.[left.id];
                                  const right = rId ? rightById[rId] : null;
                                  const letter = rId ? rightLetterById[rId] : '?';
                                  if (!right) return null;
                                  return (
                                    <li key={left.id} className="break-words leading-snug">
                                      <div>
                                        <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300">
                                          {idx + 1} — {letter}:
                                        </span>{' '}
                                        <span className="font-medium">{left.text}</span>
                                        <span className="text-slate-500 dark:text-slate-400"> ↔ </span>
                                        <span>{right.text}</span>
                                      </div>
                                      {right.explanation && (
                                        <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                                          {right.explanation}
                                        </p>
                                      )}
                                    </li>
                                  );
                                })}
                              </ul>
                            </div>
                          )}
                        </article>
                      );
                    })}

                  {/* Блок 3: Фейки / Правда */}
                  {block.key === 'factcheck' &&
                    block.questions.map((q, qIdx) => {
                      const isTrue = Boolean(q.correctAnswer);
                      const hasNote = Boolean(q.correction || q.insight);

                      return (
                        <article
                          key={q.id}
                          className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/40 p-4 space-y-3"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-sm sm:text-[15px] font-medium text-[#0F172A] dark:text-slate-50 leading-relaxed break-words">
                              <span className="font-mono font-bold text-slate-500 dark:text-slate-400 mr-1.5">
                                {qIdx + 1}.
                              </span>
                              {q.statement}
                            </p>
                            <span className="shrink-0 text-xs font-mono font-semibold text-slate-500 dark:text-slate-400">
                              {q.maxPoints} б.
                            </span>
                          </div>

                          <PreviewMediaBlock
                            media={q}
                            alt="Ілюстрація до твердження"
                            showKeys={showKeys}
                            onLightboxChange={handleLightboxChange}
                          />

                          {showKeys ? (
                            <div className="space-y-2">
                              <span
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border ${
                                  isTrue
                                    ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/35'
                                    : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/35'
                                }`}
                              >
                                {isTrue ? (
                                  <CheckCircle2 size={15} strokeWidth={1.75} />
                                ) : (
                                  <XCircle size={15} strokeWidth={1.75} />
                                )}
                                <span>{isTrue ? 'Правда' : 'Фейк'}</span>
                              </span>

                              {hasNote && (
                                <div className="rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-3 space-y-1 text-xs sm:text-sm text-slate-700 dark:text-slate-200">
                                  {q.correction && (
                                    <p className="leading-relaxed break-words">
                                      <span className="font-semibold text-[#0F172A] dark:text-slate-50">
                                        Пояснення:{' '}
                                      </span>
                                      {q.correction}
                                    </p>
                                  )}
                                  {q.insight && (
                                    <p className="leading-relaxed break-words text-slate-600 dark:text-slate-300">
                                      {q.insight}
                                    </p>
                                  )}
                                </div>
                              )}
                            </div>
                          ) : (
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                                Правда
                              </span>
                              <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                                Фейк
                              </span>
                            </div>
                          )}
                        </article>
                      );
                    })}

                  {/* Блок 4: Тести */}
                  {block.key === 'quiz' &&
                    block.questions.map((q, qIdx) => (
                      <article
                        key={q.id}
                        className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/40 p-4 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm sm:text-[15px] font-semibold text-[#0F172A] dark:text-slate-50 leading-relaxed break-words">
                            <span className="font-mono font-bold text-slate-500 dark:text-slate-400 mr-1.5">
                              {qIdx + 1}.
                            </span>
                            {q.question}
                          </p>
                          <span className="shrink-0 text-xs font-mono font-semibold text-slate-500 dark:text-slate-400">
                            {q.maxPoints} б.
                          </span>
                        </div>

                        <PreviewMediaBlock
                          media={q}
                          alt="Ілюстрація до запитання"
                          showKeys={showKeys}
                          onLightboxChange={handleLightboxChange}
                        />

                        <div className="space-y-2">
                          {(q.options || []).map((opt, optIdx) => {
                            const isCorrect = optIdx === q.correctIndex;
                            const highlight = showKeys && isCorrect;
                            return (
                              <div
                                key={`${q.id}_opt_${optIdx}`}
                                className={`p-3 rounded-xl border flex items-start gap-2.5 ${
                                  highlight
                                    ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-500 dark:border-emerald-400 text-[#0F172A] dark:text-slate-50'
                                    : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100'
                                }`}
                              >
                                <span
                                  className={`shrink-0 w-6 h-6 rounded-lg flex items-center justify-center text-xs font-bold ${
                                    highlight
                                      ? 'bg-emerald-600 dark:bg-emerald-500 text-white'
                                      : 'bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                                  }`}
                                >
                                  {LETTERS[optIdx] || optIdx + 1}
                                </span>
                                <span className="min-w-0 flex-1 text-sm leading-snug break-words pt-0.5">
                                  {opt}
                                </span>
                                {highlight && (
                                  <CheckCircle2
                                    size={18}
                                    strokeWidth={1.75}
                                    className="shrink-0 text-emerald-600 dark:text-emerald-400 ml-auto mt-0.5"
                                  />
                                )}
                              </div>
                            );
                          })}
                        </div>

                        {showKeys && q.explanation && (
                          <div className="rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-3 text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed break-words">
                            <span className="font-semibold text-[#0F172A] dark:text-slate-50">
                              Пояснення:{' '}
                            </span>
                            {q.explanation}
                          </div>
                        )}
                      </article>
                    ))}
                </div>
              </section>
            ))
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}
