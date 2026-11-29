-- The weekly leaderboard used to be read straight from the table with a
-- USING (true) policy, so any signed-in account could download every member's
-- id, name and activity for every week. Members now read the board through a
-- function that returns only this week's top 50, without account ids, plus a
-- flag for their own row. Direct reads are limited to the member's own rows.
CREATE OR REPLACE FUNCTION public.get_weekly_leaderboard(p_week_start date, p_sort text DEFAULT 'workouts')
RETURNS TABLE (rank integer, display_name text, workouts integer, streak integer, score integer, is_me boolean)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  WITH ranked AS (
    SELECT
      ls.display_name,
      ls.workouts,
      ls.streak,
      ls.score,
      ls.user_id = (SELECT auth.uid()) AS is_me,
      row_number() OVER (
        ORDER BY
          CASE WHEN p_sort = 'streak' THEN ls.streak WHEN p_sort = 'score' THEN ls.score ELSE ls.workouts END DESC,
          ls.updated_at ASC
      )::integer AS rank
    FROM public.leaderboard_scores ls
    WHERE ls.week_start = p_week_start
      AND p_week_start BETWEEN current_date - 14 AND current_date + 7
  )
  SELECT rank, left(coalesce(display_name, ''), 40), workouts, streak, score, is_me
  FROM ranked
  WHERE (SELECT auth.uid()) IS NOT NULL AND (rank <= 50 OR is_me)
  ORDER BY rank;
$$;

REVOKE ALL ON FUNCTION public.get_weekly_leaderboard(date, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_weekly_leaderboard(date, text) TO authenticated;

DROP POLICY IF EXISTS leaderboard_read_all ON public.leaderboard_scores;
DROP POLICY IF EXISTS leaderboard_read_own ON public.leaderboard_scores;
CREATE POLICY leaderboard_read_own ON public.leaderboard_scores
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id);
