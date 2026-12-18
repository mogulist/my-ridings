"use client";

import { ChevronRight } from "lucide-react";
import { useMemo, useTransition } from "react";
import { Link, useRouter } from "@/i18n/navigation";
import { formatCount, formatPct, formatRank } from "../_lib/format";
import type { PreviewCourse, PreviewEdition, TrendCell } from "../_lib/load-preview-data";
import { buildCourseRecords, resolveKomKey } from "../_lib/records";
import { useSortedRecords } from "../_lib/use-sorted";
import { AreaEmpty, AreaError, PreviewFooterNote, Skeleton } from "./AreaState";
import { CourseDistribution } from "./CourseDistribution";
import { DevStateSwitch, useDevState } from "./DevStateSwitch";
import { NearbyRecords } from "./NearbyRecords";
import { RankCard, type RankCardProps } from "./RankCard";
import { AttendPrompt } from "./Reactions";
import { ShareActions } from "./ShareActions";

export type OtherYear = { year: number; rank: number; finishers: number; pct: number } | { year: number; cancelled: true };

type Props = {
  eventId: string;
  eventName: string;
  course: PreviewCourse;
  year: number;
  time: string;
  recordScope: "full" | "kom";
  card: Omit<RankCardProps, "points" | "myMs">;
  myMs: number;
  recordsAround: { msec: number; isInput: boolean }[];
  edition: PreviewEdition;
  /** KOM 범위면 KOM 기록 JSON */
  sortedUrl: string | undefined;
  trend: Record<string, TrendCell[]>;
  otherYears: OtherYear[];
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
  otherYears,
}: Props) {
  const { dev, setDev, stateFor, clear } = useDevState();
  const sorted = useSortedRecords(sortedUrl);
  const isKom = recordScope === "kom";
  const recordWord = isKom ? "KOM 기록" : "기록";

  const recordsState = stateFor("records");
  const { state: sortedState, current: sortedCurrent } = sorted;
  const mine = useMemo(() => {
    if (sortedState.kind !== "ready" || !sortedCurrent || recordsState !== "normal") return null;
    const key = isKom ? resolveKomKey(sortedState.json, course.sortedKey) : course.sortedKey;
    return key ? buildCourseRecords(sortedState.json, key) : null;
  }, [sortedState, sortedCurrent, isKom, course.sortedKey, recordsState]);

  // KOM이면 점 차트도 KOM 기록 한 줄로
  const distEdition = useMemo<PreviewEdition>(() => {
    if (!isKom) return edition;
    const key = sortedState.kind === "ready" ? resolveKomKey(sortedState.json, course.sortedKey) : null;
    return { ...edition, sortedRecordsBlobUrl: sortedUrl, courses: [{ ...course, name: `${course.name} KOM`, sortedKey: key ?? "" }] };
  }, [isKom, edition, sortedState, course, sortedUrl]);

  const yearsState = stateFor("years");
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();

  return (
    <main className="mx-auto w-full max-w-2xl px-4 pt-3 pb-28">
      {/* 1. 순위 카드: 위에는 아무것도 두지 않는다 */}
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
            title={`${year} ${eventName} 기록`}
            description={`${recordWord} ${card.parsedTime} · ${card.rank ?? "-"}위`}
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
                recordWord={recordWord}
              />
            )}

            {/* 4. 완주 분포: 내 종목 줄을 크게 */}
            <section aria-labelledby="s-dist" className="space-y-3">
              <h2 id="s-dist" className="text-lg font-semibold">
                {year} {isKom ? "KOM 기록" : "완주"} 분포에서 내 위치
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
            {otherYears.length > 0 && !isKom ? (
              <section aria-labelledby="s-years" className="space-y-3">
                <h2 id="s-years" className="text-lg font-semibold">
                  같은 시간이었다면 다른 해에는
                </h2>
                {yearsState === "loading" ? (
                  <Skeleton h={otherYears.length * 44} />
                ) : yearsState === "error" ? (
                  <AreaError
                    what="다른 해 기록"
                    retrying={refreshing}
                    onRetry={() => {
                      clear("years");
                      startRefresh(() => router.refresh());
                    }}
                  />
                ) : yearsState === "empty" ? (
                  <AreaEmpty title="다른 해 기록이 아직 없어요" />
                ) : (
                  <ul className="divide-y rounded-lg border kf-num">
                    {otherYears.map((y) => (
                      <li key={y.year} className="flex min-h-11 items-center justify-between gap-3 px-3 py-2 text-sm">
                        <span className="font-semibold">{y.year}</span>
                        {"cancelled" in y ? (
                          <span className="text-muted-foreground">취소</span>
                        ) : (
                          <span>
                            {formatRank(y.rank)} <span className="text-muted-foreground">/ {formatCount(y.finishers)}</span>
                            <span className="ml-2 text-muted-foreground">완주자 중 상위 {formatPct(y.pct)}</span>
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
          <AreaEmpty title={isKom ? "KOM 기록이 없어요" : "완주자 기록이 없어요"}>다른 연도나 종목으로 찾아 보세요.</AreaEmpty>
        )}

        {/* 6. 다음으로 */}
        <nav aria-label="다음으로" className="divide-y rounded-lg border">
          {[
            [`/preview/${eventId}/course/${course.id}?year=${year}`, `${year} ${course.name} 코스 보기`, "그해 고도 프로필, 오르막, 보급소"],
            [`/preview/${eventId}`, `${eventName} 대회 페이지`, "일정, 코스, 완주 분포"],
            [`/preview/${eventId}#find`, "다른 기록 찾기", "다른 종목·연도·시간"],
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

        <PreviewFooterNote />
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
