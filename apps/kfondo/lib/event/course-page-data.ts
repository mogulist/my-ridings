import type { CourseYear } from "@/components/event/CoursePage";
import type { Event } from "@/lib/types";
import { CHANGE_M, isSameDistance } from "./course-change";
import { findOtherLengthGpxYear, loadCourseProfile } from "./course-profile";
import { FAKE_COURSE } from "./dev-fake";
import { loadEventData } from "./load-event-data";

const IS_DEV = process.env.NODE_ENV === "development";

/**
 * 코스 페이지 데이터. year가 없으면 최신 연도.
 * 이 종목이 없거나 그해 대회에 이 종목이 없으면 null(404).
 * 개발 서버에서만: 가짜 종목(ganada)과 2016년~가장 오래된 해 전의 가짜 연도를 받는다.
 */
export async function loadCoursePageData(event: Event, requestedId: string, year: number | undefined, fallbackName: string) {
  const isFake = IS_DEV && requestedId === FAKE_COURSE.id;
  const data = await loadEventData(event, { profiles: false, fallbackName });
  const courseId = isFake ? (data.editions[0]?.courses.at(-1)?.id ?? requestedId) : requestedId;

  // 이 코스가 있는 연도들(최신이 먼저)
  const rows = data.editions.flatMap((e) => {
    const c = e.courses.find((x) => x.id === courseId);
    if (!c) return [];
    const cell = data.trend[courseId]?.find((t) => t.year === e.year);
    return [{ edition: e, course: c, cancelled: e.status === "cancelled" || Boolean(cell?.cancelled) }];
  });
  if (rows.length === 0) return null;

  const years: CourseYear[] = rows.map((r, i) => {
    const prev = rows[i + 1];
    const dKm = prev ? r.course.distanceKm - prev.course.distanceKm : 0;
    // 한쪽이라도 상승 고도를 모르면 거리만으로 판단한다
    const dEle =
      prev && r.course.elevationM != null && prev.course.elevationM != null ? r.course.elevationM - prev.course.elevationM : null;
    const changed =
      prev && (!isSameDistance(r.course.distanceKm, prev.course.distanceKm) || (dEle != null && Math.abs(dEle) >= CHANGE_M))
        ? { fromYear: prev.edition.year, dKm, dEle }
        : null;
    return {
      year: r.edition.year,
      distanceKm: r.course.distanceKm,
      elevationM: r.course.elevationM,
      cancelled: r.cancelled,
      notice: r.cancelled ? r.edition.notice : undefined,
      changed,
    };
  });

  const oldest = years[years.length - 1].year;
  const fakeYear = IS_DEV && year != null && year >= 2016 && year < oldest ? year : null;
  const selected = fakeYear ? years[years.length - 1] : year == null ? years[0] : years.find((y) => y.year === year);
  if (!selected) return null;

  const course = rows.find((r) => r.edition.year === selected.year)!.course;
  const profile = await loadCourseProfile(event, courseId, selected.year);
  const yearCourses = data.editions.find((e) => e.year === selected.year)?.courses ?? data.editions[0].courses;
  // 종목 탭에서 같은 연도로 넘어갈 수 있는지 알려 준다
  const courseYears = (id: string) => data.editions.filter((e) => e.courses.some((c) => c.id === id)).map((e) => e.year);

  return {
    key: `${requestedId}-${fakeYear ?? selected.year}`,
    eventId: data.eventId,
    eventName: data.name,
    course: isFake ? { ...course, id: FAKE_COURSE.id, name: FAKE_COURSE.name } : course,
    courses: yearCourses.map((c) => ({ id: c.id, name: c.name, years: courseYears(c.id) })),
    years,
    selectedYear: fakeYear ?? selected.year,
    isLatest: !fakeYear && selected.year === years[0].year,
    profile,
    otherGpxYear: profile ? null : findOtherLengthGpxYear(event, courseId, selected.year),
  };
}
