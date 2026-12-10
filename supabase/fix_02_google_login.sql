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
