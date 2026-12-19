"use client";

import { ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@/i18n/navigation";
import { UpLink } from "./UpLink";
import { formatPct } from "@/lib/event/format";
import type { EventCourse, EventEdition, TrendCell } from "@/lib/event/load-event-data";
import { buildCourseRecords, loadSorted, rankOf, resolveKomKey } from "@/lib/event/records";
import { coursePath, eventPath } from "@/lib/event/routes";
import { useSortedRecords } from "@/lib/event/use-sorted";
import { AreaEmpty, AreaError, Skeleton } from "./AreaState";
import { CourseDistribution } from "./CourseDistribution";
import { DevStateSwitch, useDevState } from "./DevStateSwitch";
import { NearbyRecords } from "./NearbyRecords";
import { RankCard, type RankCardProps } from "./RankCard";
import { AttendPrompt } from "./Reactions";
import { ShareActions } from "./ShareActions";
import { useFmt } from "./use-fmt";

type OtherYear = { year: number; rank: number; finishers: number; pct: number } | { year: number; cancelled: true };

/**
 * 같은 시간이었다면 다른 해에는 몇 위였을지. 서버 비용을 줄이려고 브라우저에서 계산하고,
 * 그 영역이 화면에 가까워질 때 그해 기록 파일을 읽는다.
 */
function useOtherYears(
  editions: EventEdition[],
  trend: Record<string, TrendCell[]>,
  courseId: string,
  year: number,
  myMs: number,
  enabled: boolean,
) {
  const targets = useMemo(
    () =>
      editions.flatMap((e): ({ year: number; cancelled: true } | { year: number; url: string; key: string })[] => {
        if (e.year === year) return [];
        const c = e.courses.find((x) => x.id === courseId);
        if (!c) return [];
        const cancelled = e.status === "cancelled" || (trend[courseId]?.find((t) => t.year === e.year)?.cancelled ?? false);
        if (cancelled) return [{ year: e.year, cancelled: true as const }];
        return e.sortedRecordsBlobUrl ? [{ year: e.year, url: e.sortedRecordsBlobUrl, key: c.sortedKey }] : [];
      }),
    [editions, trend, courseId, year],
  );
  const [state, setState] = useState<{ kind: "loading" } | { kind: "error" } | { kind: "ready"; rows: OtherYear[] }>({
    kind: "loading",
  });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!enabled || targets.length === 0) return;
    let alive = true;
    Promise.allSettled(
      targets.map(async (t): Promise<OtherYear | null> => {
        if ("cancelled" in t) return t;
        const arr = (await loadSorted(t.url, { fresh: attempt > 0 }))[t.key] ?? [];
        if (arr.length === 0) return null;
        const { rank, pct } = rankOf(arr, myMs);
        return { year: t.year, rank, finishers: arr.length, pct };
      }),
    ).then((results) => {
      if (!alive) return;
      const rows = results.flatMap((r) => (r.status === "fulfilled" && r.value ? [r.value] : []));
      // 모두 실패했을 때만 오류로 본다. 일부만 실패하면 그 해만 뺀다
      setState(results.every((r) => r.status === "rejected") ? { kind: "error" } : { kind: "ready", rows });
    });
    return () => {
      alive = false;
    };
  }, [enabled, targets, myMs, attempt]);

  return {
    hasTargets: targets.length > 0,
    state,
    retry: () => {
      setState({ kind: "loading" });
      setAttempt((a) => a + 1);
    },
  };
}

type Props = {
  eventId: string;
  eventName: string;
  course: EventCourse;
  year: number;
  time: string;
  recordScope: "full" | "kom";
  card: Omit<RankCardProps, "points" | "myMs">;
  myMs: number;
  recordsAround: { msec: number; isInput: boolean }[];
  edition: EventEdition;
  /** KOM 범위면 KOM 기록 JSON */
  sortedUrl: string | undefined;
  trend: Record<string, TrendCell[]>;
  /** 다른 연도 순위 계산용(최신이 먼저) */
  editions: EventEdition[];
};

