"use client";

import { useEffect, useMemo, useState } from "react";
import type { PreviewCourse, PreviewEdition, TrendCell } from "../_lib/load-preview-data";
import { formatCount, formatDiff, formatDurationCs, formatPct, formatRank } from "../_lib/format";
import { MyRecordCard } from "./MyRecordCard";
import { RiderDotMap, type Gender, type RiderPoint } from "./RiderDotMap";

type SortedJson = Record<string, number[]>;
type GenderFilter = "all" | "M" | "F";

const cache = new Map<string, Promise<SortedJson>>();
function loadSorted(url: string) {
  let p = cache.get(url);
  if (!p) {
    p = fetch(url).then((r) => {
      if (!r.ok) throw new Error(String(r.status));
      return r.json() as Promise<SortedJson>;
    });
    p.catch(() => cache.delete(url));
    cache.set(url, p);
  }
  return p;
}

/** 기록 찾기 결과와 같은 계산: 나보다 빠른 사람 수 + 1, (순위-1)/완주자 */
export function rankOf(sorted: number[], ms: number) {
  const rank = sorted.filter((v) => v < ms).length + 1;
  return { rank, pct: ((rank - 1) / sorted.length) * 100, ahead: rank - 1, behind: sorted.length - (rank - 1) };
}

function buildPoints(json: SortedJson, key: string) {
  const all = json[key] ?? [];
  const male = json[`${key}_M`] ?? [];
  const female = json[`${key}_F`] ?? [];
  const pts: RiderPoint[] = [
    ...male.map((ms) => ({ ms, g: "M" as Gender })),
    ...female.map((ms) => ({ ms, g: "F" as Gender })),
  ];
  // 성별이 없는 기록: 전체에서 남·여를 뺀 나머지
  const counts = new Map<number, number>();
  for (const v of all) counts.set(v, (counts.get(v) ?? 0) + 1);
  for (const v of [...male, ...female]) counts.set(v, (counts.get(v) ?? 0) - 1);
  for (const [ms, c] of counts) for (let i = 0; i < c; i++) pts.push({ ms, g: "U" });
  pts.sort((a, b) => a.ms - b.ms);
  return { all, male, female, pts };
}

type Props = {
  eventName: string;
  eventId: string;
  course: PreviewCourse;
  editions: PreviewEdition[];
  trend: TrendCell[];
  year: number;
  onYear: (y: number) => void;
  myMs: number | null;
  devState: "normal" | "loading" | "empty" | "error";
  forceReducedMotion: boolean;
};

