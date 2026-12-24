/**
 * 기록 파일의 줄 수로는 출발 인원을 알 수 없는 해.
 * 설악 2015~2019년 원본에는 미완주자 명단이 거의 없어, 그대로 세면 완주율이 100%에 가깝게 나온다.
 * 숫자는 대회 사무국 통계의 종목별 출발 인원, null은 종목별 인원이 공개되지 않아 알 수 없다는 뜻.
 */
const OFFICIAL_STARTERS: Record<string, Record<number, Record<string, number> | null>> = {
  seorak: {
    // 그란폰도 한 종목: 접수 1,031명 - 불참 138명 (https://seorak.raceplan.co.kr/history3)
    2015: { granfondo: 893 },
    // 2016~2019년 공식 통계의 출발 인원은 종목을 합친 값뿐이다
    2016: null,
    2017: null,
    2018: null,
    2019: null,
  },
};

/** undefined면 기록 파일로 센다 */
export function officialStarters(eventId: string, year: number, courseId: string): number | null | undefined {
  const years = OFFICIAL_STARTERS[eventId];
  if (!years || !(year in years)) return undefined;
  return years[year]?.[courseId] ?? null;
}
