import { getAdminSession } from "@/lib/admin-session";
import { notFound } from "next/navigation";
import type { EventWithEditions } from "../../../types";
import { CourseDetailContent } from "./course-detail-content";

type PageProps = {
  params: Promise<{ id: string; courseId: string }>;
};

/** 코스 상세: 기본 정보, GPX, 지점·구간을 한 페이지에서 편집한다 */
export default async function CourseDetailPage({ params }: PageProps) {
  const { id, courseId } = await params;
  const { supabase, user } = await getAdminSession();
  if (!supabase || !user) return null;

  // 이전 연도 불러오기와 다른 해 GPX를 쓰려고 대회의 모든 에디션을 함께 읽는다
  const { data } = await supabase
    .from("events")
    .select("*, event_editions(*, courses(*, course_points(*), course_segments(*)))")
    .eq("id", id)
    .single();
  const event = data as EventWithEditions | null;
  if (!event) notFound();

  const edition = event.event_editions.find((ed) => ed.courses.some((c) => c.id === courseId));
  const course = edition?.courses.find((c) => c.id === courseId);
  if (!edition || !course) notFound();

  return <CourseDetailContent event={event} edition={edition} course={course} />;
}
