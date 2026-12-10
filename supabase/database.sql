-- =====================================================================
-- ІСТОРИЧНІ КВЕСТИ • Структура бази даних (запустити 1 раз у Supabase SQL Editor)
-- =====================================================================

-- ---------- 1. ПРОФІЛІ (учні та вчителі) ----------
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text not null default '',
  class_name  text,                                   -- напр. «9-А»
  role        text not null default 'student' check (role in ('student','teacher')),
  created_at  timestamptz not null default now()
);

-- ---------- 2. КВЕСТИ ----------
create table if not exists public.quests (
  id           uuid primary key default gen_random_uuid(),
  slug         text unique,                            -- коротка назва для URL
  title        text not null,
  grade        smallint not null check (grade between 5 and 11),
  subject      text not null,                          -- «Всесвітня історія», «Громадянська освіта»…
  description  text,
  cover_url    text,
  is_active    boolean not null default false,         -- false = чернетка
  settings     jsonb not null default '{}'::jsonb,     -- кількість спроб, бонус, час тощо
  created_by   uuid references public.profiles(id) on delete set null,
  created_at   timestamptz not null default now()
);

-- ---------- 3. ПИТАННЯ ----------
create table if not exists public.questions (
  id             uuid primary key default gen_random_uuid(),
  quest_id       uuid not null references public.quests(id) on delete cascade,
  module         text not null check (module in ('ГР1','ГР2','ГР3')),
  stage          text not null default 'practice' check (stage in ('practice','summative')),
  variant        smallint not null default 1,          -- спроба/варіант (1, 2, 3)
  position       smallint not null default 0,          -- порядок у модулі
  question_type  text not null default 'single_choice'
                 check (question_type in ('single_choice','fact_check','case','term_match','ordering')),
  question_text  text not null,
  image_url      text,
  image_caption  text,
  options        jsonb not null default '[]'::jsonb,   -- варіанти відповідей
  correct_answer jsonb not null,                       -- правильна відповідь (індекс / текст / масив)
  explanation    text,                                 -- пояснення після помилки
  hint           text,
  source_ref     text,                                 -- параграф і сторінка підручника
  extra          jsonb not null default '{}'::jsonb,   -- ключові слова, зразок відповіді тощо
  created_at     timestamptz not null default now()
);
create index if not exists questions_quest_idx on public.questions(quest_id, stage, module, variant, position);

-- ---------- 4. СПРОБИ (результати) ----------
create table if not exists public.attempts (
  id            uuid primary key default gen_random_uuid(),
  student_id    uuid not null references public.profiles(id) on delete cascade,
  quest_id      uuid not null references public.quests(id) on delete cascade,
  score_gr1     smallint check (score_gr1 between 0 and 12),
  score_gr2     smallint check (score_gr2 between 0 and 12),
  score_gr3     smallint check (score_gr3 between 0 and 12),
  grade12       smallint check (grade12 between 1 and 12),
  duration_sec  integer not null default 0,
  tab_switches  integer not null default 0,
  details       jsonb not null default '{}'::jsonb,    -- відповіді, бонус, рефлексія
  created_at    timestamptz not null default now()
);
create index if not exists attempts_student_idx on public.attempts(student_id, quest_id);

-- =====================================================================
-- ДОПОМІЖНІ ФУНКЦІЇ
-- =====================================================================

-- Чи є поточний користувач учителем (security definer — щоб уникнути рекурсії в RLS)
create or replace function public.is_teacher()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'teacher');
$$;

-- Автоматично створюємо профіль учня при реєстрації (роль завжди student)
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, class_name, role)
  values (new.id,
          coalesce(new.raw_user_meta_data->>'full_name', ''),
          new.raw_user_meta_data->>'class_name',
          'student');
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Учень не може сам собі змінити роль на teacher
create or replace function public.protect_role()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- auth.uid() порожній, коли запит іде з SQL Editor (адміністратор) — це дозволено
  if new.role is distinct from old.role and auth.uid() is not null and not public.is_teacher() then
    raise exception 'Змінювати роль може лише вчитель';
  end if;
  return new;
end $$;

drop trigger if exists profiles_protect_role on public.profiles;
create trigger profiles_protect_role before update on public.profiles
  for each row execute function public.protect_role();

-- =====================================================================
-- ПОЛІТИКИ БЕЗПЕКИ (RLS)
-- =====================================================================
alter table public.profiles  enable row level security;
alter table public.quests    enable row level security;
alter table public.questions enable row level security;
alter table public.attempts  enable row level security;

-- PROFILES: учень бачить і редагує лише себе; вчитель — усіх
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_teacher());
drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid() or public.is_teacher())
  with check (id = auth.uid() or public.is_teacher());

