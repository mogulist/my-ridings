import type { CoursePointKind, CourseSegment } from "@/lib/types";

/** 지점 종류별 색. 어드민 지도와 공개 프로필·지도가 같이 쓴다 */
export const POINT_COLOR: Record<CoursePointKind, string> = {
  start: "#059669",
  finish: "#059669",
  aid: "#18181b",
  cutoff: "#dc2626",
  split: "#7c3aed",
  merge: "#7c3aed",
  toilet: "#0284c7",
  danger: "#d97706",
  other: "#64748b",
};

export const SEGMENT_COLOR: Record<CourseSegment["kind"], string> = {
  kom: "#f59e0b",
  timing: "#0ea5e9",
  other: "#64748b",
};

/** 출발점과 도착점이 이보다 가까우면 표시 하나로 합친다 */
export const SAME_PLACE_KM = 0.2;

/** 가까운 두 점 사이 거리(km). 짧은 거리라 평면으로 본다 */
export function distanceKm(a: [number, number], b: [number, number]) {
  const dy = a[0] - b[0];
  const dx = (a[1] - b[1]) * Math.cos((a[0] * Math.PI) / 180);
  return Math.sqrt(dx * dx + dy * dy) * 111.32;
}

/**
 * GPX 처음·끝으로 만드는 출발·도착 표시. 직접 넣은 출발·도착 지점이 있으면 그쪽은 만들지 않는다.
 * 둘 다 자동이고 두 점이 가까우면 "출발·도착" 하나로 합친다.
 */
export function autoEnds(
  lat: number[],
  lng: number[],
  hasManualStart: boolean,
  hasManualFinish: boolean,
): { kind: "start" | "finish" | "both"; position: [number, number] }[] {
  if (lat.length === 0) return [];
  const first: [number, number] = [lat[0], lng[0]];
  const last: [number, number] = [lat[lat.length - 1], lng[lng.length - 1]];
  if (
    !hasManualStart &&
    !hasManualFinish &&
    distanceKm(first, last) < SAME_PLACE_KM
  ) {
    return [{ kind: "both", position: first }];
  }
  const out: {
    kind: "start" | "finish" | "both";
    position: [number, number];
  }[] = [];
  if (!hasManualStart) out.push({ kind: "start", position: first });
  if (!hasManualFinish) out.push({ kind: "finish", position: last });
  return out;
}

/** 지도 위 알약 모양 표시. 글자는 화면에서 만든 것만 넣는다 */
export function pillHtml(
  text: string,
  color: string,
  opts: { selected?: boolean; title?: string } = {},
) {
  const esc = (s: string) =>
    s.replace(
      /[&<>"]/g,
      (c) =>
        ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[
          c
        ] as string,
    );
  const ring = opts.selected
    ? "box-shadow:0 0 0 3px rgba(24,24,27,.35);"
    : "box-shadow:0 1px 3px rgba(0,0,0,.3);";
  const title = opts.title ? ` title="${esc(opts.title)}"` : "";
  return `<div${title} style="transform:translate(-50%,-50%);display:inline-block;white-space:nowrap;padding:1px 7px;border-radius:999px;background:${color};color:#fff;font:600 11px/16px system-ui,sans-serif;border:2px solid #fff;${ring}cursor:pointer">${esc(text)}</div>`;
}
