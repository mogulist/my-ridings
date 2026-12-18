"use client";

import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";
import { peakHour } from "@/lib/event/dot-histogram";
import { formatKm } from "@/lib/event/format";
import type { EventEdition, TrendCell } from "@/lib/event/load-event-data";
import { buildCourseRecords, makeFakeCourse, type CourseRecords } from "@/lib/event/records";
import type { useSortedRecords } from "@/lib/event/use-sorted";
import { AreaEmpty, AreaError, Skeleton } from "./AreaState";
import { FAKE_COURSE } from "@/lib/event/dev-fake";
import type { DevSettings, DevState } from "./DevStateSwitch";
import { DotHistogram, GenderLegend, type DotRow } from "./DotHistogram";

type Props = {
  edition: EventEdition;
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
  const t = useTranslations("eventUi.dist");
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
      const cell = trend[id]?.find((c) => c.year === edition.year);
      const parts = [
        rec.pts.length > 0
          ? t("finished", { v0: rec.pts.length })
          : cell?.cancelled
            ? t("cancelledYear", { v0: edition.year })
            : t("noRecords"),
      ];
      if (cell?.dnf != null && !fake && rec.pts.length > 0) parts.push(t("dnf", { v0: cell.dnf }));
      const plotHeight =
        rec.pts.length === 0 ? 0 : emphasisCourseId ? (id === emphasisCourseId ? (narrow ? 130 : 170) : 44) : even;
      return { id, title: `${name} ${formatKm(distanceKm).replace(".0km", "km")}`, sub: parts.join(" · "), pts: rec.pts, plotHeight, fake };
    });
  }, [records, trend, edition.year, emphasisCourseId, narrow, t]);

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
      <div className="space-y-2" aria-busy="true" aria-label={t("loading")}>
        <Skeleton h={emphasisCourseId ? 200 : 260} />
        <Skeleton h={16} className="w-2/3" />
      </div>
    );
  }
  if (effective === "error") {
    return (
      <AreaError
        what={t("what")}
        onRetry={() => {
          clearDev();
          retry();
        }}
      />
    );
  }
  if (effective === "empty") {
    return (
      <AreaEmpty title={t("emptyTitle", { v0: edition.year })}>{t("emptyBody")}</AreaEmpty>
    );
  }

  const hasUnknown = rows.some((r) => r.pts.some((p) => p.g === "U"));
  const summary = orderedRows
    .filter((r) => r.pts.length > 0)
    .map((r) => {
      const h = peakHour(r.pts);
      return t("summary", { v0: r.title, v1: r.pts.length, v2: h ?? 0, v3: (h ?? 0) + 1 });
    })
    .join(" ");

  return (
    <figure className={`space-y-2 transition-opacity ${stale ? "opacity-50" : ""}`} aria-busy={stale}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <GenderLegend hasUnknown={hasUnknown} />
        <span className="text-xs text-muted-foreground">{t("heightHint")}</span>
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
          {showAll ? t("focusMine") : t("showAll")}
        </button>
      ) : null}
      <figcaption className="text-sm text-muted-foreground kf-num">
        {summary} {t("note")}
      </figcaption>
    </figure>
  );
}