export function ResultsSection({ eventName, eventId, course, editions, trend, year, onYear, myMs, devState, forceReducedMotion }: Props) {
  const [gender, setGender] = useState<GenderFilter>("all");
  const [state, setState] = useState<
    { kind: "loading" } | { kind: "error"; url: string } | { kind: "ready"; json: SortedJson; url: string }
  >({ kind: "loading" });
  const [retry, setRetry] = useState(0);

  const edition = editions.find((e) => e.year === year);
  const realCell = trend.find((c) => c.year === year);
  // 개발 스위치가 빈 값이면 숫자도 비운다
  const cell =
    devState === "empty" && realCell
      ? { ...realCell, registered: null, starters: null, finishers: null, dnf: null }
      : realCell;

  useEffect(() => {
    if (!edition?.sortedRecordsBlobUrl) return;
    let alive = true;
    // 이전 연도 점은 새 자료가 올 때까지 남겨 두어 점이 새 자리로 옮겨 가게 한다
    const url = edition.sortedRecordsBlobUrl;
    loadSorted(url)
      .then((json) => alive && setState({ kind: "ready", json, url }))
      .catch(() => alive && setState({ kind: "error", url }));
    return () => {
      alive = false;
    };
  }, [edition?.sortedRecordsBlobUrl, retry]);

  const built = useMemo(
    () => (state.kind === "ready" ? buildPoints(state.json, course.sortedKey) : null),
    [state, course.sortedKey],
  );

  const shown = useMemo(() => {
    if (!built) return null;
    const pts = gender === "all" ? built.pts : built.pts.filter((p) => p.g === gender);
    const base = gender === "all" ? built.all : gender === "M" ? built.male : built.female;
    return { pts, base };
  }, [built, gender]);

  const stale = state.kind === "ready" && state.url !== edition?.sortedRecordsBlobUrl;
  const me = !stale && shown && myMs != null && shown.base.length > 0 ? { ms: myMs, ...rankOf(shown.base, myMs) } : null;

  const yearsWithCourse = editions.filter((e) => e.courses.some((c) => c.id === course.id));

  const effective =
    devState !== "normal"
      ? devState
      : cell?.cancelled
        ? "cancelled"
        : !edition?.sortedRecordsBlobUrl
          ? "empty"
          : state.kind === "ready" && !stale && built && built.all.length === 0
            ? "empty"
            : state.kind === "error"
              ? state.url === edition.sortedRecordsBlobUrl
                ? "error"
                : "loading"
              : state.kind;

  // 가장 많은 사람이 들어온 1시간 구간
  const peakHour = useMemo(() => {
    if (!shown || shown.pts.length === 0) return null;
    const bins = new Map<number, number>();
    for (const p of shown.pts) {
      const h = Math.floor(p.ms / 3600000);
      bins.set(h, (bins.get(h) ?? 0) + 1);
    }
    return [...bins.entries()].sort((a, b) => b[1] - a[1])[0][0];
  }, [shown]);

  const groupLabel = gender === "all" ? "완주자" : gender === "M" ? "남자 완주자" : "여자 완주자";

  return (
    <div className="space-y-4">
      {/* 공유용 내 기록 카드: 기록을 넣으면 결과 맨 위에 나온다 */}
      {me && shown && edition && effective === "ready" ? (
        <div className="space-y-2">
          <MyRecordCard
            eventName={eventName}
            eventId={eventId}
            courseName={course.name}
            distanceKm={course.distanceKm}
            year={year}
            date={edition.date}
            groupLabel={groupLabel}
            points={shown.pts}
            me={me}
            // 출발자 수가 완주자 수와 같으면 같은 숫자가 두 번 나오므로 뺀다
            pctByStarters={
              gender === "all" && cell?.starters && cell.starters !== shown.base.length
                ? ((me.rank - 1) / cell.starters) * 100
                : null
            }
            starters={gender === "all" ? (cell?.starters ?? null) : null}
          />
          <p className="text-center text-xs text-muted-foreground">이 카드를 캡처해 공유할 수 있어요</p>
        </div>
      ) : null}

      {/* 연도: 최신이 먼저 */}
      <div className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1" role="tablist" aria-label="연도">
        {yearsWithCourse.map((e) => {
          const c = trend.find((t) => t.year === e.year);
          const selected = e.year === year;
          return (
            <button
              key={e.year}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => onYear(e.year)}
              className={`flex h-11 shrink-0 items-center gap-1 rounded-md border px-3 text-sm kf-num ${
                selected ? "border-foreground bg-foreground font-semibold text-background" : "text-foreground"
              }`}
            >
              {e.year}
              {c?.cancelled ? <span className={selected ? "" : "text-muted-foreground"}>· 취소</span> : null}
            </button>
          );
        })}
      </div>

      {/* 숫자 세 개 */}
      <dl className="grid grid-cols-3 gap-2 border-y py-3 kf-num">
        {(
          [
            ["출발", cell?.starters, (v: number) => v.toLocaleString("ko-KR")],
            ["완주", cell?.finishers, (v: number) => v.toLocaleString("ko-KR")],
            [
              "완주율",
              cell?.starters && cell.finishers != null ? (cell.finishers / cell.starters) * 100 : null,
              (v: number) => formatPct(v),
            ],
          ] as const
        ).map(([label, v, fmt]) => (
          <div key={label}>
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="text-2xl font-bold">
              {devState === "loading" ? (
                <span className="mt-1 block h-7 w-16 animate-pulse rounded bg-muted" aria-label="불러오는 중" />
              ) : cell?.cancelled ? (
                <span className="text-base font-semibold text-muted-foreground">취소</span>
              ) : v == null ? (
                <span className="text-base font-normal text-muted-foreground">정보 없음</span>
              ) : (
                fmt(v as number)
              )}
            </dd>
          </div>
        ))}
      </dl>
      <p className="text-xs text-muted-foreground kf-num">
        신청 대비 출발{" "}
        {cell?.registered && cell.starters != null
          ? formatPct((cell.starters / cell.registered) * 100)
          : "정보 없음"}
        {cell?.dnf != null ? ` · 미완주 ${formatCount(cell.dnf)} (점 지도에는 넣지 않음)` : ""}
      </p>

      {/* 성별: 색과 글자를 함께 */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-md border p-0.5" role="radiogroup" aria-label="성별">
          {(
            [
              ["all", "전체"],
              ["M", "남"],
              ["F", "여"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={gender === value}
              onClick={() => setGender(value)}
              className={`flex h-10 min-w-12 items-center justify-center gap-1.5 rounded px-3 text-sm ${
                gender === value ? "bg-muted font-semibold" : "text-muted-foreground"
              }`}
            >
              {value !== "all" ? (
                <span
                  className="inline-block size-2.5 rounded-full"
                  style={{ background: value === "M" ? "var(--kf-male)" : "var(--kf-female)" }}
                />
              ) : null}
              {label}
              {built && value !== "all" ? (
                <span className="text-xs text-muted-foreground kf-num">
                  {(value === "M" ? built.male : built.female).length.toLocaleString("ko-KR")}
                </span>
              ) : null}
            </button>
          ))}
        </div>
      </div>

      {/* 점 지도 읽는 법: 위아래 위치에는 뜻이 없다는 것을 먼저 알려 준다 */}
      <ul className="space-y-0.5 text-xs text-muted-foreground">
        <li>· 점 하나가 완주자 한 명이에요.</li>
        <li>· 가로는 완주 시간이에요. 왼쪽일수록 빨리 들어왔어요.</li>
        <li>· 같은 시간대에 들어온 사람이 많을수록 점이 위아래로 높게 쌓여요. 위·아래 위치 자체에는 뜻이 없어요.</li>
      </ul>

      {effective === "loading" ? (
        <div className="space-y-2" aria-busy="true" aria-label="점 지도 불러오는 중">
          <div className="h-[220px] animate-pulse rounded-md bg-muted" />
          <div className="h-4 w-2/3 animate-pulse rounded bg-muted" />
        </div>
      ) : effective === "error" ? (
        <div className="rounded-md border border-dashed p-4" role="alert">
          <p className="font-semibold">기록을 불러오지 못했어요</p>
          <p className="mt-1 text-sm text-muted-foreground">이 영역만 실패했고, 다른 정보는 그대로 볼 수 있어요.</p>
          <button type="button" onClick={() => {
              setState({ kind: "loading" });
              setRetry((r) => r + 1);
            }} className="mt-3 h-11 rounded-md border px-4 text-sm font-semibold">
            다시 시도
          </button>
        </div>
      ) : effective === "cancelled" ? (
        <div className="rounded-md border border-dashed p-4">
          <p className="font-semibold">{year}년 {course.name}는 취소되었습니다</p>
          <p className="mt-1 text-sm text-muted-foreground">다른 연도를 고르면 그 해의 결과를 볼 수 있어요.</p>
        </div>
      ) : effective === "empty" ? (
        <div className="rounded-md border border-dashed p-4">
          <p className="font-semibold">{year}년 {course.name} 기록이 아직 없어요</p>
          <p className="mt-1 text-sm text-muted-foreground">기록이 공개되면 이곳에 완주자 점 지도가 나타납니다.</p>
        </div>
      ) : shown ? (
        <figure className={`space-y-3 transition-opacity ${stale ? "opacity-50" : ""}`} aria-busy={stale}>
          <RiderDotMap
            points={shown.pts}
            rankBase={shown.base}
            me={me}
            dataKey={`${state.kind === "ready" ? state.url : ""}-${course.id}-${gender}`}
            forceReducedMotion={forceReducedMotion}
          />
          {/* 그림과 같은 내용의 글 요약 */}
          <figcaption className="text-sm kf-num">
            {groupLabel}{" "}
            {formatCount(shown.pts.length)}
            {peakHour != null ? `, 가장 많은 사람이 ${peakHour}~${peakHour + 1}시간 사이에 들어왔습니다.` : "."}
          </figcaption>
          {me ? (
            <p className="rounded-md px-3 py-2 text-sm kf-num" style={{ background: "var(--kf-accent-soft)" }}>
              <strong>내 위치</strong> {formatRank(me.rank)} · 상위 {formatPct(me.pct)} · 내 앞 {formatCount(me.ahead)}, 내 뒤{" "}
              {formatCount(me.behind)}
            </p>
          ) : null}
        </figure>
      ) : null}

      {me && shown && effective === "ready" ? (
        <NearbyRecords base={shown.base} myMs={me.ms} rank={me.rank} groupLabel={groupLabel} />
      ) : null}
    </div>
  );
}

/** 내 기록 앞뒤 10명. 기존 기록 찾기 결과 화면과 같은 범위 */
function NearbyRecords({ base, myMs, rank, groupLabel }: { base: number[]; myMs: number; rank: number; groupLabel: string }) {
  const firstSlower = base.findIndex((v) => v > myMs);
  const cut = firstSlower === -1 ? base.length : firstSlower;
  const faster = base.slice(Math.max(0, cut - 10), cut);
  const slower = base.slice(cut, cut + 10);
  const rows = [
    ...faster.map((ms) => ({ ms, mine: false })),
    { ms: myMs, mine: true },
    ...slower.map((ms) => ({ ms, mine: false })),
  ];
  return (
    <section aria-labelledby="s-nearby" className="max-w-md space-y-2">
      <h3 id="s-nearby" className="text-sm font-semibold">
        내 기록 주변 <span className="font-normal text-muted-foreground">· {groupLabel} 앞뒤 10명</span>
      </h3>
      <ol className="divide-y rounded-lg border kf-num">
        {rows.map((r, i) => (
          <li
            key={i}
            className={`grid grid-cols-[4.5rem_1fr_auto] items-center gap-2 px-3 text-sm ${r.mine ? "py-2 font-semibold" : "py-1.5"}`}
            style={r.mine ? { background: "var(--kf-accent-soft)" } : undefined}
            aria-current={r.mine ? "true" : undefined}
          >
            {/* 다른 사람 순위는 내 기록이 끼면 하나씩 밀려 헷갈리므로 내 순위만 적는다 */}
            <span className={r.mine ? "" : "text-muted-foreground"}>{r.mine ? formatRank(rank) : ""}</span>
            <span style={r.mine ? { color: "var(--kf-accent)" } : undefined}>
              {r.mine ? formatDurationCs(r.ms).replace(/\.00$/, "") : formatDurationCs(r.ms)}
            </span>
            <span className={`text-xs ${r.mine ? "" : "text-muted-foreground"}`} style={r.mine ? { color: "var(--kf-accent)" } : undefined}>
              {r.mine ? "내 기록" : formatDiff(r.ms - myMs)}
            </span>
          </li>
        ))}
      </ol>
      <p className="text-xs text-muted-foreground">이름과 배번은 보여 주지 않아요.</p>
    </section>
  );
}
