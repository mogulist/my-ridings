import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { EventHeader } from "@/components/EventHeader";
import type { Locale } from "@/i18n/routing";
import { getEventById } from "@/lib/db/events";
import { CoursePage } from "../../_components/CoursePage";
import { loadPreviewData } from "../../_lib/load-preview-data";

/** 시안의 코스 페이지. 고도 프로필을 위에 고정하고 아래에서 오르막·구간표를 넘겨 본다 */
export const revalidate = 2592000;

export const metadata: Metadata = {
  title: "코스 시안 | K-Fondo",
  robots: { index: false, follow: false },
};

type Props = { params: Promise<{ locale: Locale; event: string; courseId: string }> };

export async function generateStaticParams() {
  return [];
}

export default async function PreviewCoursePage({ params }: Props) {
  const { locale, event: slug, courseId } = await params;
  setRequestLocale(locale);
  const event = await getEventById(slug, "ko");
  if (!event) notFound();

  const data = await loadPreviewData(event, { profiles: [courseId] });
  // 이 코스가 있는 가장 최근 연도의 정보
  const edition = data.editions.find((e) => e.courses.some((c) => c.id === courseId));
  const course = edition?.courses.find((c) => c.id === courseId);
  if (!edition || !course) notFound();

  return (
    <>
      <EventHeader eventTitle={data.name} />
      <CoursePage
        eventId={data.eventId}
        eventName={data.name}
        course={course}
        courses={data.editions[0].courses.map((c) => ({ id: c.id, name: c.name }))}
        profile={data.profiles[courseId] ?? null}
      />
    </>
  );
}
