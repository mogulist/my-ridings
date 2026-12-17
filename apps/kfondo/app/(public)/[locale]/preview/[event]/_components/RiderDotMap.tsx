"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { formatDuration, formatPct, formatRank } from "../_lib/format";

export type Gender = "M" | "F" | "U";
export type RiderPoint = { ms: number; g: Gender };

type Props = {
  /** 완주 시간 오름차순 */
  points: RiderPoint[];
  /** 순위 계산에 쓰는 정렬된 완주 시간 (성별 필터 반영) */
  rankBase: number[];
  me: { ms: number; rank: number; pct: number } | null;
  /** 연도 등 데이터가 바뀌었음을 알리는 키. 바뀌면 점이 새 자리로 옮겨 간다 */
  dataKey: string;
  forceReducedMotion?: boolean;
};

type Layout = {
  d: number;
  height: number;
  xs: Float32Array;
  ys: Float32Array;
  toX: (ms: number) => number;
  ticks: { x: number; label: string }[];
  centerY: number;
};

const PAD_X = 12;
const PAD_Y = 10;
const COLOR_VAR: Record<Gender, string> = {
  M: "--kf-male",
  F: "--kf-female",
  U: "--kf-unknown",
};

/** 공유 카드처럼 작은 그림에서는 점을 더 작게(minD), 높이를 더 낮게(minHeight) 쓴다 */
export function computeLayout(
  points: RiderPoint[],
  width: number,
  maxHeight: number,
  opts: { minD?: number; maxD?: number; minHeight?: number } = {},
): Layout | null {
  const { minD = 2, maxD = 4, minHeight = 96 } = opts;
  if (points.length === 0 || width <= 0) return null;
  const minMs = points[0].ms;
  const maxMs = points[points.length - 1].ms;
  const startH = Math.floor(minMs / 3600000);
  const endH = Math.max(startH + 1, Math.ceil(maxMs / 3600000));
  const plotW = width - PAD_X * 2;
  const toX = (ms: number) =>
    PAD_X + ((ms - startH * 3600000) / ((endH - startH) * 3600000)) * plotW;

  // 가장 높은 열이 maxHeight 안에 들어갈 때까지 점을 줄인다 (지름 4px → 2px)
  let d = maxD;
  let colCounts: Map<number, number> = new Map();
  for (; d >= minD; d -= 0.25) {
    colCounts = new Map();
    let peak = 0;
    for (const p of points) {
      const c = Math.floor(toX(p.ms) / d);
      const n = (colCounts.get(c) ?? 0) + 1;
      colCounts.set(c, n);
      if (n > peak) peak = n;
    }
    if (peak * d * 0.9 + PAD_Y * 2 <= maxHeight) break;
  }
  d = Math.max(minD, d);
  const rowStep = d * 0.9;
  let peak = 0;
  for (const n of colCounts.values()) peak = Math.max(peak, n);
  const height = Math.max(minHeight, Math.min(maxHeight, peak * rowStep + PAD_Y * 2));
  const centerY = height / 2;

  const xs = new Float32Array(points.length);
  const ys = new Float32Array(points.length);
  const filled = new Map<number, number>();
  points.forEach((p, i) => {
    const c = Math.floor(toX(p.ms) / d);
    const k = filled.get(c) ?? 0;
    filled.set(c, k + 1);
    // 가운데부터 위아래로 번갈아 쌓는다: 0, +1, -1, +2, -2 …
    const offset = k === 0 ? 0 : k % 2 === 1 ? (k + 1) / 2 : -k / 2;
    // 줄마다 반 칸씩 엇갈려 벌집처럼 쌓아 막대처럼 보이지 않게 한다
    xs[i] = c * d + d / 2 + (Math.abs(offset) % 2 === 1 ? d / 2 : 0);
    ys[i] = Math.max(d / 2, Math.min(height - d / 2, centerY + offset * rowStep));
  });

  const ticks: Layout["ticks"] = [];
  for (let h = startH; h <= endH; h++) {
    ticks.push({ x: toX(h * 3600000), label: `${h}시간` });
  }
  return { d, height, xs, ys, toX, ticks, centerY };
}

