"use client";

import { ChevronDown, ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import posthog from "posthog-js";
import { useMemo, useState, useTransition } from "react";
import { Link, useRouter } from "@/i18n/navigation";
import { daysUntil, formatKm, formatM, msToDigit, parseFinishTime } from "@/lib/event/format";
import type { EventData } from "@/lib/event/load-event-data";
import { coursePath, resultPath } from "@/lib/event/routes";
import { useSortedRecords } from "@/lib/event/use-sorted";
import { AreaEmpty, AreaError, Skeleton } from "./AreaState";
import { CourseDistribution } from "./CourseDistribution";
import { expandYears } from "@/lib/event/dev-fake";
import { DevStateSwitch, useDevMany, useDevState } from "./DevStateSwitch";
import { SingleYearTable, TrendChart } from "./TrendChart";
import { ScrollRow } from "./ScrollRow";
import { UpLink } from "./UpLink";
import { ReactionBar, ReactionSummary, useReactions } from "./Reactions";
import { useFmt } from "./use-fmt";
import { LanguageSuggestion } from "@/components/language-suggestion";

const STATUS_KEYS = ["upcoming", "completed", "cancelled", "ready", "preparing", "not_collected"] as const;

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

export function EventPage({ data: realData }: { data: EventData }) {
  // 개발용 가짜 데이터(세 번째 종목·2016년부터 연도)
  const t = useTranslations("eventUi.event");
  const tn = useTranslations("nav");
  const fmt = useFmt();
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

  // 기록이 있는 연도(최신이 먼저). 전체 기록 없이 KOM 기록만 공개된 해도 넣는다(그 해는 KOM 분포를 그린다)
  const hasKomOnlyRecords = (e: (typeof data.editions)[number]) =>
    e.komOnly && Boolean(e.komSortedRecordsBlobUrl) && e.courses.some((c) => c.hasKom);
  const recordYears = data.editions.filter(
    (e) =>
      (e.sortedRecordsBlobUrl && e.courses.some((c) => data.trend[c.id]?.find((r) => r.year === e.year)?.finishers != null)) ||
      hasKomOnlyRecords(e),
  );

  // ── 완주 분포: 연도 하나, 모든 종목 ──
  // 기본 연도: 기록이 있는 종목이 가장 많은 해 중 최신(취소된 종목이 있는 해보다 모든 종목이 다 보이는 해).
  // KOM 기록만 있는 해는 완주 기록 종목이 0이라 전체 기록이 있는 해가 먼저 뽑힌다
  const defaultDistYear = [...recordYears].sort((a, b) => {
    const count = (e: (typeof recordYears)[number]) =>
      e.courses.filter((c) => data.trend[c.id]?.find((r) => r.year === e.year)?.finishers != null).length;
    return count(b) - count(a) || b.year - a.year;
  })[0]?.year;
  const [distYear, setDistYear] = useState(defaultDistYear);
  const pickedDistEdition = recordYears.find((e) => e.year === distYear) ?? recordYears[0];
  const distKom = pickedDistEdition ? hasKomOnlyRecords(pickedDistEdition) : false;
  // KOM 기록만 있는 해: KOM 정렬 기록 파일과 KOM이 있는 종목으로 분포를 그린다
  const distEdition =
    pickedDistEdition && distKom
      ? {
          ...pickedDistEdition,
          sortedRecordsBlobUrl: pickedDistEdition.komSortedRecordsBlobUrl,
          courses: pickedDistEdition.courses.filter((c) => c.hasKom),
        }
      : pickedDistEdition;
  const sorted = useSortedRecords(distEdition?.sortedRecordsBlobUrl);

  // ── 내 기록 찾기 ──
  const [findCourseId, setFindCourseId] = useState(latest.courses[0]?.id);
  // 완주 기록이 있는 해, 또는 KOM 구간 기록만 공개된 해
  const findYears = data.editions.filter((e) => {
    const course = e.courses.find((c) => c.id === findCourseId);
    if (!course) return false;
    if (e.komOnly) return course.hasKom && Boolean(e.komSortedRecordsBlobUrl);
    const cell = data.trend[findCourseId]?.find((r) => r.year === e.year);
    return Boolean(e.sortedRecordsBlobUrl) && cell?.finishers != null;
  });
  const [findYearRaw, setFindYear] = useState<number | null>(null);
  const findYear = findYears.some((e) => e.year === findYearRaw) ? (findYearRaw as number) : findYears[0]?.year;
  const [timeInput, setTimeInput] = useState("");
  const [inputError, setInputError] = useState<string | null>(null);
  const [navigating, startNavigate] = useTransition();
  const findEdition = data.editions.find((e) => e.year === findYear);
  const findCourses = findEdition?.courses ?? latest.courses;
  const findCourse = findCourses.find((c) => c.id === findCourseId);
  const komOnly = Boolean(findEdition?.komOnly && findCourse?.hasKom);
  const komAvailable = Boolean(findEdition?.komSortedRecordsBlobUrl && findCourse?.hasKom);
  const [scopeRaw, setScope] = useState<"full" | "kom">("full");
  const findScope: "full" | "kom" = komOnly || (komAvailable && scopeRaw === "kom") ? "kom" : "full";

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const ms = parseFinishTime(timeInput);
    if (ms == null) {
      setInputError(t("timeError"));
      return;
    }
    if (findYear == null) return;
    setInputError(null);
    posthog.capture("record_lookup_submitted", {
      event_id: data.eventId,
      course_id: findCourseId,
      year: String(findYear),
      record_scope: findScope,
      is_past_year: findYear !== new Date().getFullYear(),
    });
    startNavigate(() => router.push(resultPath(data.eventId, findCourseId, findYear, msToDigit(ms), findScope)));
  };

  // ── 연도별 비교 ──
  const [trendCourseId, setTrendCourseId] = useState(latest.courses[0]?.id);
  const trendIndex = Math.max(0, latest.courses.findIndex((c) => c.id === trendCourseId));
  const trendCells = useMemo(() => data.trend[trendCourseId] ?? [], [data.trend, trendCourseId]);
  // 인원 자료가 있는 연도. 한 해뿐이면 그래프 대신 그해 종목별 표, 없으면 섹션을 숨긴다
  const trendYears = useMemo(
    () =>
      [
        ...new Set(
          Object.values(data.trend).flatMap((cells) =>
            cells
              .filter((c) => c.registered != null || c.starters != null || c.finishers != null || c.cancelled || c.komRiders != null)
              .map((c) => c.year),
          ),
        ),
      ].sort((a, b) => b - a),
    [data.trend],
  );
  const singleYear = trendYears.length === 1 ? trendYears[0] : null;
  const singleYearRows =
    singleYear != null
      ? (data.editions.find((e) => e.year === singleYear)?.courses ?? latest.courses).map((c) => ({
          id: c.id,
          name: c.name,
          cell: data.trend[c.id]?.find((r) => r.year === singleYear),
        }))
      : [];

  /** 서버에서 받은 데이터(코스·연도별 비교)를 다시 읽는다 */
  const retryServer = (area: string) => {
    clear(area);
    startRefresh(() => router.refresh());
  };

  const courseLines = latest.courses.map((c) => {
    const cell = data.trend[c.id]?.find((r) => r.year === latest.year);
    return {
      course: c,
      density: c.elevationM ? c.elevationM / c.distanceKm : null,
      climbs: data.climbCounts[c.id] ?? null,
      cancelled: Boolean(cell?.cancelled),
    };
  });

  const courseState = stateFor("courses");
  const trendState = stateFor("trend");

  return (
    <main className="mx-auto w-full max-w-3xl px-4 pt-4 pb-28">
      <UpLink href="/">{tn("listShort")}</UpLink>
      <LanguageSuggestion className="mb-2" />
      <div className="space-y-8">
        {/* 1. 요약 */}
        <header className="space-y-3 pt-2">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span
              className={`rounded px-2 py-0.5 font-semibold ${
                status === "cancelled" ? "bg-muted text-muted-foreground line-through" : "border"
              }`}
            >
              {(STATUS_KEYS as readonly string[]).includes(status) ? t(`status.${status as (typeof STATUS_KEYS)[number]}`) : status}
              {dev.upcoming ? " (dev)" : ""}
            </span>
            {dDay != null && dDay >= 0 ? (
              <span className="rounded bg-emerald-500 px-2 py-0.5 font-semibold text-white kf-num">
                {dDay === 0 ? "D-Day" : `D-${dDay}`}
              </span>
            ) : (
              <span className="text-muted-foreground">{t("nextTbd")}</span>
            )}
          </div>
          <h1 id="page-title" className="text-3xl font-bold tracking-tight">{data.name}</h1>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-base kf-num">
            <span>{fmt.date(latest.date)}</span>
            <span className="text-muted-foreground">·</span>
            <span>{data.location}</span>
            {latest.url ? (
              <>
                <span className="text-muted-foreground">·</span>
                <a href={latest.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
                  {t("officialSite")}
                </a>
              </>
            ) : null}
          </p>
          <ReactionSummary counts={reactions.counts} />
          {/* 2. 공지: 요약 바로 아래 */}
          {latest.notice ? (
            <div className="border-l-4 border-foreground bg-muted/60 px-3 py-2 text-sm" role="note">
              <strong className="block">{t("notice", { v0: latest.year })}</strong>
              {/* 줄마다 나눠 보여 주고, 글머리표 줄은 넘어간 부분을 글자 위치에 맞춘다 */}
              <div className="mt-1 space-y-1 break-keep">
                {latest.notice.split("\n").map((line, i) => (
                  <p key={i} className={line.startsWith("• ") ? "pl-3 -indent-3" : undefined}>
                    {line}
                  </p>
                ))}
              </div>
            </div>
          ) : null}
        </header>

        {/* 3. 코스: 누르면 코스 페이지 */}
        <section aria-labelledby="s-course" className="space-y-2">
          <h2 id="s-course" className={`font-semibold ${isUpcoming ? "text-lg" : "text-sm text-muted-foreground"}`}>
            {t("courses")} <span className="font-normal text-muted-foreground">· {t("asOfYear", { v0: latest.year })}</span>
          </h2>
          {courseState === "loading" ? (
            <Skeleton h={courseLines.length * 76} />
          ) : courseState === "error" ? (
            <AreaError what={t("courseWhat")} onRetry={() => retryServer("courses")} retrying={refreshing} />
          ) : courseState === "empty" || courseLines.length === 0 ? (
            <AreaEmpty title={t("courseEmpty")} />
          ) : (
            <ul className="divide-y rounded-lg border">
              {courseLines.map(({ course: c, density, climbs, cancelled }) => (
                <li key={c.id}>
                  <Link
                    href={coursePath(data.eventId, c.id)}
                    className={`flex w-full items-center gap-3 px-3 text-left hover:bg-muted/50 ${isUpcoming ? "py-4" : "py-3"}`}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-baseline gap-x-2">
                        <span className={`font-semibold ${isUpcoming ? "text-lg" : ""}`}>{c.name}</span>
                        {cancelled ? (
                          <span className="text-xs font-semibold text-muted-foreground">{t("cancelledYear", { v0: latest.year })}</span>
                        ) : null}
                      </span>
                      <span className="mt-0.5 flex flex-wrap gap-x-2 text-sm kf-num">
                        <span>{formatKm(c.distanceKm)}</span>
                        <span>↑{c.elevationM ? formatM(c.elevationM) : t("noInfo")}</span>
                        {density ? <span className="text-muted-foreground">{density.toFixed(1)}m/km</span> : null}
                      </span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground kf-num">
                        <span>{climbs != null ? t("climbCount", { v0: climbs }) : t("climbsUnknown")}</span>
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-0.5 text-sm text-muted-foreground">
                      {t("courseLink")}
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
              {t("findTitle")}
            </h2>
            <form onSubmit={submit} className="space-y-3">
              {latest.courses.length > 1 ? (
                <div className="flex flex-wrap gap-1" role="radiogroup" aria-label={t("courseAria")}>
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
                  {t("yearAria")}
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
                  {t("timeLabel")}
                </label>
                <input
                  id="find-time"
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder={t("timePlaceholder")}
                  value={timeInput}
                  onChange={(e) => setTimeInput(e.target.value)}
                  aria-invalid={inputError ? true : undefined}
                  aria-describedby={inputError ? "find-time-error" : undefined}
                  className="h-10 min-w-0 flex-1 rounded-md border bg-background px-3 text-base sm:text-sm kf-num"
                />
              </div>
              {komOnly ? (
                <p className="text-sm text-muted-foreground">{t("komOnly")}</p>
              ) : komAvailable ? (
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-md border p-0.5" role="radiogroup" aria-label={t("scopeAria")}>
                    {(
                      [
                        ["full", t("scopeFull")],
                        ["kom", "KOM"],
                      ] as const
                    ).map(([value, label]) => (
                      <button
                        key={value}
                        type="button"
                        role="radio"
                        aria-checked={findScope === value}
                        onClick={() => setScope(value)}
                        className={`h-8 rounded px-3 text-sm ${findScope === value ? "bg-muted font-semibold" : "text-muted-foreground"}`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <span className="text-xs text-muted-foreground">{findScope === "kom" ? t("scopeKomHelp") : t("scopeFullHelp")}</span>
                </div>
              ) : null}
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
                {navigating ? t("submitting") : t("submit")}
              </button>
            </form>
          </section>
        ) : null}

        {/* 5. 완주 분포: 모든 종목을 한 번에, 종목마다 한 줄.
            최신 에디션이 예정이어도 지난 해 기록(recordYears)이 있으면 보여준다. 기록이 없으면 distEdition이 비어 숨는다 */}
        {distEdition ? (
          <Section
            id="s-dist"
            title={distKom ? t("distTitleKom") : t("distTitle")}
            aside={
              <ScrollRow role="tablist" aria-label={t("yearAria")} selectedKey={distEdition.year}>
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
              kom={distKom}
              devState={stateFor("dist")}
              clearDev={() => clear("dist")}
              courseCount={many ? "3" : dev.courseCount}
              reducedMotion={dev.reducedMotion}
            />
          </Section>
        ) : null}

        {/* 6. 연도별 비교. 한 해뿐이면 그해 참가 인원 표, 자료가 없으면 숨김 */}
        {trendYears.length === 0 && trendState === "normal" ? null : singleYear != null && trendState === "normal" ? (
          <Section id="s-trend" title={t("participantsTitle", { v0: singleYear })}>
            <SingleYearTable year={singleYear} rows={singleYearRows} />
          </Section>
        ) : (
        <Section
          id="s-trend"
          title={t("trendTitle")}
          aside={
            latest.courses.length > 1 ? (
              <div className="flex gap-1" role="radiogroup" aria-label={t("courseAria")}>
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
            <AreaError what={t("trendWhat")} onRetry={() => retryServer("trend")} retrying={refreshing} />
          ) : trendState === "empty" || trendCells.length === 0 ? (
            <AreaEmpty title={t("trendEmpty")} />
          ) : (
            <TrendChart cells={trendCells} color={`var(--kf-course-${Math.min(trendIndex, 2)})`} />
          )}
        </Section>
        )}

        {/* 7. 반응 */}
        <Section id="s-react" title={t("reactTitle")}>
          <ReactionBar state={reactions} />
        </Section>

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
