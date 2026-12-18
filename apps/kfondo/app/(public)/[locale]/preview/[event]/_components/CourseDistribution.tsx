"use client";

import { useEffect, useMemo, useState } from "react";
import { peakHour } from "../_lib/dot-histogram";
import { formatCount, formatKm } from "../_lib/format";
import type { PreviewEdition, TrendCell } from "../_lib/load-preview-data";
import { buildCourseRecords, makeFakeCourse, type CourseRecords } from "../_lib/records";
import type { useSortedRecords } from "../_lib/use-sorted";
import { AreaEmpty, AreaError, Skeleton } from "./AreaState";
import { FAKE_COURSE } from "../_lib/dev-fake";
import type { DevSettings, DevState } from "./DevStateSwitch";
import { DotHistogram, GenderLegend, type DotRow } from "./DotHistogram";

type Props = {
  edition: PreviewEdition;
  trend: Record<string, TrendCell[]>;
  sorted: ReturnType<typeof useSortedRecords>;
  devState: DevState;
  /** 개발 스위치로 강제한 상태를 이 영역만 푼다 */
  clearDev: () => void;
  courseCount: DevSettings["courseCount"];
  reducedMotion: boolean;
  /** 결과 페이지: 이 종목 줄을 크게, 나머지는 작게 */
  emphasisCourseId?: string;
  me?: { courseId: string; ms: number; rank: number } | null;
};

const FAKE_ID = "__fake";

function useIsNarrow() {
  const [narrow, setNarrow] = useState(true);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 639px)");
    const update = () => setNarrow(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return narrow;
}

export function CourseDistribution({
  edition,
  trend,
  sorted,
  devState,
  clearDev,
  courseCount,
  reducedMotion,
  emphasisCourseId,
  me,
}: Props) {
  const narrow = useIsNarrow();
  // 결과 페이지 휴대폰: 처음엔 내 종목만 폭 전체로(시간 해상도), 누르면 다른 종목과 같은 축으로
  const [showAll, setShowAll] = useState(false);
  const { state, current, stale, retry } = sorted;

  const records = useMemo(() => {
    if (state.kind !== "ready") return null;
    let list: { id: string; name: string; distanceKm: number; rec: CourseRecords; fake?: boolean }[] = edition.courses.map(
      (c) => ({ id: c.id, name: c.name, distanceKm: c.distanceKm, rec: buildCourseRecords(state.json, c.sortedKey) }),
    );
    if (courseCount === "1") list = list.slice(0, 1);
    if (courseCount === "3") {
      const base = [...list].reverse().find((c) => c.rec.pts.length > 0);
      if (base) {
        const fakeKm = Math.round(base.distanceKm * 0.55);
        list = [...list, { id: FAKE_ID, name: FAKE_COURSE.name, distanceKm: fakeKm, rec: makeFakeCourse(base.rec), fake: true }];
        if (list.length > 3) list = list.slice(list.length - 3);
      }
    }
    return list;
  }, [state, edition.courses, courseCount]);

  const rows = useMemo<DotRow[]>(() => {
    if (!records) return [];
    const n = records.length;
    const even = narrow ? ([140, 110, 72] as const)[Math.min(n, 3) - 1] : ([180, 140, 110] as const)[Math.min(n, 3) - 1];
    return records.map(({ id, name, distanceKm, rec, fake }) => {
      const cell = trend[id]?.find((t) => t.year === edition.year);
      const parts = [
        rec.pts.length > 0 ? `완주 ${formatCount(rec.pts.length)}` : cell?.cancelled ? `${edition.year} 취소` : "기록 없음",
      ];
      if (cell?.dnf != null && !fake && rec.pts.length > 0) parts.push(`미완주 ${formatCount(cell.dnf)}`);
      const plotHeight =
        rec.pts.length === 0 ? 0 : emphasisCourseId ? (id === emphasisCourseId ? (narrow ? 130 : 170) : 44) : even;
      return { id, title: `${name} ${formatKm(distanceKm).replace(".0km", "km")}`, sub: parts.join(" · "), pts: rec.pts, plotHeight, fake };
    });
  }, [records, trend, edition.year, emphasisCourseId, narrow]);

  // 결과 페이지는 내 종목을 맨 위에
  const orderedRows = emphasisCourseId
    ? [...rows].sort((a, b) => Number(b.id === emphasisCourseId) - Number(a.id === emphasisCourseId))
    : rows;
  const canFocus = Boolean(emphasisCourseId) && narrow && rows.filter((r) => r.plotHeight > 0).length > 1;
  const visibleRows = canFocus && !showAll ? orderedRows.filter((r) => r.id === emphasisCourseId) : orderedRows;

  const effective: DevState | "ready" =
    devState !== "normal"
      ? devState
      : !edition.sortedRecordsBlobUrl
        ? "empty"
        : state.kind === "error" && current
          ? "error"
          : state.kind === "ready" && (current || stale)
            ? rows.every((r) => r.pts.length === 0)
              ? "empty"
              : "ready"
            : "loading";

  if (effective === "loading") {
    return (
      <div className="space-y-2" aria-busy="true" aria-label="완주 분포 불러오는 중">
        <Skeleton h={emphasisCourseId ? 200 : 260} />
        <Skeleton h={16} className="w-2/3" />
      </div>
    );
  }
  if (effective === "error") {
    return (
      <AreaError
        what="완주 기록"
        onRetry={() => {
          clearDev();
          retry();
        }}
      />
    );
  }
  if (effective === "empty") {
    return (
      <AreaEmpty title={`${edition.year}년 기록이 아직 없어요`}>
        기록이 공개되면 이곳에 완주 분포가 나타납니다.
      </AreaEmpty>
    );
  }

  const hasUnknown = rows.some((r) => r.pts.some((p) => p.g === "U"));
  const summary = orderedRows
    .filter((r) => r.pts.length > 0)
    .map((r) => {
      const h = peakHour(r.pts);
      return `${r.title} 완주자 ${formatCount(r.pts.length)}, 가장 많은 사람이 ${h}~${(h ?? 0) + 1}시간 사이에 들어왔습니다.`;
    })
    .join(" ");

  return (
    <figure className={`space-y-2 transition-opacity ${stale ? "opacity-50" : ""}`} aria-busy={stale}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <GenderLegend hasUnknown={hasUnknown} />
        <span className="text-xs text-muted-foreground">높을수록 그 시간에 들어온 사람이 많아요</span>
      </div>
      <DotHistogram
        rows={visibleRows}
        me={me ? { rowId: me.courseId, ms: me.ms, rank: me.rank } : null}
        dataKey={`${state.kind === "ready" ? state.url : ""}-${courseCount}`}
        forceReducedMotion={reducedMotion}
      />
      {canFocus ? (
        <button
          type="button"
          onClick={() => setShowAll((v) => !v)}
          className="flex h-10 w-full items-center justify-center rounded-md border text-sm"
        >
          {showAll ? "내 종목만 크게 보기" : "다른 종목과 같은 시간축으로 보기"}
        </button>
      ) : null}
      <figcaption className="text-sm text-muted-foreground kf-num">
        {summary} 미완주는 점에 넣지 않았어요. 이름·배번은 보여 주지 않아요.
      </figcaption>
    </figure>
  );
}
