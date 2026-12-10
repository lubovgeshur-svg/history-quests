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
