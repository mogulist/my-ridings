import type { CoursePointRow, CourseSegmentRow } from "@/lib/database.types";
import {
  courseReadiness,
  emptyPoint,
  emptySegment,
  findPreviousPoints,
  findProfileGpx,
  kmAtRatio,
  insertPoint,
  parseImport,
  planPointSave,
  planSegmentSave,
  pointLabels,
  pointToDraft,
  validatePoints,
  validateSegments,
} from "./course-points";
import type { CourseWithPoints, EventEditionWithCourses } from "./types";

const pointRow = (over: Partial<CoursePointRow>): CoursePointRow => ({
  id: "p1",
  course_id: "c1",
  kind: "aid",
  km: 40,
  name: null,
  name_en: null,
  aid_kind: "snack",
  cutoff: null,
  note: null,
  note_en: null,
  source_url: null,
  created_at: "",
  updated_at: "",
  ...over,
});

const segRow = (over: Partial<CourseSegmentRow>): CourseSegmentRow => ({
  id: "g1",
  course_id: "c1",
  kind: "kom",
  from_km: 10,
  to_km: 14,
  name: null,
  name_en: null,
  note: null,
  note_en: null,
  source_url: null,
  created_at: "",
  updated_at: "",
  ...over,
});

const course = (over: Partial<CourseWithPoints>) =>
  ({ id: "c", course_type: "granfondo", name: "그란폰도", gpx_blob_url: null, ...over }) as CourseWithPoints;

describe("pointLabels", () => {
  it("보급소만 km 순으로 번호, 지명이 있으면 잇는다", () => {
    const a = { ...emptyPoint("aid", "45.3"), name: "증평삼거리" };
    const b = emptyPoint("aid", "21.5");
    const t = emptyPoint("toilet", "30");
    const labels = pointLabels([a, t, b]);
    expect(labels.get(b.key)).toBe("1보급소");
    expect(labels.get(a.key)).toBe("2보급소 · 증평삼거리");
    expect(labels.get(t.key)).toBe("화장실");
  });
});

describe("insertPoint", () => {
  it("km 순서 자리에 넣는다", () => {
    const list = [emptyPoint("aid", "10"), emptyPoint("aid", "50")];
    const added = emptyPoint("toilet", "30");
    expect(insertPoint(list, added).map((d) => d.km)).toEqual(["10", "30", "50"]);
  });
});

describe("validatePoints", () => {
  it("km 오류, 시각 형식 오류, 코스보다 먼 경고", () => {
    const empty = emptyPoint("aid");
    const badTime = { ...emptyPoint("cutoff", "50"), cutoff: "10시" };
    const far = emptyPoint("finish", "130");
    const issues = validatePoints([empty, badTime, far], 120);
    expect(issues.map((i) => [i.field, !!i.warning])).toEqual([
      ["km", false],
      ["cutoff", false],
      ["km", true],
    ]);
  });

  it("같은 km라도 종류가 다르면 괜찮다", () => {
    const issues = validatePoints([emptyPoint("aid", "45"), emptyPoint("cutoff", "45")], 120);
    expect(issues).toEqual([]);
  });
});

describe("validateSegments", () => {
  it("끝이 시작보다 작으면 오류", () => {
    const g = emptySegment("kom", "20", "18");
    expect(validateSegments([g], 120).map((i) => i.field)).toEqual(["to_km"]);
  });
});

describe("planPointSave", () => {
  it("남은 줄 upsert, 사라진 줄 삭제, 보급소 아닌 줄은 aid_kind 없음", () => {
    const keep = { ...pointToDraft(pointRow({ id: "a", km: 20 })), name: " 선착장 " };
    const toilet = { ...emptyPoint("toilet", "33.33"), aid_kind: "snack" as const };
    const plan = planPointSave("c1", [toilet, keep], [pointRow({ id: "a" }), pointRow({ id: "gone" })], () => "new");
    expect(plan.deleteIds).toEqual(["gone"]);
    expect(plan.upserts.map((u) => [u.id, u.kind, u.km, u.name, u.aid_kind])).toEqual([
      ["a", "aid", 20, "선착장", "snack"],
      ["new", "toilet", 33.3, null, null],
    ]);
  });
});

describe("planSegmentSave", () => {
  it("구간 저장 계획", () => {
    const plan = planSegmentSave("c1", [emptySegment("timing", "0", "21")], [segRow({ id: "old" })], () => "n");
    expect(plan.deleteIds).toEqual(["old"]);
    expect(plan.upserts[0]).toMatchObject({ id: "n", kind: "timing", from_km: 0, to_km: 21 });
  });
});

describe("findPreviousPoints", () => {
  it("가장 가까운 이전 연도의 같은 코스", () => {
    const editions = [
      { year: 2024, courses: [course({ course_points: [pointRow({ id: "x" })] })] },
      { year: 2025, courses: [course({ course_segments: [segRow({ id: "y" })] })] },
      { year: 2027, courses: [course({ course_points: [pointRow({ id: "z" })] })] },
    ] as unknown as EventEditionWithCourses[];
    const found = findPreviousPoints(editions, 2026, course({}));
    expect(found?.year).toBe(2025);
    expect(found?.segments.map((s) => s.id)).toEqual(["y"]);
  });
});

