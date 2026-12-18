-- 코스별 보급소. courses 행이 에디션(연도)마다 따로 있으므로 대회·연도·코스별로 관리된다.
-- 위치는 km로만 저장하고, 지도 좌표는 화면에서 코스 GPX로 계산한다.
-- is_admin()은 admin_schema.sql에 있다. 먼저 실행되어 있어야 한다.

CREATE TABLE IF NOT EXISTS public.course_supply_stations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  name_en TEXT,
  km DOUBLE PRECISION NOT NULL CHECK (km >= 0),
  kind TEXT NOT NULL CHECK (kind IN ('water', 'snack', 'meal')),
  -- 통과 제한 시각 "HH:MM"
  cutoff TEXT CHECK (cutoff ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  note TEXT,
  note_en TEXT,
  -- 주최 측 안내 출처
  source_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_course_supply_stations_course_km
  ON public.course_supply_stations(course_id, km);

DROP TRIGGER IF EXISTS update_course_supply_stations_updated_at ON public.course_supply_stations;
CREATE TRIGGER update_course_supply_stations_updated_at
  BEFORE UPDATE ON public.course_supply_stations
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- RLS: 읽기는 모두, 쓰기는 관리자만
ALTER TABLE public.course_supply_stations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read access on course_supply_stations" ON public.course_supply_stations;
CREATE POLICY "Allow public read access on course_supply_stations"
  ON public.course_supply_stations FOR SELECT USING (true);

DROP POLICY IF EXISTS "Enable insert for admins only" ON public.course_supply_stations;
DROP POLICY IF EXISTS "Enable update for admins only" ON public.course_supply_stations;
DROP POLICY IF EXISTS "Enable delete for admins only" ON public.course_supply_stations;
CREATE POLICY "Enable insert for admins only" ON public.course_supply_stations FOR INSERT WITH CHECK (is_admin());
CREATE POLICY "Enable update for admins only" ON public.course_supply_stations FOR UPDATE USING (is_admin()) WITH CHECK (is_admin());
CREATE POLICY "Enable delete for admins only" ON public.course_supply_stations FOR DELETE USING (is_admin());

-- 테이블 권한: 자동 부여에 기대지 않고 필요한 것만 준다.
-- anon: 공개 페이지 읽기. authenticated: 관리자 화면(브라우저에서 직접 저장, 실제 쓰기는 RLS의 is_admin()으로 제한)
REVOKE ALL ON public.course_supply_stations FROM anon, authenticated;
GRANT SELECT ON public.course_supply_stations TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.course_supply_stations TO authenticated;
