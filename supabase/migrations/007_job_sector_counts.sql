-- Fast egress-safe sector count aggregation RPC for the 8 FresherATS sectors
CREATE OR REPLACE FUNCTION public.get_job_sector_counts(p_hide_traps boolean DEFAULT true)
RETURNS TABLE (role_category text, job_count bigint)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT j.role_category, COUNT(*)::bigint AS job_count
  FROM public.jobs j
  WHERE j.is_active = true
    AND (NOT p_hide_traps OR j.is_true_fresher = true)
  GROUP BY j.role_category
  ORDER BY j.role_category;
$$;

GRANT EXECUTE ON FUNCTION public.get_job_sector_counts(boolean) TO anon, authenticated, service_role;
