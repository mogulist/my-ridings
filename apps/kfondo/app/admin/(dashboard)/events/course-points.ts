import { z } from "zod";
import type {
  AidKind,
  CoursePointRow,
  CourseSegmentRow,
  PointKind,
  SegmentKind,
} from "@/lib/database.types";
import type { CourseWithPoints, EventEditionWithCourses } from "./types";

export const POINT_KIND_LABELS: Record<PointKind, string> = {
  start: "출발",
  finish: "도착",
  aid: "보급소",
  cutoff: "컷오프",
  split: "코스 분기",
  merge: "코스 합류",
  toilet: "화장실",
  danger: "위험",
  other: "기타",
};

/** 프로필 표시에 쓰는 한 글자 */
export const POINT_KIND_SHORT: Record<PointKind, string> = {
  start: "출",
  finish: "도",
  aid: "보",
  cutoff: "컷",
  split: "분",
  merge: "합",
  toilet: "화",
  danger: "!",
  other: "•",
};

export const SEGMENT_KIND_LABELS: Record<SegmentKind, string> = {
  kom: "KOM",
  timing: "계측 구간",
  other: "기타 구간",
};

export const AID_KIND_LABELS: Record<AidKind, string> = {
  water: "물",
  snack: "간식",
  meal: "식사",
};

export const POINT_KINDS = Object.keys(POINT_KIND_LABELS) as PointKind[];
export const SEGMENT_KINDS = Object.keys(SEGMENT_KIND_LABELS) as SegmentKind[];
export const AID_KINDS = Object.keys(AID_KIND_LABELS) as AidKind[];

const CUTOFF_RE = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;

/** 편집 중인 지점 한 줄. 입력칸 값을 그대로 문자열로 들고 있다 */
export type PointDraft = {
  /** 화면용 키. 저장된 줄은 DB id와 같다 */
  key: string;
  /** 저장된 줄의 id. 새 줄은 없다 */
  id?: string;
  kind: PointKind;
  km: string;
  name: string;
  name_en: string;
  /** 보급소일 때만 쓴다. 빈 문자열이면 종류 미정 */
  aid_kind: AidKind | "";
  cutoff: string;
  note: string;
  note_en: string;
  source_url: string;
};

export type SegmentDraft = {
  key: string;
  id?: string;
  kind: SegmentKind;
  from_km: string;
  to_km: string;
  name: string;
  name_en: string;
  note: string;
  note_en: string;
  source_url: string;
};

export type DraftIssue = {
  key: string;
  field: "km" | "from_km" | "to_km" | "cutoff" | "name";
  message: string;
  /** true면 저장을 막지 않는 경고 */
  warning?: boolean;
};

let seq = 0;
export const newKey = () => `new-${Date.now()}-${++seq}`;

export function emptyPoint(kind: PointKind = "aid", km = ""): PointDraft {
  return {
    key: newKey(),
    kind,
    km,
    name: "",
    name_en: "",
    aid_kind: kind === "aid" ? "snack" : "",
    cutoff: "",
    note: "",
    note_en: "",
    source_url: "",
  };
}

export function emptySegment(kind: SegmentKind = "kom", fromKm = "", toKm = ""): SegmentDraft {
  return {
    key: newKey(),
    kind,
    from_km: fromKm,
    to_km: toKm,
    name: "",
    name_en: "",
    note: "",
    note_en: "",
    source_url: "",
  };
}

export function pointToDraft(row: CoursePointRow): PointDraft {
  return {
    key: row.id,
    id: row.id,
    kind: row.kind,
    km: String(row.km),
    name: row.name ?? "",
    name_en: row.name_en ?? "",
    aid_kind: row.aid_kind ?? "",
    cutoff: row.cutoff ?? "",
    note: row.note ?? "",
    note_en: row.note_en ?? "",
    source_url: row.source_url ?? "",
  };
}

