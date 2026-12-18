import type { CourseSupplyStationRow } from "@/lib/database.types";
import {
  copyAsDrafts,
  emptyDraft,
  findPreviousSupplies,
  planSave,
  toDraft,
  validateDrafts,
} from "./supply-stations";
import type { CourseWithSupplies, EventEditionWithCourses } from "./types";

const row = (over: Partial<CourseSupplyStationRow>): CourseSupplyStationRow => ({
  id: "s1",
  course_id: "c1",
  name: "보급소",
  name_en: null,
  km: 40,
  kind: "snack",
  cutoff: null,
  note: null,
  note_en: null,
  source_url: null,
  created_at: "",
  updated_at: "",
  ...over,
});

const course = (over: Partial<CourseWithSupplies>): CourseWithSupplies =>
  ({
    id: "c1",
    edition_id: "e1",
    course_type: "granfondo",
    name: "그란폰도",
    distance: 200,
    course_supply_stations: [],
    ...over,
  }) as CourseWithSupplies;

const edition = (year: number, courses: CourseWithSupplies[]) =>
  ({ id: `e${year}`, year, courses }) as unknown as EventEditionWithCourses;

describe("validateDrafts", () => {
  it("이름·km가 비면 오류", () => {
    const d = emptyDraft();
    const issues = validateDrafts([d], 200);
    expect(issues.map((i) => i.field).sort()).toEqual(["km", "name"]);
    expect(issues.every((i) => !i.warning)).toBe(true);
  });

  it("코스보다 먼 km와 같은 km는 경고만", () => {
    const a = { ...emptyDraft(), name: "A", km: "250" };
    const b = { ...emptyDraft(), name: "B", km: "80" };
    const c = { ...emptyDraft(), name: "C", km: "80.0" };
    const issues = validateDrafts([a, b, c], 200);
    expect(issues).toHaveLength(2);
    expect(issues.every((i) => i.warning)).toBe(true);
  });

  it("컷오프 형식 검사", () => {
    const ok = { ...emptyDraft(), name: "A", km: "10", cutoff: "09:30" };
    const bad = { ...emptyDraft(), name: "B", km: "20", cutoff: "25:00" };
    const issues = validateDrafts([ok, bad], 200);
    expect(issues).toEqual([expect.objectContaining({ key: bad.key, field: "cutoff" })]);
  });
});

describe("planSave", () => {
  it("남은 줄은 upsert, 사라진 줄은 삭제, km 순 정렬", () => {
    const existing = [row({ id: "a", km: 40 }), row({ id: "b", km: 90 })];
    const kept = { ...toDraft(existing[1]), km: "95", name: " 바뀐 이름 " };
    const added = { ...emptyDraft(), name: "새 보급소", km: "12.34", cutoff: "" };
    const { upserts, deleteIds } = planSave("c1", [kept, added], existing, () => "new-id");
    expect(deleteIds).toEqual(["a"]);
    expect(upserts.map((u) => [u.id, u.km, u.name, u.cutoff])).toEqual([
      ["new-id", 12.3, "새 보급소", null],
      ["b", 95, "바뀐 이름", null],
    ]);
  });
});

describe("findPreviousSupplies", () => {
  it("가장 가까운 이전 해 중 보급소가 있는 같은 코스 타입", () => {
    const editions = [
      edition(2026, [course({ id: "c26" })]),
      edition(2025, [course({ id: "c25", course_supply_stations: [] })]),
      edition(2024, [course({ id: "c24", course_supply_stations: [row({ km: 90 }), row({ id: "s2", km: 30 })] })]),
    ];
    const found = findPreviousSupplies(editions, 2026, editions[0].courses[0]);
    expect(found?.year).toBe(2024);
    expect(found?.rows.map((r) => r.km)).toEqual([30, 90]);
  });

  it("없으면 null", () => {
    const editions = [edition(2026, [course({})])];
    expect(findPreviousSupplies(editions, 2026, editions[0].courses[0])).toBeNull();
  });

  it("복사본은 id가 없다", () => {
    const drafts = copyAsDrafts([row({ id: "x" })]);
    expect(drafts[0].id).toBeUndefined();
    expect(drafts[0].key).not.toBe("x");
  });
});
