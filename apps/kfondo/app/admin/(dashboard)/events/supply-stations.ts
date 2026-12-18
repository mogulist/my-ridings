import type { CourseSupplyStationRow, SupplyKind } from "@/lib/database.types";
import type { CourseWithSupplies, EventEditionWithCourses } from "./types";

export const SUPPLY_KIND_LABELS: Record<SupplyKind, string> = {
  water: "물",
  snack: "간식",
  meal: "식사",
};

const CUTOFF_RE = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;

/** 편집 중인 한 줄. 입력칸 값을 그대로 문자열로 들고 있다 */
export type SupplyDraft = {
  /** 화면용 키. 저장된 줄은 DB id와 같다 */
  key: string;
  /** 저장된 줄의 id. 새 줄은 없다 */
  id?: string;
  name: string;
  name_en: string;
  km: string;
  kind: SupplyKind;
  cutoff: string;
  note: string;
  note_en: string;
  source_url: string;
};

export type SupplyIssue = {
  key: string;
  field: "name" | "km" | "cutoff";
  message: string;
  /** true면 저장을 막지 않는 경고 */
  warning?: boolean;
};

let seq = 0;
const newKey = () => `new-${Date.now()}-${++seq}`;

export function emptyDraft(): SupplyDraft {
  return {
    key: newKey(),
    name: "",
    name_en: "",
    km: "",
    kind: "snack",
    cutoff: "",
    note: "",
    note_en: "",
    source_url: "",
  };
}

export function toDraft(row: CourseSupplyStationRow): SupplyDraft {
  return {
    key: row.id,
    id: row.id,
    name: row.name,
    name_en: row.name_en ?? "",
    km: String(row.km),
    kind: row.kind,
    cutoff: row.cutoff ?? "",
    note: row.note ?? "",
    note_en: row.note_en ?? "",
    source_url: row.source_url ?? "",
  };
}

export function sortByKm<T extends { km: number }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => a.km - b.km);
}