-- QUESTS: усі учні бачать активні квести; вчитель бачить і керує всіма
drop policy if exists quests_select on public.quests;
create policy quests_select on public.quests for select to authenticated
  using (is_active or public.is_teacher());
drop policy if exists quests_teacher_all on public.quests;
create policy quests_teacher_all on public.quests for all to authenticated
  using (public.is_teacher()) with check (public.is_teacher());

-- QUESTIONS: питання активних квестів видно учням; вчитель керує всім
drop policy if exists questions_select on public.questions;
create policy questions_select on public.questions for select to authenticated
  using (public.is_teacher()
         or exists (select 1 from public.quests q where q.id = quest_id and q.is_active));
drop policy if exists questions_teacher_all on public.questions;
create policy questions_teacher_all on public.questions for all to authenticated
  using (public.is_teacher()) with check (public.is_teacher());

-- Захист від «підглядання»: учні не можуть прочитати колонки з правильними відповідями
revoke select on public.questions from anon, authenticated;
grant select (id, quest_id, module, stage, variant, position, question_type,
              question_text, image_url, image_caption, options, hint, source_ref, created_at)
  on public.questions to authenticated;
grant insert, update, delete on public.questions to authenticated; -- обмежено RLS (лише вчитель)

-- ATTEMPTS: учень бачить і додає лише свої спроби; вчитель бачить усі
drop policy if exists attempts_select on public.attempts;
create policy attempts_select on public.attempts for select to authenticated
  using (student_id = auth.uid() or public.is_teacher());
drop policy if exists attempts_insert on public.attempts;
create policy attempts_insert on public.attempts for insert to authenticated
  with check (student_id = auth.uid());
drop policy if exists attempts_teacher_modify on public.attempts;
create policy attempts_teacher_modify on public.attempts for update to authenticated
  using (public.is_teacher()) with check (public.is_teacher());
drop policy if exists attempts_teacher_delete on public.attempts;
create policy attempts_teacher_delete on public.attempts for delete to authenticated
  using (public.is_teacher());

-- =====================================================================
-- ФУНКЦІЇ ДЛЯ ВІДПОВІДЕЙ (бо колонки з ключами приховані від учнів)
-- =====================================================================

-- Перевірка однієї відповіді: повертає «правильно/ні» + пояснення
create or replace function public.check_answer(p_question_id uuid, p_answer jsonb)
returns table (is_correct boolean, correct_answer jsonb, explanation text, extra jsonb)
language sql stable security definer set search_path = public as $$
  select q.correct_answer = p_answer, q.correct_answer, q.explanation, q.extra
  from public.questions q
  join public.quests k on k.id = q.quest_id
  where q.id = p_question_id and (k.is_active or public.is_teacher());
$$;

-- Повні питання з ключами — лише для вчителя (редактор квестів)
create or replace function public.teacher_questions(p_quest_id uuid)
returns setof public.questions
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_teacher() then
    raise exception 'Доступ лише для вчителя';
  end if;
  return query select * from public.questions where quest_id = p_quest_id
               order by stage, module, variant, position;
end $$;

revoke execute on function public.check_answer(uuid, jsonb) from anon;
revoke execute on function public.teacher_questions(uuid) from anon;

-- =====================================================================
-- ЯК ЗРОБИТИ СЕБЕ ВЧИТЕЛЕМ (після першої реєстрації в додатку):
--   update public.profiles set role = 'teacher' where id =
--     (select id from auth.users where email = 'ваша@пошта');
-- =====================================================================

-- ===== ПРАВА ДОСТУПУ (додано з fix_01_grants.sql) =====
-- Виправлення: явні права доступу до таблиць (у нових проєктах Supabase їх не видають автоматично).
-- Самі обмеження «хто що бачить» і далі задають політики RLS.

grant usage on schema public to anon, authenticated;

grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.quests to authenticated;
grant select, insert, update, delete on public.attempts to authenticated;
-- questions: колонки з відповідями вже приховано в database.sql, тут нічого не міняємо

-- Список активних квестів (назва, клас, опис) можна бачити й без входу
grant select on public.quests to anon;
drop policy if exists quests_public_select on public.quests;
create policy quests_public_select on public.quests for select to anon
  using (is_active);

grant execute on function public.is_teacher() to anon, authenticated;
grant execute on function public.check_answer(uuid, jsonb) to authenticated;
grant execute on function public.teacher_questions(uuid) to authenticated;


-- ===== ВХІД ЧЕРЕЗ GOOGLE (з fix_02_google_login.sql) =====
-- Вхід через Google: беремо ім'я з Google-профілю (поле full_name або name)
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, class_name, role)
  values (new.id,
          coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', ''),
          new.raw_user_meta_data->>'class_name',
          'student')
  on conflict (id) do nothing;
  return new;
end $$;


-- ===== RPC ДЛЯ КВЕСТУ (з fix_03_quest_rpc.sql) =====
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