export function segmentToDraft(row: CourseSegmentRow): SegmentDraft {
  return {
    key: row.id,
    id: row.id,
    kind: row.kind,
    from_km: String(row.from_km),
    to_km: String(row.to_km),
    name: row.name ?? "",
    name_en: row.name_en ?? "",
    note: row.note ?? "",
    note_en: row.note_en ?? "",
    source_url: row.source_url ?? "",
  };
}

export function parseKm(v: string): number | null {
  if (v.trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** 지점을 km 순으로. km가 비었거나 잘못된 줄은 뒤로 */
export function sortPoints(drafts: PointDraft[]): PointDraft[] {
  return [...drafts].sort((a, b) => (parseKm(a.km) ?? Infinity) - (parseKm(b.km) ?? Infinity));
}

export function sortSegments(drafts: SegmentDraft[]): SegmentDraft[] {
  return [...drafts].sort(
    (a, b) => (parseKm(a.from_km) ?? Infinity) - (parseKm(b.from_km) ?? Infinity),
  );
}

/** 새 지점을 km 순서 자리에 넣는다 */
export function insertPoint(drafts: PointDraft[], draft: PointDraft): PointDraft[] {
  const km = parseKm(draft.km) ?? Infinity;
  const at = drafts.findIndex((d) => (parseKm(d.km) ?? -1) > km);
  return at < 0 ? [...drafts, draft] : [...drafts.slice(0, at), draft, ...drafts.slice(at)];
}

/**
 * 화면에 보일 이름. 보급소는 km 순서로 "1보급소"를 붙이고 지명을 잇는다.
 * 키별 이름을 돌려준다.
 */
export function pointLabels(drafts: PointDraft[]): Map<string, string> {
  const labels = new Map<string, string>();
  let aid = 0;
  for (const d of sortPoints(drafts)) {
    const base = d.kind === "aid" ? `${++aid}보급소` : POINT_KIND_LABELS[d.kind];
    labels.set(d.key, [base, d.name.trim()].filter(Boolean).join(" · "));
  }
  return labels;
}

/** 오류는 저장을 막고, 경고(warning)는 알리기만 한다 */
export function validatePoints(drafts: PointDraft[], courseKm: number): DraftIssue[] {
  const issues: DraftIssue[] = [];
  const seen = new Map<string, string>();
  for (const d of drafts) {
    const km = parseKm(d.km);
    if (km == null || km < 0) {
      issues.push({ key: d.key, field: "km", message: "0 이상의 km를 입력하세요" });
    } else {
      if (courseKm > 0 && km > courseKm + 1) {
        issues.push({
          key: d.key,
          field: "km",
          message: `코스 거리(${courseKm}km)보다 멉니다`,
          warning: true,
        });
      }
      const sameSpot = `${d.kind}:${round1(km)}`;
      if (seen.has(sameSpot)) {
        issues.push({ key: d.key, field: "km", message: "같은 km에 같은 종류가 또 있습니다", warning: true });
      } else {
        seen.set(sameSpot, d.key);
      }
    }
    if (d.cutoff.trim() && !CUTOFF_RE.test(d.cutoff.trim())) {
      issues.push({ key: d.key, field: "cutoff", message: "HH:MM으로 입력하세요" });
    }
    if (d.kind === "other" && !d.name.trim()) {
      issues.push({ key: d.key, field: "name", message: "기타 지점은 이름을 넣어 주세요", warning: true });
    }
  }
  return issues;
}

export function validateSegments(drafts: SegmentDraft[], courseKm: number): DraftIssue[] {
  const issues: DraftIssue[] = [];
  for (const d of drafts) {
    const from = parseKm(d.from_km);
    const to = parseKm(d.to_km);
    if (from == null || from < 0) {
      issues.push({ key: d.key, field: "from_km", message: "시작 km를 입력하세요" });
    }
    if (to == null) {
      issues.push({ key: d.key, field: "to_km", message: "끝 km를 입력하세요" });
    } else if (from != null && to <= from) {
      issues.push({ key: d.key, field: "to_km", message: "끝은 시작보다 커야 합니다" });
    } else if (courseKm > 0 && to > courseKm + 1) {
      issues.push({
        key: d.key,
        field: "to_km",
        message: `코스 거리(${courseKm}km)보다 멉니다`,
        warning: true,
      });
    }
  }
  return issues;
}

const orNull = (v: string) => v.trim() || null;

type SaveRow = { id: string };

function planRows<D extends { id?: string }, R extends SaveRow>(
  drafts: D[],
  existing: { id: string }[],
  toRow: (d: D, id: string) => R,
  makeId: () => string,
) {
  const upserts = drafts.map((d) => toRow(d, d.id ?? makeId()));
  const keep = new Set(drafts.map((d) => d.id).filter(Boolean));
  const deleteIds = existing.filter((r) => !keep.has(r.id)).map((r) => r.id);
  return { upserts, deleteIds };
}

/**
 * 저장 계획: 남은 줄은 upsert, 사라진 줄은 삭제.
 * 새 줄에도 id를 미리 만들어 한 번의 upsert로 넣는다.
 */
export function planPointSave(
  courseId: string,
  drafts: PointDraft[],
  existing: CoursePointRow[],
  makeId: () => string = () => crypto.randomUUID(),
) {
  return planRows(
    sortPoints(drafts),
    existing,
    (d, id) => ({
      id,
      course_id: courseId,
      kind: d.kind,
      km: round1(Number(d.km)),
      name: orNull(d.name),
      name_en: orNull(d.name_en),
      aid_kind: d.kind === "aid" && d.aid_kind ? d.aid_kind : null,
      cutoff: orNull(d.cutoff),
      note: orNull(d.note),
      note_en: orNull(d.note_en),
      source_url: orNull(d.source_url),
    }),
    makeId,
  );
}

export function planSegmentSave(
  courseId: string,
  drafts: SegmentDraft[],
  existing: CourseSegmentRow[],
  makeId: () => string = () => crypto.randomUUID(),
) {
  return planRows(
    sortSegments(drafts),
    existing,
    (d, id) => ({
      id,
      course_id: courseId,
      kind: d.kind,
      from_km: round1(Number(d.from_km)),
      to_km: round1(Number(d.to_km)),
      name: orNull(d.name),
      name_en: orNull(d.name_en),
      note: orNull(d.note),
      note_en: orNull(d.note_en),
      source_url: orNull(d.source_url),
    }),
    makeId,
  );
}

/** 같은 코스 찾기: 코스 타입이 같은 것, 없으면 이름이 같은 것 */
function sameCourse(courses: CourseWithPoints[], course: CourseWithPoints) {
  return (
    courses.find((c) => c.course_type.trim() === course.course_type.trim()) ??
    courses.find((c) => c.name.trim() === course.name.trim())
  );
}

/** 가장 가까운 이전 연도의 같은 코스 중 지점이나 구간이 있는 것 */
export function findPreviousPoints(
  editions: EventEditionWithCourses[],
  year: number,
  course: CourseWithPoints,
): { year: number; points: CoursePointRow[]; segments: CourseSegmentRow[] } | null {
  const earlier = editions.filter((e) => e.year < year).sort((a, b) => b.year - a.year);
  for (const ed of earlier) {
    const match = sameCourse(ed.courses, course);
    const points = match?.course_points ?? [];
    const segments = match?.course_segments ?? [];
    if (points.length + segments.length > 0) return { year: ed.year, points, segments };
  }
  return null;
}

/** 이전 연도 행을 새 줄로 복사한다(id 없이) */
export function copyPoints(rows: CoursePointRow[]): PointDraft[] {
  return sortPoints(rows.map((r) => ({ ...pointToDraft(r), key: newKey(), id: undefined })));
}

export function copySegments(rows: CourseSegmentRow[]): SegmentDraft[] {
  return sortSegments(rows.map((r) => ({ ...segmentToDraft(r), key: newKey(), id: undefined })));
}

/**
 * 프로필을 그릴 GPX. 이 코스 파일이 있으면 그것, 없으면 같은 코스의
 * 가장 가까운 이전 연도, 그것도 없으면 가장 가까운 다음 연도 파일.
 */
export function findProfileGpx(
  editions: EventEditionWithCourses[],
  year: number,
  course: CourseWithPoints,
  gpxUrl: string | null,
): { year: number; url: string } | null {
  if (gpxUrl) return { year, url: gpxUrl };
  const others = editions.filter((e) => e.year !== year);
  const earlier = others.filter((e) => e.year < year).sort((a, b) => b.year - a.year);
  const later = others.filter((e) => e.year > year).sort((a, b) => a.year - b.year);
  for (const ed of [...earlier, ...later]) {
    const url = sameCourse(ed.courses, course)?.gpx_blob_url;
    if (url) return { year: ed.year, url };
  }
  return null;
}

/** 프로필 안 가로 위치(0~1)를 0.1km 단위 km로 바꾼다 */
export function kmAtRatio(ratio: number, totalKm: number) {
  const clamped = Math.min(Math.max(ratio, 0), 1);
  return round1(clamped * totalKm);
}

// ── 가져오기 형식 ──────────────────────────────────────────────
// 대회 안내 이미지를 분석해 만든 목록을 붙여 넣는 칸. 형식이 맞지 않으면 줄 번호와 함께 알린다.

const optText = z
  .string()
  .nullish()
  .transform((v) => v?.trim() ?? "");
const kmValue = z.coerce.number().min(0);

const ImportPoint = z.object({
  kind: z.enum(POINT_KINDS as [PointKind, ...PointKind[]]),
  km: kmValue,
  name: optText,
  name_en: optText,
  aid_kind: z.enum(AID_KINDS as [AidKind, ...AidKind[]]).nullish(),
  cutoff: optText.refine((v) => v === "" || CUTOFF_RE.test(v), "cutoff는 HH:MM"),
  note: optText,
  note_en: optText,
  source_url: optText,
});

const ImportSegment = z
  .object({
    kind: z.enum(SEGMENT_KINDS as [SegmentKind, ...SegmentKind[]]),
    from_km: kmValue,
    to_km: kmValue,
    name: optText,
    name_en: optText,
    note: optText,
    note_en: optText,
    source_url: optText,
  })
  .refine((s) => s.to_km > s.from_km, "to_km는 from_km보다 커야 합니다");

/** 코스 정보는 들어 있는 칸만 바꾼다 */
const ImportCourse = z
  .object({
    distance: kmValue.optional(),
    elevation: z.coerce.number().min(0).optional(),
    course_page_url: z.string().trim().url().optional(),
    strava_url: z.string().trim().url().optional(),
    ride_with_gps_url: z.string().trim().url().optional(),
  })
  .strict();

const ImportSchema = z
  .object({
    course: ImportCourse.optional(),
    points: z.array(ImportPoint).optional(),
    segments: z.array(ImportSegment).optional(),
  })
  .strict();

export const IMPORT_EXAMPLE = `{
  "course": {
    "distance": 102,
    "elevation": 1600,
    "course_page_url": "https://www.speedagency.kr/more2.html?game_code=118"
  },
  "points": [
    { "kind": "aid", "km": 21.5, "name": "안동호 보트 선착장", "aid_kind": "snack" },
    { "kind": "split", "km": 45.3, "cutoff": "10:30" },
    { "kind": "toilet", "km": 55.5 }
  ],
  "segments": [
    { "kind": "timing", "from_km": 0, "to_km": 21 },
    { "kind": "kom", "from_km": 57.6, "to_km": 61.8 }
  ]
}`;

/** 가져온 코스 정보. DB 칸 이름으로 바꿔 둔다 */
export type ImportedCourse = Partial<{
  distance: number;
  elevation: number;
  official_site_url: string;
  strava_url: string;
  ride_with_gps_url: string;
}>;

/** points·segments가 없으면(undefined) 지금 목록을 그대로 둔다 */
export type ImportResult =
  | {
      ok: true;
      course: ImportedCourse;
      points?: PointDraft[];
      segments?: SegmentDraft[];
    }
  | { ok: false; errors: string[] };

export function parseImport(text: string): ImportResult {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, errors: ["JSON 형식이 아닙니다."] };
  }
  const parsed = ImportSchema.safeParse(json);
  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues.map((i) => `${i.path.join(".") || "(전체)"}: ${i.message}`),
    };
  }
  const { course: c, points: rawPoints, segments: rawSegments } = parsed.data;
  const course: ImportedCourse = {};
  if (c?.distance != null) course.distance = c.distance;
  if (c?.elevation != null) course.elevation = c.elevation;
  if (c?.course_page_url) course.official_site_url = c.course_page_url;
  if (c?.strava_url) course.strava_url = c.strava_url;
  if (c?.ride_with_gps_url) course.ride_with_gps_url = c.ride_with_gps_url;
  const points = rawPoints?.map((p) => ({
    ...emptyPoint(p.kind, String(p.km)),
    name: p.name,
    name_en: p.name_en,
    aid_kind: p.kind === "aid" ? (p.aid_kind ?? "") : ("" as const),
    cutoff: p.cutoff,
    note: p.note,
    note_en: p.note_en,
    source_url: p.source_url,
  }));
  const segments = rawSegments?.map((s) => ({
    ...emptySegment(s.kind, String(s.from_km), String(s.to_km)),
    name: s.name,
    name_en: s.name_en,
    note: s.note,
    note_en: s.note_en,
    source_url: s.source_url,
  }));
  if (!c && !points && !segments) return { ok: false, errors: ["course, points, segments 중 하나는 있어야 합니다."] };
  return {
    ok: true,
    course,
    points: points && sortPoints(points),
    segments: segments && sortSegments(segments),
  };
}

