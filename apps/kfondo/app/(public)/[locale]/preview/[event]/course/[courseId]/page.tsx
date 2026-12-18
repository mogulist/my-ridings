import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { EventHeader } from "@/components/EventHeader";
import type { Locale } from "@/i18n/routing";
import { getEventById } from "@/lib/db/events";
import { CoursePage, type CourseYear } from "../../_components/CoursePage";
import { loadCourseProfile } from "../../_lib/course-profile";
import { loadPreviewData } from "../../_lib/load-preview-data";

/**
 * 시안의 코스 페이지. 고도 프로필을 위에 고정하고 아래에서 오르막·구간표를 넘겨 본다.
 * ?year=2023 으로 그해 코스(GPX, 보급소, 취소 여부)를 본다. 없으면 가장 최근 연도.
 */
export const metadata: Metadata = {
  title: "코스 시안 | K-Fondo",
  robots: { index: false, follow: false },
};

type Props = {
  params: Promise<{ locale: Locale; event: string; courseId: string }>;
  searchParams: Promise<{ year?: string }>;
};

/** 거리 1km, 상승고도 50m 이상 달라지면 코스가 바뀐 것으로 본다 */
const CHANGE_KM = 1;
const CHANGE_M = 50;

export default async function PreviewCoursePage({ params, searchParams }: Props) {
  const { locale, event: slug, courseId } = await params;
  const { year: yearParam } = await searchParams;
  setRequestLocale(locale);
  const event = await getEventById(slug, "ko");
  if (!event) notFound();

  const data = await loadPreviewData(event, { profiles: false });

  // 이 코스가 있는 연도들(최신이 먼저)
  const rows = data.editions.flatMap((e) => {
    const c = e.courses.find((x) => x.id === courseId);
    if (!c) return [];
    const cell = data.trend[courseId]?.find((t) => t.year === e.year);
    return [{ edition: e, course: c, cancelled: e.status === "cancelled" || Boolean(cell?.cancelled) }];
  });
  if (rows.length === 0) notFound();

  const years: CourseYear[] = rows.map((r, i) => {
    const prev = rows[i + 1];
    const dKm = prev ? r.course.distanceKm - prev.course.distanceKm : 0;
    const dEle = prev && r.course.elevationM != null && prev.course.elevationM != null ? r.course.elevationM - prev.course.elevationM : 0;
    const changed = prev && (Math.abs(dKm) >= CHANGE_KM || Math.abs(dEle) >= CHANGE_M) ? { fromYear: prev.edition.year, dKm, dEle } : null;
    return {
      year: r.edition.year,
      distanceKm: r.course.distanceKm,
      elevationM: r.course.elevationM,
      cancelled: r.cancelled,
      notice: r.cancelled ? r.edition.notice : undefined,
      changed,
    };
  });

  const requested = Number(yearParam);
  const selected = years.find((y) => y.year === requested) ?? years[0];
  const course = rows.find((r) => r.edition.year === selected.year)!.course;
  const profile = await loadCourseProfile(event, courseId, selected.year);
  const yearCourses = data.editions.find((e) => e.year === selected.year)?.courses ?? data.editions[0].courses;

  return (
    <>
      <EventHeader eventTitle={data.name} />
      <CoursePage
        key={`${courseId}-${selected.year}`}
        eventId={data.eventId}
        eventName={data.name}
        course={course}
        courses={yearCourses.map((c) => ({ id: c.id, name: c.name }))}
        years={years}
        selectedYear={selected.year}
        isLatest={selected.year === years[0].year}
        profile={profile}
      />
    </>
  );
}
