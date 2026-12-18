"use client";

import { useTheme } from "next-themes";
import { useEffect, useMemo, useRef, useState } from "react";
import { computeHistogram, type Dot, type HistogramLayout } from "../_lib/dot-histogram";
import { formatDuration, formatRank } from "../_lib/format";
import type { Gender, RiderPoint } from "../_lib/records";

export type DotRow = {
  id: string;
  /** 줄 왼쪽 위에 적는 이름. 예: "그란폰도 208km" */
  title: string;
  /** 이름 옆 숫자. 예: "완주 2,439명 · 미완주 945명" */
  sub?: string;
  pts: RiderPoint[];
  /** 점이 쌓이는 높이(px) */
  plotHeight: number;
  fake?: boolean;
};

type Props = {
  rows: DotRow[];
  /** 내 점. 그 줄에서 크게, 강조색 테두리로 */
  me?: { rowId: string; ms: number; rank: number } | null;
  /** 연도·종목이 바뀌었음을 알리는 키. 바뀌면 점이 새 자리로 옮겨 간다 */
  dataKey: string;
  /** 순위 카드 안처럼 움직임·누르기 없이 그릴 때 */
  still?: boolean;
  forceReducedMotion?: boolean;
  /** 시간 눈금 글자 크기를 줄인다(카드 안) */
  compact?: boolean;
};

const LABEL_H = 34;
const LABEL_H_COMPACT = 18;
const COLOR_VAR: Record<Gender, string> = { M: "--kf-male", F: "--kf-female", U: "--kf-unknown" };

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

export function DotHistogram({ rows, me, dataKey, still, forceReducedMotion, compact }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const reduced = usePrefersReducedMotion(forceReducedMotion) || Boolean(still);
  const { resolvedTheme } = useTheme();

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const layout = useMemo(
    () => computeHistogram(rows.map((r) => ({ pts: r.pts, plotHeight: r.plotHeight })), width),
    [rows, width],
  );

  const labelH = compact ? LABEL_H_COMPACT : LABEL_H;
  // 좁은 화면에서 눈금이 많으면 하나 걸러 적는다
  const tickEvery = layout && width < 520 && layout.ticks.length > 8 ? 2 : 1;

  return (
    <div ref={wrapRef} className="relative w-full select-none">
      {rows.map((row, ri) => (
        <HistogramBand
          key={row.id}
          row={row}
          index={ri}
          layout={layout}
          width={width}
          labelH={labelH}
          compact={compact}
          me={me && me.rowId === row.id ? me : null}
          dimOthers={Boolean(me)}
          dataKey={`${dataKey}-${row.id}`}
          reduced={reduced}
          still={still}
          theme={resolvedTheme}
        />
      ))}

      {/* 공통 시간축 (1시간 간격) */}
      <div className={`relative ${compact ? "h-4" : "h-6"}`} aria-hidden="true">
        {layout?.ticks.map((t, i) =>
          i % tickEvery === 0 ? (
            <span
              key={t.hour}
              className={`absolute top-0.5 -translate-x-1/2 whitespace-nowrap text-muted-foreground kf-num ${
                compact ? "text-[9px]" : "text-[11px]"
              }`}
              style={{ left: Math.max(compact ? 14 : 20, Math.min(width - (compact ? 14 : 22), t.x)) }}
            >
              {t.label}
            </span>
          ) : null,
        )}
      </div>
    </div>
  );
}

type BandProps = {
  row: DotRow;
  index: number;
  layout: HistogramLayout | null;
  width: number;
  labelH: number;
  compact?: boolean;
  me: { ms: number; rank: number } | null;
  dimOthers: boolean;
  dataKey: string;
  reduced: boolean;
  still?: boolean;
  theme?: string;
};

const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;

