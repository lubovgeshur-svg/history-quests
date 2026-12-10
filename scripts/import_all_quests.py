# Генерує SQL-файл seed_all_quests.sql для всіх HTML-квестів із папки history-platform
import json, re, pathlib

ROOT = pathlib.Path(r'D:\LH_Завантаження\2026_27\Експерименти\history-platform')
OUT = ROOT / 'quest-app' / 'supabase' / 'seed_all_quests.sql'

QUESTS = [
    {
        'file': '5klas.html',
        'slug': 'h5-lab-of-time',
        'title': 'Лабораторія часу',
        'grade': 5,
        'subject': 'Вступ до історії України та громадянської освіти',
        'description': 'Інтерактивний квест 5 класу (§ 1–7): історичний час, джерела, історична карта та перші дослідження.',
        'textbook': '§ 1–7',
    },
    {
        'file': '6klas_dis_kvest..html',
        'slug': 'h6-expedition-antiquity',
        'title': 'Експедиція в давнину',
        'grade': 6,
        'subject': 'Досліджуємо історію і суспільство',
        'description': 'Інтерактивний квест 6 класу (§ 1–9): первісне суспільство, давні цивілізації та джерела.',
        'textbook': '§ 1–9',
    },
    {
        'file': '7klas_istoriya_kvest.html',
        'slug': 'u7-chronicle-rus',
        'title': 'Літопис Русі',
        'grade': 7,
        'subject': 'Історія України',
        'description': 'Інтерактивний квест 7 класу (Вступ, § 1–6): становлення та розквіт Русі-України.',
        'textbook': 'Вступ, § 1–6',
    },
    {
        'file': '7klas_vsesvitnya_kvest.html',
        'slug': 'w7-middle-ages',
        'title': 'Хроніки Середньовіччя',
        'grade': 7,
        'subject': 'Всесвітня історія',
        'description': 'Інтерактивний квест 7 класу (§ 1–7): народження середньовічної Європи, імперії та суспільство.',
        'textbook': '§ 1–7',
    },
    {
        'file': '8_1_10.html',
        'slug': 'w8-age-of-discovery',
        'title': 'Епоха відкриттів',
        'grade': 8,
        'subject': 'Всесвітня історія',
        'description': 'Інтерактивний квест 8 класу (Вступ, § 1–10): Великі географічні відкриття, Відродження та Реформація.',
        'textbook': 'Вступ, § 1–10',
    },
    {
        'file': '8klas_istoriya_kvest.html',
        'slug': 'u8-cossack-era',
        'title': 'Козацька доба',
        'grade': 8,
        'subject': 'Історія України',
        'description': 'Інтерактивний квест 8 класу (§ 1–12): українські землі у XVI — першій половині XVII ст., виникнення козацтва.',
        'textbook': '§ 1–12',
    },
    {
        'file': '9klas_istoriya_ukrainy_kvest.html',
        'slug': 'u9-long-19th',
        'title': 'Довге ХІХ століття',
        'grade': 9,
        'subject': 'Історія України',
        'description': 'Інтерактивний квест 9 класу (НУШ, § 1–12): українські землі у складі імперій у XIX столітті.',
        'textbook': '§ 1–12',
    },
]

def parse_js(s, i):
    def ws(i):
        while i < len(s):
            if s[i] in ' \t\r\n':
                i += 1
            elif s[i:i+2] == '//':
                i = s.find('\n', i)
                if i == -1: return len(s)
            else:
                break
        return i
    i = ws(i); c = s[i]
    if c == '{':
        obj = {}; i += 1
        while True:
            i = ws(i)
            if s[i] == '}': return obj, i + 1
            if s[i] in "'\"": key, i = parse_js(s, i)
            else:
                m = re.match(r'[A-Za-z0-9_]+', s[i:]); key = m.group(0); i += len(key)
            i = ws(i); assert s[i] == ':', f'Expected : at {s[i:i+20]}'; i += 1
            val, i = parse_js(s, i); obj[str(key)] = val
            i = ws(i)
            if s[i] == ',': i += 1
    if c == '[':
        arr = []; i += 1
        while True:
            i = ws(i)
            if s[i] == ']': return arr, i + 1
            val, i = parse_js(s, i); arr.append(val); i = ws(i)
            if s[i] == ',': i += 1
    if c in "'\"`":
        q = c; i += 1; buf = []
        while s[i] != q:
            if s[i] == '\\':
                nxt = s[i + 1]
                buf.append({'n': '\n', 'r': '\r', 't': '\t'}.get(nxt, nxt))
                i += 2
            else:
                buf.append(s[i]); i += 1
        return ''.join(buf), i + 1
    m = re.match(r'-?\d+(\.\d+)?|true|false|null', s[i:])
    assert m, f'Unexpected token at {s[i:i+30]}'
    t = m.group(0); i += len(t)
    return json.loads(t), i

def grab(src, name):
    m = re.search(rf'const\s+{name}\s*=\s*', src)
    assert m, f'Not found: {name}'
    return parse_js(src, m.end())[0]

def lit(v):
    if v is None: return 'null'
    return "'" + str(v).replace("'", "''") + "'"

def js(v):
    return lit(json.dumps(v, ensure_ascii=False)) + '::jsonb'

blocks = [
    '-- Пакетний імпорт 7 квестів (5–9 класи) із ваших HTML-файлів.',
    '-- Запускати у Supabase SQL Editor. Безпечно запускати повторно (перезаписує квести за slug).',
]

