/** 대회·기록 결과·코스 페이지 주소. 언어 접두사는 i18n Link/router가 붙인다 */
export const eventPath = (eventId: string) => `/${eventId}`;

export const resultPath = (eventId: string, courseId: string, year: number | string, time: string, scope?: "full" | "kom") =>
  `/find-by-record/${eventId}/${courseId}/${year}/${time}${scope === "kom" ? "?scope=kom" : ""}`;

/** year가 없으면 최신 연도 코스 */
export const coursePath = (eventId: string, courseId: string, year?: number | string) =>
  `/${eventId}/course/${courseId}${year != null ? `/${year}` : ""}`;

/**
 * 종목 탭 주소. 그 종목에 보고 있는 해가 있으면 같은 해로 간다.
 * 그 해가 그 종목의 최신이거나 없으면 연도 없는 주소(최신 코스)
 */
export const courseTabPath = (eventId: string, course: { id: string; years?: number[] }, selectedYear: number) => {
  const keep = course.years?.includes(selectedYear) && selectedYear !== Math.max(...course.years);
  return coursePath(eventId, course.id, keep ? selectedYear : undefined);
};
