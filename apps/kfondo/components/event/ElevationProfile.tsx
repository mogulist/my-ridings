"use client";

import { useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState } from "react";
import type { CourseProfile } from "@/lib/event/course-profile";
import { formatGrade, formatKm, formatM } from "@/lib/event/format";
import { SEGMENT_COLOR } from "@/lib/event/point-style";
import { PointGlyph } from "./PointIcon";

export const GRADE_BANDS = [
  { max: 3, key: "lt3", varName: "--kf-grade-0" },
  { max: 6, key: "3to6", varName: "--kf-grade-1" },
  { max: 9, key: "6to9", varName: "--kf-grade-2" },
  { max: Infinity, key: "gte9", varName: "--kf-grade-3" },
] as const;

const bandOf = (g: number) => GRADE_BANDS.findIndex((b) => g < b.max);

type Props = {
  profile: CourseProfile;
  scrubIndex: number | null;
  onScrub: (index: number | null) => void;
  /** 고른 오르막·구간. 이 범위만 밝게, 나머지는 흐리게 */
  range: { fromKm: number; toKm: number } | null;
  /** 지점 목록에서 고른 위치(km). 그 자리에 세로선과 점을 그린다 */
  pointKm?: number | null;
  /** 화면 위에 고정할 때: 낮게(휴대폰 56px, 넓은 화면 150px) */
  compact?: boolean;
};

const TOP = 30; // 정상 이름표 두 줄
const AXIS = 16;
const SUPPLY_ROW = 30;
/** 같은 자리 아이콘 사이 간격 */
const ICON_STEP = 18;