// ── 코스 표 준비 상태 ──────────────────────────────────────────

/** 코스 표에 보일 상태 한 칸. missing이면 아직 채우지 않은 것 */
export type ReadinessChip = { label: string; missing?: boolean; title?: string };

/**
 * 코스 표에서 상세 화면에 들어가지 않고도 무엇이 채워졌고 무엇이 빠졌는지 보이게 한다.
 * 빠진 것(GPX, 보급소, 영어 이름)은 흐리게, 있는 것은 개수와 함께.
 * 출발·도착은 지도에서 GPX 처음과 끝으로 자동 표시하므로 빠진 것으로 보지 않는다.
 */
export function courseReadiness(course: CourseWithPoints): ReadinessChip[] {
  const points = course.course_points ?? [];
  const segments = course.course_segments ?? [];
  const count = (kind: PointKind) => points.filter((p) => p.kind === kind).length;
  const chips: ReadinessChip[] = [];

  chips.push(course.gpx_blob_url ? { label: "GPX" } : { label: "GPX 없음", missing: true });

  const aid = count("aid");
  chips.push(aid ? { label: `보급소 ${aid}` } : { label: "보급소 없음", missing: true });

  const cutoffs = points.filter((p) => p.cutoff).length;
  if (cutoffs) chips.push({ label: `컷오프 ${cutoffs}` });

  const others = points.filter((p) => !["start", "finish", "aid"].includes(p.kind)).length;
  if (others) {
    const kinds = [...new Set(points.filter((p) => !["start", "finish", "aid"].includes(p.kind)).map((p) => POINT_KIND_LABELS[p.kind]))];
    chips.push({ label: `기타 지점 ${others}`, title: kinds.join(", ") });
  }

  for (const kind of SEGMENT_KINDS) {
    const n = segments.filter((s) => s.kind === kind).length;
    if (n) chips.push({ label: `${SEGMENT_KIND_LABELS[kind]} ${n}` });
  }

  if (!course.name_en?.trim()) chips.push({ label: "영어 이름 없음", missing: true });
  return chips;
}
