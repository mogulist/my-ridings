import type { Metadata, ResolvingMetadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { EventHeader } from "@/components/EventHeader";
import { CoursePage } from "@/components/event/CoursePage";
import { EventShell } from "@/components/event/EventShell";
import type { Locale } from "@/i18n/routing";
import { pageAlternates } from "@/i18n/urls";
import { getEventById } from "@/lib/db/events";
import { loadCoursePageData } from "@/lib/event/course-page-data";
import { coursePath } from "@/lib/event/routes";

/**
 * 코스 페이지 공통. /[event]/course/[courseId]는 최신 연도, /[event]/course/[courseId]/[year]는 그해 코스.
 * 연도를 주소에 넣어 둘 다 정적으로 캐시한다.
 */
export type CourseRouteParams = { locale: Locale; event: string; courseId: string; year?: string };

const parseYear = (year?: string) => {
  if (year == null) return { ok: true as const, year: undefined };
  return /^\d{4}$/.test(year) ? { ok: true as const, year: Number(year) } : { ok: false as const };
};

export async function renderCoursePage({ locale, event: slug, courseId, year }: CourseRouteParams) {
  setRequestLocale(locale);
  const parsed = parseYear(year);
  if (!parsed.ok) notFound();
  const t = await getTranslations();
  const event = await getEventById(slug, locale);
  if (!event) notFound();
  const props = await loadCoursePageData(event, courseId, parsed.year, t("event.defaultName", { v0: event.location }));
  if (!props) notFound();
  const { key, ...rest } = props;
  return (
    <EventShell>
      <EventHeader eventTitle={props.eventName} eventId={slug} page="course" width="max-w-6xl" />
      <CoursePage key={key} {...rest} />
    </EventShell>
  );
}

export async function courseMetadata(
  { locale, event: slug, courseId, year }: CourseRouteParams,
  parent: ResolvingMetadata,
): Promise<Metadata> {
  setRequestLocale(locale);
  const t = await getTranslations();
  const event = await getEventById(slug, locale);
  if (!event) return { title: t("errors.notFoundTitle") };
  const name = event.name || t("event.defaultName", { v0: event.location });
  const latestYear = Math.max(...event.years.filter((y) => event.yearDetails[y]?.courses.some((c) => c.id === courseId)), 0);
  const y = year ? Number(year) : latestYear;
  const course = event.yearDetails[y]?.courses.find((c) => c.id === courseId);
  if (!course) return { title: t("map.title") };
  // 최신 연도는 연도 없는 주소가 대표 주소
  const isLatest = y === latestYear;
  const title = isLatest
    ? t("eventUi.seo.courseTitleLatest", { name, course: course.name })
    : t("eventUi.seo.courseTitle", { year: y, name, course: course.name });
  const description = t("eventUi.seo.courseDescription", { year: y, name, course: course.name });
  const alternates = pageAlternates(coursePath(slug, courseId, isLatest ? undefined : y), locale);
  // openGraph를 따로 쓰면 상위의 미리보기 이미지가 빠지므로 이어받는다.
  const images = (await parent).openGraph?.images;
  return {
    title,
    description,
    alternates,
    openGraph: { url: alternates.canonical, title, description, locale: locale === "en" ? "en_US" : "ko_KR", type: "website", images },
    twitter: { card: "summary_large_image", title, description },
  };
}
