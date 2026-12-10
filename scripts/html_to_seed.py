# Генерує seed_quest_9klas.sql з даних HTML-квесту
import json, re, sys, pathlib

src = pathlib.Path(sys.argv[1]).read_text(encoding='utf-8')
out = pathlib.Path(sys.argv[2])

def grab(name):
    i = src.index(f'const {name} = ') + len(f'const {name} = ')
    return parse_js(src, i)[0]

def parse_js(s, i):
    def ws(i):
        while s[i] in ' \t\r\n': i += 1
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
            i = ws(i); assert s[i] == ':'; i += 1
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
            if s[i] == '\\': buf.append(s[i + 1]); i += 2
            else: buf.append(s[i]); i += 1
        return ''.join(buf), i + 1
    m = re.match(r'-?\d+(\.\d+)?|true|false|null', s[i:])
    t = m.group(0); i += len(t)
    return json.loads(t), i

T1 = grab('TRACK1_SETS'); T2 = grab('TRACK2_SETS'); T3 = grab('TRACK3_CASES'); SV = grab('SUMMATIVE_VARIANTS')

def lit(v):
    if v is None: return 'null'
    return "'" + str(v).replace("'", "''") + "'"
def js(v): return lit(json.dumps(v, ensure_ascii=False)) + '::jsonb'

rows = []
def add(module, stage, variant, pos, qtype, text, options, correct, expl=None, hint=None, ref=None, extra=None):
    rows.append(f"(v_quest, '{module}', '{stage}', {variant}, {pos}, '{qtype}', {lit(text)}, {js(options)}, {js(correct)}, {lit(expl)}, {lit(hint)}, {lit(ref)}, {js(extra or {})})")

# ГР1 — тест «Час і простір», 2 спроби по 10 питань
for var, items in T1.items():
    for p, q in enumerate(items, 1):
        add('ГР1', 'practice', int(var), p, 'single_choice', q['q'], q['options'], q['correct'],
            q['hint'], None, q['ref'], {'legacy_id': q['id']})
# ГР2 — фактчекінг, 2 спроби по 8 тверджень
for var, items in T2.items():
    for p, q in enumerate(items, 1):
        add('ГР2', 'practice', int(var), p, 'fact_check', q['text'], q['fixes'],
            {'is_fake': q['isFake'], 'fix': q['correctFix']}, q['insight'], None, q.get('ref'), {'legacy_id': q['id']})
# ГР3 — історичні кейси
for p, c in enumerate(T3, 1):
    add('ГР3', 'practice', 1, p, 'case', c['q1'], c['q1Options'], c['q1Correct'], c['modelAnswer'], None, c['ref'],
        {'legacy_id': c['id'], 'title': c['title'], 'short_title': c['shortTitle'], 'source': c['source'],
         'open_prompt': c['q2Prompt'], 'open_keywords': c['q2Keywords'], 'model_answer': c['modelAnswer']})
# Підсумкова робота — 3 варіанти × 4 блоки (24 бали)
for var, v in SV.items():
    vi = int(var); p = 0
    for it in v['block1Items']:
        p += 1; add('ГР1', 'summative', vi, p, 'term_match', it['situation'], v['block1Terms'], it['answer'], it['insight'], None, None, {'block': 1})
    p += 1
    labels = {d['id']: d['label'] for d in v['block2Correct']}
    add('ГР1', 'summative', vi, p, 'ordering', 'Розташуй події в хронологічній послідовності',
        [{'id': k, 'label': labels[k]} for k in v['block2InitialOrder']], [d['id'] for d in v['block2Correct']],
        None, None, None, {'block': 2})
    for it in v['block3Items']:
        p += 1; add('ГР2', 'summative', vi, p, 'fact_check', it['text'], it['fixes'],
                    {'is_fake': it['isFake'], 'fix': it['correctFix']}, it['insight'], None, None, {'block': 3, 'legacy_id': it['id']})
    for c in v['block4Cases']:
        p += 1; add('ГР3', 'summative', vi, p, 'single_choice', c['prompt'], c['options'], c['correct'], c['insight'], None, None, {'block': 4, 'points': 2})

settings = {'attempts': 2, 'retry_bonus': 1, 'textbook': 'Вступ, § 1–8', 'deadline_note': 'До 15 грудня',
            'modules': {'ГР1': 'Час і простір', 'ГР2': 'Фактчекінг джерел', 'ГР3': 'Історичні кейси'},
            'scale': {'1-3': '0–6', '4-6': '7–12', '7-9': '13–18', '10-12': '19–24'}}

sql = f"""-- Перший квест: «Епоха революцій і націй» (9 клас, Всесвітня історія)
-- Згенеровано автоматично з 9klas_vsesvitnya_kvest.html. Запускати ПІСЛЯ database.sql.
do $$
declare v_quest uuid;
begin
  delete from public.quests where slug = 'w9-revolutions-nations';
  insert into public.quests (slug, title, grade, subject, description, cover_url, is_active, settings)
  values ('w9-revolutions-nations', 'Епоха революцій і націй', 9, 'Всесвітня історія',
          'Вступ, § 1–8: Французька революція, Наполеон, Віденський конгрес, індустріалізація, ідеології, Велика Британія, Франція, «Весна народів», Рисорджименто.',
          null, true, {js(settings)})
  returning id into v_quest;

  insert into public.questions (quest_id, module, stage, variant, position, question_type, question_text, options, correct_answer, explanation, hint, source_ref, extra) values
  {(','+chr(10)+'  ').join(rows)};
end $$;

select stage, module, count(*) from public.questions q join public.quests k on k.id = q.quest_id
where k.slug = 'w9-revolutions-nations' group by 1, 2 order by 1, 2;
"""
out.write_text(sql, encoding='utf-8')
print(len(rows), 'questions')
