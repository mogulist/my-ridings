/** 대회·기록 결과·코스 페이지 주소. 언어 접두사는 i18n Link/router가 붙인다 */
export const eventPath = (eventId: string) => `/${eventId}`;

export const resultPath = (eventId: string, courseId: string, year: number | string, time: string, scope?: "full" | "kom") =>
  `/find-by-record/${eventId}/${courseId}/${year}/${time}${scope === "kom" ? "?scope=kom" : ""}`;

/** year가 없으면 최신 연도 코스 */
export const coursePath = (eventId: string, courseId: string, year?: number | string) =>
  `/${eventId}/course/${courseId}${year != null ? `/${year}` : ""}`;
