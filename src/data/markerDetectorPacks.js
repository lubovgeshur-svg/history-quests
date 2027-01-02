// Вбудовані та динамічні набори НМТ-розминки «Детектор маркерних слів» (type: "marker_detector")
import { supabase } from '../lib/supabase';
import { matchesGrade } from '../lib/clioSession';

export const VIDLYHA_MARKER_PACK = {
  meta: {
    id: 'grade11-nmt-markers-vidlyha',
    type: 'marker_detector',
    subject: 'Історія України',
    grade: 11,
    title: 'НМТ-Детектор: Джерела доби «відлиги» (1953–1964 рр.)',
    estimated_minutes: 5,
  },
  items: [
    {
      id: 'md1',
      sourceLabel: 'Із статті О. Довженка «Мистецтво живопису і сучасність», червень 1955 року',
      excerpt:
        'Не можна втискувати живе й різноманітне мистецтво в прокрустове ложе з приписаними еталонами. Художник мусить творити за покликом серця й правди життя, а не лише повторювати застиглі схеми соціалістичного реалізму.',
      markers: ['приписаними еталонами', 'соціалістичного реалізму'],
      question: 'Яке суспільно-культурне явище доби «відлиги» ілюструє цей заклик?',
      options: [
        'Остаточне утвердження партійної монополії в мистецтві',
        'Послаблення ідеологічного тиску й зародження шістдесятництва',
        'Масове повернення митців-емігрантів з-за кордону',
        'Початок «ждановщини» та ідеологічних чисток у творчих спілках',
      ],
      correct: 1,
      nmtTip:
        'Фрази «приписаними еталонами» та критика канону «соціалістичного реалізму» в середині 1950-х років сигналізують про початок десталінізації в культурі та рух шістдесятників.',
    },
    {
      id: 'md2',
      sourceLabel: 'Зі спогадів М. Плахотнюка про події біля пам’ятника Т. Шевченку в Києві',
      excerpt:
        'Увечері 22 травня 1961 року молодь зібралася на схилах Дніпра біля Кобзаря: люди принесли червоні тюльпани, читали поезії та тихо співали «Тополю». Міліція й дружинники з тривогою спостерігали, та розігнати зібрання не наважилися.',
      markers: ['співали «Тополю»', '22 травня 1961', 'червоні тюльпани'],
      question: 'Яку форму національно-культурного руху відображає описана подія?',
      options: [
        'Збройне антирадянське повстання',
        'Організовану партією офіційну демонстрацію',
        'Неофіційні шевченківські вечори як прояв самоусвідомлення молоді',
        'Діяльність Української Гельсінської групи',
      ],
      correct: 2,
      nmtTip:
        'Дата «22 травня 1961» (день перепоховання Т. Шевченка), «червоні тюльпани» та «співали «Тополю»» — класичні маркери першого неофіційного вшанування Кобзаря молоддю в добу «відлиги».',
    },
    {
      id: 'md3',
      sourceLabel: 'З доповідної записки голови КДБ при РМ СРСР В. Семичасного, липень 1962 року',
      excerpt:
        'У липні 1962 року зафіксовано поширення антирадянських матеріалів у Мелітополі та місті Черкаси. Невідомі особи розкидали рукописні листівки від імені підпільної групи «Вільна Таврія» із протестом проти зростання цін і безправ’я робітників.',
      markers: ['Мелітополі', 'Черкаси', 'Вільна Таврія', 'листівки'],
      question: 'Який висновок про дисидентський та протестний рух в УРСР можна зробити з документа?',
      options: [
        'Протестні настрої існували виключно в західних областях УРСР',
        'На початку 1960-х років виступи й поширення листівок охоплювали також південні та центральні регіони України',
        'Влада повністю ліквідувала всі непідконтрольні групи ще до 1956 року',
        'Протести очолювали керівники республіканського уряду УРСР',
      ],
      correct: 1,
      nmtTip:
        'Географія «Мелітополі», «Черкаси» та назва групи «Вільна Таврія», що розповсюджувала «листівки», спростовують міф, ніби спротив був лише на Заході України.',
    },
    {
      id: 'md4',
      sourceLabel: 'Із резолюції Республіканської наукової конференції з питань культури української мови, Київ, лютий 1963 року',
      excerpt:
        'Учасники конференції ухвалили звернутися до уряду УРСР із вимогою в усіх вищих і середніх навчальних закладах республіки вести навчання українською мовою, а в державних і громадських установах усі справи вести українською мовою.',
      markers: ['вести навчання українською мовою', 'усі справи вести українською мовою'],
      question: 'Проти якої державної політики в УРСР спрямоване це звернення науковців?',
      options: [
        'Політики коренізації (українізації) 1920-х років',
        'Шкільної реформи 1958 року та посилення русифікації',
        'Запровадження обов’язкового вивчення іноземних мов у вишах',
        'Ліквідації мережі вечірніх шкіл для робітничої молоді',
      ],
      correct: 1,
      nmtTip:
        'Прямі вимоги «вести навчання українською мовою» та «усі справи вести українською мовою» у 1963 р. — це реакція інтелігенції на посилення русифікації після шкільної реформи 1958–1959 рр.',
    },
    {
      id: 'md5',
      sourceLabel: 'З листа Управління охорони військових і державних таємниць (цензури) УРСР, 5 лютого 1958 року',
      excerpt:
        "Протягом року працівники управління здійснили значну кількість перевірок видань і театральних постановок. Втручань політико-ідеологічного характеру зафіксовано 489; зокрема, на прохання контрольних органів з репертуару вилучена й не допущена до сцени п'єса І. Микитенка.",
      markers: ['Втручань політико-ідеологічного характеру', '489', "п'єса І. Микитенка"],
      question: 'Яку характерну рису доби «відлиги» доводить наведений архівний документ?',
      options: [
        'Повне скасування цензури після XX з’їзду КПРС',
        'Обмеженість і непослідовність лібералізації, збереження партійно-державної цензури',
        'Перехід театрів і видавництв у приватну власність',
        'Вільну публікацію всіх творів «розстріляного відродження» без погодження',
      ],
      correct: 1,
      nmtTip:
        'Словосполучення «Втручань політико-ідеологічного характеру», конкретна цифра «489» та заборона «п\'єса І. Микитенка» у 1958 р. підкреслюють, що «відлига» була непослідовною, а цензура залишалася чинною.',
    },
  ],
};

