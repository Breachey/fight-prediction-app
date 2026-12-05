CREATE TABLE public.site_view_counter (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  view_count bigint NOT NULL DEFAULT 0 CHECK (view_count >= 0)
);

INSERT INTO public.site_view_counter DEFAULT VALUES;

ALTER TABLE public.site_view_counter ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.site_view_counter FROM PUBLIC, anon, authenticated;
GRANT SELECT, UPDATE ON TABLE public.site_view_counter TO service_role;

CREATE FUNCTION public.record_site_view()
RETURNS bigint
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$
  UPDATE public.site_view_counter
  SET view_count = view_count + 1
  WHERE id = true
  RETURNING view_count;
$$;

REVOKE ALL ON FUNCTION public.record_site_view() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_site_view() TO service_role;
