"use client";

import { ChevronDown, ChevronRight } from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import { Link, useRouter } from "@/i18n/navigation";
import { daysUntil, formatDateKo, formatKm, formatM, msToDigit, parseFinishTime } from "../_lib/format";
import type { PreviewData } from "../_lib/load-preview-data";
import { useSortedRecords } from "../_lib/use-sorted";
import { AreaEmpty, AreaError, PreviewFooterNote, Skeleton } from "./AreaState";
import { CourseDistribution } from "./CourseDistribution";
import { expandYears } from "../_lib/dev-fake";
import { DevStateSwitch, useDevMany, useDevState } from "./DevStateSwitch";
import { TrendChart } from "./TrendChart";
import { ScrollRow } from "./ScrollRow";
import { ReactionBar, ReactionSummary, useReactions } from "./Reactions";

const STATUS_LABEL: Record<string, string> = {
  upcoming: "예정",
  completed: "완료",
  cancelled: "취소",
  ready: "준비 중",
  preparing: "준비 중",
  not_collected: "기록 미공개",
};

function Section({ id, title, aside, children }: { id: string; title: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="space-y-4 border-t pt-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={id} className="text-lg font-semibold">
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

export function EventPage({ data: realData }: { data: PreviewData }) {
  // 개발용 가짜 데이터(세 번째 종목·2016년부터 연도)
  const [many, setMany] = useDevMany();
  const data = useMemo(() => (many ? expandYears(realData) : realData), [many, realData]);
  // 좋아요·참가: 한 번만 불러 위쪽 숫자와 아래 버튼이 같이 쓴다
  const reactions = useReactions(realData.eventId);
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const { dev, setDev, stateFor, clear } = useDevState();
  const latest = data.editions[0];

  const isUpcoming = dev.upcoming || latest.status === "upcoming";
  const status = dev.upcoming ? "upcoming" : latest.status;
  const dDay = daysUntil(latest.date, new Date());

  // 기록이 있는 연도(최신이 먼저)
  const recordYears = data.editions.filter(
    (e) => e.sortedRecordsBlobUrl && e.courses.some((c) => data.trend[c.id]?.find((t) => t.year === e.year)?.finishers != null),
  );

  // ── 완주 분포: 연도 하나, 모든 종목 ──
  // 기본 연도: 기록이 있는 종목이 가장 많은 해 중 최신(취소된 종목이 있는 해보다 모든 종목이 다 보이는 해)
  const defaultDistYear = [...recordYears].sort((a, b) => {
    const count = (e: (typeof recordYears)[number]) =>
      e.courses.filter((c) => data.trend[c.id]?.find((t) => t.year === e.year)?.finishers != null).length;
    return count(b) - count(a) || b.year - a.year;
  })[0]?.year;
  const [distYear, setDistYear] = useState(defaultDistYear);
  const distEdition = recordYears.find((e) => e.year === distYear) ?? recordYears[0];
  const sorted = useSortedRecords(distEdition?.sortedRecordsBlobUrl);

  // ── 내 기록 찾기 ──
  const [findCourseId, setFindCourseId] = useState(latest.courses[0]?.id);
  const findYears = recordYears.filter((e) => {
    const cell = data.trend[findCourseId]?.find((t) => t.year === e.year);
    return e.courses.some((c) => c.id === findCourseId) && cell?.finishers != null;
  });
  const [findYearRaw, setFindYear] = useState<number | null>(null);
  const findYear = findYears.some((e) => e.year === findYearRaw) ? (findYearRaw as number) : findYears[0]?.year;
  const [timeInput, setTimeInput] = useState("");
  const [inputError, setInputError] = useState<string | null>(null);
  const [navigating, startNavigate] = useTransition();
  const findCourses = data.editions.find((e) => e.year === findYear)?.courses ?? latest.courses;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const ms = parseFinishTime(timeInput);
    if (ms == null) {
      setInputError("5:30:00처럼 시:분:초로 넣어 주세요");
      return;
    }
    if (findYear == null) return;
    setInputError(null);
    startNavigate(() =>
      router.push(`/preview/${data.eventId}/result?course=${findCourseId}&year=${findYear}&time=${msToDigit(ms)}`),
    );
  };

  // ── 연도별 비교 ──
  const [trendCourseId, setTrendCourseId] = useState(latest.courses[0]?.id);
  const trendIndex = Math.max(0, latest.courses.findIndex((c) => c.id === trendCourseId));
  const trendCells = useMemo(() => data.trend[trendCourseId] ?? [], [data.trend, trendCourseId]);

  /** 서버에서 받은 데이터(코스·연도별 비교)를 다시 읽는다 */
  const retryServer = (area: string) => {
    clear(area);
    startRefresh(() => router.refresh());
  };

  const courseLines = latest.courses.map((c) => {
    const p = data.profiles[c.id];
    const cell = data.trend[c.id]?.find((t) => t.year === latest.year);
    return {
      course: c,
      density: c.elevationM ? c.elevationM / c.distanceKm : null,
      climbs: p ? p.climbs.length : null,
      supplies: p ? p.supplies.length : null,
      cancelled: Boolean(cell?.cancelled),
    };
  });

  const courseState = stateFor("courses");
  const trendState = stateFor("trend");

  return (
    <main className="mx-auto w-full max-w-3xl px-4 pt-4 pb-28">
      <div className="space-y-8">
        {/* 1. 요약 */}
        <header className="space-y-3 pt-2">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span
              className={`rounded px-2 py-0.5 font-semibold ${
                status === "cancelled" ? "bg-muted text-muted-foreground line-through" : "border"
              }`}
            >
              {STATUS_LABEL[status] ?? status}
              {dev.upcoming ? " (흉내)" : ""}
            </span>
            {dDay != null && dDay >= 0 ? (
              <span className="rounded bg-emerald-500 px-2 py-0.5 font-semibold text-white kf-num">
                {dDay === 0 ? "D-Day" : `D-${dDay}`}
              </span>
            ) : (
              <span className="text-muted-foreground">다음 대회 일정 미정</span>
            )}
          </div>
          <h1 className="text-3xl font-bold tracking-tight">{data.name}</h1>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-base kf-num">
            <span>{formatDateKo(latest.date)}</span>
            <span className="text-muted-foreground">·</span>
            <span>{data.location}</span>
            {latest.url ? (
              <>
                <span className="text-muted-foreground">·</span>
                <a href={latest.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
                  공식 사이트
                </a>
              </>
            ) : null}
          </p>
          <ReactionSummary counts={reactions.counts} />
          {/* 2. 공지: 요약 바로 아래 */}
          {latest.notice ? (
            <div className="border-l-4 border-foreground bg-muted/60 px-3 py-2 text-sm" role="note">
              <strong className="mr-1">{latest.year} 공지</strong>
              {latest.notice}
            </div>
          ) : null}
        </header>

        {/* 3. 코스: 누르면 코스 페이지 */}
        <section aria-labelledby="s-course" className="space-y-2">
          <h2 id="s-course" className={`font-semibold ${isUpcoming ? "text-lg" : "text-sm text-muted-foreground"}`}>
            코스 <span className="font-normal text-muted-foreground">· {latest.year}년 기준</span>
          </h2>
          {courseState === "loading" ? (
            <Skeleton h={courseLines.length * 76} />
          ) : courseState === "error" ? (
            <AreaError what="코스 정보" onRetry={() => retryServer("courses")} retrying={refreshing} />
          ) : courseState === "empty" || courseLines.length === 0 ? (
            <AreaEmpty title="코스 정보가 아직 없어요" />
          ) : (
            <ul className="divide-y rounded-lg border">
              {courseLines.map(({ course: c, density, climbs, supplies, cancelled }) => (
                <li key={c.id}>
                  <Link
                    href={`/preview/${data.eventId}/course/${c.id}`}
                    className={`flex w-full items-center gap-3 px-3 text-left hover:bg-muted/50 ${isUpcoming ? "py-4" : "py-3"}`}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-baseline gap-x-2">
                        <span className={`font-semibold ${isUpcoming ? "text-lg" : ""}`}>{c.name}</span>
                        {cancelled ? (
                          <span className="text-xs font-semibold text-muted-foreground">{latest.year} 취소</span>
                        ) : null}
                      </span>
                      <span className="mt-0.5 flex flex-wrap gap-x-2 text-sm kf-num">
                        <span>{formatKm(c.distanceKm)}</span>
                        <span>↑{c.elevationM ? formatM(c.elevationM) : "정보 없음"}</span>
                        {density ? <span className="text-muted-foreground">{density.toFixed(1)}m/km</span> : null}
                      </span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground kf-num">
                        <span>오르막 {climbs != null ? `${climbs}곳` : "정보 없음"}</span>
                        <span>보급 {supplies != null ? `${supplies}곳` : "정보 없음"}</span>
                        {supplies != null ? <span className="kf-fake-tag">보급 수는 예시</span> : null}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-0.5 text-sm text-muted-foreground">
                      고도·보급
                      <ChevronRight className="size-4" aria-hidden />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* 4. 내 기록 찾기: 완료된 대회만. 입력하면 결과 페이지로 */}
        {!isUpcoming && findYears.length > 0 ? (
          <section aria-labelledby="s-find" id="find" className="space-y-3 rounded-lg border p-4">
            <h2 id="s-find" className="text-lg font-semibold">
              내 기록 찾기
            </h2>
            <form onSubmit={submit} className="space-y-3">
              {latest.courses.length > 1 ? (
                <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="종목">
                  {findCourses.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      role="radio"
                      aria-checked={c.id === findCourseId}
                      onClick={() => setFindCourseId(c.id)}
                      className={`h-9 rounded-md border px-3 text-sm ${
                        c.id === findCourseId ? "border-foreground bg-foreground font-semibold text-background" : ""
                      }`}
                    >
                      {c.name}
                    </button>
                  ))}
                </div>
              ) : null}
              <div className="flex gap-2">
                <label className="sr-only" htmlFor="find-year">
                  연도
                </label>
                {/* 기본 화살표는 경계에 붙어 그려져서 끄고, 여백을 둔 아이콘을 얹는다 */}
                <div className="relative shrink-0">
                  <select
                    id="find-year"
                    value={findYear}
                    onChange={(e) => setFindYear(Number(e.target.value))}
                    className="h-10 appearance-none rounded-md border bg-background pr-9 pl-3 text-base sm:text-sm kf-num"
                  >
                    {findYears.map((e) => (
                      <option key={e.year} value={e.year}>
                        {e.year}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground"
                    aria-hidden
                  />
                </div>
                <label htmlFor="find-time" className="sr-only">
                  완주 시간 (시:분:초)
                </label>
                <input
                  id="find-time"
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder="완주 시간 예: 5:30:00"
                  value={timeInput}
                  onChange={(e) => setTimeInput(e.target.value)}
                  aria-invalid={inputError ? true : undefined}
                  aria-describedby={inputError ? "find-time-error" : undefined}
                  className="h-10 min-w-0 flex-1 rounded-md border bg-background px-3 text-base sm:text-sm kf-num"
                />
              </div>
              {inputError ? (
                <p id="find-time-error" className="text-sm text-red-600 dark:text-red-400" role="alert">
                  {inputError}
                </p>
              ) : null}
              <button
                type="submit"
                disabled={navigating}
                className="h-10 w-full rounded-md bg-emerald-600 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-70"
              >
                {navigating ? "순위 계산 중…" : "내 순위 보기"}
              </button>
            </form>
          </section>
        ) : null}

        {/* 5. 완주 분포: 모든 종목을 한 번에, 종목마다 한 줄 */}
        {!isUpcoming && distEdition ? (
          <Section
            id="s-dist"
            title="완주 분포"
            aside={
              <ScrollRow role="tablist" aria-label="연도" selectedKey={distEdition.year}>
                {recordYears.map((e) => (
                  <button
                    key={e.year}
                    type="button"
                    role="tab"
                    aria-selected={e.year === distEdition.year}
                    onClick={() => setDistYear(e.year)}
                    className={`h-9 shrink-0 rounded-md border px-3 text-sm kf-num ${
                      e.year === distEdition.year ? "border-foreground bg-foreground font-semibold text-background" : ""
                    }`}
                  >
                    {e.year}
                  </button>
                ))}
              </ScrollRow>
            }
          >
            <CourseDistribution
              edition={distEdition}
              trend={data.trend}
              sorted={sorted}
              devState={stateFor("dist")}
              clearDev={() => clear("dist")}
              courseCount={many ? "3" : dev.courseCount}
              reducedMotion={dev.reducedMotion}
            />
          </Section>
        ) : null}

        {/* 6. 연도별 비교 */}
        <Section
          id="s-trend"
          title="연도별 비교"
          aside={
            latest.courses.length > 1 ? (
              <div className="flex gap-1" role="radiogroup" aria-label="종목">
                {latest.courses.map((c, i) => (
                  <button
                    key={c.id}
                    type="button"
                    role="radio"
                    aria-checked={c.id === trendCourseId}
                    onClick={() => setTrendCourseId(c.id)}
                    className={`flex h-9 items-center gap-1.5 rounded-md border px-3 text-sm ${
                      c.id === trendCourseId ? "border-foreground font-semibold" : "text-muted-foreground"
                    }`}
                  >
                    <span className="inline-block size-2.5 rounded-full" style={{ background: `var(--kf-course-${i})` }} />
                    {c.name}
                  </button>
                ))}
              </div>
            ) : null
          }
        >
          {trendState === "loading" ? (
            <Skeleton h={180} />
          ) : trendState === "error" ? (
            <AreaError what="연도별 자료" onRetry={() => retryServer("trend")} retrying={refreshing} />
          ) : trendState === "empty" || trendCells.length === 0 ? (
            <AreaEmpty title="연도별 자료가 아직 없어요" />
          ) : (
            <TrendChart cells={trendCells} color={`var(--kf-course-${Math.min(trendIndex, 2)})`} />
          )}
        </Section>

        {/* 7. 반응 */}
        <Section id="s-react" title="이 대회">
          <ReactionBar state={reactions} />
        </Section>

        <PreviewFooterNote />
      </div>

      <DevStateSwitch
        value={dev}
        onChange={setDev}
        areas={[
          ["courses", "코스"],
          ["dist", "완주 분포"],
          ["trend", "연도별 비교"],
        ]}
        options={{ upcoming: true, courseCount: true }}
        many={{ value: many, onChange: setMany }}
      />
    </main>
  );
}
