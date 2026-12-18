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
    const match =
      ed.courses.find((c) => c.course_type.trim() === course.course_type.trim()) ??
      ed.courses.find((c) => c.name.trim() === course.name.trim());
    const rows = match?.course_supply_stations ?? [];
    if (rows.length > 0) return { year: ed.year, rows: sortByKm(rows) };
  }
  return null;
}

/** 이전 연도 보급소를 새 줄로 복사한다(id 없이) */
export function copyAsDrafts(rows: CourseSupplyStationRow[]): SupplyDraft[] {
  return rows.map((r) => ({ ...toDraft(r), key: newKey(), id: undefined }));
}
