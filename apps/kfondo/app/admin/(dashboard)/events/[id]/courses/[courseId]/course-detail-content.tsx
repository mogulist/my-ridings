"use client";

import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CourseEditor } from "../../../course-editor";
import type { CourseWithPoints, EventEditionWithCourses, EventWithEditions } from "../../../types";

export function CourseDetailContent({
  event,
  edition,
  course,
}: {
  event: EventWithEditions;
  edition: EventEditionWithCourses;
  course: CourseWithPoints;
}) {
  const backHref = `/admin/events/${event.id}?tab=courses`;
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" asChild>
          <Link href={backHref} aria-label="코스 목록으로">
            <ChevronLeft className="h-5 w-5" />
          </Link>
        </Button>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            {edition.year}년 {course.name}
          </h1>
          <p className="text-sm text-muted-foreground">
            {event.name} · {course.course_type} · {course.distance}km
          </p>
        </div>
      </div>

      <CourseEditor
        course={course}
        edition={edition}
        editions={event.event_editions}
        eventSlug={event.slug}
      />
    </div>
  );
}
