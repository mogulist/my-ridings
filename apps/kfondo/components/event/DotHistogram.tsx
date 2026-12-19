"use client";

import { useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { computeHistogram, type HistogramLayout } from "@/lib/event/dot-histogram";
import { formatDuration } from "@/lib/event/format";
import { useFmt } from "./use-fmt";
import type { Gender, RiderPoint } from "@/lib/event/records";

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
  /** 차트 위 범례. 주면 줄마다 단위가 같을 때 '점 1개 = n명'을 범례 줄 오른쪽에 한 번만 적는다 */
  legend?: React.ReactNode;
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

export function DotHistogram({ rows, me, dataKey, still, forceReducedMotion, compact, legend }: Props) {
  const t = useTranslations("eventUi.dots");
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
    () => computeHistogram(rows.map((r) => ({ pts: r.pts, plotHeight: r.plotHeight })), width, { includeMs: me?.ms }),
    [rows, width, me?.ms],
  );

  // 드래그 커서: 한 줄에만. 연도·종목이 바뀌면 지운다
  const [cursor, setCursor] = useState<{ key: string; rowId: string; ms: number } | null>(null);
  const activeCursor = cursor && cursor.key === dataKey ? cursor : null;
  // 드래그 구간 = 점 칸 하나. 그래야 점이 없는 자리에서 사람이 잡히지 않는다
  const windowMs = layout ? layout.binMs : 120000;

  const labelH = compact ? LABEL_H_COMPACT : LABEL_H;
  // 점 단위: 줄마다 같으면 범례 줄에 한 번, 다르면 줄 제목 옆에
  const units = layout ? [...new Set(layout.rows.filter((_, i) => rows[i]?.plotHeight > 0).map((r) => r.unit))] : [];
  const sharedUnit = legend && units.length === 1 ? units[0] : null;
  // 축 끝을 넘은 기록은 점으로 그리지 않는다. 마지막 눈금만 'n시간+'로 적는다
  const anyOverflow = Boolean(layout?.rows.some((r) => r.overflow > 0));
  // 좁은 화면에서 눈금이 많으면 하나 걸러 적는다
  const tickEvery = layout && width < 520 && layout.ticks.length > 8 ? 2 : 1;

  return (
    <div ref={wrapRef} className="relative w-full select-none">
      {legend ? (
        <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          {legend}
          {sharedUnit != null ? (
            <span className="text-xs text-muted-foreground kf-num">{t("unit", { v0: sharedUnit })}</span>
          ) : null}
        </div>
      ) : null}
      {rows.map((row, ri) => (
        <div key={row.id}>
          <HistogramBand
            row={row}
            index={ri}
            layout={layout}
            width={width}
            labelH={labelH}
            compact={compact}
            showUnit={sharedUnit == null}
            me={me && me.rowId === row.id ? me : null}
            dimOthers={Boolean(me)}
            dataKey={`${dataKey}-${row.id}`}
            reduced={reduced}
            still={still}
            theme={resolvedTheme}
            cursorMs={activeCursor && activeCursor.rowId === row.id ? activeCursor.ms : null}
            windowMs={windowMs}
            onCursor={(ms) => setCursor(ms == null ? null : { key: dataKey, rowId: row.id, ms })}
          />
          {/* 시간축: 줄마다 같은 눈금이라 같은 시간이 세로로 맞는다. 점이 없는 줄(취소)은 생략 */}
          {row.plotHeight > 0 ? <TimeAxis layout={layout} width={width} compact={compact} tickEvery={tickEvery} plusLast={anyOverflow} /> : null}
        </div>
      ))}

      {!still ? (
        <p className="mt-1 text-xs text-muted-foreground">
          {activeCursor ? t("dragHintActive") : t("dragHint")}
        </p>
      ) : null}
    </div>
  );
}

/** 눈금을 걸러 적을 때도 'n시간+' 눈금(마지막)은 남기고, 바로 앞 눈금과 겹치면 앞을 뺀다 */
function showTick(i: number, n: number, every: number, keepLast: boolean) {
  const last = n - 1;
  if (!keepLast || last % every === 0) return i % every === 0;
  if (i === last) return true;
  return i % every === 0 && i !== last - 1;
}

