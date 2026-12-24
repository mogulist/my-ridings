import { getEventParticipantTrend } from "@/lib/participants";
import { tryFetchParticipantRecordsFromBlob } from "@/lib/participant-records-blob";
import type { Event, EventYearDetail } from "@/lib/types";
import { hasOnlyKomRecords } from "@/lib/record-scope";
import { loadCourseProfile } from "./course-profile";
import { officialStarters } from "./official-starters";

export type EditionStatus = NonNullable<EventYearDetail["status"]>;

export type EventCourse = {
  id: string;
  name: string;
  /** sorted-msec JSON의 키 (원래 한글 코스명) */
  sortedKey: string;
  distanceKm: number;
  elevationM: number | null;
  registered: number | null;
  /** 이 종목에 KOM 구간 기록이 있다 */
  hasKom: boolean;
};

export type EventEdition = {
  year: number;
  date: string;
  status: EditionStatus;
  url?: string;
  notice?: string;
  sortedRecordsBlobUrl?: string;
  /** KOM 구간 기록 JSON */
  komSortedRecordsBlobUrl?: string;
  /** 공식 자료가 KOM 구간 기록만 있는 해 */
  komOnly: boolean;
  courses: EventCourse[];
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
  /** KOM 구간 기록만 공개된 해: 출발·완주는 알 수 없고 KOM 기록자 수만 안다 */
  komRiders?: number | null;
  /** 이 해에는 이 종목이 열리지 않았다 */
  noCourse?: boolean;
  /** 이 해 종목 이름이 시리즈 이름과 다를 때(예: 우중폰도) */
  courseName?: string;
};

export type EventData = {
  eventId: string;
  name: string;
  location: string;
  /** 최신이 먼저 */
  editions: EventEdition[];
  trend: Record<string, TrendCell[]>;
  /** 코스별 오르막 수. GPX가 없으면 null. 프로필 전체는 브라우저로 보내지 않는다 */
  climbCounts: Record<string, number | null>;
};

function toEdition(detail: EventYearDetail): EventEdition {
  return {
    year: detail.year,
    date: detail.date,
    status: detail.status ?? "ready",
    url: detail.url,
    notice: detail.notice,
    sortedRecordsBlobUrl: detail.sortedRecordsBlobUrl,
    komSortedRecordsBlobUrl: detail.komSortedRecordsBlobUrl?.trim() || undefined,
    komOnly: hasOnlyKomRecords(detail),
    courses: detail.courses.map((c) => ({
      id: c.id,
      name: c.name,
      sortedKey: c.originalName ?? c.name,
      distanceKm: c.distance,
      elevationM: c.elevation && c.elevation > 0 ? c.elevation : null,
      registered: c.registered && c.registered > 0 ? c.registered : null,
      hasKom: c.hasKom === true,
    })),
  };
}

/** profiles: false면 GPX를 읽지 않는다(결과·코스 페이지) */
export async function loadEventData(
  event: Event,
  opts: {
    profiles?: boolean;
    /** false면 연도별 인원(전체 기록 파일 파싱)을 건너뛴다. 요청마다 그리는 결과 페이지용 */
    trend?: boolean;
    /** 대회 이름이 비었을 때(언어별 기본 이름) */
    fallbackName?: string;
  } = {},
): Promise<EventData> {
  const editions = [...event.years]
    .sort((a, b) => b - a)
    .map((y) => toEdition(event.yearDetails[y]));

  // getEventParticipantTrend는 event.years를 제자리에서 정렬하므로 복사본을 넘긴다.
  const rawTrend = opts.trend === false ? [] : await getEventParticipantTrend({ ...event, years: [...event.years] });

  const trend: Record<string, TrendCell[]> = {};
  for (const course of rawTrend) {
    trend[course.id] = [...course.yearlyData]
      .sort((a, b) => a.year - b.year)
      .map((row) => {
        const edition = editions.find((e) => e.year === row.year);
        const yearCourse = edition?.courses.find((c) => c.id === course.id);
        const hasCourse = Boolean(yearCourse);
        const cancelled =
          edition?.status === "cancelled" ||
          (edition?.status === "completed" && row.participants === 0 && Boolean(edition.notice));
        const noRecords = row.participants === 0;
        const hidden = cancelled || noRecords;
        const finishers = row.participants - row.dnf;
        const official = officialStarters(event.id, row.year, course.id);
        const starters = official === undefined ? row.participants : official;
        return {
          year: row.year,
          registered: hasCourse && row.registered > 0 ? row.registered : null,
          starters: hidden ? null : starters,
          finishers: hidden ? null : finishers,
          dnf: hidden || starters == null ? null : starters - finishers,
          cancelled,
          noCourse: !hasCourse,
          courseName: yearCourse && yearCourse.name !== course.name ? yearCourse.name : undefined,
        };
      });
  }

  // KOM 구간 기록만 공개된 해는 위 집계에서 빠진다. 종목별 KOM 기록자 수만 세어 한 칸으로 넣는다
  if (opts.trend !== false) {
    const norm = (s: string) => s.replace(/\s+/g, "").toLowerCase();
    await Promise.all(
      editions
        .filter((e) => e.komOnly)
        .map(async (e) => {
          const url = event.yearDetails[e.year]?.komRecordsBlobUrl?.trim();
          const rows = url ? await tryFetchParticipantRecordsFromBlob(url, event.id, e.year) : null;
          if (!rows) return;
          for (const c of e.courses) {
            const want = norm(`${c.sortedKey}(kom)`);
            const n = rows.filter(
              (r) => norm(String(r.Event ?? "")) === want && !["DNS", "DNF", "INVALID"].includes(String(r.Status ?? "")),
            ).length;
            if (n === 0) continue;
            (trend[c.id] ??= []).push({
              year: e.year,
              registered: null,
              starters: null,
              finishers: null,
              dnf: null,
              cancelled: false,
              komRiders: n,
            });
          }
        }),
    );
    for (const cells of Object.values(trend)) cells.sort((a, b) => a.year - b.year);
  }

  const allIds = [...new Set(editions.flatMap((e) => e.courses.map((c) => c.id)))];
  const courseIds = opts.profiles === false ? [] : allIds;
  const profileList = await Promise.all(courseIds.map((id) => loadCourseProfile(event, id)));
  const climbCounts = Object.fromEntries(courseIds.map((id, i) => [id, profileList[i]?.climbs.length ?? null]));

  return {
    eventId: event.id,
    name: event.name || opts.fallbackName || event.location,
    location: event.location,
    editions,
    trend,
    climbCounts,
  };
}
