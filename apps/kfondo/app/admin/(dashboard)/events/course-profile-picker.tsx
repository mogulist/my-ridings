"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { PointKind, SegmentKind } from "@/lib/database.types";
import { kmAtRatio } from "./course-points";
import type { GpxSeriesState } from "./use-gpx-series";

export type PickerMarker = {
  key: string;
  kind: PointKind;
  /** 표시 안 짧은 글자: 보급소는 번호, 나머지는 종류 한 글자 */
  short: string;
  km: number;
  title: string;
};

export type PickerSegment = {
  key: string;
  kind: SegmentKind;
  fromKm: number;
  toKm: number;
  title: string;
};

type Props = {
  /** 그린 GPX의 연도와 불러온 결과 */
  gpxYear: number | null;
  gpxState: GpxSeriesState;
  /** 편집 중인 연도. GPX가 다른 해 것이면 그 사실을 알린다 */
  year: number;
  markers: PickerMarker[];
  segments: PickerSegment[];
  /** 구간을 추가하는 중이면 먼저 누른 시작 km */
  pendingFromKm: number | null;
  selectedKey: string | null;
  onPick: (km: number) => void;
  onSelect: (key: string | null) => void;
  /** 프로필 위에 올린 km. 지도에 같은 위치를 보여 준다 */
  onHover?: (km: number | null) => void;
};

const HEIGHT = 150;
const ROW = 18; // 표시 한 줄 높이. 가까운 표시는 두 번째 줄로 내린다
const TOP = ROW * 2 + 4;
const BOTTOM = 16;
const PAD_X = 10;

const MARKER_TONE: Record<PointKind, string> = {
  start: "fill-emerald-600",
  finish: "fill-emerald-600",
  aid: "fill-primary",
  cutoff: "fill-red-600",
  split: "fill-violet-600",
  merge: "fill-violet-600",
  toilet: "fill-sky-600",
  danger: "fill-amber-600",
  other: "fill-slate-500",
};

const SEGMENT_TONE: Record<SegmentKind, string> = {
  kom: "fill-amber-500/15",
  timing: "fill-sky-500/15",
  other: "fill-slate-500/10",
};

/**
 * 어드민 지점 편집용 고도 프로필. GPX는 브라우저가 Blob 저장소에서 바로 받는다
 * (서버 함수를 거치지 않으므로 컴퓨팅 비용이 들지 않는다).
 */
