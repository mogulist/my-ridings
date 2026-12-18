import { getEventParticipantTrend } from "@/lib/participants";
import type { Event, EventYearDetail } from "@/lib/types";
import { loadCourseProfile, type CourseProfile } from "./course-profile";

export type EditionStatus = NonNullable<EventYearDetail["status"]>;

export type PreviewCourse = {
  id: string;
  name: string;
  /** sorted-msec JSON의 키 (원래 한글 코스명) */
  sortedKey: string;
  distanceKm: number;
  elevationM: number | null;
  registered: number | null;
};

export type PreviewEdition = {
  year: number;
  date: string;
  status: EditionStatus;
  url?: string;
  notice?: string;
  sortedRecordsBlobUrl?: string;
  courses: PreviewCourse[];
};

/** 연도별 비교 한 칸. 값이 없으면 null(0과 구별) */
export type TrendCell = {
  year: number;
  registered: number | null;
  starters: number | null;
  finishers: number | null;
  dnf: number | null;
  /** 이 연도에 이 코스가 취소됨 */
  cancelled: boolean;
};

export type PreviewData = {
  eventId: string;
  name: string;
  location: string;
  /** 최신이 먼저 */
  editions: PreviewEdition[];
  trend: Record<string, TrendCell[]>;
  profiles: Record<string, CourseProfile | null>;
};

function toEdition(detail: EventYearDetail): PreviewEdition {
  return {
    year: detail.year,
    date: detail.date,
    status: detail.status ?? "ready",
    url: detail.url,
    notice: detail.notice,
    sortedRecordsBlobUrl: detail.sortedRecordsBlobUrl,
    courses: detail.courses.map((c) => ({
      id: c.id,
      name: c.name,
      sortedKey: c.originalName ?? c.name,
      distanceKm: c.distance,
      elevationM: c.elevation ?? null,
      registered: c.registered && c.registered > 0 ? c.registered : null,
    })),
  };
}

/** profiles: false면 GPX를 읽지 않는다(결과 페이지). 문자열 배열이면 그 코스만 읽는다(코스 페이지) */
export async function loadPreviewData(
  event: Event,
  opts: { profiles?: boolean | string[] } = {},
): Promise<PreviewData> {
  const editions = [...event.years]
    .sort((a, b) => b - a)
    .map((y) => toEdition(event.yearDetails[y]));

  // getEventParticipantTrend는 event.years를 제자리에서 정렬하므로 복사본을 넘긴다.
  const rawTrend = await getEventParticipantTrend({ ...event, years: [...event.years] });

  const trend: Record<string, TrendCell[]> = {};
  for (const course of rawTrend) {
    trend[course.id] = [...course.yearlyData]
      .sort((a, b) => a.year - b.year)
      .map((row) => {
        const edition = editions.find((e) => e.year === row.year);
        const hasCourse = edition?.courses.some((c) => c.id === course.id) ?? false;
        const cancelled =
          edition?.status === "cancelled" ||
          (edition?.status === "completed" && row.participants === 0 && Boolean(edition.notice));
        const noRecords = row.participants === 0;
        return {
          year: row.year,
          registered: hasCourse && row.registered > 0 ? row.registered : null,
          starters: cancelled || noRecords ? null : row.participants,
          finishers: cancelled || noRecords ? null : row.participants - row.dnf,
          dnf: cancelled || noRecords ? null : row.dnf,
          cancelled,
        };
      });
  }

  const allIds = [...new Set(editions.flatMap((e) => e.courses.map((c) => c.id)))];
  const want = opts.profiles ?? true;
  const courseIds = want === true ? allIds : want === false ? [] : allIds.filter((id) => want.includes(id));
  const profileList = await Promise.all(courseIds.map((id) => loadCourseProfile(event, id)));
  const profiles = Object.fromEntries(courseIds.map((id, i) => [id, profileList[i]]));

  return {
    eventId: event.id,
    name: event.name ?? `${event.location} 그란폰도`,
    location: event.location,
    editions,
    trend,
    profiles,
  };
}
