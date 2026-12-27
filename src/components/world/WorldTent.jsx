import { useState } from 'react';
import {
  Award,
  Check,
  Clock,
  Eye,
  Flame,
  MapPin,
  Mountain,
  ShieldCheck,
  Snowflake,
  Swords,
} from 'lucide-react';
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

function HonestyIcon({ iconKey }) {
  if (iconKey === 'shield') return <ShieldCheck size={12} strokeWidth={1.75} />;
  if (iconKey === 'clock') return <Clock size={12} strokeWidth={1.75} />;
  return <Eye size={12} strokeWidth={1.75} />;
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
        className="relative w-full rounded-2xl overflow-hidden border border-emerald-500/20 shadow-2xl bg-[#060E0B] bg-cover bg-center p-5 sm:p-7"
        style={{
          backgroundImage:
            "url('/clio-world/spaces/tent.jpg'), linear-gradient(135deg, #1b2e26 0%, #0D1915 55%, #060E0B 100%)",
        }}
      >
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#060E0B]/92 via-[#060E0B]/45 to-[#060E0B]/20" />

        <div className="relative z-10 flex flex-wrap items-end gap-4 sm:gap-6 w-full pt-8 sm:pt-14">
          <CharacterPin
            avatarId={activeChar.id}
            displayName={currentStudent?.display_name || 'Дослідник'}
            grade={currentStudent?.grade}
            elevationM={currentStudent?.elevation_m}
            isCurrentUser
            size="lg"
            hideLabel
          />
          <div className="text-slate-50 space-y-1 flex-1 min-w-[200px]">
            <div className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
              Намет Дослідника • {activeChar.category}
            </div>
            <h1 className="font-editorial text-2xl sm:text-3xl font-bold leading-tight">
              {currentStudent?.display_name}
            </h1>
            <div className="text-sm font-medium text-emerald-300">
              Образ: {activeChar.name}
            </div>
            <p className="text-xs sm:text-sm text-slate-300 italic max-w-xl">
              «{activeChar.motto}»
            </p>
          </div>
        </div>
      </div>

      {/* Статистика дослідника */}
      <div className="grid grid-cols-3 gap-3">
        <div className="clio-dark-card p-4 space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
            <Mountain size={13} strokeWidth={1.75} className="text-emerald-400" />
            <span>Висота</span>
          </div>
          <div className="text-xl sm:text-2xl font-extrabold text-amber-400 font-mono">
            {Number(currentStudent?.elevation_m ?? 0).toLocaleString('uk-UA')} м
          </div>
        </div>
        <div className="clio-dark-card p-4 space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
            <MapPin size={13} strokeWidth={1.75} className="text-amber-400" />
            <span>Локація</span>
          </div>
          <div className="text-xs sm:text-sm font-bold text-slate-100 leading-snug">
            {myZone.name}
          </div>
        </div>
        <div className="clio-dark-card p-4 space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
            <Flame size={13} strokeWidth={1.75} className="text-amber-400" />
            <span>Серія</span>
          </div>
          <div className="text-xl sm:text-2xl font-extrabold text-emerald-400 font-mono">
            {currentStudent?.streak_days ?? 0}
          </div>
          {Number(currentStudent?.streak_freeze_left ?? 0) > 0 && (
            <div className="inline-flex items-center gap-1 text-[10px] text-sky-300 font-semibold">
              <Snowflake size={11} strokeWidth={1.75} />
              <span>Заморозок: {currentStudent.streak_freeze_left}</span>
            </div>
          )}
        </div>
      </div>

      {notice && (
        <div className="p-3.5 rounded-2xl bg-emerald-400/10 border border-emerald-400/25 text-sm text-emerald-300 font-medium inline-flex items-center gap-2 w-full">
          <Check size={16} strokeWidth={2} />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/25 text-sm text-rose-300">
          {error}
        </div>
      )}

      {/* Останні сходження (із clio_elevation_log) */}
      <section className="clio-dark-card p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="inline-flex items-center gap-2 font-editorial text-lg font-bold text-slate-50">
            <Mountain size={18} strokeWidth={1.75} className="text-emerald-400" />
            <span>Останні сходження</span>
          </h2>
          <span className="text-xs text-slate-400">{myZone.name}</span>
        </div>

        {elevationLogs.length === 0 ? (
          <p className="text-sm text-slate-400">
            Заверши урок або квест, щоб побачити тут нараховані метри та бейдж чесності.
          </p>
        ) : (
          <div className="divide-y divide-emerald-500/10">
            {elevationLogs.slice(0, 5).map((log) => {
              const honesty = getHonestyInfoByMultiplier(log.honesty_multiplier);
              const title = resolveLogTitle(log.quest_id, topicMap, questTitleMap);
              return (
                <div
                  key={log.id}
                  className="py-3 flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-slate-100 truncate">
                        {title}
                      </span>
                      {log.is_rematch && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-400/15 text-amber-300 border border-amber-400/30">
                          <Swords size={10} strokeWidth={1.75} />
                          <span>Реванш</span>
                        </span>
                      )}
                    </div>
                    {log.created_at && (
                      <div className="text-[11px] text-slate-500">
                        {new Date(log.created_at).toLocaleString('uk-UA')}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${
                        honesty.darkBadgeClass || 'bg-emerald-400/10 text-emerald-300 border-emerald-400/25'
                      }`}
                    >
                      <HonestyIcon iconKey={honesty.iconKey} />
                      <span>{honesty.shortLabel}</span>
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#060E0B] border border-emerald-500/20 text-emerald-400 text-xs font-extrabold font-mono">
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
      <section className="clio-dark-card p-5 space-y-5">
        <div className="space-y-0.5">
          <h2 className="font-editorial text-lg font-bold text-slate-50">
            Обери свого персонажа (16 образів)
          </h2>
          <p className="text-xs text-slate-400">
            Твоя фігурка одразу з’явиться на Карті Сходження та біля Вогнища (зберігається автоматично).
          </p>
        </div>

        <div className="space-y-5">
          {CHARACTER_CATEGORIES.map((category) => {
            const chars = CLIO_CHARACTERS.filter((c) => c.category === category);
            return (
              <div key={category} className="space-y-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                  {category}
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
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
                            ? 'bg-amber-400/12 border-amber-400 ring-1 ring-amber-400/40'
                            : 'bg-[#060E0B] border-emerald-500/15 hover:border-emerald-400/40'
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
                          <div className="text-xs font-bold text-slate-100 leading-tight">
                            {char.name}
                          </div>
                          <div className="text-[10px] text-slate-400 line-clamp-2 leading-snug">
                            {char.motto}
                          </div>
                        </div>
                        {isSelected ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-400/15 text-emerald-300 border border-emerald-400/25">
                            <Check size={11} strokeWidth={2.25} />
                            <span>Обрано</span>
                          </span>
                        ) : isSaving ? (
                          <span className="text-[10px] text-slate-500">Зберігаємо…</span>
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
      <section className="clio-dark-card p-5 space-y-3">
        <h2 className="font-editorial text-lg font-bold text-slate-50">
          Архів виконаних робіт ({progressList.length})
        </h2>

        {progressList.length === 0 ? (
          <p className="text-sm text-slate-400">
            Тут з’являтимуться всі пройдені тобою уроки, бейджі та кнопка «Реванш» для покращення результату.
          </p>
        ) : (
          <div className="divide-y divide-emerald-500/10">
            {progressList.map((prog) => {
              const t = topicMap[prog.topic_id];
              const score =
                prog.quiz_score !== null && prog.quiz_score !== undefined
                  ? Number(prog.quiz_score)
                  : null;
              const canRematch = score !== null && score < 80;
              return (
                <div
                  key={prog.topic_id}
                  className="py-3 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="text-sm font-bold text-slate-100 truncate">
                      {t?.title || prog.topic_id}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      {score !== null && (
                        <span
                          className={`px-2 py-0.5 rounded-full font-extrabold font-mono border ${
                            score >= 80
                              ? 'bg-emerald-400/10 text-emerald-300 border-emerald-400/25'
                              : 'bg-amber-400/10 text-amber-300 border-amber-400/25'
                          }`}
                        >
                          {score}%
                        </span>
                      )}
                      {prog.badge && (
                        <span className="px-2 py-0.5 rounded-full bg-[#060E0B] border border-emerald-500/15 text-slate-300 font-medium">
                          {prog.badge}
                        </span>
                      )}
                      {prog.teacher_badge && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-400/12 text-amber-300 border border-amber-400/25 font-semibold">
                          <Award size={11} strokeWidth={1.75} />
                          <span>{prog.teacher_badge}</span>
                        </span>
                      )}
                    </div>
                  </div>

                  {canRematch && onOpenLesson && (
                    <button
                      type="button"
                      onClick={() => onOpenLesson(prog.topic_id, t?.track_level || 'standard', { rematch: true })}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold shrink-0 transition"
                    >
                      <Swords size={13} strokeWidth={1.75} />
                      <span>Реванш</span>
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
