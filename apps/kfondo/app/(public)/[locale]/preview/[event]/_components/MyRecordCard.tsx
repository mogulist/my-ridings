"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { formatCount, formatDateKo, formatDuration, formatKm, formatPct, formatRank } from "../_lib/format";
import { computeLayout, type RiderPoint } from "./RiderDotMap";

type Props = {
  eventName: string;
  eventId: string;
  courseName: string;
  distanceKm: number;
  year: number;
  date: string;
  /** 비교 대상: 전체 또는 성별 */
  groupLabel: string;
  points: RiderPoint[];
  me: { ms: number; rank: number; pct: number; ahead: number; behind: number };
  /** 출발자 기준 상위 %. 기존 카드의 "참가자 기준"과 같은 계산. 성별을 고르면 없음 */
  pctByStarters: number | null;
  starters: number | null;
};

/**
 * 스크린샷으로 공유하기 좋은 내 기록 카드.
 * 이 카드 하나만 잘라도 어느 대회·코스·연도의 기록인지 알 수 있게 한다.
 * 이름과 배번은 넣지 않는다. 점 그림은 움직이지 않는 판이다.
 */
export function MyRecordCard({ eventName, eventId, courseName, distanceKm, year, date, groupLabel, points, me, pctByStarters, starters }: Props) {
  const total = me.ahead + me.behind;
  return (
    <article
      id="my-record-card"
      aria-label="내 기록 카드"
      className="mx-auto w-full max-w-[420px] overflow-hidden rounded-xl border bg-background shadow-sm"
    >
      <div className="h-1.5" style={{ background: "var(--kf-accent)" }} />
      <div className="space-y-4 p-5">
        <header className="space-y-0.5">
          <p className="text-lg font-bold leading-snug">{eventName}</p>
          <p className="text-sm text-muted-foreground kf-num">
            {year} {courseName} · {formatKm(distanceKm)} · {formatDateKo(date)}
          </p>
        </header>

        <div>
          <p className="text-xs text-muted-foreground">내 기록</p>
          <p className="text-4xl font-bold tracking-tight kf-num">{formatDuration(me.ms)}</p>
        </div>

        <dl className={`grid gap-3 kf-num ${pctByStarters != null ? "grid-cols-3" : "grid-cols-2"}`}>
          <div>
            <dt className="text-xs text-muted-foreground">순위</dt>
            <dd className="text-xl font-bold">{formatRank(me.rank)}</dd>
            <dd className="text-[11px] text-muted-foreground">{groupLabel} {formatCount(total)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">완주자 기준</dt>
            <dd className="text-xl font-bold" style={{ color: "var(--kf-accent)" }}>
              상위 {formatPct(me.pct)}
            </dd>
          </div>
          {pctByStarters != null && starters != null ? (
            <div>
              <dt className="text-xs text-muted-foreground">출발자 기준</dt>
              <dd className="text-xl font-bold">상위 {formatPct(pctByStarters)}</dd>
              <dd className="text-[11px] text-muted-foreground">{formatCount(starters)}</dd>
            </div>
          ) : null}
        </dl>

        <MiniDotStrip points={points} meMs={me.ms} />
        <p className="text-xs text-muted-foreground kf-num">
          {groupLabel} {formatCount(total)} 중 내 앞 {formatCount(me.ahead)}, 내 뒤 {formatCount(me.behind)}
        </p>
      </div>
      <footer className="flex items-center justify-between border-t px-5 py-2.5 text-xs text-muted-foreground">
        <span className="font-semibold" style={{ color: "var(--kf-accent)" }}>kfondo.cc</span>
        <span>kfondo.cc/{eventId}</span>
      </footer>
    </article>
  );
}

const STRIP_HEIGHT = 72;

/** 움직임 없는 작은 점 지도. 내 앞은 진하게, 내 뒤는 옅게, 나는 강조색 */
function MiniDotStrip({ points, meMs }: { points: RiderPoint[]; meMs: number }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const layout = useMemo(
    () => computeLayout(points, width, STRIP_HEIGHT, { minD: 1, maxD: 3, minHeight: STRIP_HEIGHT }),
    [points, width],
  );
  const meX = layout ? Math.max(4, Math.min(width - 4, layout.toX(meMs))) : 0;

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
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, layout.height);
    const styles = getComputedStyle(canvas);
    const fg = styles.getPropertyValue("--foreground").trim() || styles.color;
    ctx.fillStyle = styles.color || fg;
    const r = Math.max(0.5, layout.d * 0.42);
    // 내 앞
    ctx.globalAlpha = 0.75;
    ctx.beginPath();
    points.forEach((p, i) => {
      if (p.ms >= meMs) return;
      ctx.moveTo(layout.xs[i] + r, layout.ys[i]);
      ctx.arc(layout.xs[i], layout.ys[i], r, 0, Math.PI * 2);
    });
    ctx.fill();
    // 내 뒤
    ctx.globalAlpha = 0.22;
    ctx.beginPath();
    points.forEach((p, i) => {
      if (p.ms < meMs) return;
      ctx.moveTo(layout.xs[i] + r, layout.ys[i]);
      ctx.arc(layout.xs[i], layout.ys[i], r, 0, Math.PI * 2);
    });
    ctx.fill();
    ctx.globalAlpha = 1;
  }, [layout, points, meMs, width]);

  return (
    <div ref={wrapRef} className="relative text-foreground" aria-hidden="true">
      <canvas ref={canvasRef} className="block" />
      {layout ? (
        <>
          <span
            className="absolute top-0 w-0.5 -translate-x-1/2 rounded"
            style={{ left: meX, height: layout.height, background: "var(--kf-accent)" }}
          />
          <span
            className="absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-background"
            style={{ left: meX, top: layout.centerY, background: "var(--kf-accent)" }}
          />
        </>
      ) : null}
      <div className="mt-1 flex justify-between text-[11px] text-muted-foreground">
        <span>빠름</span>
        <span>느림</span>
      </div>
    </div>
  );
}
