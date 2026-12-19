import { localizeEvent } from "@/i18n/content";
import type { CoursePoint, CourseSegment, Event } from "@/lib/types";
import { pickCoursePoints } from "./course-profile";

const point = (over: Partial<CoursePoint>): CoursePoint => ({
  id: "p1",
  kind: "aid",
  km: 40,
  aidKind: "snack",
  ...over,
});

const eventWith = (year: number, points?: CoursePoint[], segments?: CourseSegment[]) =>
  ({
    id: "test",
    name: "테스트 그란폰도",
    location: "테스트",
    years: [year],
    yearDetails: {
      [year]: {
        year,
        date: `${year}.05.01`,
        status: "completed",
        courses: [{ id: "granfondo", name: "그란폰도", distance: 120, points, segments }],
      },
    },
  }) as unknown as Event;

describe("pickCoursePoints", () => {
  it("보급소가 아닌 지점과 구간도 고른다. 구간은 코스 끝으로 맞추고 길이 0은 뺀다", () => {
    const event = eventWith(
      2026,
      [
        point({ id: "t", kind: "toilet", km: 50, aidKind: undefined }),
        point({ id: "c", kind: "cutoff", km: 70, cutoff: "12:00", aidKind: undefined }),
      ],
      [
        { id: "k", kind: "kom", fromKm: 100, toKm: 130, name: "구룡령" },
        { id: "z", kind: "timing", fromKm: 125, toKm: 128 },
      ],
    );
    const r = pickCoursePoints(event, "granfondo", 2026, 120);
    expect(r.supplyYear).toBe(2026);
    expect(r.supplies).toEqual([]);
    expect(r.points.map((p) => [p.id, p.kind, p.km, p.cutoff])).toEqual([
      ["t", "toilet", 50, undefined],
      ["c", "cutoff", 70, "12:00"],
    ]);
    expect(r.segments.map((g) => [g.id, g.fromKm, g.toKm, g.name])).toEqual([["k", 100, 120, "구룡령"]]);
  });

  it("보급소만 km 순으로 번호를 붙이고, 코스 끝을 넘지 않게", () => {
    const event = eventWith(2026, [
      point({ id: "b", km: 125 }),
      point({ id: "t", kind: "toilet", km: 50 }),
      point({ id: "a", km: 30.04, cutoff: "11:30", name: "안동호 보트 선착장" }),
    ]);
    const { supplies, supplyYear } = pickCoursePoints(event, "granfondo", 2026, 120.3);
    expect(supplyYear).toBe(2026);
    expect(supplies.map((s) => [s.id, s.number, s.km, s.name, s.isFake])).toEqual([
      ["a", 1, 30, "안동호 보트 선착장", false],
      ["b", 2, 120.3, undefined, false],
    ]);
    expect(supplies[0].cutoff).toBe("11:30");
  });

  it("그해 보급소가 없으면 supplyYear는 null", () => {
    expect(pickCoursePoints(eventWith(2026), "granfondo", 2026, 120)).toEqual({
      supplies: [],
      points: [],
      segments: [],
      supplyYear: null,
    });
    expect(pickCoursePoints(eventWith(2026, [point({})]), "granfondo", 2025, 120).supplyYear).toBeNull();
  });

  it("영어 화면에서는 영어 지명·메모, 없으면 한국어", () => {
    const event = eventWith(2026, [
      point({ id: "a", name: "구룡령", nameEn: "Guryongnyeong", note: "물만", noteEn: "Water only" }),
      point({ id: "b", km: 80, name: "중평삼거리" }),
    ]);
    const en = localizeEvent(event, "en");
    const { supplies } = pickCoursePoints(en, "granfondo", 2026, 120);
    expect(supplies.map((s) => [s.name, s.note])).toEqual([
      ["Guryongnyeong", "Water only"],
      ["중평삼거리", undefined],
    ]);
  });
});
