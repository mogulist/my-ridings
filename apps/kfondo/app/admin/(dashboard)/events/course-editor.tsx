"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ClipboardPaste, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Form } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { createClient } from "@/lib/supabase/client";
import { revalidateEventPage } from "@/app/actions/revalidate";
import type { CoursePointRow, CourseSegmentRow } from "@/lib/database.types";
import {
  AID_KINDS,
  IMPORT_EXAMPLE,
  POINT_KINDS,
  SEGMENT_KINDS,
  parseImport,
  planPointSave,
  planSegmentSave,
  pointToDraft,
  segmentToDraft,
  sortPoints,
  sortSegments,
  validatePoints,
  validateSegments,
  type PointDraft,
  type SegmentDraft,
} from "./course-points";
import {
  BasicFields,
  LinkFields,
  RouteFields,
  courseDefaults,
  coursePayload,
  courseSchema,
  type CourseValues,
} from "./course-fields";
import { CoursePointsEditor } from "./course-points-editor";
import type { CourseWithPoints, EventEditionWithCourses } from "./types";

/** 비교용: 화면 키를 빼고 km 순으로 */
const snapshot = (points: PointDraft[], segments: SegmentDraft[]) =>
  JSON.stringify([sortPoints(points), sortSegments(segments)], (name, value) =>
    name === "key" ? undefined : value,
  );

/**
 * 코스 페이지 편집 전체. 기본 정보와 코스(링크, GPX, 지점·구간)를
 * 아래 저장 줄 하나로 저장한다.
 */
