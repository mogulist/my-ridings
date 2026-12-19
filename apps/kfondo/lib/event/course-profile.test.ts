import { localizeEvent } from "@/i18n/content";
import type { CoursePoint, Event } from "@/lib/types";
import { pickSupplies } from "./course-profile";

const point = (over: Partial<CoursePoint>): CoursePoint => ({
  id: "p1",
  kind: "aid",
  km: 40,
  aidKind: "snack",
  ...over,
});

const eventWith = (year: number, points?: CoursePoint[]) =>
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
        courses: [{ id: "granfondo", name: "그란폰도", distance: 120, points }],
      },
    },
  }) as unknown as Event;

describe("pickSupplies", () => {
  it("보급소만 km 순으로 번호를 붙이고, 코스 끝을 넘지 않게", () => {
    const event = eventWith(2026, [
      point({ id: "b", km: 125 }),
      point({ id: "t", kind: "toilet", km: 50 }),
      point({ id: "a", km: 30.04, cutoff: "11:30", name: "안동호 보트 선착장" }),
    ]);
    const { supplies, supplyYear } = pickSupplies(event, "granfondo", 2026, 120.3);
    expect(supplyYear).toBe(2026);
    expect(supplies.map((s) => [s.id, s.number, s.km, s.name, s.isFake])).toEqual([
      ["a", 1, 30, "안동호 보트 선착장", false],
      ["b", 2, 120.3, undefined, false],
    ]);
    expect(supplies[0].cutoff).toBe("11:30");
  });

  it("그해 보급소가 없으면 supplyYear는 null", () => {
    expect(pickSupplies(eventWith(2026), "granfondo", 2026, 120)).toEqual({ supplies: [], supplyYear: null });
    expect(pickSupplies(eventWith(2026, [point({ kind: "toilet" })]), "granfondo", 2026, 120).supplyYear).toBeNull();
    expect(pickSupplies(eventWith(2026, [point({})]), "granfondo", 2025, 120).supplyYear).toBeNull();
  });

  it("영어 화면에서는 영어 지명·메모, 없으면 한국어", () => {
    const event = eventWith(2026, [
      point({ id: "a", name: "구룡령", nameEn: "Guryongnyeong", note: "물만", noteEn: "Water only" }),
      point({ id: "b", km: 80, name: "중평삼거리" }),
    ]);
    const en = localizeEvent(event, "en");
    const { supplies } = pickSupplies(en, "granfondo", 2026, 120);
    expect(supplies.map((s) => [s.name, s.note])).toEqual([
      ["Guryongnyeong", "Water only"],
      ["중평삼거리", undefined],
    ]);
  });
});