describe("parseImport", () => {
  it("지점과 구간을 km 순으로 읽는다", () => {
    const r = parseImport(
      JSON.stringify({
        points: [
          { kind: "toilet", km: 55.5 },
          { kind: "aid", km: "21.5", name: "안동호 보트 선착장", aid_kind: "snack" },
          { kind: "split", km: 45.3, cutoff: "10:30" },
        ],
        segments: [{ kind: "kom", from_km: 57.6, to_km: 61.8, name: null }],
      }),
    );
    if (!r.ok) throw new Error(r.errors.join());
    expect(r.course).toEqual({});
    expect(r.points!.map((p) => [p.kind, p.km, p.name, p.aid_kind, p.cutoff])).toEqual([
      ["aid", "21.5", "안동호 보트 선착장", "snack", ""],
      ["split", "45.3", "", "", "10:30"],
      ["toilet", "55.5", "", "", ""],
    ]);
    expect(r.segments!.map((s) => [s.kind, s.from_km, s.to_km, s.name])).toEqual([["kom", "57.6", "61.8", ""]]);
  });

  it("코스 정보만 있으면 지점·구간은 그대로(undefined)", () => {
    const r = parseImport(
      JSON.stringify({ course: { distance: "102", elevation: 1600, course_page_url: "https://a.kr/c" } }),
    );
    if (!r.ok) throw new Error(r.errors.join());
    expect(r.course).toEqual({ distance: 102, elevation: 1600, official_site_url: "https://a.kr/c" });
    expect(r.points).toBeUndefined();
    expect(r.segments).toBeUndefined();
  });

  it("모르는 칸이나 빈 목록은 알린다", () => {
    expect(parseImport(JSON.stringify({ course: { gpx: "x" } })).ok).toBe(false);
    expect(parseImport("{}").ok).toBe(false);
  });

  it("형식이 틀리면 위치와 함께 알린다", () => {
    expect(parseImport("{").ok).toBe(false);
    const r = parseImport(JSON.stringify({ points: [{ kind: "bus", km: 1 }], segments: [{ kind: "kom", from_km: 5, to_km: 3 }] }));
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors[0]).toMatch(/^points\.0\.kind/);
      expect(r.errors[1]).toMatch(/^segments\.0/);
    }
  });
});

const edition = (year: number, courses: CourseWithPoints[]) =>
  ({ id: `e${year}`, year, courses }) as unknown as EventEditionWithCourses;

describe("findProfileGpx", () => {
  it("이 코스 파일이 먼저", () => {
    const c = course({ gpx_blob_url: "now.gpx" });
    expect(findProfileGpx([edition(2026, [c])], 2026, c, "now.gpx")).toEqual({ year: 2026, url: "now.gpx" });
  });

  it("없으면 가까운 이전 해, 그다음 다음 해", () => {
    const c = course({ id: "c26" });
    const editions = [
      edition(2027, [course({ id: "c27", gpx_blob_url: "2027.gpx" })]),
      edition(2026, [c]),
      edition(2025, [course({ id: "c25", course_type: "mediofondo", name: "메디오폰도", gpx_blob_url: "medio.gpx" })]),
      edition(2024, [course({ id: "c24", gpx_blob_url: "2024.gpx" })]),
    ];
    expect(findProfileGpx(editions, 2026, c, null)).toEqual({ year: 2024, url: "2024.gpx" });
    expect(findProfileGpx(editions.slice(0, 2), 2026, c, null)).toEqual({ year: 2027, url: "2027.gpx" });
    expect(findProfileGpx([edition(2026, [c])], 2026, c, null)).toBeNull();
  });
});

describe("kmAtRatio", () => {
  it("0.1km 단위로 반올림하고 코스 밖은 끝으로 맞춘다", () => {
    expect(kmAtRatio(0.5, 123.45)).toBe(61.7);
    expect(kmAtRatio(-0.2, 100)).toBe(0);
    expect(kmAtRatio(1.3, 100)).toBe(100);
  });
});

describe("courseReadiness", () => {
  it("빈 코스는 빠진 것만", () => {
    const chips = courseReadiness(course({ name_en: null }));
    expect(chips.map((c) => [c.label, !!c.missing])).toEqual([
      ["GPX 없음", true],
      ["보급소 없음", true],
      ["영어 이름 없음", true],
    ]);
  });

  it("채운 코스는 개수와 함께", () => {
    const chips = courseReadiness(
      course({
        name_en: "Gran Fondo",
        gpx_blob_url: "a.gpx",
        course_points: [
          pointRow({ id: "s", kind: "start", km: 0, aid_kind: null }),
          pointRow({ id: "a1", km: 20 }),
          pointRow({ id: "a2", km: 45, cutoff: "10:30" }),
          pointRow({ id: "t", kind: "toilet", km: 50, aid_kind: null }),
        ],
        course_segments: [segRow({ id: "k1" }), segRow({ id: "k2" }), segRow({ id: "m", kind: "timing" })],
      }),
    );
    expect(chips.map((c) => [c.label, !!c.missing])).toEqual([
      ["GPX", false],
      ["보급소 2", false],
      ["컷오프 1", false],
      ["기타 지점 1", false],
      ["KOM 2", false],
      ["계측 구간 1", false],
    ]);
  });
});