export function ElevationProfile({ profile, scrubIndex, onScrub, range, pointKm, compact }: Props) {
  const t = useTranslations("eventUi.profile");
  // 종류 이름은 키를 조합해 찾는다
  const tk = (key: string) => t(key as Parameters<typeof t>[0]);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [openSummit, setOpenSummit] = useState<string | null>(null);
  /** 누른 표시. "s:" 보급소, "p:" 지점, "g:" 구간 + id */
  const [openKey, setOpenKey] = useState<string | null>(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // 휴대폰 고정 프로필은 버튼 줄(56px)·범례와 합쳐 가리는 높이가 200px 이하가 되게 낮춘다
  const narrowCompact = compact && width < 640;
  const plotH = compact ? (narrowCompact ? 56 : 150) : width < 640 ? 150 : 220;
  const supplyRow = narrowCompact ? 28 : SUPPLY_ROW;
  // 보급소·지점이 없는 해에는 아래 줄을 비워 두지 않는다
  const hasRow = profile.supplies.length > 0 || profile.points.length > 0;
  const height = TOP + plotH + AXIS + (hasRow ? supplyRow : 0);
  const padL = 34;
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

    // 정상 이름표는 프로필 위 띠에 두 줄로 놓는다. 두 줄 모두 겹치면 숨기고 눌렀을 때 보인다
    const summits = [...profile.summits]
      .sort((a, b) => a.km - b.km)
      .map((s) => ({
        ...s,
        x: x(s.km),
        y: y(ele[Math.min(ele.length - 1, Math.round(s.km / 0.1))]),
        label: `${s.name} · ${formatM(s.eleM)}`,
      }));
    const lastRight = [-Infinity, -Infinity];
    const placed = summits.map((s) => {
      const w = s.label.length * 6.2;
      const left = Math.max(0, Math.min(width - w, s.x - w / 2));
      const row = lastRight.findIndex((r) => left > r + 4);
      if (row >= 0) lastRight[row] = left + w;
      return {
        ...s,
        labelLeft: left,
        labelW: w,
        labelVisible: row >= 0,
        row: Math.max(0, row),
      };
    });

    return { x, y, base, areas, line, yTicks, xTicks, summits: placed, total };
  }, [profile, width, plotH]);

  const indexFromClientX = (clientX: number, target: Element) => {
    if (!geom) return null;
    const rect = target.getBoundingClientRect();
    const px = clientX - rect.left;
    const k = ((px - padL) / (width - padL - padR)) * geom.total;
    return Math.max(0, Math.min(profile.km.length - 1, Math.round(k / 0.1)));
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
  const supplyOpen = profile.supplies.find((s) => `s:${s.id}` === openKey);
  const pointOpen = profile.points.find((p) => `p:${p.id}` === openKey);
  const segmentOpen = profile.segments.find((g) => `g:${g.id}` === openKey);
  const toggleOpen = (key: string) => setOpenKey((cur) => (cur === key ? null : key));
  // "1보급소 · 안동호 보트 선착장". 지명이 없으면 번호만
  const supplyLabel = (s: CourseProfile["supplies"][number]) =>
    [t("aidNumber", { v0: s.number }), s.name].filter(Boolean).join(" · ");

  // 같은 자리(100m 이내)의 아이콘은 겹치지 않게 가로로 나란히 놓는다
  const spotMap = new Map<string, { dx: number; w: number; cx: number; keys: string[] }>();
  if (geom) {
    const all = [
      ...profile.supplies.map((s) => ({ key: `s:${s.id}`, km: s.km })),
      ...profile.points.map((p) => ({ key: `p:${p.id}`, km: p.km })),
    ].sort((a, b) => a.km - b.km);
    const groups: (typeof all)[] = [];
    for (const it of all) {
      const last = groups[groups.length - 1];
      if (last && it.km - last[last.length - 1].km <= 0.1) last.push(it);
      else groups.push([it]);
    }
    for (const g of groups) {
      const cx = geom.x(g[0].km);
      const keys = g.map((it) => it.key);
      g.forEach((it, i) => {
        spotMap.set(it.key, { dx: (i - (g.length - 1) / 2) * ICON_STEP, w: g.length * ICON_STEP, cx, keys });
      });
    }
  }

  return (
    <div ref={wrapRef} className="w-full">
      {geom ? (
        <svg
          width={width}
          height={height}
          className="block touch-pan-y rounded outline-none focus-visible:ring-2 focus-visible:ring-ring"
          role="slider"
          tabIndex={0}
          aria-label={t("aria")}
          aria-valuemin={0}
          aria-valuemax={geom.total}
          aria-valuenow={si != null ? profile.km[si] : 0}
          aria-valuetext={
            si != null
              ? t("ariaValue", {
                  v0: formatKm(profile.km[si]),
                  v1: formatM(profile.ele[si]),
                  v2: formatGrade(profile.grade[si]),
                })
              : t("noSelection")
          }
          onKeyDown={onKey}
          onPointerDown={(e) => {
            setOpenKey(null);
            (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
            onScrub(indexFromClientX(e.clientX, e.currentTarget));
          }}
          onPointerMove={(e) => {
            if (e.buttons === 0 && e.pointerType !== "mouse") return;
            onScrub(indexFromClientX(e.clientX, e.currentTarget));
          }}
          onPointerLeave={(e) => {
            if (e.pointerType === "mouse") onScrub(null);
          }}
        >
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
              <text
                x={padL - 4}
                y={geom.y(e) + 3}
                textAnchor="end"
                className="fill-muted-foreground text-[10px] kf-num"
              >
                {e.toLocaleString("ko-KR")}
              </text>
            </g>
          ))}

          {geom.areas.map((a, i) => (
            <path key={i} d={a.d} style={{ fill: `var(${GRADE_BANDS[a.band].varName})` }} />
          ))}
          <path d={geom.line} fill="none" className="stroke-foreground" strokeWidth={1.25} />

          {/* 고른 범위 밖은 흐리게 */}
          {range ? (
            <g pointerEvents="none">
              <rect
                x={padL}
                y={TOP - 2}
                width={Math.max(0, geom.x(range.fromKm) - padL)}
                height={plotH + 2}
                className="fill-background"
                fillOpacity={0.6}
              />
              <rect
                x={geom.x(range.toKm)}
                y={TOP - 2}
                width={Math.max(0, width - padR - geom.x(range.toKm))}
                height={plotH + 2}
                className="fill-background"
                fillOpacity={0.6}
              />
              {(() => {
                const a = Math.max(0, Math.round(range.fromKm / 0.1));
                const b = Math.min(profile.km.length - 1, Math.round(range.toKm / 0.1));
                let d = "";
                for (let i = a; i <= b; i++)
                  d += `${i === a ? "M" : "L"}${geom.x(profile.km[i]).toFixed(1)},${geom.y(profile.ele[i]).toFixed(1)}`;
                return <path d={d} fill="none" className="stroke-foreground" strokeWidth={2.75} />;
              })()}
              {[range.fromKm, range.toKm].map((k) => (
                <line
                  key={k}
                  x1={geom.x(k)}
                  x2={geom.x(k)}
                  y1={TOP - 2}
                  y2={geom.base}
                  className="stroke-foreground"
                  strokeWidth={1.5}
                />
              ))}
            </g>
          ) : null}

          {/* 지점 목록에서 고른 위치 */}
          {pointKm != null ? (
            <g pointerEvents="none">
              <line
                x1={geom.x(pointKm)}
                x2={geom.x(pointKm)}
                y1={TOP - 2}
                y2={geom.base}
                className="stroke-foreground"
                strokeWidth={1.5}
              />
              <circle
                cx={geom.x(pointKm)}
                cy={geom.y(profile.ele[Math.max(0, Math.min(profile.ele.length - 1, Math.round(pointKm / 0.1)))])}
                r={5}
                fill="#10b981"
                stroke="white"
                strokeWidth={2}
              />
            </g>
          ) : null}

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

          {/* KOM·계측 구간: 프로필 바닥에 색 띠. 누르면 이름이 보인다 */}
          {profile.segments.map((g) => {
            const x1 = geom.x(g.fromKm);
            const w = Math.max(3, geom.x(g.toKm) - x1);
            const label = [tk("segmentKind." + g.kind), g.name].filter(Boolean).join(" · ");
            return (
              <g key={g.id}>
                <rect x={x1} y={geom.base - 5} width={w} height={5} fill={SEGMENT_COLOR[g.kind]} pointerEvents="none" />
                <rect
                  x={x1}
                  y={geom.base - 16}
                  width={w}
                  height={16}
                  fill="transparent"
                  className="cursor-pointer"
                  role="button"
                  aria-label={`${label} ${g.fromKm}~${g.toKm}km`}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    toggleOpen(`g:${g.id}`);
                  }}
                />
              </g>
            );
          })}

          {geom.xTicks.map((k) => (
            <text
              key={k}
              x={geom.x(k)}
              y={geom.base + 12}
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
                />
                {show ? (
                  <>
                    <line
                      x1={s.x}
                      x2={s.x}
                      y1={s.row === 0 ? 13 : 27}
                      y2={s.y - 12}
                      className="stroke-muted-foreground"
                      strokeWidth={0.75}
                    />
                    <text
                      x={s.labelLeft + s.labelW / 2}
                      y={s.row === 0 ? 10 : 24}
                      textAnchor="middle"
                      className="fill-foreground text-[11px] font-semibold kf-num"
                    >
                      {s.label}
                    </text>
                  </>
                ) : null}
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
                  <title>{s.label}</title>
                </rect>
              </g>
            );
          })}

          {/* 보급소: 축 아래 바나나 아이콘 + km. 누르면 이름이 보인다 */}
          {profile.supplies.map((s) => {
            const x = geom.x(s.km);
            const top = geom.base + AXIS + 1;
            const spot = spotMap.get(`s:${s.id}`) ?? { dx: 0, w: ICON_STEP, cx: x, keys: [] };
            const groupOpen = openKey != null && spot.keys.includes(openKey);
            return (
              <g key={s.id}>
                {/* 예시 데이터만 노란 점선, 실제 보급소는 회색 점선 */}
                <line
                  x1={x}
                  x2={x}
                  y1={TOP}
                  y2={geom.base}
                  stroke={s.isFake ? "var(--kf-fake)" : undefined}
                  className={s.isFake ? undefined : "stroke-muted-foreground/60"}
                  strokeDasharray="2 3"
                  pointerEvents="none"
                />
                {groupOpen && spot.keys[0] === `s:${s.id}` ? (
                  <rect x={spot.cx - spot.w / 2 - 2} y={top - 3} width={spot.w + 4} height={22} rx={5} className="fill-foreground/10" />
                ) : null}
                <PointGlyph kind="aid" x={x + spot.dx - 7} y={top} size={14} />
                <text
                  x={x}
                  y={top + 25}
                  textAnchor="middle"
                  className="fill-foreground text-[10px] font-semibold kf-num"
                >
                  {s.km}km
                </text>
                <rect
                  x={x + spot.dx - ICON_STEP / 2}
                  y={top - 14}
                  width={ICON_STEP}
                  height={44}
                  fill="transparent"
                  className="cursor-pointer"
                  role="button"
                  aria-label={`${supplyLabel(s)} ${s.km}km`}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    toggleOpen(`s:${s.id}`);
                  }}
                />
              </g>
            );
          })}

          {/* 보급소가 아닌 지점: 축 아래 줄에 종류 아이콘 */}
          {profile.points.map((p) => {
            const x = geom.x(p.km);
            const cy = geom.base + AXIS + 6;
            const spot = spotMap.get(`p:${p.id}`) ?? { dx: 0, w: ICON_STEP, cx: x, keys: [] };
            const groupOpen = openKey != null && spot.keys.includes(openKey);
            const label = [tk("pointKind." + p.kind), p.name].filter(Boolean).join(" · ");
            return (
              <g key={p.id}>
                {groupOpen && spot.keys[0] === `p:${p.id}` ? (
                  <rect x={spot.cx - spot.w / 2 - 2} y={cy - 8} width={spot.w + 4} height={22} rx={5} className="fill-foreground/10" />
                ) : null}
                <PointGlyph kind={p.kind} x={x + spot.dx - 7} y={cy - 5} size={14} />
                <rect
                  x={x + spot.dx - ICON_STEP / 2}
                  y={cy - 14}
                  width={ICON_STEP}
                  height={28}
                  fill="transparent"
                  className="cursor-pointer"
                  role="button"
                  aria-label={`${label} ${p.km}km`}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    toggleOpen(`p:${p.id}`);
                  }}
                />
              </g>
            );
          })}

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

      {/* 누른 보급소 이름: 프로필 바로 아래 한 줄 */}
      {supplyOpen ? (
        <p className="flex items-center gap-2 text-sm kf-num" role="status">
          <span className="font-semibold">{supplyLabel(supplyOpen)}</span>
          <span>{supplyOpen.km}km</span>
          <span className="text-muted-foreground">
            {[
              supplyOpen.kind ? t(`supplyKind.${supplyOpen.kind}`) : null,
              supplyOpen.cutoff ? t("cutoff", { v0: supplyOpen.cutoff }) : null,
              supplyOpen.note ?? null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
          {supplyOpen.isFake ? <span className="kf-fake-tag">{t("fake")}</span> : null}
        </p>
      ) : pointOpen ? (
        <p className="flex items-center gap-2 text-sm kf-num" role="status">
          <span className="font-semibold">
            {[tk("pointKind." + pointOpen.kind), pointOpen.name].filter(Boolean).join(" · ")}
          </span>
          <span>{pointOpen.km}km</span>
          <span className="text-muted-foreground">
            {[pointOpen.cutoff ? t("cutoff", { v0: pointOpen.cutoff }) : null, pointOpen.note ?? null]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </p>
      ) : segmentOpen ? (
        <p className="flex items-center gap-2 text-sm kf-num" role="status">
          <span className="font-semibold">
            {[tk("segmentKind." + segmentOpen.kind), segmentOpen.name].filter(Boolean).join(" · ")}
          </span>
          <span>
            {segmentOpen.fromKm}~{segmentOpen.toKm}km
          </span>
          <span className="text-muted-foreground">
            {[formatKm(segmentOpen.toKm - segmentOpen.fromKm), segmentOpen.note ?? null].filter(Boolean).join(" · ")}
          </span>
        </p>
      ) : null}
    </div>
  );
}