function usePrefersReducedMotion(force?: boolean) {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return force || reduced;
}

const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;

export function RiderDotMap({ points, rankBase, me, dataKey, forceReducedMotion }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(0);
  const [maxHeight, setMaxHeight] = useState(300);
  // 데이터가 바뀌면 누른 점 선택은 저절로 풀린다
  const [picked, setPicked] = useState<{ key: string; index: number } | null>(null);
  const selected = picked && picked.key === dataKey ? picked.index : null;
  const setSelected = (index: number | null) => setPicked(index == null ? null : { key: dataKey, index });
  const reduced = usePrefersReducedMotion(forceReducedMotion);
  const prevRef = useRef<{ xs: Float32Array; ys: Float32Array } | null>(null);
  const animatedOnceRef = useRef(false);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    ro.observe(el);
    // 화면 높이의 절반을 넘지 않게
    setMaxHeight(Math.max(160, Math.min(360, Math.floor(window.innerHeight * 0.42))));
    return () => ro.disconnect();
  }, []);

  const layout = useMemo(() => computeLayout(points, width, maxHeight), [points, width, maxHeight]);

  // 그리기
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !layout) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(layout.height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${layout.height}px`;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const styles = getComputedStyle(canvas);
    const colors = {
      M: styles.getPropertyValue(COLOR_VAR.M).trim() || "#0072b2",
      F: styles.getPropertyValue(COLOR_VAR.F).trim() || "#cc79a7",
      U: styles.getPropertyValue(COLOR_VAR.U).trim() || "#888",
    };
    const n = points.length;
    const r = layout.d * 0.42;
    const dim = me ? 0.42 : 0.9;

    // 시작 위치: 처음엔 왼쪽 출발선, 연도 전환 땐 이전 점 자리
    const fromX = new Float32Array(n);
    const fromY = new Float32Array(n);
    const prev = prevRef.current;
    const isFirst = !animatedOnceRef.current;
    for (let i = 0; i < n; i++) {
      if (prev && prev.xs.length > 0 && !isFirst) {
        const j = Math.min(prev.xs.length - 1, Math.round((i * prev.xs.length) / n));
        fromX[i] = prev.xs[j];
        fromY[i] = prev.ys[j];
      } else {
        fromX[i] = PAD_X;
        fromY[i] = layout.ys[i];
      }
    }

    const drawFrame = (progressFor: (i: number) => number) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, layout.height);
      ctx.globalAlpha = dim;
      for (const g of ["M", "F", "U"] as Gender[]) {
        ctx.fillStyle = colors[g];
        ctx.beginPath();
        for (let i = 0; i < n; i++) {
          if (points[i].g !== g) continue;
          const t = progressFor(i);
          const x = fromX[i] + (layout.xs[i] - fromX[i]) * t;
          const y = fromY[i] + (layout.ys[i] - fromY[i]) * t;
          ctx.moveTo(x + r, y);
          ctx.arc(x, y, r, 0, Math.PI * 2);
        }
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    };

    let raf = 0;
    const finish = () => {
      drawFrame(() => 1);
      prevRef.current = { xs: layout.xs, ys: layout.ys };
      animatedOnceRef.current = true;
    };

    if (reduced || (animatedOnceRef.current && !prev)) {
      finish();
      return;
    }

    // 처음: 완주 순서대로 출발선에서 도착 (최대 1.6초). 전환: 0.6초
    const total = isFirst ? 1600 : 600;
    const each = isFirst ? 700 : 600;
    const spread = total - each;
    const start = performance.now();
    const tick = (now: number) => {
      const el = now - start;
      drawFrame((i) => {
        const delay = isFirst ? (i / Math.max(1, n - 1)) * spread : 0;
        return easeOutCubic(Math.max(0, Math.min(1, (el - delay) / each)));
      });
      if (el < total) raf = requestAnimationFrame(tick);
      else finish();
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      prevRef.current = { xs: layout.xs, ys: layout.ys };
      animatedOnceRef.current = true;
    };
    // me가 바뀌면 흐림만 다시 그린다(아래 별도 효과). 여기서는 데이터·크기 변화만 본다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout, reduced, dataKey]);

  // 내 기록 입력/삭제 때는 움직임 없이 다시 그린다
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !layout || !animatedOnceRef.current) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const styles = getComputedStyle(canvas);
    const r = layout.d * 0.42;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, layout.height);
    ctx.globalAlpha = me ? 0.42 : 0.9;
    for (const g of ["M", "F", "U"] as Gender[]) {
      ctx.fillStyle = styles.getPropertyValue(COLOR_VAR[g]).trim();
      ctx.beginPath();
      for (let i = 0; i < points.length; i++) {
        if (points[i].g !== g) continue;
        ctx.moveTo(layout.xs[i] + r, layout.ys[i]);
        ctx.arc(layout.xs[i], layout.ys[i], r, 0, Math.PI * 2);
      }
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me]);

  const onPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!layout) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    let best = -1;
    let bestD = 14 * 14;
    for (let i = 0; i < points.length; i++) {
      const dx = layout.xs[i] - x;
      const dy = layout.ys[i] - y;
      const dd = dx * dx + dy * dy;
      if (dd < bestD) {
        bestD = dd;
        best = i;
      }
    }
    setSelected(best >= 0 ? best : null);
  };

  const meX = me && layout ? Math.max(PAD_X, Math.min(width - PAD_X, layout.toX(me.ms))) : null;
  const selectedPoint = selected != null ? points[selected] : null;
  const selectedRank =
    selectedPoint != null ? rankBase.filter((v) => v < selectedPoint.ms).length + 1 : null;

  return (
    <div ref={wrapRef} className="relative w-full select-none">
      {/* 내 점 이름표 */}
      {me && layout && meX != null ? (
        <div className="relative h-9">
          <div
            className="absolute bottom-1 whitespace-nowrap rounded-md px-2 py-1 text-xs font-semibold kf-num"
            style={{
              left: Math.max(0, Math.min(width - 230, meX - 115)),
              background: "var(--kf-accent)",
              color: "var(--kf-on-accent)",
            }}
          >
            나 · {formatDuration(me.ms)} · {formatRank(me.rank)} · 상위 {formatPct(me.pct)}
          </div>
        </div>
      ) : null}

      <div className="relative" style={{ height: layout?.height ?? 160 }}>
        <canvas
          ref={canvasRef}
          className="absolute inset-0 touch-pan-y"
          onPointerDown={onPointer}
          aria-hidden="true"
        />
        {/* 내 점: 크게, 강조색 테두리 */}
        {me && layout && meX != null ? (
          <>
            <div
              className="pointer-events-none absolute top-0 bottom-0 w-px"
              style={{ left: meX, background: "var(--kf-accent)" }}
            />
            <div
              className="pointer-events-none absolute size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] bg-background"
              style={{ left: meX, top: layout.centerY, borderColor: "var(--kf-accent)" }}
            />
          </>
        ) : null}
        {/* 누른 점: 시간과 순위만. 이름·배번은 없다 */}
        {selectedPoint && layout && selected != null ? (
          <div
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-full rounded border bg-background px-2 py-1 text-xs shadow-sm kf-num"
            style={{
              left: Math.max(60, Math.min(width - 60, layout.xs[selected])),
              top: Math.max(28, layout.ys[selected] - 6),
            }}
            role="status"
          >
            {formatDuration(selectedPoint.ms)} · {formatRank(selectedRank as number)}
          </div>
        ) : null}
      </div>

      {/* 시간 눈금 (1시간 간격) */}
      <div className="relative h-6 border-t border-border">
        {layout?.ticks.map((t, i) => (
          <span
            key={t.label}
            className="absolute top-1 -translate-x-1/2 whitespace-nowrap text-[11px] text-muted-foreground kf-num"
            style={{
              left: Math.max(18, Math.min(width - 20, t.x)),
              // 좁은 화면에서는 눈금 글자를 하나 걸러 보인다
              visibility: width < 480 && layout.ticks.length > 7 && i % 2 === 1 ? "hidden" : "visible",
            }}
          >
            {t.label}
          </span>
        ))}
      </div>
    </div>
  );
}