function TimeAxis({
  layout,
  width,
  compact,
  tickEvery,
  plusLast,
}: {
  layout: HistogramLayout | null;
  width: number;
  compact?: boolean;
  tickEvery: number;
  plusLast: boolean;
}) {
  const t = useTranslations("eventUi.dots");
  return (
    <div className={`relative ${compact ? "h-4" : "h-5"}`} aria-hidden="true">
      {layout?.ticks.map((tick, i, all) =>
        showTick(i, all.length, tickEvery, plusLast) ? (
          <span
            key={tick.minute}
            className={`absolute top-0.5 -translate-x-1/2 whitespace-nowrap text-muted-foreground kf-num ${
              compact ? "text-[9px]" : "text-[11px]"
            }`}
            style={{ left: Math.max(compact ? 14 : 20, Math.min(width - (compact ? 14 : 22), tick.x)) }}
          >
            {layout?.tickUnit === "minute"
              ? plusLast && i === (layout?.ticks.length ?? 0) - 1
                ? t("minutesPlus", { v0: tick.minute })
                : t("minutes", { v0: tick.minute })
              : plusLast && i === (layout?.ticks.length ?? 0) - 1
                ? t("hoursPlus", { v0: tick.hour })
                : t("hours", { v0: tick.hour })}
          </span>
        ) : null,
      )}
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
  /** 줄 제목 옆에 '점 1개 = n명'. 범례 줄에 한 번만 적을 때는 false */
  showUnit: boolean;
  me: { ms: number; rank: number } | null;
  dimOthers: boolean;
  dataKey: string;
  reduced: boolean;
  still?: boolean;
  theme?: string;
  /** 이 줄의 커서 구간 시작(ms). 없으면 null */
  cursorMs: number | null;
  windowMs: number;
  onCursor: (ms: number | null) => void;
};

const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;

function HistogramBand({
  row,
  index,
  layout,
  width,
  labelH,
  compact,
  showUnit,
  me,
  dimOthers,
  reduced,
  still,
  theme,
  cursorMs,
  windowMs,
  onCursor,
}: BandProps) {
  const t = useTranslations("eventUi.dots");
  const fmt = useFmt();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const prevRef = useRef<{ xs: Float32Array; ys: Float32Array } | null>(null);
  const drawnOnceRef = useRef(false);
  const draggingRef = useRef(false);

  const hl = layout?.rows[index] ?? null;
  const plotH = row.plotHeight;
  const height = labelH + plotH;
  const pitch = layout?.pitch ?? 4;
  const r = Math.max(0.8, pitch * 0.42);
  const baseY = height - 0.5;

  const sortedMs = useMemo(() => row.pts.map((p) => p.ms), [row.pts]);
  /** ms보다 빠른 기록 수 */
  const countBelow = (ms: number) => {
    let lo = 0;
    let hi = sortedMs.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (sortedMs[mid] < ms) lo = mid + 1;
      else hi = mid;
    }
    return lo;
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
      // 정시 세로선: 줄 사이에서 같은 시간을 맞춰 보게
      if (layout) {
        ctx.save();
        ctx.globalAlpha = 0.7;
        ctx.setLineDash([2, 3]);
        ctx.beginPath();
        for (const t of layout.ticks) {
          if (t.x < layout.padL || t.x > width - 8) continue;
          ctx.moveTo(Math.round(t.x) + 0.5, labelH);
          ctx.lineTo(Math.round(t.x) + 0.5, baseY);
        }
        ctx.stroke();
        ctx.restore();
      }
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

  // 누른 x를 시간 구간 시작으로. 구간은 점 칸(windowMs)과 같은 경계로 끊는다
  const msAt = (clientX: number, el: HTMLElement) => {
    if (!layout) return null;
    const x = clientX - el.getBoundingClientRect().left;
    const f = Math.max(0, Math.min(1, (x - layout.padL) / layout.plotW));
    const ms = layout.startMs + f * (layout.endMs - layout.startMs);
    return Math.floor(ms / windowMs) * windowMs;
  };
  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (still || !hl) return;
    draggingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    onCursor(msAt(e.clientX, e.currentTarget));
  };
  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (still || !hl) return;
    // 마우스는 올리기만 해도, 손가락은 누른 채로 움직일 때
    if (!draggingRef.current && e.pointerType !== "mouse") return;
    onCursor(msAt(e.clientX, e.currentTarget));
  };
  const onUp = () => {
    draggingRef.current = false;
  };

  const cursor =
    cursorMs != null && layout
      ? (() => {
          const from = cursorMs;
          const to = cursorMs + windowMs; // 미포함
          const inWindow = countBelow(to) - countBelow(from);
          const cumulative = countBelow(to);
          const total = sortedMs.length;
          const x = layout.toX(from + windowMs / 2);
          return { from, to, inWindow, cumulative, total, x };
        })()
      : null;
  const step = (dir: -1 | 1) => {
    if (cursorMs == null || !layout) return;
    const next = cursorMs + dir * windowMs;
    if (next + windowMs <= layout.startMs || next >= layout.endMs) return;
    onCursor(next);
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


  return (
    <div className={`relative ${index > 0 ? (compact ? "mt-0.5" : "mt-2") : ""}`} style={{ height }}>
      <canvas
        ref={canvasRef}
        className={`absolute inset-0 ${still ? "" : "touch-pan-y"}`}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        aria-hidden="true"
      />
      {/* 줄 이름과 단위: 차트 안에 적는다 */}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 px-2">
        <div className="min-w-0">
          <p className={`flex flex-wrap items-baseline gap-x-1.5 ${compact ? "text-[11px]" : "text-sm"}`}>
            <span className="font-semibold">{row.title}</span>
            {row.fake ? <span className="kf-fake-tag">{t("fakeCourse")}</span> : null}
            {row.sub && !compact ? <span className="text-xs text-muted-foreground kf-num">{row.sub}</span> : null}
            {hl && showUnit && plotH > 0 ? (
              <span className={`text-muted-foreground kf-num ${compact ? "text-[10px]" : "text-xs"}`}>
                {!compact && row.sub ? "· " : ""}
                {t("unit", { v0: hl.unit })}
              </span>
            ) : null}
          </p>
        </div>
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
            {compact ? `${t("me")} · ${fmt.rank(me.rank)}` : `${t("me")} · ${formatDuration(me.ms)} · ${fmt.rank(me.rank)}`}
          </span>
        </>
      ) : null}

      {/* 드래그 커서: 그 시간대 인원과 누적. 이름·배번은 없다 */}
      {cursor ? (
        <>
          <span
            className="pointer-events-none absolute w-px bg-foreground"
            style={{ left: cursor.x, top: labelH - 2, height: baseY - labelH + 2 }}
          />
          <div
            className="absolute z-10 flex -translate-x-1/2 items-center gap-0.5 rounded-md border bg-background py-0.5 text-xs shadow-sm kf-num"
            style={{ left: Math.max(118, Math.min(width - 118, cursor.x)), top: 0 }}
            role="status"
          >
            <button
              type="button"
              onClick={() => step(-1)}
              className="flex size-9 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-muted"
              aria-label={t("prev")}
            >
              <ChevronLeft className="size-4" aria-hidden />
            </button>
            <div className="min-w-[150px] text-center leading-tight">
              <p className="font-semibold">
                {formatDuration(cursor.from)}~{formatDuration(cursor.to - 1000)}
                <span className="ml-1 font-normal">{fmt.count(cursor.inWindow)}</span>
              </p>
              <p className="text-muted-foreground">
                {t("cumulative", { v0: cursor.cumulative })}
                {cursor.total > 0 ? ` · ${t("top", { v0: ((cursor.cumulative / cursor.total) * 100).toFixed(1) })}` : ""}
              </p>
            </div>
            <button
              type="button"
              onClick={() => step(1)}
              className="flex size-9 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-muted"
              aria-label={t("next")}
            >
              <ChevronRight className="size-4" aria-hidden />
            </button>
          </div>
        </>
      ) : null}
    </div>
  );
}

/** 성별 범례. 차트 위에 한 줄 */
export function GenderLegend({ hasUnknown }: { hasUnknown: boolean }) {
  const t = useTranslations("eventUi.dots");
  const items: [Gender, string][] = [
    ["M", t("male")],
    ["F", t("female")],
  ];
  if (hasUnknown) items.push(["U", t("unknownGender")]);
  return (
    <ul className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground" aria-label={t("legendAria")}>
      {items.map(([g, label]) => (
        <li key={g} className="flex items-center gap-1">
          <span className="inline-block size-2.5 rounded-full" style={{ background: `var(${COLOR_VAR[g]})` }} />
          {label}
        </li>
      ))}
    </ul>
  );
}
