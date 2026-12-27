import { useState } from 'react';
import { supabase } from '../../lib/supabase';
import {
  CHARACTER_CATEGORIES,
  CLIO_CHARACTERS,
  getCharacterById,
} from '../../data/clioCharacters';
import { getZoneForElevation } from '../../data/clioWorldZones';
import { getHonestyInfoByMultiplier } from '../../lib/elevation';
import CharacterPin from './CharacterPin';

const TRACK_SUFFIX_LABELS = {
  gr1: 'ГР1',
  gr2: 'ГР2',
  gr3: 'ГР3',
  summative: 'Підсумкова',
};

function resolveLogTitle(questId, topicMap, questTitleMap) {
  const raw = String(questId || '');
  if (!raw) return 'Завдання';
  if (topicMap[raw]?.title) return topicMap[raw].title;
  if (raw.includes(':')) {
    const [baseId, trackKey] = raw.split(':');
    const qTitle = questTitleMap[baseId];
    const trackLabel = TRACK_SUFFIX_LABELS[trackKey] || trackKey;
    if (qTitle) return `${qTitle} • ${trackLabel}`;
  }
  if (questTitleMap[raw]) return questTitleMap[raw];
  return raw;
}

export default function WorldTent({
  currentStudent,
  progressList = [],
  topics = [],
  elevationLogs = [],
  questTitleMap = {},
  onAvatarUpdated,
  onOpenLesson,
}) {
  const [savingId, setSavingId] = useState(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const activeChar = getCharacterById(currentStudent?.avatar_id);
  const myZone = getZoneForElevation(currentStudent?.elevation_m);

  const topicMap = {};
  topics.forEach((t) => {
    topicMap[t.topic_id] = t;
  });

  async function selectAvatar(charId) {
    if (!currentStudent?.id || savingId) return;
    setSavingId(charId);
    setError('');
    setNotice('');
    try {
      const { error: updErr } = await supabase
        .from('clio_students')
        .update({ avatar_id: charId })
        .eq('id', currentStudent.id);

      if (updErr) throw updErr;
      onAvatarUpdated(charId);
      const picked = getCharacterById(charId);
      setNotice(`Обрано персонажа: ${picked.name}`);
      setTimeout(() => setNotice(''), 2500);
    } catch (e) {
      setError(e.message || 'Не вдалося зберегти персонажа.');
    } finally {
      setSavingId(null);
    }
  }

  return (
    <div className="space-y-5">
      {/* Банер «Намет Дослідника» */}
      <div
        className="relative w-full min-h-[200px] sm:aspect-[16/7] rounded-3xl overflow-hidden border-2 border-[#4a3a2c] shadow-xl bg-cover bg-center flex items-end p-5 sm:p-7"
        style={{
          backgroundImage:
            "url('/clio-world/spaces/tent.jpg'), linear-gradient(135deg, #2d241b 0%, #523d28 50%, #0f5c52 100%)",
        }}
      >
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-stone-950/85 via-stone-950/35 to-transparent" />

        <div className="relative z-10 flex flex-wrap items-end gap-4 sm:gap-6 w-full">
          <CharacterPin
            avatarId={activeChar.id}
            displayName={currentStudent?.display_name || 'Дослідник'}
            grade={currentStudent?.grade}
            elevationM={currentStudent?.elevation_m}
            isCurrentUser
            size="lg"
            hideLabel
          />
          <div className="text-white space-y-1 flex-1 min-w-[200px]">
            <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
              Намет Дослідника • {activeChar.category}
            </div>
            <h1 className="font-editorial text-2xl sm:text-3xl font-bold leading-tight">
              {currentStudent?.display_name}
            </h1>
            <div className="text-sm font-semibold text-amber-100">
              Образ: {activeChar.name}
            </div>
            <p className="text-xs sm:text-sm text-stone-200 italic max-w-xl">
              «{activeChar.motto}»
            </p>
          </div>
        </div>
      </div>

      {/* Статистика дослідника */}
      <div className="grid grid-cols-3 gap-3">
        <div className="warm-card p-4">
          <div className="text-[11px] font-semibold text-stone-500">Висота</div>
          <div className="text-2xl font-extrabold text-teal-900 font-mono">
            {currentStudent?.elevation_m ?? 0} м
          </div>
        </div>
        <div className="warm-card p-4">
          <div className="text-[11px] font-semibold text-stone-500">Локація</div>
          <div className="text-xs sm:text-sm font-extrabold text-stone-900 mt-1 leading-tight">
            {myZone.name}
          </div>
        </div>
        <div className="warm-card p-4">
          <div className="text-[11px] font-semibold text-stone-500">Серія ритму</div>
          <div className="text-2xl font-extrabold text-amber-700 font-mono">
            🔥 {currentStudent?.streak_days ?? 0}
          </div>
          {Number(currentStudent?.streak_freeze_left ?? 0) > 0 && (
            <div className="text-[10px] text-sky-700 font-bold">
              ❄️ Заморозок: {currentStudent.streak_freeze_left}
            </div>
          )}
        </div>
      </div>

      {notice && (
        <div className="warm-card p-3 text-sm text-emerald-800 bg-emerald-50 border-emerald-200 font-semibold">
          ✓ {notice}
        </div>
      )}
      {error && (
        <div className="warm-card p-3 text-sm text-rose-700 bg-rose-50 border-rose-200">
          {error}
        </div>
      )}

      {/* Останні сходження (із clio_elevation_log) */}
      <section className="warm-card p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-editorial text-lg font-bold text-stone-900">
            🏔 Останні сходження
          </h2>
          <span className="text-xs font-semibold text-stone-500">
            {myZone.name}
          </span>
        </div>

        {elevationLogs.length === 0 ? (
          <p className="text-sm text-stone-500">
            Заверши урок або квест, щоб побачити тут нараховані метри та бейдж чесності.
          </p>
        ) : (
          <div className="divide-y divide-line">
            {elevationLogs.slice(0, 5).map((log) => {
              const honesty = getHonestyInfoByMultiplier(log.honesty_multiplier);
              const title = resolveLogTitle(log.quest_id, topicMap, questTitleMap);
              return (
                <div
                  key={log.id}
                  className="py-2.5 flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-bold text-stone-900 truncate">
                        {title}
                      </span>
                      {log.is_rematch && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-200">
                          ⚔️ Реванш
                        </span>
                      )}
                    </div>
                    {log.created_at && (
                      <div className="text-[11px] text-stone-400">
                        {new Date(log.created_at).toLocaleString('uk-UA')}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`px-2 py-0.5 rounded-full border text-[11px] font-bold ${honesty.badgeClass}`}
                    >
                      {honesty.icon} {honesty.shortLabel}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-teal-50 border border-teal-200 text-teal-900 text-xs font-extrabold font-mono">
                      +{Number(log.meters_awarded ?? 0)} м
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Вибір персонажа з 16 фігурок у 4 категоріях */}
      <section className="warm-card p-5 space-y-5">
        <div>
          <h2 className="font-editorial text-lg font-bold text-stone-900">
            Обери свого персонажа (16 образів)
          </h2>
          <p className="text-xs text-stone-500">
            Твоя фігурка одразу з’явиться на Карті Сходження та біля Вогнища (зберігається автоматично).
          </p>
        </div>

        <div className="space-y-5">
          {CHARACTER_CATEGORIES.map((category) => {
            const chars = CLIO_CHARACTERS.filter((c) => c.category === category);
            return (
              <div key={category} className="space-y-2.5">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-teal-800">
                  {category}
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                  {chars.map((char) => {
                    const isSelected = activeChar.id === char.id;
                    const isSaving = savingId === char.id;
                    return (
                      <button
                        key={char.id}
                        type="button"
                        disabled={Boolean(savingId)}
                        onClick={() => selectAvatar(char.id)}
                        className={`p-3 rounded-2xl border text-center flex flex-col items-center gap-2 transition ${
                          isSelected
                            ? 'bg-amber-50 border-amber-400 ring-2 ring-amber-300 shadow-sm'
                            : 'bg-white border-line hover:border-teal-600 hover:bg-[#faf6ef]'
                        }`}
                      >
                        <CharacterPin
                          avatarId={char.id}
                          displayName={char.name}
                          grade={isSelected ? currentStudent?.grade : null}
                          size="md"
                          hideLabel
                        />
                        <div className="space-y-0.5 w-full">
                          <div className="text-xs font-bold text-stone-900 leading-tight">
                            {char.name}
                          </div>
                          <div className="text-[10px] text-stone-500 line-clamp-2 leading-snug">
                            {char.motto}
                          </div>
                        </div>
                        {isSelected ? (
                          <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900">
                            ✓ Обрано
                          </span>
                        ) : isSaving ? (
                          <span className="text-[10px] text-stone-400">Зберігаємо…</span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Архів виконаних робіт + Реванш для результатів < 80% */}
      <section className="warm-card p-5 space-y-3">
        <h2 className="font-editorial text-lg font-bold text-stone-900">
          Архів виконаних робіт ({progressList.length})
        </h2>

        {progressList.length === 0 ? (
          <p className="text-sm text-stone-500">
            Тут з’являтимуться всі пройдені тобою уроки, бейджі та кнопка «Реванш» для покращення результату.
          </p>
        ) : (
          <div className="divide-y divide-line">
            {progressList.map((prog) => {
              const t = topicMap[prog.topic_id];
              const score = prog.quiz_score !== null && prog.quiz_score !== undefined ? Number(prog.quiz_score) : null;
              const canRematch = score !== null && score < 80;
              return (
                <div key={prog.topic_id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="text-sm font-bold text-stone-900 truncate">
                      {t?.title || prog.topic_id}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      {score !== null && (
                        <span className={`px-2 py-0.5 rounded-full font-extrabold border ${
                          score >= 80
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-amber-50 text-amber-900 border-amber-200'
                        }`}>
                          {score}%
                        </span>
                      )}
                      {prog.badge && (
                        <span className="px-2 py-0.5 rounded-full bg-[#f5efe6] text-stone-700 font-semibold">
                          {prog.badge}
                        </span>
                      )}
                      {prog.teacher_badge && (
                        <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-950 border border-amber-200 font-bold">
                          🏅 {prog.teacher_badge}
                        </span>
                      )}
                    </div>
                  </div>

                  {canRematch && onOpenLesson && (
                    <button
                      type="button"
                      onClick={() => onOpenLesson(prog.topic_id, t?.track_level || 'standard', { rematch: true })}
                      className="px-3.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-500 text-stone-950 text-xs font-extrabold shrink-0 transition shadow-sm"
                    >
                      ⚔️ Реванш
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
