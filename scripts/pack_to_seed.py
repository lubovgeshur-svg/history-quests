#!/usr/bin/env python3
"""Генерує ідемпотентний Supabase SQL seed-файл із JSON-пакета квесту."""
import json
import pathlib
import sys


def lit(v):
    if v is None:
        return 'null'
    return "'" + str(v).replace("'", "''") + "'"


def js(v):
    return lit(json.dumps(v, ensure_ascii=False)) + '::jsonb'


def generate_seed(pack_path: pathlib.Path, out_path: pathlib.Path):
    pack = json.loads(pack_path.read_text(encoding='utf-8'))
    meta = pack['meta']
    t1 = pack['track1_gr1_time_space']
    t2 = pack['track2_gr2_factcheck']
    t3 = pack['track3_gr3_cases']
    sv = pack['summative_variants']

    rows = []

    def add(module, stage, variant, pos, qtype, text, options, correct,
            expl=None, hint=None, ref=None, extra=None):
        rows.append(
            f"  (v_quest, {lit(module)}, {lit(stage)}, {variant}, {pos}, {lit(qtype)}, "
            f"{lit(text)}, {js(options)}, {js(correct)}, {lit(expl)}, {lit(hint)}, "
            f"{lit(ref)}, {js(extra or {})})"
        )

    # Track 1 (ГР1) — 2 спроби × 10 запитань
    for var in sorted(t1['sets'].keys(), key=int):
        for p, q in enumerate(t1['sets'][var], 1):
            add(
                'ГР1', 'practice', int(var), p, 'single_choice',
                q['q'], q['options'], q['correct'],
                q.get('hint'), q.get('hint'), q.get('ref'),
                {'legacy_id': q.get('id')}
            )

    # Track 2 (ГР2) — 2 спроби × 8 тверджень (4 правди + 4 фейки)
    for var in sorted(t2['sets'].keys(), key=int):
        for p, q in enumerate(t2['sets'][var], 1):
            add(
                'ГР2', 'practice', int(var), p, 'fact_check',
                q['text'], q.get('fixes') or [],
                {'is_fake': q['isFake'], 'fix': q.get('correctFix', -1)},
                q.get('insight'), None, q.get('ref'),
                {'legacy_id': q.get('id')}
            )

    # Track 3 (ГР3) — 4 аналітичні кейси × 2 запитання
    for p, c in enumerate(t3['cases'], 1):
        q1 = c['questions'][0]
        q2 = c['questions'][1] if len(c['questions']) > 1 else None
        extra = {
            'legacy_id': c.get('id'),
            'title': c.get('title'),
            'short_title': c.get('badge'),
            'source': c.get('story'),
            'case_mode': 'two_tests' if q2 else 'one_test',
        }
        if q2:
            extra['q2_text'] = q2['q']
            extra['q2_options'] = q2['options']
            extra['q2_insight'] = q2.get('insight')
            correct_val = {'q1': q1['correct'], 'q2': q2['correct']}
        else:
            correct_val = q1['correct']
        add(
            'ГР3', 'practice', 1, p, 'case',
            q1['q'], q1['options'], correct_val,
            q1.get('insight'), None, c.get('badge'), extra
        )

    # Summative — 5 варіантів × 4 блоки (15 записів на варіант, 24 бали)
    for var in sorted(sv['variants'].keys(), key=int):
        v = sv['variants'][var]
        vi = int(var)
        p = 0
        for it in v['block1Items']:
            p += 1
            add(
                'ГР1', 'summative', vi, p, 'term_match',
                it['situation'], v['block1Terms'], it['answer'],
                it.get('insight'), None, None, {'block': 1}
            )
        p += 1
        labels = {d['id']: d['label'] for d in v['block2Correct']}
        add(
            'ГР1', 'summative', vi, p, 'ordering',
            'Розташуй події в хронологічній послідовності',
            [{'id': k, 'label': labels[k]} for k in v['block2InitialOrder']],
            [d['id'] for d in v['block2Correct']],
            None, None, None, {'block': 2}
        )
        for it in v['block3Items']:
            p += 1
            add(
                'ГР2', 'summative', vi, p, 'fact_check',
                it['text'], it.get('fixes') or [],
                {'is_fake': it['isFake'], 'fix': it.get('correctFix', -1)},
                it.get('insight'), None, None,
                {'block': 3, 'legacy_id': it.get('id')}
            )
        for c in v['block4Cases']:
            p += 1
            add(
                'ГР3', 'summative', vi, p, 'single_choice',
                c['prompt'], c['options'], c['correct'],
                c.get('insight'), None, None,
                {'block': 4, 'points': 2, 'title': c.get('title'), 'legacy_id': c.get('id')}
            )

    settings = {
        'attempts': 2,
        'retry_bonus': 1,
        'semester': meta.get('semester', 1),
        'textbook': 'Розділи І–ІІ (§2–9)',
        'subtitle': meta.get('subtitle'),
        'sections': meta.get('sections', []),
        'modules': {
            'ГР1': 'Час, простір і логіка подій',
            'ГР2': 'Фактчекінг і джерельна критика',
            'ГР3': 'Аналітичні кейси й робота з джерелами',
        },
        'module_subtitles': {
            'ГР1': '10 запитань • 2 спроби (+1 бонус)',
            'ГР2': 'Знайди 4 фейки з 8 • 2 спроби',
            'ГР3': '4 кейси × 2 запитання • робота з джерелами',
            'summative': '5 варіантів • 4 блоки (24 бали) + рефлексія',
        },
        'module_descriptions': {
            'ГР1': t1.get('description'),
            'ГР2': t2.get('description'),
            'ГР3': t3.get('description'),
            'summative': sv.get('description'),
        },
        'reflection_prompts': sv.get('reflectionPrompts', []),
        'scale': {'1-3': '0–6', '4-6': '7–12', '7-9': '13–18', '10-12': '19–24'},
    }

    description = f"{meta['subtitle']}. Розділ І: Україна в роки Першої світової війни; Розділ ІІ: Початок Української революції."

    sql = f"""-- =====================================================================
-- Квест 10 класу: «{meta['title']}» ({meta['subject']}, Розділи І–ІІ, §2–9)
-- Згенеровано з {pack_path.name}.
-- Ідемпотентний скрипт: безпечно запускати повторно у Supabase SQL Editor
-- (оновлює лише квест зі slug = '{meta['id']}', не зачіпаючи інші класи).
-- =====================================================================
do $$
declare
  v_quest uuid;
begin
  insert into public.quests (slug, title, grade, subject, description, cover_url, is_active, settings)
  values (
    {lit(meta['id'])},
    {lit(meta['title'])},
    {meta['grade']},
    {lit(meta['subject'])},
    {lit(description)},
    null,
    true,
    {js(settings)}
  )
  on conflict (slug) do update set
    title       = excluded.title,
    grade       = excluded.grade,
    subject     = excluded.subject,
    description = excluded.description,
    is_active   = excluded.is_active,
    settings    = excluded.settings
  returning id into v_quest;

  -- Перезаписуємо питання саме цього квесту (спроби учнів у public.attempts зберігаються!)
  delete from public.questions where quest_id = v_quest;

  insert into public.questions (
    quest_id, module, stage, variant, position, question_type,
    question_text, options, correct_answer, explanation, hint, source_ref, extra
  ) values
{(',' + chr(10)).join(rows)};
end $$;

-- Перевірка: кількість питань по модулях та варіантах для 10 класу
select
  k.grade as "Клас",
  k.subject as "Предмет",
  k.title as "Квест",
  q.stage as "Етап",
  q.module as "Модуль",
  count(q.id) as "Питань"
from public.quests k
join public.questions q on q.quest_id = k.id
where k.slug = {lit(meta['id'])}
group by k.grade, k.subject, k.title, q.stage, q.module
order by q.stage, q.module;
"""

    out_path.write_text(sql, encoding='utf-8')
    print(f"Generated {out_path} ({len(rows)} questions, {out_path.stat().st_size} bytes)")


if __name__ == '__main__':
    root = pathlib.Path(__file__).resolve().parent.parent
    pack = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else root / 'grade10_iu_sem1_antigravity_pack.json'
    out = pathlib.Path(sys.argv[2]) if len(sys.argv) > 2 else root / 'supabase' / 'seed_quest_10klas_iu_sem1.sql'
    generate_seed(pack, out)
