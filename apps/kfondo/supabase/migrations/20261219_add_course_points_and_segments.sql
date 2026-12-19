-- 코스 지점(한 km에 있는 것)과 구간(시작·끝 km가 있는 것).
-- courses 행이 에디션(연도)마다 따로 있으므로 대회·연도·코스별로 관리된다.
-- 위치는 주최 측 안내의 km로 저장하고, 지도 좌표는 화면에서 코스 GPX로 계산한다.
-- is_admin()과 update_updated_at_column()은 먼저 실행되어 있어야 한다(admin_schema.sql, schema.sql).
-- 여러 번 실행해도 같은 결과가 되도록 작성했다.

-- 1. 지점: 출발·도착, 보급소, 컷오프, 코스 분기·합류, 화장실, 위험, 기타
CREATE TABLE IF NOT EXISTS public.course_points (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('start', 'finish', 'aid', 'cutoff', 'split', 'merge', 'toilet', 'danger', 'other')),
  km DOUBLE PRECISION NOT NULL CHECK (km >= 0),
  -- 지명. 보급소 번호("1보급소")는 화면에서 km 순서로 붙이므로 저장하지 않는다
  name TEXT CHECK (name IS NULL OR length(trim(name)) > 0),
  name_en TEXT,
  -- 보급소 종류. 보급소에만 쓴다
  aid_kind TEXT CHECK (aid_kind IN ('water', 'snack', 'meal')),
  -- 통과 제한 시각 "HH:MM". 보급소·분기점 등 어느 지점에나 붙일 수 있다
  cutoff TEXT CHECK (cutoff ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  note TEXT,
  note_en TEXT,
  -- 주최 측 안내 출처
  source_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT course_points_aid_kind_only_for_aid CHECK (aid_kind IS NULL OR kind = 'aid')
);

CREATE INDEX IF NOT EXISTS idx_course_points_course_km ON public.course_points(course_id, km);

DROP TRIGGER IF EXISTS update_course_points_updated_at ON public.course_points;
CREATE TRIGGER update_course_points_updated_at
  BEFORE UPDATE ON public.course_points
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- 2. 구간: KOM, 계측 구간, 기타. 여러 개 둘 수 있다
CREATE TABLE IF NOT EXISTS public.course_segments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('kom', 'timing', 'other')),
  from_km DOUBLE PRECISION NOT NULL CHECK (from_km >= 0),
  to_km DOUBLE PRECISION NOT NULL,
  name TEXT CHECK (name IS NULL OR length(trim(name)) > 0),
  name_en TEXT,
  note TEXT,
  note_en TEXT,
  source_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT course_segments_range CHECK (to_km > from_km)
);

CREATE INDEX IF NOT EXISTS idx_course_segments_course_from ON public.course_segments(course_id, from_km);

DROP TRIGGER IF EXISTS update_course_segments_updated_at ON public.course_segments;
CREATE TRIGGER update_course_segments_updated_at
  BEFORE UPDATE ON public.course_segments
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- 3. RLS: 읽기는 모두, 쓰기는 관리자만
ALTER TABLE public.course_points ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_segments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read access on course_points" ON public.course_points;
CREATE POLICY "Allow public read access on course_points" ON public.course_points FOR SELECT USING (true);
DROP POLICY IF EXISTS "Enable insert for admins only" ON public.course_points;
DROP POLICY IF EXISTS "Enable update for admins only" ON public.course_points;
DROP POLICY IF EXISTS "Enable delete for admins only" ON public.course_points;
CREATE POLICY "Enable insert for admins only" ON public.course_points FOR INSERT WITH CHECK (is_admin());
CREATE POLICY "Enable update for admins only" ON public.course_points FOR UPDATE USING (is_admin()) WITH CHECK (is_admin());
CREATE POLICY "Enable delete for admins only" ON public.course_points FOR DELETE USING (is_admin());

DROP POLICY IF EXISTS "Allow public read access on course_segments" ON public.course_segments;
CREATE POLICY "Allow public read access on course_segments" ON public.course_segments FOR SELECT USING (true);
DROP POLICY IF EXISTS "Enable insert for admins only" ON public.course_segments;
DROP POLICY IF EXISTS "Enable update for admins only" ON public.course_segments;
DROP POLICY IF EXISTS "Enable delete for admins only" ON public.course_segments;
CREATE POLICY "Enable insert for admins only" ON public.course_segments FOR INSERT WITH CHECK (is_admin());
CREATE POLICY "Enable update for admins only" ON public.course_segments FOR UPDATE USING (is_admin()) WITH CHECK (is_admin());
CREATE POLICY "Enable delete for admins only" ON public.course_segments FOR DELETE USING (is_admin());

-- 4. 테이블 권한: 자동 부여에 기대지 않고 필요한 것만 준다.
-- anon: 공개 페이지 읽기. authenticated: 관리자 화면(브라우저에서 직접 저장, 실제 쓰기는 RLS의 is_admin()으로 제한)
REVOKE ALL ON public.course_points FROM anon, authenticated;
GRANT SELECT ON public.course_points TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.course_points TO authenticated;

REVOKE ALL ON public.course_segments FROM anon, authenticated;
GRANT SELECT ON public.course_segments TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.course_segments TO authenticated;

-- 5. 앞서 만든 보급소 테이블이 있으면 옮기고 지운다(이 PR 안에서만 쓰던 테이블)
DO $$
BEGIN
  IF to_regclass('public.course_supply_stations') IS NOT NULL THEN
    INSERT INTO public.course_points
      (id, course_id, kind, km, name, name_en, aid_kind, cutoff, note, note_en, source_url, created_at, updated_at)
    SELECT id, course_id, 'aid', km, name, name_en, kind, cutoff, note, note_en, source_url, created_at, updated_at
    FROM public.course_supply_stations
    ON CONFLICT (id) DO NOTHING;
    DROP TABLE public.course_supply_stations;
  END IF;
END $$;