export function CourseProfilePicker({
  gpxYear,
  gpxState,
  year,
  markers,
  segments,
  pendingFromKm,
  selectedKey,
  onPick,
  onSelect,
  onHover,
}: Props) {
  const [width, setWidth] = useState(0);
  const [hoverKm, setHoverKmState] = useState<number | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const series = gpxState.status === "ready" ? gpxState.series : null;
  const failed = gpxState.status === "failed";
  const setHoverKm = (km: number | null) => {
    setHoverKmState(km);
    onHover?.(km);
  };

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const geom = useMemo(() => {
    if (!series || width === 0) return null;
    const { km, ele, totalKm } = series;
    const lo = Math.min(...ele);
    const hi = Math.max(...ele);
    const span = hi - lo || 1;
    const plotH = HEIGHT - TOP - BOTTOM;
    const x = (k: number) =>
      PAD_X + (Math.min(Math.max(k, 0), totalKm) / totalKm) * (width - PAD_X * 2);
    const y = (e: number) => TOP + plotH - ((e - lo) / span) * plotH;
    const base = TOP + plotH;
    let line = "";
    km.forEach((k, i) => {
      line += `${i === 0 ? "M" : "L"}${x(k).toFixed(1)},${y(ele[i]).toFixed(1)}`;
    });
    const area = `${line}L${x(totalKm).toFixed(1)},${base}L${x(0).toFixed(1)},${base}Z`;
    const eleAt = (k: number) => ele[Math.min(ele.length - 1, Math.max(0, Math.round(k / 0.1)))];
    return { x, area, line, base, eleAt, totalKm };
  }, [series, width]);

  // 가까운 표시가 겹치지 않게 줄을 나눈다
  const placed = useMemo(() => {
    if (!geom) return [];
    const sorted = [...markers].sort((a, b) => a.km - b.km);
    const lastX = [-Infinity, -Infinity];
    return sorted.map((m) => {
      const mx = geom.x(m.km);
      const w = Math.max(16, m.short.length * 11 + 6);
      const row = mx - w / 2 > lastX[0] + 2 ? 0 : mx - w / 2 > lastX[1] + 2 ? 1 : 0;
      lastX[row] = mx + w / 2;
      return { ...m, mx, w, row };
    });
  }, [markers, geom]);

  const kmFromEvent = (e: React.PointerEvent<SVGSVGElement> | React.MouseEvent<SVGSVGElement>) => {
    if (!geom) return null;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = (e.clientX - rect.left - PAD_X) / (rect.width - PAD_X * 2);
    return kmAtRatio(ratio, geom.totalKm);
  };

  if (gpxState.status === "none") {
    return (
      <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
        이 코스와 다른 해 같은 코스에 GPX가 없어 프로필을 그릴 수 없습니다. km를 직접 입력하세요.
      </p>
    );
  }

  return (
    <div className="space-y-1">
      <div ref={wrapRef} className="relative rounded-lg border bg-muted/30" style={{ height: HEIGHT }}>
        {failed ? (
          <p className="p-3 text-sm text-destructive">프로필을 불러오지 못했습니다. km를 직접 입력하세요.</p>
        ) : !geom ? (
          <p className="p-3 text-sm text-muted-foreground">프로필 불러오는 중…</p>
        ) : (
          <svg
            width={width}
            height={HEIGHT}
            className="cursor-crosshair touch-none select-none"
            role="img"
            aria-label="코스 고도 프로필. 누르면 그 km를 씁니다"
            onPointerMove={(e) => setHoverKm(kmFromEvent(e))}
            onPointerLeave={() => setHoverKm(null)}
            onClick={(e) => {
              const k = kmFromEvent(e);
              if (k != null) onPick(k);
            }}
          >
            {segments.map((s) => {
              const x1 = geom.x(s.fromKm);
              const x2 = geom.x(s.toKm);
              const selected = s.key === selectedKey;
              return (
                <g key={s.key}>
                  <title>{s.title}</title>
                  <rect
                    x={x1}
                    width={Math.max(2, x2 - x1)}
                    y={TOP - 2}
                    height={geom.base - TOP + 2}
                    className={`${SEGMENT_TONE[s.kind]} ${selected ? "stroke-primary" : ""}`}
                    strokeWidth={selected ? 1.5 : 0}
                  />
                </g>
              );
            })}

            <path d={geom.area} className="fill-primary/10" />
            <path d={geom.line} className="fill-none stroke-primary/60" strokeWidth={1.5} />
            <line x1={PAD_X} x2={width - PAD_X} y1={geom.base} y2={geom.base} className="stroke-border" />
            <text x={PAD_X} y={HEIGHT - 3} className="fill-muted-foreground text-[10px]">
              0
            </text>
            <text x={width - PAD_X} y={HEIGHT - 3} textAnchor="end" className="fill-muted-foreground text-[10px]">
              {Math.round(geom.totalKm * 10) / 10}km
            </text>

            {pendingFromKm != null ? (
              <line
                x1={geom.x(pendingFromKm)}
                x2={geom.x(pendingFromKm)}
                y1={TOP - 2}
                y2={geom.base}
                className="stroke-amber-600"
                strokeWidth={2}
                pointerEvents="none"
              />
            ) : null}

            {placed.map((m) => {
              const selected = m.key === selectedKey;
              const cy = m.row * ROW + ROW / 2 + 1;
              return (
                <g
                  key={m.key}
                  className="cursor-pointer"
                  onClick={(e) => {
                    // 표시를 누르면 그 지점을 고른다(프로필 클릭으로 새 줄이 생기지 않게)
                    e.stopPropagation();
                    onSelect(selected ? null : m.key);
                  }}
                >
                  <title>{m.title}</title>
                  <line
                    x1={m.mx}
                    x2={m.mx}
                    y1={cy + ROW / 2 - 1}
                    y2={geom.base}
                    strokeDasharray="3 3"
                    className={selected ? "stroke-foreground" : "stroke-muted-foreground/60"}
                    strokeWidth={selected ? 2 : 1}
                  />
                  <rect
                    x={m.mx - m.w / 2}
                    y={cy - ROW / 2 + 1}
                    width={m.w}
                    height={ROW - 2}
                    rx={(ROW - 2) / 2}
                    className={`${MARKER_TONE[m.kind]} ${selected ? "stroke-foreground" : "stroke-background"}`}
                    strokeWidth={selected ? 2 : 1}
                  />
                  <text
                    x={m.mx}
                    y={cy + 4}
                    textAnchor="middle"
                    className="fill-white text-[10px] font-semibold"
                  >
                    {m.short}
                  </text>
                </g>
              );
            })}

            {hoverKm != null ? (
              <g pointerEvents="none">
                <line
                  x1={geom.x(hoverKm)}
                  x2={geom.x(hoverKm)}
                  y1={TOP - 2}
                  y2={geom.base}
                  className="stroke-foreground/50"
                />
                <text
                  x={geom.x(hoverKm) + (geom.x(hoverKm) > width - 110 ? -6 : 6)}
                  y={geom.base - 6}
                  textAnchor={geom.x(hoverKm) > width - 110 ? "end" : "start"}
                  className="fill-foreground text-[11px] font-medium"
                >
                  {hoverKm}km · {Math.round(geom.eleAt(hoverKm))}m
                </text>
              </g>
            ) : null}
          </svg>
        )}
      </div>
      {gpxYear != null && gpxYear !== year ? (
        <p className="text-xs text-amber-600">이 코스에 GPX가 없어 {gpxYear}년 GPX로 그렸습니다.</p>
      ) : null}
    </div>
  );
}