export const BUILTIN_MARKER_PACKS = [VIDLYHA_MARKER_PACK];

/** Перетворює JSON-пакет marker_detector у запис реєстру розминок */
export function markerPackToWarmupEntry(pack) {
  const meta = pack?.meta || {};
  const items = Array.isArray(pack?.items) ? pack.items : [];
  const minutes = Number(meta.estimated_minutes) > 0 ? Number(meta.estimated_minutes) : 5;
  return {
    id: String(meta.id || ''),
    type: 'marker_detector',
    subject: meta.subject || 'Історія України',
    grade: Number(meta.grade) || 11,
    paragraph: 'НМТ-Детектор',
    title: meta.title || String(meta.id || 'НМТ-Детектор'),
    subtitle: `${items.length} історичних джерел із підсвіткою маркерних слів`,
    duration: `${minutes} хв`,
    exercisesCount: items.length,
    pack,
  };
}

/** Перетворює JSON-пакет visual_sniper у запис реєстру розминок */
export function visualSniperPackToWarmupEntry(pack) {
  const meta = pack?.meta || {};
  const items = Array.isArray(pack?.items) ? pack.items : [];
  const minutes = Number(meta.estimated_minutes) > 0 ? Number(meta.estimated_minutes) : 4;
  const limitSec = Number(meta.timeLimitSec) >= 3 ? Math.round(Number(meta.timeLimitSec)) : 10;
  return {
    id: String(meta.id || ''),
    type: 'visual_sniper',
    subject: meta.subject || 'Історія України',
    grade: Number(meta.grade) || 11,
    paragraph: 'НМТ-Снайпер',
    title: meta.title || String(meta.id || 'НМТ-Снайпер'),
    subtitle: `${items.length} візуальних завдань по ${limitSec} с`,
    duration: `${minutes} хв`,
    exercisesCount: items.length,
    pack,
  };
}

