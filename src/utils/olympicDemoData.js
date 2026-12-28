// Реалістичні українські демо-дані для перевірки всіх 5 актів «Олімпійського Фіналу»

export const OLYMPIC_DEMO_DATA = {
  title: 'Доба «відлиги» в Україні (1953–1964 рр.)',
  subtitle: '11 клас · Історія України',
  variant: 'projector',
  classStats: {
    totalElevation: 3840,
    accuracyPercent: 86,
    participantsLabel: '5 команд · 24 учні',
  },
  podium: [
    {
      rank: 1,
      name: 'Команда «Шістдесятники»',
      scoreLabel: '+1 280 м',
      highlight: '0 помилок у хронології та документах',
    },
    {
      rank: 2,
      name: 'Команда «Вартові Часу»',
      scoreLabel: '+1 120 м',
      highlight: 'Найшвидше впізнали всі портрети доби',
    },
    {
      rank: 3,
      name: 'Команда «Кобзарів Слід»',
      scoreLabel: '+960 м',
      highlight: 'Повна точність у раунді фактчекінгу',
    },
  ],
  nominations: [
    {
      id: 'n1',
      title: 'Залізна точність',
      winnerName: 'Олена Коваленко',
      metric: '12 / 12 без жодної помилки',
      icon: 'target',
      accent: 'emerald',
    },
    {
      id: 'n2',
      title: 'Прорив дня',
      winnerName: 'Максим Бондаренко',
      metric: '+4 бали порівняно з минулою темою',
      icon: 'trending',
      accent: 'sky',
    },
    {
      id: 'n3',
      title: 'Незламна серія',
      winnerName: 'Софія Мельник',
      metric: '9 точних відповідей підряд',
      icon: 'flame',
      accent: 'amber',
    },
    {
      id: 'n4',
      title: 'Око Снайпера',
      winnerName: 'Данило Ткаченко',
      metric: 'Середній час у візуалі — 3,2 с',
      icon: 'eye',
      accent: 'violet',
    },
    {
      id: 'n5',
      title: 'Чистий розум',
      winnerName: 'Ірина Савченко',
      metric: '0 перемикань вкладок за всю гру',
      icon: 'shield',
      accent: 'emerald',
    },
    {
      id: 'n6',
      title: 'Рятівник експедиції',
      winnerName: 'Артем Поліщук',
      metric: 'Розв’язав вирішальний кейс команди',
      icon: 'handshake',
      accent: 'amber',
    },
  ],
  pedagogySummary: {
    strongest: {
      label: 'Входження Кримської області до складу УРСР (1954 р.)',
      stat: '96% правильних відповідей класу',
    },
    hardestBoss: {
      question: 'Чому шкільна реформа 1958 р. вважається проявом посилення русифікації в УРСР?',
      answer: 'Право батьків обирати мову навчання на практиці дозволяло відмовлятися від вивчення української мови як обов’язкової.',
      memoryAnchor: '1958 р. — «вибір мови» став тихим механізмом скорочення україномовних шкіл.',
    },
  },
  personalSummary: {
    studentName: 'Олена Коваленко',
    grade12: 12,
    elevationEarned: 340,
    medalTitle: 'Залізна точність',
  },
};
