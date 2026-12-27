-- Спринт Б: 12-бальне автооцінювання та Антисписування 2.1
-- Ідемпотентна міграція без видалення існуючих колонок і без змін RLS

ALTER TABLE public.clio_lesson_progress
  ADD COLUMN IF NOT EXISTS grade_12 smallint,
  ADD COLUMN IF NOT EXISTS tab_switches integer DEFAULT 0,
  ADD COLUMN IF NOT EXISTS duration_sec integer;
