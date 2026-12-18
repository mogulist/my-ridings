import { localizeEvent } from "@/i18n/content";
import type { Event, SupplyStation } from "@/lib/types";
import { pickSupplies } from "./course-profile";

const supply = (over: Partial<SupplyStation>): SupplyStation => ({
  id: "s1",
  name: "구룡령 보급소",
  km: 40,
  kind: "snack",
  ...over,
});

const eventWith = (year: number, supplies?: SupplyStation[]) =>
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
        courses: [{ id: "granfondo", name: "그란폰도", distance: 120, supplies }],
      },
    },
  }) as unknown as Event;

describe("pickSupplies", () => {
  it("그해 보급소를 km 순으로, 코스 끝을 넘지 않게", () => {
    const event = eventWith(2026, [supply({ id: "b", km: 125 }), supply({ id: "a", km: 30.04, cutoff: "11:30" })]);
    const { supplies, supplyYear } = pickSupplies(event, "granfondo", 2026, 120.3);
    expect(supplyYear).toBe(2026);
    expect(supplies.map((s) => [s.id, s.km, s.isFake])).toEqual([
      ["a", 30, false],
      ["b", 120.3, false],
    ]);
    expect(supplies[0].cutoff).toBe("11:30");
  });

  it("그해 보급소가 없으면 supplyYear는 null", () => {
    expect(pickSupplies(eventWith(2026), "granfondo", 2026, 120)).toEqual({ supplies: [], supplyYear: null });
    expect(pickSupplies(eventWith(2026, [supply({})]), "granfondo", 2025, 120).supplyYear).toBeNull();
  });

  it("영어 화면에서는 영어 이름·메모, 없으면 한국어", () => {
    const event = eventWith(2026, [
      supply({ id: "a", nameEn: "Guryongnyeong", note: "물만", noteEn: "Water only" }),
      supply({ id: "b", km: 80 }),
    ]);
    const en = localizeEvent(event, "en");
    const { supplies } = pickSupplies(en, "granfondo", 2026, 120);
    expect(supplies.map((s) => [s.name, s.note])).toEqual([
      ["Guryongnyeong", "Water only"],
      ["구룡령 보급소", undefined],
    ]);
  });
});
