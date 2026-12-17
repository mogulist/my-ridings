"use client";

import { useMemo, useState } from "react";
import type { TrendCell } from "../_lib/load-preview-data";
import { ReactionButtons } from "@/components/reaction-buttons";
import type { PreviewData } from "../_lib/load-preview-data";
import { daysUntil, formatDateKo, formatKm, formatM, msToDigit, parseFinishTime } from "../_lib/format";
import { CourseDetail, FakeDataNotice } from "./CourseDetail";
import { DEFAULT_DEV, DevStateSwitch, stateFor, type DevSettings } from "./DevStateSwitch";
import { ResultsSection } from "./ResultsSection";
import { TrendChart } from "./TrendChart";

const STATUS_LABEL: Record<string, string> = {
  upcoming: "예정",
  completed: "완료",
  cancelled: "취소",
  ready: "준비 중",
  preparing: "준비 중",
  not_collected: "기록 미공개",
};

function Section({ id, title, children, aside }: { id: string; title: string; children: React.ReactNode; aside?: React.ReactNode }) {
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

function SkeletonBlock({ h }: { h: number }) {
  return <div className="animate-pulse rounded-md bg-muted" style={{ height: h }} aria-busy="true" aria-label="불러오는 중" />;
}

function AreaError({ what }: { what: string }) {
  return (
    <div className="rounded-md border border-dashed p-4" role="alert">
      <p className="font-semibold">{what}를 불러오지 못했어요</p>
      <p className="mt-1 text-sm text-muted-foreground">이 영역만 실패했고, 다른 정보는 그대로 볼 수 있어요.</p>
      <button type="button" className="mt-3 h-11 rounded-md border px-4 text-sm font-semibold">
        다시 시도
      </button>
    </div>
  );
}

export function PreviewEventPage({ data }: { data: PreviewData }) {
  const [dev, setDev] = useState<DevSettings>(DEFAULT_DEV);
  const latest = data.editions[0];
  const [courseId, setCourseId] = useState(latest.courses[0]?.id);
  const course = latest.courses.find((c) => c.id === courseId) ?? latest.courses[0];
  const trend = useMemo<TrendCell[]>(() => data.trend[course.id] ?? [], [data.trend, course.id]);

  // 결과 기본 연도: 이 코스의 기록이 있는 가장 최근 연도
  const defaultYear = useMemo(() => {
    const ok = [...trend].reverse().find((c) => !c.cancelled && c.finishers != null);
    return ok?.year ?? latest.year;
  }, [trend, latest.year]);
  const [yearByCourse, setYearByCourse] = useState<Record<string, number>>({});
  const resultYear = yearByCourse[course.id] ?? defaultYear;

  const [timeInput, setTimeInput] = useState("");
  const [myMs, setMyMs] = useState<number | null>(null);
  const [inputError, setInputError] = useState<string | null>(null);

  const isUpcoming = dev.upcoming || latest.status === "upcoming";
  const status = dev.upcoming ? "upcoming" : latest.status;
  const dDay = daysUntil(latest.date, new Date());
  const profile = data.profiles[course.id];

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

  const submitTime = (e: React.FormEvent) => {
    e.preventDefault();
    if (!timeInput.trim()) {
      setMyMs(null);
      setInputError(null);
      return;
    }
    const ms = parseFinishTime(timeInput);
    if (ms == null) {
      setInputError("5:30:00처럼 시:분:초로 넣어 주세요");
      return;
    }
    setInputError(null);
    setMyMs(ms);
    // 기록을 넣으면 공유 카드가 보이게 내려 준다 (카드가 이미 다 보이면 움직이지 않음)
    window.setTimeout(() => {
      const reduce = dev.reducedMotion || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      document
        .getElementById("my-record-card")
        ?.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" });
    }, 120);
  };

  // ── 영역들 ──────────────────────────────────────────────
  const summary = (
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
          <span className="font-semibold kf-num">{dDay === 0 ? "D-Day" : `D-${dDay}`}</span>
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
    </header>
  );

  const notice = latest.notice ? (
    <div className="border-l-4 border-foreground bg-muted/60 px-3 py-2 text-sm" role="note">
      <strong className="mr-1">{latest.year} 공지</strong>
      {latest.notice}
    </div>
  ) : null;

  const single = courseLines.length === 1;
  const coursePicker = (
    <section aria-labelledby="s-course" className="space-y-2">
      <h2 id="s-course" className="text-sm font-semibold text-muted-foreground">
        {single ? "코스" : `코스 ${courseLines.length}개`} <span className="font-normal">· {latest.year}년 기준</span>
      </h2>
      <div
        role={single ? undefined : "radiogroup"}
        aria-labelledby={single ? undefined : "s-course"}
        className="divide-y rounded-lg border"
      >
        {courseLines.map(({ course: c, density, climbs, supplies, cancelled }) => {
          const selected = c.id === course.id;
          const Row = single ? "div" : "button";
          return (
            <Row
              key={c.id}
              {...(single
                ? {}
                : { type: "button" as const, role: "radio", "aria-checked": selected, onClick: () => setCourseId(c.id) })}
              className={`flex w-full items-center gap-3 px-3 py-3 text-left ${selected && !single ? "bg-muted/60" : ""}`}
            >
              {single ? null : (
                <span
                  className={`flex size-5 shrink-0 items-center justify-center rounded-full border-2 ${
                    selected ? "border-foreground" : "border-muted-foreground/50"
                  }`}
                  aria-hidden="true"
                >
                  {selected ? <span className="size-2.5 rounded-full bg-foreground" /> : null}
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-baseline gap-x-2">
                  <span className="font-semibold">{c.name}</span>
                  {cancelled ? <span className="text-xs font-semibold text-muted-foreground">{latest.year} 취소</span> : null}
                </span>
                <span className="mt-0.5 flex flex-wrap gap-x-2 text-sm kf-num">
                  <span>{formatKm(c.distanceKm)}</span>
                  <span>↑{c.elevationM ? formatM(c.elevationM) : "정보 없음"}</span>
                  <span className="text-muted-foreground">{density ? `${density.toFixed(1)}m/km` : ""}</span>
                </span>
                <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground kf-num">
                  <span>오르막 {climbs ?? "정보 없음"}{climbs != null ? "곳" : ""}</span>
                  <span>
                    보급 {supplies ?? "정보 없음"}
                    {supplies != null ? "곳" : ""}
                  </span>
                  {supplies != null ? <span className="kf-fake-tag">보급 수는 예시</span> : null}
                </span>
              </span>
            </Row>
          );
        })}
      </div>
      {single ? null : (
        <p className="text-xs text-muted-foreground">코스를 고르면 아래 결과와 코스 상세가 그 코스로 바뀌어요.</p>
      )}
    </section>
  );

  const myRecord = (
    <section aria-labelledby="s-mine" className="space-y-2">
      <h2 id="s-mine" className="text-sm font-semibold text-muted-foreground">
        내 기록 찾기 <span className="font-normal">· {course.name} {resultYear}</span>
      </h2>
      <form onSubmit={submitTime} className="flex gap-2">
        <label htmlFor="my-time" className="sr-only">
          완주 시간 (시:분:초)
        </label>
        <input
          id="my-time"
          inputMode="numeric"
          autoComplete="off"
          placeholder="완주 시간 예: 5:30:00"
          value={timeInput}
          onChange={(e) => setTimeInput(e.target.value)}
          aria-invalid={inputError ? true : undefined}
          aria-describedby={inputError ? "my-time-error" : undefined}
          className="h-12 min-w-0 flex-1 rounded-md border bg-background px-3 text-lg kf-num"
        />
        <button
          type="submit"
          className="h-12 shrink-0 rounded-md px-5 font-semibold"
          style={{ background: "var(--kf-accent)", color: "var(--kf-on-accent)" }}
        >
          내 위치 보기
        </button>
      </form>
      {inputError ? (
        <p id="my-time-error" className="text-sm" role="alert">
          {inputError}
        </p>
      ) : null}
      {myMs != null ? (
        <p className="flex flex-wrap gap-x-3 text-sm">
          <a href={`/find-by-record/${data.eventId}/${course.id}/${resultYear}/${msToDigit(myMs)}`} className="underline underline-offset-4">
            기록 찾기 결과 화면에서 보기
          </a>
          <button type="button" className="text-muted-foreground underline underline-offset-4" onClick={() => { setMyMs(null); setTimeInput(""); }}>
            지우기
          </button>
        </p>
      ) : null}
    </section>
  );

  const resultsState = stateFor(dev, "results");
  const results = (
    <Section id="s-results" title={`${resultYear} 결과 · ${course.name}`}>
      <ResultsSection
        eventName={data.name}
        eventId={data.eventId}
        course={course}
        editions={data.editions}
        trend={trend}
        year={resultYear}
        onYear={(y) => setYearByCourse((m) => ({ ...m, [course.id]: y }))}
        myMs={myMs}
        devState={resultsState}
        forceReducedMotion={dev.reducedMotion}
      />
    </Section>
  );

  const courseState = stateFor(dev, "course");
  const courseDetail = (
    <Section id="s-detail" title={`코스 상세 · ${course.name}`}>
      {courseState === "loading" ? (
        <div className="space-y-3">
          <SkeletonBlock h={240} />
          <SkeletonBlock h={120} />
        </div>
      ) : courseState === "error" ? (
        <AreaError what="코스 정보" />
      ) : courseState === "empty" || !profile ? (
        <div className="rounded-md border border-dashed p-4">
          <p className="font-semibold">코스 파일이 아직 없어요</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {formatKm(course.distanceKm)} · 상승 {course.elevationM ? formatM(course.elevationM) : "정보 없음"}. 고도 프로필은
            GPX가 올라오면 보입니다. 보급소 정보 준비 중.
          </p>
        </div>
      ) : (
        <CourseDetail profile={profile} announcedKm={course.distanceKm} forceMapFail={dev.mapFail} />
      )}
    </Section>
  );

  const trendState = stateFor(dev, "trend");
  const trendSection = (
    <Section id="s-trend" title={`연도별 비교 · ${course.name}`}>
      {trendState === "loading" ? (
        <SkeletonBlock h={180} />
      ) : trendState === "error" ? (
        <AreaError what="연도별 자료" />
      ) : trendState === "empty" || trend.length === 0 ? (
        <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">연도별 자료가 아직 없어요.</p>
      ) : (
        <TrendChart cells={trend} />
      )}
    </Section>
  );

  const reactions = (
    <Section id="s-react" title="이 대회">
      <ReactionButtons eventId={data.eventId} />
    </Section>
  );

  return (
    <main className="mx-auto w-full max-w-6xl px-4 pt-4 pb-28 lg:px-8">
      <div className="mb-4 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span className="rounded border px-1.5 py-0.5 font-semibold">시안</span>
        UI 지침 적용 시안입니다. 실제 대회 페이지와 별개입니다.
      </div>

      <div className="space-y-8">
        {/* 1~4: 휴대폰 첫 화면. 넓은 화면에서는 왼쪽 요약, 오른쪽 코스·기록 */}
        <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-12">
          <div className="space-y-4">
            {summary}
            {notice}
          </div>
          <div className="space-y-6">
            {coursePicker}
            {isUpcoming ? null : myRecord}
          </div>
        </div>

        {isUpcoming ? (
          <>
            {courseDetail}
            {trendSection}
          </>
        ) : (
          <>
            {results}
            {courseDetail}
            {trendSection}
          </>
        )}
        {reactions}

        <FakeDataNotice>표시가 붙은 값은 화면 확인용입니다. 나머지는 실제 데이터입니다.</FakeDataNotice>
      </div>

      <DevStateSwitch value={dev} onChange={setDev} />
    </main>
  );
}
