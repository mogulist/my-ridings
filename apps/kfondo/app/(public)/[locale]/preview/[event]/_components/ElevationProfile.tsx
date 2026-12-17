"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { CourseProfile } from "../_lib/course-profile";
import { SUPPLY_KIND_LABEL } from "../_lib/fake-pois";
import { formatGrade, formatKm, formatM } from "../_lib/format";

export const GRADE_BANDS = [
  { max: 3, label: "3% 미만", varName: "--kf-grade-0" },
  { max: 6, label: "3~6%", varName: "--kf-grade-1" },
  { max: 9, label: "6~9%", varName: "--kf-grade-2" },
  { max: Infinity, label: "9% 이상", varName: "--kf-grade-3" },
] as const;

const bandOf = (g: number) => GRADE_BANDS.findIndex((b) => g < b.max);

type Props = {
  profile: CourseProfile;
  scrubIndex: number | null;
  onScrub: (index: number | null) => void;
};

const TOP = 34; // 정상 이름표 자리
const AXIS = 18;
const SUPPLY_ROW = 40;

export function ElevationProfile({ profile, scrubIndex, onScrub }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [openSummit, setOpenSummit] = useState<string | null>(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const plotH = width < 640 ? 150 : 220;
  const height = TOP + plotH + AXIS + SUPPLY_ROW;
  const padL = 36;
  const padR = 8;

  const geom = useMemo(() => {
    if (width === 0) return null;
    const { km, ele, grade } = profile;
    const minE = Math.min(...ele);
    const maxE = Math.max(...ele);
    const lo = Math.max(0, Math.floor((minE - 50) / 100) * 100);
    const hi = Math.ceil((maxE + 50) / 100) * 100;
    const total = km[km.length - 1];
    const x = (k: number) => padL + (k / total) * (width - padL - padR);
    const y = (e: number) => TOP + plotH - ((e - lo) / (hi - lo)) * plotH;
    const base = TOP + plotH;

    // 경사 단계가 같은 구간을 한 경로로 묶는다
    const areas: { band: number; d: string }[] = [];
    let i = 0;
    while (i < km.length - 1) {
      const band = bandOf(grade[i]);
      let j = i;
      while (j < km.length - 1 && bandOf(grade[j]) === band) j++;
      let d = `M${x(km[i]).toFixed(1)},${base}`;
      for (let k = i; k <= j; k++) d += `L${x(km[k]).toFixed(1)},${y(ele[k]).toFixed(1)}`;
      d += `L${x(km[j]).toFixed(1)},${base}Z`;
      areas.push({ band, d });
      i = j;
    }
    let line = "";
    km.forEach((k, idx) => {
      line += `${idx === 0 ? "M" : "L"}${x(k).toFixed(1)},${y(ele[idx]).toFixed(1)}`;
    });

    const yTicks: number[] = [];
    const stepE = hi - lo > 1000 ? 500 : 200;
    for (let e = Math.ceil(lo / stepE) * stepE; e <= hi; e += stepE) yTicks.push(e);
    const xStep = total > 150 ? 50 : total > 60 ? 20 : 10;
    const xTicks: number[] = [];
    for (let k = 0; k <= total; k += xStep) xTicks.push(k);

    // 정상 이름표가 겹치면 짧은 쪽(먼저 나온 것 우선) 이름을 숨긴다
    const summits = [...profile.summits]
      .sort((a, b) => a.km - b.km)
      .map((s) => ({
        ...s,
        x: x(s.km),
        y: y(ele[Math.min(ele.length - 1, Math.round(s.km / 0.1))]),
        label: `${s.name} · ${formatM(s.eleM)}`,
      }));
    // 이름표는 프로필 위 띠에 두 줄로 놓는다. 두 줄 모두 겹치면 숨기고 눌렀을 때 보인다
    const lastRight = [-Infinity, -Infinity];
    const placed = summits.map((s) => {
      const w = s.label.length * 6.4;
      const left = Math.max(0, Math.min(width - w, s.x - w / 2));
      const row = lastRight.findIndex((r) => left > r + 4);
      if (row >= 0) lastRight[row] = left + w;
      return { ...s, labelLeft: left, labelW: w, labelVisible: row >= 0, row: Math.max(0, row) };
    });

    return { x, y, base, areas, line, yTicks, xTicks, summits: placed, total };
  }, [profile, width, plotH]);

  const indexFromClientX = (clientX: number, target: Element) => {
    if (!geom) return null;
    const rect = target.getBoundingClientRect();
    const px = clientX - rect.left;
    const k = ((px - padL) / (width - padL - padR)) * geom.total;
    const idx = Math.round(k / 0.1);
    return Math.max(0, Math.min(profile.km.length - 1, idx));
  };

  const onKey = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 100 : 10; // 1km, Shift는 10km
    const cur = scrubIndex ?? 0;
    if (e.key === "ArrowRight") onScrub(Math.min(profile.km.length - 1, cur + step));
    else if (e.key === "ArrowLeft") onScrub(Math.max(0, cur - step));
    else if (e.key === "Escape") onScrub(null);
    else return;
    e.preventDefault();
  };

  const si = scrubIndex;
  return (
    <div ref={wrapRef} className="w-full">
      {/* 지금 가리키는 지점 */}
      <div className="flex h-6 items-center gap-3 text-sm kf-num" aria-live="polite">
        {si != null ? (
          <>
            <span className="font-semibold">{formatKm(profile.km[si])}</span>
            <span>{formatM(profile.ele[si])}</span>
            <span>경사 {formatGrade(profile.grade[si])}</span>
          </>
        ) : (
          <span className="text-muted-foreground">프로필을 누르거나 끌면 그 지점이 지도에 표시됩니다</span>
        )}
      </div>

      {geom ? (
        <svg
          width={width}
          height={height}
          className="block touch-pan-y outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
          role="slider"
          tabIndex={0}
          aria-label="고도 프로필. 좌우 화살표로 1km씩, Shift와 함께 10km씩 이동"
          aria-valuemin={0}
          aria-valuemax={geom.total}
          aria-valuenow={si != null ? profile.km[si] : 0}
          aria-valuetext={
            si != null
              ? `${formatKm(profile.km[si])}, 고도 ${formatM(profile.ele[si])}, 경사 ${formatGrade(profile.grade[si])}`
              : "선택 없음"
          }
          onKeyDown={onKey}
          onPointerDown={(e) => {
            (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
            onScrub(indexFromClientX(e.clientX, e.currentTarget));
          }}
          onPointerMove={(e) => {
            if (e.buttons === 0 && e.pointerType !== "mouse") return;
            onScrub(indexFromClientX(e.clientX, e.currentTarget));
          }}
        >
          {/* 고도 눈금 */}
          {geom.yTicks.map((e) => (
            <g key={e}>
              <line
                x1={padL}
                x2={width - padR}
                y1={geom.y(e)}
                y2={geom.y(e)}
                className="stroke-border"
                strokeWidth={1}
              />
              <text x={padL - 4} y={geom.y(e) + 3} textAnchor="end" className="fill-muted-foreground text-[10px] kf-num">
                {e.toLocaleString("ko-KR")}
              </text>
            </g>
          ))}

          {geom.areas.map((a, i) => (
            <path key={i} d={a.d} style={{ fill: `var(${GRADE_BANDS[a.band].varName})` }} />
          ))}
          <path d={geom.line} fill="none" className="stroke-foreground" strokeWidth={1.25} />

          {/* 보간한 GPX 오류 구간 */}
          {profile.fixedRanges.map((r) => (
            <rect
              key={r.fromKm}
              x={geom.x(r.fromKm) - 1}
              y={TOP}
              width={Math.max(2, geom.x(r.toKm) - geom.x(r.fromKm) + 2)}
              height={plotH}
              fill="none"
              stroke="var(--kf-fake)"
              strokeDasharray="2 2"
            />
          ))}

          {/* 거리 눈금 */}
          {geom.xTicks.map((k) => (
            <text
              key={k}
              x={geom.x(k)}
              y={geom.base + 13}
              textAnchor={geom.x(k) > width - 24 ? "end" : "middle"}
              className="fill-muted-foreground text-[10px] kf-num"
            >
              {k}km
            </text>
          ))}

          {/* 정상: 작은 삼각형 + 이름표 */}
          {geom.summits.map((s) => {
            const show = s.labelVisible || openSummit === s.id;
            return (
              <g key={s.id}>
                <path
                  d={`M${s.x - 5},${s.y - 3} L${s.x + 5},${s.y - 3} L${s.x},${s.y - 11} Z`}
                  className="fill-foreground"
                  stroke="var(--kf-fake)"
                  strokeDasharray="2 1"
                />
                {show ? (
                  <>
                    <line
                      x1={s.x}
                      x2={s.x}
                      y1={s.row === 0 ? 15 : 29}
                      y2={s.y - 12}
                      className="stroke-muted-foreground"
                      strokeWidth={0.75}
                    />
                    <text
                      x={s.labelLeft + s.labelW / 2}
                      y={s.row === 0 ? 11 : 25}
                      textAnchor="middle"
                      className="fill-foreground text-[11px] font-semibold kf-num"
                    >
                      {s.label}
                    </text>
                  </>
                ) : null}
                {/* 누르기 쉬운 44px 영역 */}
                <rect
                  x={s.x - 22}
                  y={s.y - 30}
                  width={44}
                  height={44}
                  fill="transparent"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setOpenSummit(openSummit === s.id ? null : s.id);
                  }}
                >
                  <title>{s.label} (예시)</title>
                </rect>
              </g>
            );
          })}

          {/* 보급소: 축 아래 컵 모양 + km */}
          {profile.supplies.map((s) => {
            const x = geom.x(s.km);
            const top = geom.base + AXIS + 2;
            return (
              <g key={s.id}>
                <line x1={x} x2={x} y1={TOP} y2={geom.base} stroke="var(--kf-fake)" strokeDasharray="2 3" />
                <path
                  d={`M${x - 5},${top} L${x + 5},${top} L${x + 3.5},${top + 10} L${x - 3.5},${top + 10} Z`}
                  fill="none"
                  className="stroke-foreground"
                  strokeWidth={1.5}
                />
                <text x={x} y={top + 21} textAnchor="middle" className="fill-foreground text-[10px] font-semibold kf-num">
                  {s.km}km
                </text>
                {s.cutoff ? (
                  <text x={x} y={top + 32} textAnchor="middle" className="fill-muted-foreground text-[9px] kf-num">
                    컷 {s.cutoff}
                  </text>
                ) : null}
                <rect x={x - 22} y={top - 4} width={44} height={44} fill="transparent">
                  <title>
                    {s.name} · {s.km}km · {SUPPLY_KIND_LABEL[s.kind]}
                    {s.cutoff ? ` · 컷오프 ${s.cutoff}` : ""} (예시)
                  </title>
                </rect>
              </g>
            );
          })}

          {/* 스크럽 선 */}
          {si != null ? (
            <g pointerEvents="none">
              <line
                x1={geom.x(profile.km[si])}
                x2={geom.x(profile.km[si])}
                y1={TOP}
                y2={geom.base}
                className="stroke-foreground"
                strokeWidth={1}
              />
              <circle
                cx={geom.x(profile.km[si])}
                cy={geom.y(profile.ele[si])}
                r={4}
                className="fill-background stroke-foreground"
                strokeWidth={2}
              />
            </g>
          ) : null}
        </svg>
      ) : (
        <div style={{ height }} />
      )}

      {/* 경사 범례: 색과 글자를 함께 */}
      <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground" aria-label="경사 범례">
        {GRADE_BANDS.map((b) => (
          <li key={b.label} className="flex items-center gap-1">
            <span className="inline-block h-3 w-4 rounded-sm" style={{ background: `var(${b.varName})` }} />
            {b.label}
          </li>
        ))}
      </ul>
    </div>
  );
}
