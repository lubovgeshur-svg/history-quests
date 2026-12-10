-- Функції для безпечного завантаження питань квесту та перевірки відповідей одним запитом

-- 1. Віддає учню питання квесту (включно з текстами джерел для кейсів), але БЕЗ ключів і підказок
create or replace function public.get_quest_questions(p_quest_id uuid)
returns table (
  id uuid,
  module text,
  stage text,
  variant smallint,
  "position" smallint,
  question_type text,
  question_text text,
  image_url text,
  image_caption text,
  options jsonb,
  source_ref text,
  public_extra jsonb
)
language sql stable security definer set search_path = public as $$
  select
    q.id, q.module, q.stage, q.variant, q.position, q.question_type,
    q.question_text, q.image_url, q.image_caption, q.options, q.source_ref,
    (q.extra - 'open_keywords' - 'model_answer') as public_extra
  from public.questions q
  join public.quests k on k.id = q.quest_id
  where q.quest_id = p_quest_id
    and (k.is_active or public.is_teacher())
  order by q.stage, q.module, q.variant, q.position;
$$;

-- 2. Віддає правильні відповіді й пояснення для списку питань (викликається після натискання «Перевірити»)
create or replace function public.reveal_answers(p_question_ids uuid[])
returns table (
  id uuid,
  correct_answer jsonb,
  explanation text,
  extra jsonb
)
language sql stable security definer set search_path = public as $$
  select q.id, q.correct_answer, q.explanation, q.extra
  from public.questions q
  join public.quests k on k.id = q.quest_id
  where q.id = any(p_question_ids)
    and (k.is_active or public.is_teacher());
$$;

grant execute on function public.get_quest_questions(uuid) to authenticated;
grant execute on function public.reveal_answers(uuid[]) to authenticated;