function HistogramBand({ row, index, layout, width, labelH, compact, me, dimOthers, dataKey, reduced, still, theme }: BandProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const prevRef = useRef<{ xs: Float32Array; ys: Float32Array } | null>(null);
  const drawnOnceRef = useRef(false);
  const [picked, setPicked] = useState<{ key: string; dot: Dot } | null>(null);
  const pickedDot = picked && picked.key === dataKey ? picked.dot : null;

  const hl = layout?.rows[index] ?? null;
  const plotH = row.plotHeight;
  const height = labelH + plotH;
  const pitch = layout?.pitch ?? 4;
  const r = Math.max(0.8, pitch * 0.42);
  const baseY = height - 0.5;

  const sortedMs = useMemo(() => row.pts.map((p) => p.ms), [row.pts]);
  const rankFor = (ms: number) => {
    let lo = 0;
    let hi = sortedMs.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (sortedMs[mid] < ms) lo = mid + 1;
      else hi = mid;
    }
    return lo + 1;
  };

  // 최종 위치
  const target = useMemo(() => {
    if (!hl) return null;
    const n = hl.dots.length;
    const xs = new Float32Array(n);
    const ys = new Float32Array(n);
    hl.dots.forEach((d, i) => {
      xs[i] = d.x;
      ys[i] = baseY - r - 1 - d.level * pitch;
    });
    return { xs, ys };
  }, [hl, baseY, r, pitch]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !hl || !target || width === 0) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const styles = getComputedStyle(canvas);
    const colors: Record<Gender, string> = {
      M: styles.getPropertyValue(COLOR_VAR.M).trim() || "#0ea5e9",
      F: styles.getPropertyValue(COLOR_VAR.F).trim() || "#ec4899",
      U: styles.getPropertyValue(COLOR_VAR.U).trim() || "#94a3b8",
    };
    const border = styles.getPropertyValue("--border").trim() || "rgba(0,0,0,0.1)";
    const dots = hl.dots;
    const n = dots.length;
    // 내 점이 있는 줄은 조금 흐리게, 다른 줄은 더 흐리게. 카드 안(움직임 없음)은 캡처용이라 진하게
    const alpha = still ? 0.85 : dimOthers && !me ? 0.35 : dimOthers ? 0.6 : 0.9;

    const fromX = new Float32Array(n);
    const fromY = new Float32Array(n);
    const prev = prevRef.current;
    const transition = drawnOnceRef.current && prev && prev.xs.length > 0;
    for (let i = 0; i < n; i++) {
      if (transition && prev) {
        const j = Math.min(prev.xs.length - 1, Math.round((i * prev.xs.length) / n));
        fromX[i] = prev.xs[j];
        fromY[i] = prev.ys[j];
      } else {
        fromX[i] = target.xs[i];
        fromY[i] = labelH - 8; // 줄 위에서 떨어진다
      }
    }

    const drawFrame = (progressFor: (i: number) => number) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      // 바닥선
      ctx.strokeStyle = border;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(layout?.padL ?? 0, baseY);
      ctx.lineTo(width - 8, baseY);
      ctx.stroke();
      ctx.globalAlpha = alpha;
      for (const g of ["M", "F", "U"] as Gender[]) {
        ctx.fillStyle = colors[g];
        ctx.beginPath();
        for (let i = 0; i < n; i++) {
          if (dots[i].g !== g) continue;
          const t = progressFor(i);
          const x = fromX[i] + (target.xs[i] - fromX[i]) * t;
          const y = fromY[i] + (target.ys[i] - fromY[i]) * t;
          ctx.moveTo(x + r, y);
          ctx.arc(x, y, r, 0, Math.PI * 2);
        }
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    };

    const finish = () => {
      drawFrame(() => 1);
      prevRef.current = target;
      drawnOnceRef.current = true;
    };

    // 이미 그린 적이 있고 데이터가 같으면(테마·내 기록만 바뀜) 움직임 없이 다시 그린다
    const sameData = drawnOnceRef.current && prev === target;
    if (reduced || sameData) {
      finish();
      return;
    }

    // 처음: 아래 칸부터 차례로 떨어져 쌓인다(1.3초 안쪽). 전환: 0.6초
    const maxLevel = Math.max(1, hl.maxLevel);
    const each = transition ? 600 : 480;
    const spread = transition ? 0 : 800;
    const total = each + spread;
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const el = now - start;
      drawFrame((i) => {
        const delay = (dots[i].level / maxLevel) * spread;
        return easeOutCubic(Math.max(0, Math.min(1, (el - delay) / each)));
      });
      if (el < total) raf = requestAnimationFrame(tick);
      else finish();
    };
    raf = requestAnimationFrame(tick);
    // 움직임 도중에 멈추면(개발 모드의 두 번 실행 포함) 다음 실행이 처음부터 다시 움직인다
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, width, height, reduced, theme, dimOthers, me?.ms]);

  const onPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!hl || !target || still) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    let best = -1;
    let bestD = 16 * 16;
    for (let i = 0; i < hl.dots.length; i++) {
      const dx = target.xs[i] - x;
      const dy = target.ys[i] - y;
      const dd = dx * dx + dy * dy;
      if (dd < bestD) {
        bestD = dd;
        best = i;
      }
    }
    setPicked(best >= 0 ? { key: dataKey, dot: hl.dots[best] } : null);
  };

  // 내 점: 내 칸 맨 위에 하나 더 얹는다
  const meGeom =
    me && layout && hl
      ? (() => {
          const col = layout.colOf(me.ms);
          const x = Math.max(layout.padL, Math.min(width - 8, layout.padL + (col + 0.5) * (layout.plotW / hl.colHeights.length)));
          const level = Math.min(hl.colHeights[col] ?? 0, Math.floor(plotH / pitch));
          const y = Math.max(labelH + 6, baseY - r - 1 - level * pitch);
          return { x, y };
        })()
      : null;

  const pickedIdx = pickedDot && hl ? hl.dots.indexOf(pickedDot) : -1;

  return (
    <div className={`relative ${index > 0 ? (compact ? "mt-1" : "mt-3") : ""}`} style={{ height }}>
      <canvas
        ref={canvasRef}
        className={`absolute inset-0 ${still ? "" : "touch-pan-y"}`}
        onPointerDown={onPointer}
        aria-hidden="true"
      />
      {/* 줄 이름과 단위: 차트 안에 적는다 */}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 px-2">
        <div className="min-w-0">
          <p className={`flex flex-wrap items-baseline gap-x-1.5 ${compact ? "text-[11px]" : "text-sm"}`}>
            <span className="font-semibold">{row.title}</span>
            {row.fake ? <span className="kf-fake-tag">가짜 종목</span> : null}
            {row.sub && !compact ? <span className="text-xs text-muted-foreground kf-num">{row.sub}</span> : null}
          </p>
        </div>
        {hl ? (
          <span className={`shrink-0 text-muted-foreground kf-num ${compact ? "text-[10px]" : "text-xs"}`}>
            점 1개 = {hl.unit.toLocaleString("ko-KR")}명
          </span>
        ) : null}
      </div>

      {/* 내 점 */}
      {meGeom && me ? (
        <>
          <span
            className="pointer-events-none absolute w-px"
            style={{ left: meGeom.x, top: meGeom.y, height: baseY - meGeom.y, background: "var(--kf-accent)" }}
          />
          <span
            className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-background ${
              compact ? "size-2.5 border-2" : "size-3.5 border-[3px]"
            }`}
            style={{ left: meGeom.x, top: meGeom.y, borderColor: "var(--kf-accent)" }}
          />
          <span
            className={`pointer-events-none absolute -translate-y-full whitespace-nowrap rounded font-semibold kf-num ${
              compact ? "px-1 text-[10px]" : "px-1.5 py-0.5 text-xs"
            }`}
            style={{
              ...(meGeom.x > width * 0.6
                ? { right: Math.max(0, width - meGeom.x - 6) }
                : { left: Math.max(0, meGeom.x - 6) }),
              top: meGeom.y - 6,
              background: "var(--kf-accent)",
              color: "#fff",
            }}
          >
            {compact ? `나 · ${formatRank(me.rank)}` : `나 · ${formatDuration(me.ms)} · ${formatRank(me.rank)}`}
          </span>
        </>
      ) : null}

      {/* 누른 점: 시간과 순위만. 이름·배번은 없다 */}
      {pickedDot && target && pickedIdx >= 0 ? (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded border bg-background px-2 py-1 text-xs shadow-sm kf-num"
          style={{
            left: Math.max(70, Math.min(width - 70, target.xs[pickedIdx])),
            top: Math.max(30, target.ys[pickedIdx] - 6),
          }}
          role="status"
        >
          {pickedDot.people === 1
            ? `${formatDuration(pickedDot.fromMs)} · ${formatRank(rankFor(pickedDot.fromMs))}`
            : `${formatDuration(pickedDot.fromMs)}~${formatDuration(pickedDot.toMs)} · ${pickedDot.people}명 · ${formatRank(
                rankFor(pickedDot.fromMs),
              )}부터`}
        </div>
      ) : null}
    </div>
  );
}

/** 성별 범례. 차트 위에 한 줄 */
export function GenderLegend({ hasUnknown }: { hasUnknown: boolean }) {
  const items: [Gender, string][] = [
    ["M", "남"],
    ["F", "여"],
  ];
  if (hasUnknown) items.push(["U", "성별 정보 없음"]);
  return (
    <ul className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground" aria-label="점 색: 성별">
      {items.map(([g, label]) => (
        <li key={g} className="flex items-center gap-1">
          <span className="inline-block size-2.5 rounded-full" style={{ background: `var(${COLOR_VAR[g]})` }} />
          {label}
        </li>
      ))}
    </ul>
  );
}