export function ResultPage({
  eventId,
  eventName,
  course,
  year,
  time,
  recordScope,
  card,
  myMs,
  recordsAround,
  edition,
  sortedUrl,
  trend,
  editions,
}: Props) {
  const t = useTranslations("eventUi.result");
  const ts = useTranslations("share");
  const tr = useTranslations("record");
  const fmt = useFmt();
  const { dev, setDev, stateFor, clear } = useDevState();
  const sorted = useSortedRecords(sortedUrl);
  const isKom = recordScope === "kom";

  const recordsState = stateFor("records");
  const { state: sortedState, current: sortedCurrent } = sorted;
  const mine = useMemo(() => {
    if (sortedState.kind !== "ready" || !sortedCurrent || recordsState !== "normal") return null;
    const key = isKom ? resolveKomKey(sortedState.json, course.sortedKey) : course.sortedKey;
    return key ? buildCourseRecords(sortedState.json, key) : null;
  }, [sortedState, sortedCurrent, isKom, course.sortedKey, recordsState]);

  // KOM이면 점 차트도 KOM 기록 한 줄로
  const distEdition = useMemo<EventEdition>(() => {
    if (!isKom) return edition;
    const key = sortedState.kind === "ready" ? resolveKomKey(sortedState.json, course.sortedKey) : null;
    return { ...edition, sortedRecordsBlobUrl: sortedUrl, courses: [{ ...course, name: `${course.name} KOM`, sortedKey: key ?? "" }] };
  }, [isKom, edition, sortedState, course, sortedUrl]);

  // 다른 연도: 그 영역이 화면 가까이 오면 읽는다
  const yearsRef = useRef<HTMLElement>(null);
  const [yearsVisible, setYearsVisible] = useState(false);
  useEffect(() => {
    const el = yearsRef.current;
    if (!el || yearsVisible) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setYearsVisible(true), { rootMargin: "400px" });
    io.observe(el);
    return () => io.disconnect();
  }, [yearsVisible, card.rank]);
  const other = useOtherYears(editions, trend, course.id, year, myMs, yearsVisible && !isKom);
  const devYears = stateFor("years");
  const yearsState = devYears !== "normal" ? devYears : other.state.kind === "ready" ? (other.state.rows.length ? "normal" : "empty") : other.state.kind;

  return (
    <main className="mx-auto w-full max-w-3xl px-4 pt-3 pb-28">
      <UpLink href={eventPath(eventId)}>{eventName}</UpLink>
      {/* 1. 순위 카드: 휴대폰에서는 위에 아무것도 두지 않는다 */}
      <RankCard {...card} points={mine?.pts ?? null} myMs={myMs} />

      <div className="mt-4 space-y-10">
        {/* 2. 공유, 참가 표시 */}
        <div className="space-y-3">
          <ShareActions
            eventId={eventId}
            courseId={course.id}
            year={String(year)}
            time={time}
            recordScope={recordScope}
            title={ts("title", { v0: year, v1: eventName })}
            description={ts("description", { v0: isKom ? tr("komRecord") : tr("fullRecord"), v1: card.parsedTime, v2: card.rank ?? "-" })}
          />
          <AttendPrompt eventId={eventId} eventName={eventName} />
        </div>

        {card.rank != null ? (
          <>
            {/* 3. 앞뒤 기록 */}
            {recordsState === "loading" ? (
              <Skeleton h={420} />
            ) : (
              <NearbyRecords
                lists={mine ? { all: mine.all, male: mine.male, female: mine.female } : null}
                initialAround={recordsAround}
                initialRank={card.rank}
                myMs={myMs}
                isKom={isKom}
              />
            )}

            {/* 4. 완주 분포: 내 종목 줄을 크게 */}
            <section aria-labelledby="s-dist" className="space-y-3">
              <h2 id="s-dist" className="text-lg font-semibold">
                {t(isKom ? "distTitleKom" : "distTitle", { v0: year })}
              </h2>
              <CourseDistribution
                edition={distEdition}
                trend={trend}
                sorted={sorted}
                devState={recordsState}
                clearDev={() => clear("records")}
                courseCount={dev.courseCount}
                reducedMotion={dev.reducedMotion}
                emphasisCourseId={course.id}
                me={{ courseId: course.id, ms: myMs, rank: card.rank }}
              />
            </section>

            {/* 5. 다른 연도 */}
            {other.hasTargets && !isKom ? (
              <section ref={yearsRef} aria-labelledby="s-years" className="space-y-3">
                <h2 id="s-years" className="text-lg font-semibold">
                  {t("yearsTitle")}
                </h2>
                {yearsState === "loading" ? (
                  <Skeleton h={Math.min(editions.length, 6) * 44} />
                ) : yearsState === "error" ? (
                  <AreaError
                    what={t("yearsWhat")}
                    onRetry={() => {
                      clear("years");
                      other.retry();
                    }}
                  />
                ) : yearsState === "empty" || other.state.kind !== "ready" ? (
                  <AreaEmpty title={t("yearsEmpty")} />
                ) : (
                  <ul className="divide-y rounded-lg border kf-num">
                    {other.state.rows.map((y) => (
                      <li key={y.year} className="flex min-h-11 items-center justify-between gap-3 px-3 py-2 text-sm">
                        <span className="font-semibold">{y.year}</span>
                        {"cancelled" in y ? (
                          <span className="text-muted-foreground">{t("cancelled")}</span>
                        ) : (
                          <span>
                            {fmt.rank(y.rank)} <span className="text-muted-foreground">/ {fmt.count(y.finishers)}</span>
                            <span className="ml-2 text-muted-foreground">{t("topOfFinishers", { v0: formatPct(y.pct) })}</span>
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ) : null}
          </>
        ) : (
          <AreaEmpty title={isKom ? t("noKom") : t("noFinishers")}>{t("tryOther")}</AreaEmpty>
        )}

        {/* 6. 다음으로 */}
        <nav aria-label={t("nextAria")} className="divide-y rounded-lg border">
          {[
            [
              coursePath(eventId, course.id, editions[0]?.year === year ? undefined : year),
              t("courseLink", { v0: year, v1: course.name }),
              t("courseLinkSub"),
            ],
            [eventPath(eventId), t("eventLink", { v0: eventName }), t("eventLinkSub")],
            [`${eventPath(eventId)}#find`, t("findLink"), t("findLinkSub")],
          ].map(([href, label, sub]) => (
            <Link key={href} href={href} className="flex min-h-14 items-center gap-3 px-3 py-2 hover:bg-muted/50">
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{label}</span>
                <span className="block text-xs text-muted-foreground">{sub}</span>
              </span>
              <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
            </Link>
          ))}
        </nav>

      </div>

      <DevStateSwitch
        value={dev}
        onChange={setDev}
        areas={[
          ["records", "앞뒤 기록·완주 분포"],
          ["years", "다른 연도"],
        ]}
        options={{ courseCount: true }}
      />
    </main>
  );
}
