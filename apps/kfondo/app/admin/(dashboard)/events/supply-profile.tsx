"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { buildProfileSeries } from "@/lib/event/course-profile";
import { kmAtRatio } from "./supply-stations";

export type ProfileMarker = {
  key: string;
  /** 줄 번호(1부터) */
  number: number;
  km: number;
};

type Props = {
  gpx: { year: number; url: string } | null;
  /** 편집 중인 연도. GPX가 다른 해 것이면 그 사실을 알린다 */
  year: number;
  markers: ProfileMarker[];
  selectedKey: string | null;
  onPick: (km: number) => void;
  onSelect: (key: string | null) => void;
};

type Series = { km: number[]; ele: number[]; totalKm: number };

const HEIGHT = 120;
const TOP = 20; // 번호 표시 자리
const BOTTOM = 16; // km 눈금 자리
const PAD_X = 8;

/**
 * 어드민 보급소 편집용 고도 프로필. GPX는 브라우저가 Blob 저장소에서 바로 받는다
 * (서버 함수를 거치지 않으므로 컴퓨팅 비용이 들지 않는다).
 */
export function SupplyProfile({ gpx, year, markers, selectedKey, onPick, onSelect }: Props) {
  const [series, setSeries] = useState<Series | null>(null);
  const [failed, setFailed] = useState(false);
  const [width, setWidth] = useState(0);
  const [hoverKm, setHoverKm] = useState<number | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const url = gpx?.url;

  useEffect(() => {
    if (!url) return;
    let cancelled = false;
    fetch(url)
      .then((res) => (res.ok ? res.text() : Promise.reject(new Error(String(res.status)))))
      .then((text) => {
        if (cancelled) return;
        const built = buildProfileSeries(text);
        if (!built) throw new Error("GPX 점이 부족합니다");
        setSeries({
          km: built.sampled.km,
          ele: built.smoothEle,
          totalKm: built.sampled.totalKm,
        });
      })
      .catch((err) => {
        console.error(err);
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [url]);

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
    const x = (k: number) => PAD_X + (Math.min(Math.max(k, 0), totalKm) / totalKm) * (width - PAD_X * 2);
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

  const kmFromEvent = (e: React.PointerEvent<SVGSVGElement> | React.MouseEvent<SVGSVGElement>) => {
    if (!geom) return null;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = (e.clientX - rect.left - PAD_X) / (rect.width - PAD_X * 2);
    return kmAtRatio(ratio, geom.totalKm);
  };

  const selectedNumber = markers.find((m) => m.key === selectedKey)?.number;

  if (!gpx) {
    return (
      <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
        이 코스에 GPX가 없어 프로필을 그릴 수 없습니다. km를 직접 입력하세요.
      </p>
    );
  }

  return (
    <div className="space-y-1.5">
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
            aria-label="코스 고도 프로필. 누르면 그 km를 보급소 위치로 씁니다"
            onPointerMove={(e) => setHoverKm(kmFromEvent(e))}
            onPointerLeave={() => setHoverKm(null)}
            onClick={(e) => {
              const k = kmFromEvent(e);
              if (k != null) onPick(k);
            }}
          >
            <path d={geom.area} className="fill-primary/10" />
            <path d={geom.line} className="fill-none stroke-primary/60" strokeWidth={1.5} />
            <line
              x1={PAD_X}
              x2={width - PAD_X}
              y1={geom.base}
              y2={geom.base}
              className="stroke-border"
            />
            <text x={PAD_X} y={HEIGHT - 3} className="fill-muted-foreground text-[10px]">
              0
            </text>
            <text
              x={width - PAD_X}
              y={HEIGHT - 3}
              textAnchor="end"
              className="fill-muted-foreground text-[10px]"
            >
              {Math.round(geom.totalKm * 10) / 10}km
            </text>

            {markers.map((m) => {
              const mx = geom.x(m.km);
              const selected = m.key === selectedKey;
              return (
                <g
                  key={m.key}
                  className="cursor-pointer"
                  onClick={(e) => {
                    // 표시를 누르면 그 보급소를 고른다(프로필 클릭으로 새 줄이 생기지 않게)
                    e.stopPropagation();
                    onSelect(selected ? null : m.key);
                  }}
                >
                  <line
                    x1={mx}
                    x2={mx}
                    y1={TOP - 2}
                    y2={geom.base}
                    strokeDasharray="3 3"
                    className={selected ? "stroke-primary" : "stroke-muted-foreground/70"}
                    strokeWidth={selected ? 2 : 1}
                  />
                  <circle
                    cx={mx}
                    cy={TOP - 10}
                    r={8}
                    className={selected ? "fill-primary" : "fill-background stroke-muted-foreground"}
                  />
                  <text
                    x={mx}
                    y={TOP - 6.5}
                    textAnchor="middle"
                    className={`text-[10px] font-semibold ${selected ? "fill-primary-foreground" : "fill-foreground"}`}
                  >
                    {m.number}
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
      <div className="flex min-h-7 flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
        {selectedNumber ? (
          <>
            <span className="font-medium text-primary">
              프로필을 누르면 {selectedNumber}번 보급소가 그 km로 옮겨집니다.
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs"
              onClick={() => onSelect(null)}
            >
              선택 해제
            </Button>
          </>
        ) : (
          <span>
            프로필을 누르면 그 km에 보급소가 추가됩니다. 번호를 누르면 그 보급소의 위치를 바꿀 수 있습니다.
          </span>
        )}
        {gpx.year !== year ? <span className="text-amber-600">{gpx.year}년 GPX 기준</span> : null}
      </div>
    </div>
  );
}
