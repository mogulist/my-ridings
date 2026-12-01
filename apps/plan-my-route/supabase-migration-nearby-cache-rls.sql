BEGIN;

ALTER TABLE public.nearby_place ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nearby_scan_cell ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.nearby_place, public.nearby_scan_cell
    FROM PUBLIC, anon, authenticated;

COMMIT;