total_all = 0
for cfg in QUESTS:
    src = (ROOT / cfg['file']).read_text(encoding='utf-8')
    T1 = grab(src, 'TRACK1_SETS')
    T2 = grab(src, 'TRACK2_SETS')
    T3 = grab(src, 'TRACK3_CASES')
    SV = grab(src, 'SUMMATIVE_VARIANTS')

    rows = []
    def add(module, stage, variant, pos, qtype, text, options, correct, expl=None, hint=None, ref=None, extra=None):
        rows.append(
            f"(v_quest, '{module}', '{stage}', {variant}, {pos}, '{qtype}', {lit(text)}, {js(options)}, {js(correct)}, {lit(expl)}, {lit(hint)}, {lit(ref)}, {js(extra or {})})"
        )

    for var, items in T1.items():
        for p, q in enumerate(items, 1):
            add('ГР1', 'practice', int(var), p, 'single_choice', q['q'], q['options'], q['correct'],
                q.get('hint'), None, q.get('ref'), {'legacy_id': q.get('id')})

    for var, items in T2.items():
        for p, q in enumerate(items, 1):
            add('ГР2', 'practice', int(var), p, 'fact_check', q['text'], q.get('fixes') or [],
                {'is_fake': q['isFake'], 'fix': q.get('correctFix', -1)}, q.get('insight') or q.get('correction'), None, q.get('ref'), {'legacy_id': q.get('id')})

    for p, c in enumerate(T3, 1):
        if 'questions' in c:
            q1 = c['questions'][0]
            q2 = c['questions'][1] if len(c['questions']) > 1 else None
            extra = {
                'legacy_id': c.get('id'),
                'title': c.get('title'),
                'short_title': c.get('badge') or c.get('shortTitle'),
                'source': c.get('story') or c.get('source'),
                'case_mode': 'two_tests' if q2 else 'one_test',
            }
            if q2:
                extra['q2_text'] = q2['q']
                extra['q2_options'] = q2['options']
                extra['q2_insight'] = q2.get('insight')
                correct_val = {'q1': q1['correct'], 'q2': q2['correct']}
            else:
                correct_val = q1['correct']
            add('ГР3', 'practice', 1, p, 'case', q1['q'], q1['options'], correct_val, q1.get('insight'), None, c.get('badge') or c.get('ref'), extra)
        else:
            add('ГР3', 'practice', 1, p, 'case', c['q1'], c['q1Options'], c['q1Correct'], c.get('modelAnswer'), None, c.get('ref'), {
                'legacy_id': c.get('id'),
                'title': c.get('title'),
                'short_title': c.get('shortTitle'),
                'source': c.get('source'),
                'open_prompt': c.get('q2Prompt'),
                'open_keywords': c.get('q2Keywords', []),
                'model_answer': c.get('modelAnswer'),
            })

    for var, v in SV.items():
        vi = int(var); p = 0
        for it in v['block1Items']:
            p += 1
            add('ГР1', 'summative', vi, p, 'term_match', it['situation'], v['block1Terms'], it['answer'], it.get('insight'), None, None, {'block': 1})
        p += 1
        labels = {d['id']: d['label'] for d in v['block2Correct']}
        add('ГР1', 'summative', vi, p, 'ordering', 'Розташуй події в хронологічній послідовності',
            [{'id': k, 'label': labels[k]} for k in v['block2InitialOrder']], [d['id'] for d in v['block2Correct']],
            None, None, None, {'block': 2})
        for it in v['block3Items']:
            p += 1
            add('ГР2', 'summative', vi, p, 'fact_check', it['text'], it.get('fixes') or [],
                {'is_fake': it['isFake'], 'fix': it.get('correctFix', -1)}, it.get('insight') or it.get('correction'), None, None, {'block': 3, 'legacy_id': it.get('id')})
        for c in v['block4Cases']:
            p += 1
            prompt = c.get('prompt') or c.get('q') or c.get('question') or c.get('text')
            add('ГР3', 'summative', vi, p, 'single_choice', prompt, c['options'], c['correct'], c.get('insight'), None, None, {'block': 4, 'points': 2})

    settings = {
        'attempts': 2,
        'retry_bonus': 1,
        'textbook': cfg['textbook'],
        'modules': {'ГР1': 'Час і простір', 'ГР2': 'Фактчекінг джерел', 'ГР3': 'Історичні кейси'},
        'scale': {'1-3': '0–6', '4-6': '7–12', '7-9': '13–18', '10-12': '19–24'},
    }

    blocks.append(f"""
do $$
declare v_quest uuid;
begin
  delete from public.quests where slug = {lit(cfg['slug'])};
  insert into public.quests (slug, title, grade, subject, description, cover_url, is_active, settings)
  values ({lit(cfg['slug'])}, {lit(cfg['title'])}, {cfg['grade']}, {lit(cfg['subject'])},
          {lit(cfg['description'])}, null, true, {js(settings)})
  returning id into v_quest;

  insert into public.questions (quest_id, module, stage, variant, position, question_type, question_text, options, correct_answer, explanation, hint, source_ref, extra) values
  {(',' + chr(10) + '  ').join(rows)};
end $$;""")
    total_all += len(rows)
    print(f"{cfg['grade']} кл. | {cfg['subject']} | {cfg['title']} -> {len(rows)} питань")

blocks.append("""
-- Перевірка: список усіх квестів у базі та кількість питань у кожному
select k.grade as "Клас", k.subject as "Предмет", k.title as "Квест", count(q.id) as "Питань"
from public.quests k
left join public.questions q on q.quest_id = k.id
group by k.id, k.grade, k.subject, k.title
order by k.grade, k.subject;
""")

OUT.write_text('\n'.join(blocks), encoding='utf-8')
print(f'TOTAL: {total_all} питань у 7 квестах -> {OUT.name} ({OUT.stat().st_size // 1024} KB)')
