"use client";

import { Info } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";
import { peakHour, peakMinutes } from "@/lib/event/dot-histogram";
import { formatKm } from "@/lib/event/format";
import type { EventEdition, TrendCell } from "@/lib/event/load-event-data";
import { buildCourseRecords, makeFakeCourse, resolveKomKey, type CourseRecords } from "@/lib/event/records";
import type { useSortedRecords } from "@/lib/event/use-sorted";
import { AreaEmpty, AreaError, Skeleton } from "./AreaState";
import { FAKE_COURSE } from "@/lib/event/dev-fake";
import type { DevSettings, DevState } from "./DevStateSwitch";
import { DotHistogram, GenderLegend, type DotRow } from "./DotHistogram";

type Props = {
  edition: EventEdition;
  trend: Record<string, TrendCell[]>;
  sorted: ReturnType<typeof useSortedRecords>;
  /** KOM 기록만 있는 해: sorted는 KOM 정렬 기록이고, 종목마다 KOM 기록 줄을 그린다 */
  kom?: boolean;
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
  kom = false,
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
      (c) => {
        const key = kom ? resolveKomKey(state.json, c.sortedKey) : c.sortedKey;
        const rec = key ? buildCourseRecords(state.json, key) : { pts: [] as CourseRecords["pts"] } as CourseRecords;
        return { id: c.id, name: kom ? `${c.name} KOM` : c.name, distanceKm: c.distanceKm, rec };
      },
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
  }, [state, edition.courses, courseCount, kom]);

  const rows = useMemo<DotRow[]>(() => {
    if (!records) return [];
    const n = records.length;
    const even = narrow ? ([140, 110, 72] as const)[Math.min(n, 3) - 1] : ([180, 140, 110] as const)[Math.min(n, 3) - 1];
    return records.map(({ id, name, distanceKm, rec, fake }) => {
      const cell = trend[id]?.find((c) => c.year === edition.year);
      const parts = [
        rec.pts.length > 0
          ? t(kom ? "komRecorded" : "finished", { v0: rec.pts.length })
          : cell?.cancelled
            ? t("cancelledYear", { v0: edition.year })
            : t("noRecords"),
      ];
      if (!kom && cell?.dnf != null && !fake && rec.pts.length > 0) parts.push(t("dnf", { v0: cell.dnf }));
      const plotHeight =
        rec.pts.length === 0 ? 0 : emphasisCourseId ? (id === emphasisCourseId ? (narrow ? 130 : 170) : 44) : even;
      // KOM 줄은 구간 기록이라 코스 거리를 붙이지 않는다
      return { id, title: kom ? name : `${name} ${formatKm(distanceKm).replace(".0km", "km")}`, sub: parts.join(" · "), pts: rec.pts, plotHeight, fake };
    });
  }, [records, trend, edition.year, emphasisCourseId, narrow, t, kom]);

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
      if (kom) {
        // KOM 구간 기록은 몇 분짜리라 5분 구간으로 요약한다
        const m = peakMinutes(r.pts) ?? 0;
        return t("summaryKom", { v0: r.title, v1: r.pts.length, v2: m, v3: m + 5 });
      }
      const h = peakHour(r.pts);
      return t("summary", { v0: r.title, v1: r.pts.length, v2: h ?? 0, v3: (h ?? 0) + 1 });
    })
    .join(" ");

  return (
    <figure className={`space-y-2 transition-opacity ${stale ? "opacity-50" : ""}`} aria-busy={stale}>
      {kom ? (
        <p className="flex items-start gap-2 rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
          {t("komReason", { v0: edition.year })}
        </p>
      ) : null}
      <DotHistogram
        legend={<GenderLegend hasUnknown={hasUnknown} />}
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
        {summary} {t(kom ? "noteKom" : "note")}
      </figcaption>
    </figure>
  );
}
