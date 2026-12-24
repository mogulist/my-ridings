"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import type { TrendCell } from "@/lib/event/load-event-data";

/** color: 종목 색(StatsChart의 세 색). 신청·출발·완주는 선 모양과 진하기로 나눈다 */
type Props = { cells: TrendCell[]; color: string };

const SERIES = [
  { key: "registered", opacity: 0.45, dash: "4 3" },
  { key: "starters", opacity: 0.6, dash: undefined },
  { key: "finishers", opacity: 1, dash: undefined },
] as const;

/** 10px 글자의 대략적인 너비. 연도 아래 안내가 옆 칸과 겹치는지 가늠한다 */
const textWidth = (s: string) => [...s].reduce((sum, ch) => sum + (ch === " " ? 3 : /[가-힣]/.test(ch) ? 9 : 6), 0);

/** 왼쪽이 과거, 오른쪽이 최신. 값이 없으면 선을 끊고 "정보 없음"을, 취소는 "취소"를 적는다 */
export function TrendChart({ cells, color }: Props) {
  const t = useTranslations("eventUi.trend");
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const H = 180;
  const padL = 40;
  const padR = 44;
  const top = 12;
  const bottom = 40;
  const values = cells.flatMap((c) => [c.registered, c.starters, c.finishers]).filter((v): v is number => v != null);
  const max = Math.max(100, ...values);
  const niceMax = Math.ceil(max / 1000) * 1000;
  const x = (i: number) => padL + (cells.length === 1 ? 0.5 : i / (cells.length - 1)) * (width - padL - padR);
  const y = (v: number) => top + (1 - v / niceMax) * (H - top - bottom);
  // 연도 한 칸의 너비. 해가 많으면 좁아져 글자를 줄이거나 뺀다
  const slot = (width - padL - padR) / Math.max(1, cells.length - 1);
  const shortYear = slot < 32;
  const note = (c: TrendCell) => {
    if (c.cancelled) return t("cancelled");
    const text =
      c.komRiders != null
        ? t("komShort", { v0: c.komRiders })
        : c.noCourse
          ? t("noCourse")
          : c.courseName
            ? c.courseName
            : c.starters == null && c.finishers == null
              ? t("noRecords")
              : c.registered == null
                ? t("noRegistered")
                : null;
    // 칸보다 긴 안내는 그래프에서 빼고 아래 표에서만 보여 준다
    return text != null && textWidth(text) <= slot - 2 ? text : null;
  };

  // 선 끝 이름표: 값이 가까우면 겹치므로 최소 간격을 두고 위아래로 밀어 낸다
  const LABEL_GAP = 13;
  const labelY: Partial<Record<(typeof SERIES)[number]["key"], number>> = {};
  if (width > 0) {
    const items = SERIES.flatMap((s) => {
      let idx = -1;
      cells.forEach((c, i) => {
        if (c[s.key] != null) idx = i;
      });
      return idx >= 0 ? [{ key: s.key, idx, y: y(cells[idx][s.key] as number) + 4 }] : [];
    });
    // 같은 해에 끝나는 이름표끼리만 겹친다
    for (const idx of new Set(items.map((it) => it.idx))) {
      const group = items.filter((it) => it.idx === idx).sort((a, b) => a.y - b.y);
      for (let i = 1; i < group.length; i++) group[i].y = Math.max(group[i].y, group[i - 1].y + LABEL_GAP);
      // 아래로 밀려 축을 넘으면 묶음 전체를 위로 올린다
      const over = group.length ? group[group.length - 1].y - (H - bottom + 2) : 0;
      for (const it of group) labelY[it.key] = over > 0 ? it.y - over : it.y;
    }
  }

  const summary = (() => {
    const last = [...cells].reverse().find((c) => c.finishers != null);
    return last
      ? t("summary", { v0: cells[0].year, v1: cells[cells.length - 1].year, v2: last.year, v3: last.finishers ?? 0 })
      : t("noData");
  })();

  return (
    <figure className="space-y-3">
      <div ref={ref} className="w-full">
        {width > 0 ? (
          <svg width={width} height={H} aria-hidden="true">
            {[0, niceMax / 2, niceMax].map((v) => (
              <g key={v}>
                <line x1={padL} x2={width - padR} y1={y(v)} y2={y(v)} className="stroke-border" />
                <text x={padL - 4} y={y(v) + 3} textAnchor="end" className="fill-muted-foreground text-[10px] kf-num">
                  {v.toLocaleString()}
                </text>
              </g>
            ))}
            {SERIES.map((s) => {
              // 값이 있는 칸끼리만 잇는다
              const segs: string[] = [];
              let cur = "";
              cells.forEach((c, i) => {
                const v = c[s.key];
                if (v == null) {
                  if (cur) segs.push(cur);
                  cur = "";
                  return;
                }
                cur += `${cur ? "L" : "M"}${x(i)},${y(v)}`;
              });
              if (cur) segs.push(cur);
              let lastIdx = -1;
              cells.forEach((c, i) => {
                if (c[s.key] != null) lastIdx = i;
              });
              return (
                <g key={s.key}>
                  {segs.map((d) => (
                    <path key={d} d={d} fill="none" stroke={color} strokeOpacity={s.opacity} strokeWidth={2} strokeDasharray={s.dash} />
                  ))}
                  {cells.map((c, i) =>
                    c[s.key] != null ? (
                      <circle key={c.year} cx={x(i)} cy={y(c[s.key] as number)} r={3} className="fill-background" stroke={color} strokeOpacity={s.opacity} strokeWidth={2} />
                    ) : null,
                  )}
                  {lastIdx >= 0 ? (
                    <text
                      x={x(lastIdx) + 6}
                      y={labelY[s.key] ?? y(cells[lastIdx][s.key] as number) + 4}
                      className="fill-foreground stroke-background text-[11px] font-semibold"
                      // 다른 선이 지나가도 글자가 읽히게 배경색 테두리를 먼저 칠한다
                      strokeWidth={3}
                      paintOrder="stroke"
                    >
                      {t(s.key)}
                    </text>
                  ) : null}
                </g>
              );
            })}
            {cells.map((c, i) => {
              const below = note(c);
              return (
                <g key={c.year}>
                  <text x={x(i)} y={H - bottom + 16} textAnchor="middle" className="fill-foreground text-[11px] kf-num">
                    {shortYear ? `'${String(c.year).slice(2)}` : c.year}
                  </text>
                  {below != null ? (
                    <text
                      x={x(i)}
                      y={H - bottom + 30}
                      textAnchor="middle"
                      className={`fill-muted-foreground text-[10px] kf-num${c.cancelled ? " font-semibold" : ""}`}
                    >
                      {below}
                    </text>
                  ) : null}
                </g>
              );
            })}
          </svg>
        ) : (
          <div style={{ height: H }} />
        )}
      </div>
      <figcaption className="text-sm text-muted-foreground">{summary}</figcaption>

      <div className="-mx-1 overflow-x-auto px-1 pb-1">
        <table className="w-full min-w-[320px] text-sm kf-num">
          <thead className="text-xs text-muted-foreground">
            <tr>
              <th className="py-1 text-left font-normal">{t("year")}</th>
              <th className="py-1 text-right font-normal">{t("registered")}</th>
              <th className="py-1 text-right font-normal">{t("starters")}</th>
              <th className="py-1 text-right font-normal">{t("finishers")}</th>
              <th className="py-1 text-right font-normal">{t("finishRate")}</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {[...cells].reverse().map((c) => {
              const none = <span className="text-muted-foreground">{t("none")}</span>;
              const cancelled = <span className="font-semibold text-muted-foreground">{t("cancelled")}</span>;
              const cell = (v: number | null) => (c.cancelled ? cancelled : v == null ? none : v.toLocaleString());
              const yearCell = (
                <td className="py-2">
                  {c.year}
                  {c.courseName ? <span className="ml-1.5 text-xs text-muted-foreground">{c.courseName}</span> : null}
                </td>
              );
              // KOM만 공개된 해·종목이 없던 해는 칸을 합쳐 이유를 적는다
              if (!c.cancelled && (c.komRiders != null || c.noCourse)) {
                return (
                  <tr key={c.year}>
                    {yearCell}
                    <td colSpan={4} className="py-2 text-right text-muted-foreground">
                      {c.komRiders != null ? t("komOnlyRow", { v0: c.komRiders }) : t("noCourseRow")}
                    </td>
                  </tr>
                );
              }
              return (
                <tr key={c.year}>
                  {yearCell}
                  <td className="py-2 text-right">{c.registered == null ? none : c.registered.toLocaleString()}</td>
                  <td className="py-2 text-right">{cell(c.starters)}</td>
                  <td className="py-2 text-right">{cell(c.finishers)}</td>
                  <td className="py-2 text-right">
                    {c.cancelled
                      ? cancelled
                      : c.starters && c.finishers != null
                        ? `${((c.finishers / c.starters) * 100).toFixed(1)}%`
                        : none}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </figure>
  );
}

/**
 * 기록이 한 해뿐일 때: 선 그래프 대신 그해 종목별 인원 표.
 * 흐름을 볼 수 없으니 그래프는 그리지 않고 숫자만 보여 준다.
 */
export function SingleYearTable({ year, rows }: { year: number; rows: { id: string; name: string; cell: TrendCell | undefined }[] }) {
  const t = useTranslations("eventUi.trend");
  return (
    <div className="space-y-2">
      <div className="-mx-1 overflow-x-auto px-1 pb-1">
        <table className="w-full min-w-[320px] text-sm kf-num">
          <thead className="text-xs text-muted-foreground">
            <tr>
              <th className="py-1 text-left font-normal">{t("course")}</th>
              <th className="py-1 text-right font-normal">{t("registered")}</th>
              <th className="py-1 text-right font-normal">{t("starters")}</th>
              <th className="py-1 text-right font-normal">{t("finishers")}</th>
              <th className="py-1 text-right font-normal">{t("finishRate")}</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map(({ id, name, cell: c }) => {
              const none = <span className="text-muted-foreground">{t("none")}</span>;
              const cancelled = <span className="font-semibold text-muted-foreground">{t("cancelled")}</span>;
              const cell = (v: number | null | undefined) => (c?.cancelled ? cancelled : v == null ? none : v.toLocaleString());
              return (
                <tr key={id}>
                  <td className="py-2 font-semibold">{name}</td>
                  <td className="py-2 text-right">{c?.registered == null ? none : c.registered.toLocaleString()}</td>
                  <td className="py-2 text-right">{cell(c?.starters)}</td>
                  <td className="py-2 text-right">{cell(c?.finishers)}</td>
                  <td className="py-2 text-right">
                    {c?.cancelled
                      ? cancelled
                      : c?.starters && c.finishers != null
                        ? `${((c.finishers / c.starters) * 100).toFixed(1)}%`
                        : none}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">{t("singleYearNote", { v0: year })}</p>
    </div>
  );
}
