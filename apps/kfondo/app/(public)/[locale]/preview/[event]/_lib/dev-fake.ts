import type { PreviewData } from "./load-preview-data";

/** 시험용 가짜 데이터(개발 서버만): 세 번째 종목과 2016년부터의 연도. 서버·클라이언트 모두에서 쓰므로 "use client" 파일에 두지 않는다 */
export const FAKE_COURSE = { id: "ganada", name: "가나다폰도" } as const;
export const FAKE_FROM_YEAR = 2016;
/** 가장 오래된 연도를 복사해 FAKE_FROM_YEAR까지 채운 연도 목록(최신이 먼저) */
export function fakeOlderYears(years: number[]): number[] {
  const oldest = Math.min(...years);
  const out: number[] = [];
  for (let y = oldest - 1; y >= FAKE_FROM_YEAR; y--) out.push(y);
  return out;
}


/**
 * 개발용: 가장 오래된 연도를 복사해 2016년까지 채운다(같은 기록 파일을 씀).
 * 연도 줄이 길어졌을 때 화면을 확인하려는 것이라 숫자는 의미가 없다.
 */
export function expandYears(data: PreviewData): PreviewData {
  const oldest = data.editions[data.editions.length - 1];
  const years = fakeOlderYears(data.editions.map((e) => e.year));
  const editions = [...data.editions, ...years.map((year) => ({ ...oldest, year, date: `${year}${oldest.date.slice(4)}` }))];
  const trend = Object.fromEntries(
    Object.entries(data.trend).map(([id, cells]) => {
      const last = cells.find((c) => c.year === oldest.year);
      return [id, last ? [...cells, ...years.map((year) => ({ ...last, year }))] : cells];
    }),
  );
  return { ...data, editions, trend };
}
