import type { Event } from "@/lib/types";
import { loadCoursePageData } from "./course-page-data";
import { courseTabPath } from "./routes";

/** rows: 연도별 [거리, 상승 고도] */
const eventWith = (rows: Record<number, [number, number]>) =>
  ({
    id: "change-test",
    name: "테스트 그란폰도",
    location: "테스트",
    years: Object.keys(rows).map(Number),
    yearDetails: Object.fromEntries(
      Object.entries(rows).map(([year, [distance, elevation]]) => [
        year,
        {
          year: Number(year),
          date: `${year}.05.01`,
          courses: [{ id: "granfondo", name: "그란폰도", distance, elevation }],
        },
      ]),
    ),
  }) as unknown as Event;

const latestYear = async (rows: Record<number, [number, number]>) =>
  (await loadCoursePageData(eventWith(rows), "granfondo", undefined, "테스트"))!.years[0];

describe("loadCoursePageData 전년 대비", () => {
  it("올해 상승 고도가 0이면 정보 없음이고, 거리가 거의 같으면 코스 변경이 아니다", async () => {
    const year = await latestYear({ 2025: [100.1, 1701], 2026: [100, 0] });
    expect(year.elevationM).toBeNull();
    expect(year.changed).toBeNull();
  });

  it("작년 상승 고도가 0이면 거리 차이만 보여 준다", async () => {
    const year = await latestYear({ 2025: [98, 0], 2026: [100, 1298] });
    expect(year.changed).toEqual({ fromYear: 2025, dKm: 2, dEle: null });
  });

  it("두 해 모두 있으면 상승 고도 차이로도 판단한다", async () => {
    const year = await latestYear({ 2025: [100, 1500], 2026: [100, 1560] });
    expect(year.changed).toEqual({ fromYear: 2025, dKm: 0, dEle: 60 });
  });
});

describe("courseTabPath", () => {
  // 공룡나라: 메디오폰도는 2026이 마지막, 우중 그란폰도(granfondo)는 2027 예정이 있다
  const granfondo = { id: "granfondo", years: [2027, 2026] };

  it("그 종목에 더 새 해가 있으면 보고 있는 연도를 붙인다", () => {
    expect(courseTabPath("dinosour", granfondo, 2026)).toBe("/dinosour/course/granfondo/2026");
  });

  it("그 종목의 최신 해거나 그해가 없으면 연도를 뺀다", () => {
    expect(courseTabPath("dinosour", granfondo, 2027)).toBe("/dinosour/course/granfondo");
    expect(courseTabPath("dinosour", { id: "mediofondo", years: [2026] }, 2026)).toBe("/dinosour/course/mediofondo");
    expect(courseTabPath("dinosour", { id: "mediofondo", years: [2026] }, 2027)).toBe("/dinosour/course/mediofondo");
  });
});
