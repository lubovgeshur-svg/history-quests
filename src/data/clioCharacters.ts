export type CharacterCategory =
  | 'Український Пантеон'
  | 'Світові Мислителі й Митці'
  | 'Громадянська освіта'
  | 'Інкогніто';

export interface ClioCharacter {
  id: string;
  name: string;
  category: CharacterCategory;
  motto: string;
  spritePath: string;
  fallbackEmoji: string;
}

export const CHARACTER_CATEGORIES: CharacterCategory[] = [
  'Український Пантеон',
  'Світові Мислителі й Митці',
  'Громадянська освіта',
  'Інкогніто',
];

export const CLIO_CHARACTERS: ClioCharacter[] = [
  // 1. Український Пантеон
  {
    id: 'skovoroda',
    name: 'Григорій Сковорода',
    category: 'Український Пантеон',
    motto: 'Світ ловив мене, та не спіймав — зате я спіймав істину!',
    spritePath: '/clio-world/characters/skovoroda.png',
    fallbackEmoji: '🪕',
  },
  {
    id: 'olha',
    name: 'Княгиня Ольга',
    category: 'Український Пантеон',
    motto: 'Мудра дипломатія й порядок сильніші за будь-який меч.',
    spritePath: '/clio-world/characters/olha.png',
    fallbackEmoji: '👑',
  },
  {
    id: 'kozak',
    name: 'Запорозький Козак',
    category: 'Український Пантеон',
    motto: 'Де козак — там і воля, гострий розум та вірне плече!',
    spritePath: '/clio-world/characters/kozak.png',
    fallbackEmoji: '⚔️',
  },
  {
    id: 'lesya',
    name: 'Леся Українка',
    category: 'Український Пантеон',
    motto: 'Contra spem spero! Без надії сподіваюсь і йду вгору.',
    spritePath: '/clio-world/characters/lesya.png',
    fallbackEmoji: '🌿',
  },
  {
    id: 'shevchenko',
    name: 'Тарас Шевченко',
    category: 'Український Пантеон',
    motto: 'Учітеся, читайте, і чужому научайтесь, й свого не цурайтесь!',
    spritePath: '/clio-world/characters/shevchenko.png',
    fallbackEmoji: '📖',
  },
  {
    id: 'orlyk',
    name: 'Пилип Орлик',
    category: 'Український Пантеон',
    motto: 'Закон і права людини — фундамент вільної держави ще з 1710 року.',
    spritePath: '/clio-world/characters/orlyk.png',
    fallbackEmoji: '📜',
  },

  // 2. Світові Мислителі й Митці
  {
    id: 'socrates',
    name: 'Сократ',
    category: 'Світові Мислителі й Митці',
    motto: 'Я знаю, що нічого не знаю — отже, час ставити влучні запитання!',
    spritePath: '/clio-world/characters/socrates.png',
    fallbackEmoji: '🏛️',
  },
  {
    id: 'davinci',
    name: 'Леонардо да Вінчі',
    category: 'Світові Мислителі й Митці',
    motto: 'Допитливість — крила, які піднімають вище за будь-яку вершину.',
    spritePath: '/clio-world/characters/davinci.png',
    fallbackEmoji: '🎨',
  },
  {
    id: 'cleopatra',
    name: 'Клеопатра',
    category: 'Світові Мислителі й Митці',
    motto: 'Знання дев’яти мов і гостра стратегія відкривають усі двері.',
    spritePath: '/clio-world/characters/cleopatra.png',
    fallbackEmoji: '🐍',
  },
  {
    id: 'themis',
    name: 'Феміда',
    category: 'Світові Мислителі й Митці',
    motto: 'Зважую факти без упереджень — істина любить точність.',
    spritePath: '/clio-world/characters/themis.png',
    fallbackEmoji: '⚖️',
  },

  // 3. Громадянська освіта
  {
    id: 'factchecker',
    name: 'Фактчекер',
    category: 'Громадянська освіта',
    motto: 'Жоден фейк не пройде повз мою лупу й першоджерела!',
    spritePath: '/clio-world/characters/factchecker.png',
    fallbackEmoji: '🔍',
  },
  {
    id: 'volunteer',
    name: 'Волонтер',
    category: 'Громадянська освіта',
    motto: 'Сила громади — у взаємодопомозі та щоденних добрих діях.',
    spritePath: '/clio-world/characters/volunteer.png',
    fallbackEmoji: '🤝',
  },

  // 4. Інкогніто
  {
    id: 'incognito_woman',
    name: 'Мандрівниця Інкогніто',
    category: 'Інкогніто',
    motto: 'Історія ховає свої секрети для тих, хто вміє уважно слухати.',
    spritePath: '/clio-world/characters/incognito_woman.png',
    fallbackEmoji: '🧥',
  },
  {
    id: 'incognito_lantern',
    name: 'Хранитель Ліхтаря',
    category: 'Інкогніто',
    motto: 'Навіть маленький ліхтар розганяє темряву забутих століть.',
    spritePath: '/clio-world/characters/incognito_lantern.png',
    fallbackEmoji: '🏮',
  },
  {
    id: 'incognito_chronicler',
    name: 'Таємний Літописець',
    category: 'Інкогніто',
    motto: 'Кожен твій крок записується золотим чорнилом у літопис.',
    spritePath: '/clio-world/characters/incognito_chronicler.png',
    fallbackEmoji: '🪶',
  },
  {
    id: 'incognito_pathfinder',
    name: 'Слідопит Часу',
    category: 'Інкогніто',
    motto: 'Компас завжди вказує на нове відкриття!',
    spritePath: '/clio-world/characters/incognito_pathfinder.png',
    fallbackEmoji: '🧭',
  },
];

export const DEFAULT_AVATAR_ID = 'incognito_pathfinder';

export function getCharacterById(id?: string | null): ClioCharacter {
  return (
    CLIO_CHARACTERS.find((c) => c.id === id) ||
    CLIO_CHARACTERS.find((c) => c.id === DEFAULT_AVATAR_ID) ||
    CLIO_CHARACTERS[0]
  );
}
