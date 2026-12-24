/**
 * @jest-environment node
 */
import { getEventById } from "@/lib/db/events";
import { getFindByRecordData } from "@/lib/find-by-record-data";
import type { Event } from "@/lib/types";
import { loadEventData } from "./load-event-data";

jest.mock("@/lib/db/events", () => ({ getEventById: jest.fn() }));

const YEARS = [2014, 2015, 2016];

const event = {
  id: "seorak",
  name: "설악 그란폰도",
  location: "설악",
  years: YEARS,
  yearDetails: Object.fromEntries(
    YEARS.map((year) => [
      year,
      {
        year,
        date: `${year}-05-20`,
        status: "completed",
        recordsBlobUrl: `https://example.com/records-${year}.json`,
        sortedRecordsBlobUrl: `https://example.com/sorted-${year}.json`,
        courses: [{ id: "granfondo", name: "그란폰도", distance: 208, registered: 0 }],
      },
    ]),
  ),
} as unknown as Event;

const record = (BIB_NO: number, Status = "") => ({ BIB_NO, Gender: "M", Event: "그란폰도", Time: "09:00:00", Status });

beforeEach(() => {
  jest.mocked(getEventById).mockResolvedValue(event);
  global.fetch = jest.fn(async (input) => ({
    ok: true,
    json: async () =>
      String(input).includes("sorted")
        ? { 그란폰도: [32400000, 32400000] }
        : [record(1), record(2), record(3, "DNF")],
  })) as jest.Mock;
});

const cell = async (year: number) => {
  const data = await loadEventData(event, { profiles: false });
  return data.trend.granfondo.find((c) => c.year === year);
};

test("공식 출발 인원이 있는 해는 그 값을 쓴다", async () => {
  expect(await cell(2015)).toMatchObject({ starters: 893, finishers: 2, dnf: 891 });
});

test("종목별 출발 인원이 없는 해는 출발·미완주를 비우고 완주는 남긴다", async () => {
  expect(await cell(2016)).toMatchObject({ starters: null, finishers: 2, dnf: null });
});

test("지정하지 않은 해는 기록 파일로 센다", async () => {
  expect(await cell(2014)).toMatchObject({ starters: 3, finishers: 2, dnf: 1 });
});

test("기록 찾기의 출발자 순위도 같은 기준을 쓴다", async () => {
  const find = (year: string) => getFindByRecordData("seorak", "granfondo", year, "090001");
  expect(await find("2015")).toMatchObject({ totalParticipants: 893, finishers: 2 });
  expect(await find("2016")).toMatchObject({ totalParticipants: null, percentileByParticipants: null, finishers: 2 });
  expect(await find("2014")).toMatchObject({ totalParticipants: 3 });
});