function parseKm(v: string): number | null {
  if (v.trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/** 오류는 저장을 막고, 경고(warning)는 알리기만 한다 */
export function validateDrafts(drafts: SupplyDraft[], courseKm: number): SupplyIssue[] {
  const issues: SupplyIssue[] = [];
  const seen = new Map<number, string>();
  for (const d of drafts) {
    if (!d.name.trim()) issues.push({ key: d.key, field: "name", message: "이름을 입력하세요" });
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
      const rounded = Math.round(km * 10) / 10;
      if (seen.has(rounded)) {
        issues.push({ key: d.key, field: "km", message: "같은 km에 보급소가 또 있습니다", warning: true });
      } else {
        seen.set(rounded, d.key);
      }
    }
    if (d.cutoff.trim() && !CUTOFF_RE.test(d.cutoff.trim())) {
      issues.push({ key: d.key, field: "cutoff", message: "HH:MM으로 입력하세요" });
    }
  }
  return issues;
}

const orNull = (v: string) => v.trim() || null;

/**
 * 저장 계획: 남은 줄은 upsert, 사라진 줄은 삭제.
 * 새 줄에도 id를 미리 만들어 한 번의 upsert로 넣는다.
 */
export function planSave(
  courseId: string,
  drafts: SupplyDraft[],
  existing: CourseSupplyStationRow[],
  makeId: () => string = () => crypto.randomUUID(),
) {
  const upserts = drafts.map((d) => ({
    id: d.id ?? makeId(),
    course_id: courseId,
    name: d.name.trim(),
    name_en: orNull(d.name_en),
    km: Math.round(Number(d.km) * 10) / 10,
    kind: d.kind,
    cutoff: orNull(d.cutoff),
    note: orNull(d.note),
    note_en: orNull(d.note_en),
    source_url: orNull(d.source_url),
  }));
  const keep = new Set(drafts.map((d) => d.id).filter(Boolean));
  const deleteIds = existing.filter((r) => !keep.has(r.id)).map((r) => r.id);
  return { upserts: sortByKm(upserts), deleteIds };
}

/**
 * 가장 가까운 이전 연도의 같은 코스(코스 타입이 같은 것, 없으면 이름이 같은 것) 중
 * 보급소가 있는 코스를 찾는다.
 */
export function findPreviousSupplies(
  editions: EventEditionWithCourses[],
  year: number,
  course: CourseWithSupplies,
): { year: number; rows: CourseSupplyStationRow[] } | null {
  const earlier = editions.filter((e) => e.year < year).sort((a, b) => b.year - a.year);
  for (const ed of earlier) {
    const rows = sameCourse(ed.courses, course)?.course_supply_stations ?? [];
    if (rows.length > 0) return { year: ed.year, rows: sortByKm(rows) };
  }
  return null;
}

/** 이전 연도 보급소를 새 줄로 복사한다(id 없이) */
export function copyAsDrafts(rows: CourseSupplyStationRow[]): SupplyDraft[] {
  return rows.map((r) => ({ ...toDraft(r), key: newKey(), id: undefined }));
}

/** 같은 코스 찾기: 코스 타입이 같은 것, 없으면 이름이 같은 것 */
function sameCourse(courses: CourseWithSupplies[], course: CourseWithSupplies) {
  return (
    courses.find((c) => c.course_type.trim() === course.course_type.trim()) ??
    courses.find((c) => c.name.trim() === course.name.trim())
  );
}

/**
 * 프로필을 그릴 GPX. 이 코스 파일이 있으면 그것, 없으면 같은 코스의
 * 가장 가까운 이전 연도, 그것도 없으면 가장 가까운 다음 연도 파일.
 */
export function findProfileGpx(
  editions: EventEditionWithCourses[],
  year: number,
  course: CourseWithSupplies,
): { year: number; url: string } | null {
  if (course.gpx_blob_url) return { year, url: course.gpx_blob_url };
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
  return Math.round(clamped * totalKm * 10) / 10;
}

/** 새 줄을 km 순서 자리에 넣는다. km가 비었거나 잘못된 줄은 건너뛰지 않고 그대로 둔다 */
export function insertByKm(drafts: SupplyDraft[], draft: SupplyDraft): SupplyDraft[] {
  const km = Number(draft.km);
  const at = drafts.findIndex((d) => d.km.trim() !== "" && Number(d.km) > km);
  return at < 0 ? [...drafts, draft] : [...drafts.slice(0, at), draft, ...drafts.slice(at)];
}

/** 영어 칸이 비어 있고 한국어가 있는 칸만 번역 요청으로 모은다. id는 "줄키:칸" */
export function collectEnglishItems(drafts: SupplyDraft[]) {
  return drafts.flatMap((d) => [
    ...(d.name.trim() && !d.name_en.trim()
      ? [{ id: `${d.key}:name`, text: d.name, kind: "point_name" as const }]
      : []),
    ...(d.note.trim() && !d.note_en.trim()
      ? [{ id: `${d.key}:note`, text: d.note, kind: "note" as const }]
      : []),
  ]);
}

/** 번역 결과를 채운다. 기다리는 동안 사람이 영어를 입력한 칸은 덮어쓰지 않는다 */
export function applyEnglish(
  drafts: SupplyDraft[],
  results: { id: string; english: string }[],
): { drafts: SupplyDraft[]; filled: number } {
  const byId = new Map(results.map((r) => [r.id, r.english]));
  let filled = 0;
  const next = drafts.map((d) => {
    const name = byId.get(`${d.key}:name`);
    const note = byId.get(`${d.key}:note`);
    const patch: Partial<SupplyDraft> = {};
    if (name && !d.name_en.trim()) {
      patch.name_en = name;
      filled++;
    }
    if (note && !d.note_en.trim()) {
      patch.note_en = note;
      filled++;
    }
    return Object.keys(patch).length ? { ...d, ...patch } : d;
  });
  return { drafts: next, filled };
}
