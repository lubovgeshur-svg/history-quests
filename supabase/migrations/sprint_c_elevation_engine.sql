-- Спринт В: Двигун висоти (0–5000 м) + clio_elevation_log + Антифармінг (delta-only)
-- Ідемпотентна міграція без видалення існуючих колонок і без змін RLS

ALTER TABLE public.clio_elevation_log
  ADD COLUMN IF NOT EXISTS activity_type text DEFAULT 'lesson',
  ADD COLUMN IF NOT EXISTS source_title text;

CREATE INDEX IF NOT EXISTS idx_elevation_log_student_source
  ON public.clio_elevation_log (student_id, quest_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.award_student_elevation_v2(
  p_student_id uuid,
  p_source_id text,
  p_activity_type text,
  p_source_title text,
  p_raw_meters integer,
  p_base_meters integer,
  p_honesty_multiplier numeric,
  p_tab_switches integer,
  p_is_rematch boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_prev_elev integer := 0;
  v_prev_streak integer := 0;
  v_already_awarded integer := 0;
  v_raw integer := GREATEST(0, COALESCE(p_raw_meters, 0));
  v_delta integer := 0;
  v_has_today boolean := false;
  v_has_yesterday boolean := false;
  v_new_streak integer := 1;
  v_new_elev integer := 0;
BEGIN
  SELECT COALESCE(elevation_m, 0), COALESCE(streak_days, 0)
    INTO v_prev_elev, v_prev_streak
    FROM public.clio_students
   WHERE id = p_student_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'awarded_delta', 0,
      'prev_elevation', 0,
      'new_elevation', 0,
      'new_streak', 0,
      'already_awarded', 0
    );
  END IF;

  -- Пожиттєвий антифармінг (delta-only): сумуємо вже нараховані метри за саме це джерело
  SELECT COALESCE(SUM(meters_awarded), 0)
    INTO v_already_awarded
    FROM public.clio_elevation_log
   WHERE student_id = p_student_id
     AND quest_id = p_source_id;

  v_delta := GREATEST(0, LEAST(5000 - v_prev_elev, v_raw - v_already_awarded));

  -- Оновлення серії днів (streak_days)
  SELECT EXISTS (
    SELECT 1 FROM public.clio_elevation_log
     WHERE student_id = p_student_id
       AND created_at::date = CURRENT_DATE
  ) INTO v_has_today;

  IF v_has_today THEN
    v_new_streak := GREATEST(1, v_prev_streak);
  ELSE
    SELECT EXISTS (
      SELECT 1 FROM public.clio_elevation_log
       WHERE student_id = p_student_id
         AND created_at::date = (CURRENT_DATE - INTERVAL '1 day')::date
    ) INTO v_has_yesterday;

    IF v_has_yesterday THEN
      v_new_streak := v_prev_streak + 1;
    ELSE
      v_new_streak := 1;
    END IF;
  END IF;

  v_new_elev := LEAST(5000, v_prev_elev + v_delta);

  IF v_delta > 0 THEN
    INSERT INTO public.clio_elevation_log (
      student_id,
      quest_id,
      activity_type,
      source_title,
      meters_awarded,
      base_meters,
      honesty_multiplier,
      tab_switches,
      is_rematch
    )
    VALUES (
      p_student_id,
      p_source_id,
      COALESCE(p_activity_type, 'lesson'),
      p_source_title,
      v_delta,
      COALESCE(p_base_meters, 0),
      COALESCE(p_honesty_multiplier, 1.00),
      GREATEST(0, COALESCE(p_tab_switches, 0)),
      COALESCE(p_is_rematch, false)
    );

    UPDATE public.clio_students
       SET elevation_m = v_new_elev,
           streak_days = v_new_streak
     WHERE id = p_student_id;
  END IF;

  RETURN jsonb_build_object(
    'awarded_delta', v_delta,
    'prev_elevation', v_prev_elev,
    'new_elevation', v_new_elev,
    'new_streak', CASE WHEN v_delta > 0 THEN v_new_streak ELSE v_prev_streak END,
    'already_awarded', v_already_awarded
  );
END;
$$;
