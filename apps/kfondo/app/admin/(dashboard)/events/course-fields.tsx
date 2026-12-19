"use client";

import { useState } from "react";
import { useWatch, type UseFormReturn } from "react-hook-form";
import { z } from "zod";
import { ExternalLink, FileCheck, Ruler, X } from "lucide-react";
import { toast } from "sonner";
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { buildProfileSeries } from "@/lib/event/course-profile";
import type { CourseRow, Database } from "@/lib/database.types";

const PLACEHOLDER = "placeholder:text-muted-foreground/50";

const optUrl = z
  .string()
  .trim()
  .refine((v) => v === "" || /^https?:\/\//.test(v), "http로 시작하는 주소를 넣으세요")
  .optional();

export const courseSchema = z.object({
  course_type: z.string().trim().min(1, "코스 타입을 입력하세요"),
  name: z.string().trim().min(1, "코스명을 입력하세요"),
  name_en: z.string().nullish(),
  registered_count: z.coerce.number().min(0).optional(),
  distance: z.coerce.number().min(0),
  elevation: z.coerce.number().min(0),
  official_site_url: optUrl,
  strava_url: optUrl,
  ride_with_gps_url: optUrl,
  gpx_blob_url: z.string().optional(),
});

export type CourseValues = z.infer<typeof courseSchema>;
export type CourseForm = UseFormReturn<CourseValues>;

export function courseDefaults(course: CourseRow): CourseValues {
  return {
    course_type: course.course_type,
    name: course.name,
    name_en: course.name_en ?? "",
    registered_count: course.registered_count ?? 0,
    distance: course.distance,
    elevation: course.elevation,
    official_site_url: course.official_site_url ?? "",
    strava_url: course.strava_url ?? "",
    ride_with_gps_url: course.ride_with_gps_url ?? "",
    gpx_blob_url: course.gpx_blob_url ?? "",
  };
}

const orNull = (v?: string | null) => v?.trim() || null;

/** KOM 순위 표시(has_kom)는 에디션 수정 창에서 고치므로 여기서는 건드리지 않는다 */
export function coursePayload(v: CourseValues): Database["public"]["Tables"]["courses"]["Update"] {
  return {
    course_type: v.course_type,
    name: v.name,
    name_en: orNull(v.name_en),
    registered_count: v.registered_count ?? 0,
    distance: v.distance,
    elevation: v.elevation,
    official_site_url: orNull(v.official_site_url),
    strava_url: orNull(v.strava_url),
    ride_with_gps_url: orNull(v.ride_with_gps_url),
    gpx_blob_url: orNull(v.gpx_blob_url),
  };
}

function NumberField({
  form,
  name,
  label,
  step,
}: {
  form: CourseForm;
  name: "distance" | "elevation" | "registered_count";
  label: string;
  step?: number;
}) {
  return (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <Input
              type="number"
              step={step}
              min={0}
              {...field}
              value={field.value ?? 0}
              onChange={(e) => field.onChange(e.target.valueAsNumber || 0)}
            />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

/** 기본 정보: 이 코스를 무엇이라고 부르는가 */
export function BasicFields({ form }: { form: CourseForm }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <FormField
        control={form.control}
        name="course_type"
        render={({ field }) => (
          <FormItem>
            <FormLabel>코스 타입 *</FormLabel>
            <FormControl>
              <Input placeholder="예: granfondo" className={PLACEHOLDER} {...field} />
            </FormControl>
            <FormDescription>주소에 쓰입니다</FormDescription>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="name"
        render={({ field }) => (
          <FormItem>
            <FormLabel>코스명 *</FormLabel>
            <FormControl>
              <Input placeholder="예: 그란폰도" className={PLACEHOLDER} {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="name_en"
        render={({ field }) => (
          <FormItem>
            <FormLabel>코스명 (영어)</FormLabel>
            <FormControl>
              <Input
                lang="en"
                placeholder="비우면 한국어 표시"
                className={PLACEHOLDER}
                {...field}
                value={field.value ?? ""}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <NumberField form={form} name="registered_count" label="접수 인원" />
    </div>
  );
}

/** 입력한 주소를 새 탭으로 열어 확인하는 작은 버튼. http(s) 주소가 아니면 누를 수 없다 */
function OpenUrlButton({ url, label }: { url: string; label: string }) {
  const trimmed = url.trim();
  const valid = /^https?:\/\/\S+$/i.test(trimmed);
  return (
    <button
      type="button"
      aria-label={`${label} 새 탭으로 열기`}
      title={valid ? "새 탭으로 열기" : "주소를 입력하면 열 수 있습니다"}
      disabled={!valid}
      onClick={() => window.open(trimmed, "_blank", "noopener,noreferrer")}
      className="inline-flex h-5 w-5 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-30"
    >
      <ExternalLink className="h-3.5 w-3.5" />
    </button>
  );
}

/** 코스 섹션 위쪽: 출처 링크 */
export function LinkFields({ form }: { form: CourseForm }) {
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      {(
        [
          ["official_site_url", "코스 안내 페이지", "https://...", "주최 측의 이 코스 정보 페이지"],
          ["strava_url", "Strava URL", "https://www.strava.com/...", null],
          ["ride_with_gps_url", "RideWithGPS URL", "https://ridewithgps.com/...", null],
        ] as const
      ).map(([name, label, placeholder, description]) => (
        <FormField
          key={name}
          control={form.control}
          name={name}
          render={({ field }) => (
            <FormItem>
              <div className="flex items-center gap-1">
                <FormLabel>{label}</FormLabel>
                <OpenUrlButton url={field.value ?? ""} label={label} />
              </div>
              <FormControl>
                <Input
                  type="url"
                  placeholder={placeholder}
                  className={PLACEHOLDER}
                  {...field}
                  value={field.value ?? ""}
                />
              </FormControl>
              {description ? <FormDescription>{description}</FormDescription> : null}
              <FormMessage />
            </FormItem>
          )}
        />
      ))}
    </div>
  );
}

/** 코스 섹션: GPX, 거리, 획득고도 */
export function RouteFields({
  form,
  onUploadingChange,
}: {
  form: CourseForm;
  /** 올리는 동안 저장을 막도록 부모에 알린다 */
  onUploadingChange?: (uploading: boolean) => void;
}) {
  const [uploading, setUploadingState] = useState(false);
  function setUploading(v: boolean) {
    setUploadingState(v);
    onUploadingChange?.(v);
  }
  const [measuring, setMeasuring] = useState(false);
  const gpxUrl = useWatch({ control: form.control, name: "gpx_blob_url" });

  /** 이 GPX로 거리와 획득고도를 채운다(저장은 따로) */
  async function measureFromGpx() {
    if (!gpxUrl) return;
    setMeasuring(true);
    try {
      const res = await fetch(gpxUrl);
      if (!res.ok) throw new Error(String(res.status));
      const built = buildProfileSeries(await res.text());
      if (!built) throw new Error("GPX 점이 부족합니다");
      const km = Math.round(built.sampled.totalKm * 10) / 10;
      const gain = Math.round(built.gainM);
      form.setValue("distance", km, { shouldDirty: true });
      form.setValue("elevation", gain, { shouldDirty: true });
      toast.success(`GPX 기준 ${km}km, ${gain}m로 채웠습니다. 획득고도는 실제보다 낮게 나올 수 있습니다.`);
    } catch (err) {
      console.error(err);
      toast.error("GPX를 읽지 못했습니다.");
    } finally {
      setMeasuring(false);
    }
  }

  async function upload(file: File) {
    setUploading(true);
    try {
      const fd = new FormData();
      fd.set("file", file);
      const res = await fetch("/api/courses/gpx-upload", { method: "POST", body: fd });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "업로드 실패");
      }
      const { url } = await res.json();
      form.setValue("gpx_blob_url", url, { shouldDirty: true });
      toast.success("GPX를 올렸습니다. 저장해야 반영됩니다.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "업로드 실패");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_auto]">
      <div className="space-y-2">
        <FormLabel>GPX 파일</FormLabel>
        {/* GPX가 있으면 파일 이름과 빼기 버튼만, 없을 때만 파일 선택 칸을 보여 준다 */}
        {gpxUrl ? (
          <div className="flex min-h-9 flex-wrap items-center gap-2">
            {/* 올린 파일 이름은 해시라 보여 주지 않고, 올라가 있다는 것만 알린다 */}
            <span className="flex items-center gap-1.5 text-sm">
              <FileCheck className="h-4 w-4 text-emerald-600" />
              GPX가 올라가 있습니다
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => form.setValue("gpx_blob_url", "", { shouldDirty: true })}
            >
              <X className="mr-1 h-4 w-4" />
              GPX 빼기
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <Input
              type="file"
              aria-label="GPX 파일 올리기"
              className="max-w-sm"
              accept=".gpx,application/gpx+xml,application/xml,text/xml"
              disabled={uploading}
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) void upload(f);
              }}
            />
            {uploading && <span className="text-sm text-muted-foreground">올리는 중…</span>}
          </div>
        )}
        <p className="text-xs text-muted-foreground">
          GPX가 있으면 공개 페이지에 고도 프로필과 네이버맵 경로가 나옵니다.
        </p>
      </div>
      <div className="space-y-2">
        <div className="grid grid-cols-2 gap-4 lg:flex">
          <div className="lg:w-36">
            <NumberField form={form} name="distance" label="거리 (km) *" step={0.1} />
          </div>
          <div className="lg:w-36">
            <NumberField form={form} name="elevation" label="획득고도 (m) *" />
          </div>
        </div>
        {/* 공식 값 대신 GPX로 잰 값을 쓰고 싶을 때만 누른다 */}
        {gpxUrl && (
          <Button type="button" variant="outline" size="sm" disabled={measuring} onClick={measureFromGpx}>
            <Ruler className="mr-1 h-4 w-4" />
            {measuring ? "읽는 중…" : "GPX 값으로 채우기"}
          </Button>
        )}
      </div>
    </div>
  );
}