export function CourseEditor({
  course,
  edition,
  editions,
  eventSlug,
}: {
  course: CourseWithPoints;
  edition: EventEditionWithCourses;
  editions: EventEditionWithCourses[];
  eventSlug: string;
}) {
  const router = useRouter();
  const form = useForm<CourseValues>({
    resolver: zodResolver(courseSchema),
    defaultValues: courseDefaults(course),
  });
  const [savedPoints, setSavedPoints] = useState<CoursePointRow[]>(course.course_points ?? []);
  const [savedSegments, setSavedSegments] = useState<CourseSegmentRow[]>(course.course_segments ?? []);
  const [points, setPoints] = useState<PointDraft[]>(() =>
    sortPoints((course.course_points ?? []).map(pointToDraft)),
  );
  const [segments, setSegments] = useState<SegmentDraft[]>(() =>
    sortSegments((course.course_segments ?? []).map(segmentToDraft)),
  );
  const [showErrors, setShowErrors] = useState(false);
  const [saving, setSaving] = useState(false);
  const [gpxUploading, setGpxUploading] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState("");
  const [importErrors, setImportErrors] = useState<string[]>([]);

  const distance = useWatch({ control: form.control, name: "distance" });
  const gpxUrl = useWatch({ control: form.control, name: "gpx_blob_url" });

  const savedSnapshot = useMemo(
    () => snapshot(savedPoints.map(pointToDraft), savedSegments.map(segmentToDraft)),
    [savedPoints, savedSegments],
  );
  const pointsDirty = snapshot(points, segments) !== savedSnapshot;
  const formDirty = form.formState.isDirty;
  const dirty = pointsDirty || formDirty;

  const pointErrors = useMemo(
    () =>
      [...validatePoints(points, distance), ...validateSegments(segments, distance)].filter((i) => !i.warning)
        .length,
    [points, segments, distance],
  );
  const formErrors = Object.keys(form.formState.errors).length;

  // 저장하지 않고 페이지를 떠나려 하면 묻는다
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  function applyImport() {
    const result = parseImport(importText);
    if (!result.ok) {
      setImportErrors(result.errors);
      return;
    }
    setImportErrors([]);
    for (const [name, value] of Object.entries(result.course)) {
      form.setValue(name as keyof CourseValues, value as never, { shouldDirty: true });
    }
    if (result.points) setPoints(result.points);
    if (result.segments) setSegments(result.segments);
    setImportOpen(false);
    setImportText("");
    const parts = [
      Object.keys(result.course).length ? `코스 정보 ${Object.keys(result.course).length}칸` : null,
      result.points ? `지점 ${result.points.length}개` : null,
      result.segments ? `구간 ${result.segments.length}개` : null,
    ].filter(Boolean);
    toast.success(`${parts.join(", ")}을(를) 채웠습니다. 확인 후 저장하세요.`);
  }

  function revert() {
    form.reset(courseDefaults(course));
    setPoints(sortPoints(savedPoints.map(pointToDraft)));
    setSegments(sortSegments(savedSegments.map(segmentToDraft)));
    setShowErrors(false);
  }

  async function save() {
    setShowErrors(true);
    const formOk = await form.trigger();
    if (!formOk || pointErrors > 0) {
      toast.error("입력을 확인하세요.");
      return;
    }
    const values = form.getValues();
    const duplicate = edition.courses.some(
      (c) =>
        c.id !== course.id &&
        c.course_type.trim() === values.course_type.trim() &&
        c.name.trim() === values.name.trim(),
    );
    if (duplicate) {
      toast.error("이 에디션에 동일한 코스 타입과 코스명이 이미 있습니다.");
      return;
    }

    setSaving(true);
    try {
      const supabase = createClient();
      if (formDirty) {
        const { error } = await supabase
          .from("courses")
          .update(coursePayload(values) as never)
          .eq("id", course.id);
        if (error) throw error;
        form.reset(values);
      }
      if (pointsDirty) {
        const p = planPointSave(course.id, points, savedPoints);
        const s = planSegmentSave(course.id, segments, savedSegments);
        let nextPoints: CoursePointRow[] = [];
        let nextSegments: CourseSegmentRow[] = [];
        if (p.deleteIds.length > 0) {
          const { error } = await supabase.from("course_points").delete().in("id", p.deleteIds);
          if (error) throw error;
        }
        if (s.deleteIds.length > 0) {
          const { error } = await supabase.from("course_segments").delete().in("id", s.deleteIds);
          if (error) throw error;
        }
        if (p.upserts.length > 0) {
          const { data, error } = await supabase
            .from("course_points")
            .upsert(p.upserts as never, { onConflict: "id" })
            .select();
          if (error) throw error;
          nextPoints = (data ?? []) as CoursePointRow[];
        }
        if (s.upserts.length > 0) {
          const { data, error } = await supabase
            .from("course_segments")
            .upsert(s.upserts as never, { onConflict: "id" })
            .select();
          if (error) throw error;
          nextSegments = (data ?? []) as CourseSegmentRow[];
        }
        setSavedPoints(nextPoints);
        setSavedSegments(nextSegments);
        setPoints(sortPoints(nextPoints.map(pointToDraft)));
        setSegments(sortSegments(nextSegments.map(segmentToDraft)));
      }
      setShowErrors(false);
      toast.success("저장했습니다.");
      await revalidateEventPage(eventSlug);
      router.refresh();
    } catch (err) {
      console.error(err);
      toast.error("저장에 실패했습니다. 일부만 저장됐을 수 있으니 새로고침해 확인하세요.");
    } finally {
      setSaving(false);
    }
  }

  const errorCount = pointErrors + formErrors;

  return (
    <Form {...form}>
      {/* 입력 중 엔터로 페이지 전체가 저장되지 않게 form 요소를 쓰지 않는다 */}
      <div className="space-y-6">
        <section className="rounded-lg border bg-card p-5">
          <h2 className="mb-4 text-lg font-semibold">기본 정보</h2>
          <BasicFields form={form} />
        </section>

        <section className="space-y-6 rounded-lg border bg-card p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold">코스</h2>
              <p className="text-sm text-muted-foreground">
                경로와 지점·구간. 주최 측 안내의 km를 그대로 입력하고, 보급소 번호(1보급소…)는 km 순서로 자동으로
                붙습니다.
              </p>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={() => setImportOpen((v) => !v)}>
              <ClipboardPaste className="mr-1 h-4 w-4" />
              가져오기
            </Button>
          </div>

          {importOpen ? (
            <div className="space-y-2 rounded-lg border bg-muted/20 p-3">
              <p className="text-sm text-muted-foreground">
                아래 형식으로 붙여 넣으면 들어 있는 부분만 바꿉니다. course는 있는 칸만 채우고, points나 segments가
                있으면 지금 목록을 그것으로 바꿉니다. 저장하기 전까지는 DB에 반영되지 않습니다. GPX 파일은 여기로
                넣을 수 없으니 아래 GPX 칸에 올리세요.
              </p>
              <p className="text-xs text-muted-foreground">
                course: distance, elevation, course_page_url, strava_url, ride_with_gps_url · 지점 종류:{" "}
                {POINT_KINDS.join(", ")} · 구간 종류: {SEGMENT_KINDS.join(", ")} · 보급: {AID_KINDS.join(", ")}
              </p>
              <Textarea
                aria-label="가져올 코스 정보"
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                placeholder={IMPORT_EXAMPLE}
                rows={14}
                className="font-mono text-xs placeholder:text-muted-foreground/45"
              />
              {importErrors.length > 0 ? (
                <ul className="space-y-0.5 text-xs text-destructive">
                  {importErrors.slice(0, 8).map((e) => (
                    <li key={e}>{e}</li>
                  ))}
                </ul>
              ) : null}
              <div className="flex gap-2">
                <Button type="button" size="sm" disabled={!importText.trim()} onClick={applyImport}>
                  채우기
                </Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => setImportOpen(false)}>
                  닫기
                </Button>
              </div>
            </div>
          ) : null}

          <LinkFields form={form} />
          <div className="border-t pt-5">
            <RouteFields form={form} onUploadingChange={setGpxUploading} />
          </div>
          <div className="border-t pt-5">
            <h3 className="mb-3 font-semibold">지점·구간</h3>
            <CoursePointsEditor
              course={course}
              year={edition.year}
              editions={editions}
              courseKm={distance}
              gpxUrl={gpxUrl || null}
              points={points}
              segments={segments}
              setPoints={setPoints}
              setSegments={setSegments}
              showErrors={showErrors}
            />
          </div>
        </section>

        {/* 화면 아래에 붙는 저장 줄. 페이지 전체를 한 번에 저장한다 */}
        <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-end gap-3 rounded-lg border bg-card/95 px-5 py-3 shadow-sm backdrop-blur">
          {showErrors && errorCount > 0 ? (
            <span className="text-sm text-destructive">고칠 칸이 있습니다</span>
          ) : dirty ? (
            <span className="text-sm text-amber-600">
              저장하지 않은 변경: {[formDirty ? "코스 정보" : null, pointsDirty ? "지점·구간" : null]
                .filter(Boolean)
                .join(", ")}
            </span>
          ) : (
            <span className="text-sm text-muted-foreground">저장됨</span>
          )}
          <Button type="button" variant="ghost" size="sm" disabled={!dirty || saving || gpxUploading} onClick={revert}>
            <Undo2 className="mr-1 h-4 w-4" />
            되돌리기
          </Button>
          <Button type="button" disabled={!dirty || saving || gpxUploading} onClick={() => void save()}>
            {saving ? "저장 중…" : gpxUploading ? "GPX 올리는 중…" : "저장"}
          </Button>
        </div>
      </div>
    </Form>
  );
}