/** Перетворює JSON-пакет logic_pairs у запис реєстру розминок */
export function logicPairsPackToWarmupEntry(pack) {
  const meta = pack?.meta || {};
  const rounds = Array.isArray(pack?.rounds) ? pack.rounds : [];
  const minutes = Number(meta.estimated_minutes) > 0 ? Number(meta.estimated_minutes) : 4;
  return {
    id: String(meta.id || ''),
    type: 'logic_pairs',
    subject: meta.subject || 'Історія України',
    grade: Number(meta.grade) || 11,
    paragraph: 'Логічні пари 4×4',
    title: meta.title || String(meta.id || 'Логічні пари 4×4'),
    subtitle: `${rounds.length} раунди на встановлення відповідності`,
    duration: `${minutes} хв`,
    exercisesCount: rounds.length,
    pack,
  };
}

const DYNAMIC_WARMUP_TYPES = new Set(['marker_detector', 'visual_sniper', 'logic_pairs']);

/** Завантажує динамічно імпортовані пакети marker_detector та visual_sniper із clio_lesson_packs */
export async function fetchDynamicMarkerWarmups(grade = null) {
  try {
    const { data, error } = await supabase
      .from('clio_lesson_packs')
      .select('topic_id, title, grade, subject, pack_json');
    if (error || !Array.isArray(data)) return [];

    const targetGrade =
      grade !== null && grade !== undefined && Number.isFinite(Number(grade))
        ? Number(grade)
        : null;

    return data
      .filter((row) => DYNAMIC_WARMUP_TYPES.has(row?.pack_json?.meta?.type))
      .map((row) => {
        const pack = row.pack_json;
        const normalizedPack = {
          ...pack,
          meta: {
            ...pack.meta,
            id: pack.meta.id || row.topic_id,
            title: pack.meta.title || row.title,
            grade: pack.meta.grade ?? row.grade,
            subject: pack.meta.subject || row.subject,
          },
        };
        if (normalizedPack.meta.type === 'visual_sniper') {
          return visualSniperPackToWarmupEntry(normalizedPack);
        }
        if (normalizedPack.meta.type === 'logic_pairs') {
          return logicPairsPackToWarmupEntry(normalizedPack);
        }
        return markerPackToWarmupEntry(normalizedPack);
      })
      .filter((entry) => entry.id && (targetGrade === null || matchesGrade(entry, targetGrade)));
  } catch {
    return [];
  }
}

/** Знаходить пакет marker_detector або visual_sniper за id (спершу в Supabase, потім у вбудованих) */
export async function fetchMarkerDetectorPackById(id) {
  if (!id) return null;
  const targetId = String(id).trim();
  try {
    const { data, error } = await supabase
      .from('clio_lesson_packs')
      .select('topic_id, title, grade, subject, pack_json')
      .eq('topic_id', targetId)
      .maybeSingle();

    if (!error && DYNAMIC_WARMUP_TYPES.has(data?.pack_json?.meta?.type)) {
      const pack = data.pack_json;
      return {
        ...pack,
        meta: {
          ...pack.meta,
          id: pack.meta.id || data.topic_id,
          title: pack.meta.title || data.title,
          grade: pack.meta.grade ?? data.grade,
          subject: pack.meta.subject || data.subject,
        },
      };
    }
  } catch {
    // Фолбек на вбудований масив нижче
  }
  return BUILTIN_MARKER_PACKS.find((p) => p.meta.id === targetId) || null;
}
