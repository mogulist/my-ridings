"use client";

import { ChevronLeft, ChevronRight, MapIcon, X } from "lucide-react";
import { useEffect, useMemo, useState, useTransition } from "react";
import { Link, useRouter } from "@/i18n/navigation";
import type { CourseProfile } from "../_lib/course-profile";
import { SUPPLY_KIND_LABEL } from "../_lib/fake-pois";
import { formatGrade, formatKm, formatM } from "../_lib/format";
import type { PreviewCourse } from "../_lib/load-preview-data";
import { AreaEmpty, AreaError, FakeDataNotice, PreviewFooterNote, Skeleton } from "./AreaState";
import { FAKE_COURSE, fakeOlderYears } from "../_lib/dev-fake";
import { DevStateSwitch, useDevMany, useDevState } from "./DevStateSwitch";
import { ElevationProfile } from "./ElevationProfile";
import { GradeLegend } from "./GradeLegend";
import { PreviewMap } from "./PreviewMap";
import { ScrollRow } from "./ScrollRow";

type Props = {
  eventId: string;
  eventName: string;
  course: PreviewCourse;
  courses: { id: string; name: string }[];
  /** 이 코스가 열린 연도들(최신이 먼저) */
  years: CourseYear[];
  selectedYear: number;
  isLatest: boolean;
  profile: CourseProfile | null;
};

export type CourseYear = {
  year: number;
  distanceKm: number;
  elevationM: number | null;
  cancelled: boolean;
  notice?: string;
  /** 바로 이전 대회 대비 코스가 바뀐 정도. 안 바뀌었으면 null */
  changed: { fromYear: number; dKm: number; dEle: number } | null;
};

const signed = (v: number, fmt: (n: number) => string) => `${v >= 0 ? "+" : "-"}${fmt(Math.abs(v))}`;

type Selection = { key: string; fromKm: number; toKm: number; title: string; detail: string };
type Stop = { km: number; name: string; eleM: number; kind: string; fake: boolean };

const CATEGORY_LABEL: Record<string, string> = { HC: "HC", "1": "1급", "2": "2급", "3": "3급", "4": "4급" };

function useIsDesktop() {
  const [desktop, setDesktop] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const update = () => setDesktop(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return desktop;
}

export function CoursePage({
  eventId,
  eventName,
  course,
  courses: realCourses,
  years: realYears,
  selectedYear,
  isLatest,
  profile: realProfile,
}: Props) {
  // 개발용 가짜 데이터: 세 번째 종목과 2016년부터의 연도(가장 오래된 해를 복사)
  const [many, setMany] = useDevMany();
  const courses = useMemo(
    () => (many && !realCourses.some((c) => c.id === FAKE_COURSE.id) ? [...realCourses, FAKE_COURSE] : realCourses),
    [many, realCourses],
  );
  const years = useMemo(() => {
    if (!many) return realYears;
    const oldest = realYears[realYears.length - 1];
    const extra = fakeOlderYears(realYears.map((y) => y.year)).map((year) => ({
      ...oldest,
      year,
      cancelled: false,
      notice: undefined,
      changed: null,
    }));
    return [...realYears, ...extra];
  }, [many, realYears]);
  const yearInfo = years.find((y) => y.year === selectedYear) ?? years[0];
  const yearQuery = isLatest ? "" : `?year=${selectedYear}`;
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const { dev, setDev, stateFor, clear } = useDevState();
  const isDesktop = useIsDesktop();
  const [tab, setTab] = useState<"climbs" | "stops">("climbs");
  const [selected, setSelected] = useState<Selection | null>(null);
  const [scrub, setScrub] = useState<number | null>(null);
  const [mapOpen, setMapOpen] = useState(false);

  const profileState = stateFor("profile");
  const poiState = stateFor("pois");
  // 개발 스위치 '빈 값'을 정상·보급소에 걸면 그 표시만 빠진다
  const profile = useMemo(
    () => (realProfile && poiState === "empty" ? { ...realProfile, summits: [], supplies: [] } : realProfile),
    [realProfile, poiState],
  );

  const stops = useMemo<Stop[]>(() => {
    if (!profile) return [];
    const eleAt = (km: number) => profile.ele[Math.min(profile.ele.length - 1, Math.round(km / 0.1))];
    return [
      { km: 0, name: "출발", eleM: profile.ele[0], kind: "", fake: false },
      ...profile.summits.map((s) => ({ km: s.km, name: s.name, eleM: s.eleM, kind: "고개 정상", fake: true })),
      ...profile.supplies.map((s) => ({
        km: s.km,
        name: s.name,
        eleM: eleAt(s.km),
        kind: `보급 · ${SUPPLY_KIND_LABEL[s.kind]}${s.cutoff ? ` · 컷오프 ${s.cutoff}` : ""}`,
        fake: true,
      })),
      { km: profile.totalKm, name: "결승", eleM: profile.ele[profile.ele.length - 1], kind: "", fake: false },
    ].sort((a, b) => a.km - b.km);
  }, [profile]);

  const gainBetween = (fromKm: number, toKm: number) => {
    if (!profile) return 0;
    const a = Math.round(fromKm / 0.1);
    const b = Math.min(profile.ele.length - 1, Math.round(toKm / 0.1));
    let gain = 0;
    for (let i = a + 1; i <= b; i++) {
      const d = profile.ele[i] - profile.ele[i - 1];
      if (d > 0) gain += d;
    }
    return gain;
  };

  const toggle = (sel: Selection) => setSelected((cur) => (cur?.key === sel.key ? null : sel));

  const retryProfile = () => {
    clear("profile");
    startRefresh(() => router.refresh());
  };

  const highlight: [number, number] | null = profile && scrub != null ? [profile.lat[scrub], profile.lng[scrub]] : null;
  const range = selected ? { fromKm: selected.fromKm, toKm: selected.toKm } : null;

  const map = profile ? (
    <PreviewMap
      lat={profile.lat}
      lng={profile.lng}
      highlight={highlight}
      range={range}
      forceFail={dev.mapFail}
      rideWithGpsUrl={profile.rideWithGpsUrl}
      stravaUrl={profile.stravaUrl}
    />
  ) : null;

  const infoLine = (
    <div className="flex min-h-11 items-center gap-2 py-1 text-sm kf-num" aria-live="polite">
      {scrub != null && profile ? (
        <>
          <span className="font-semibold">{formatKm(profile.km[scrub])}</span>
          <span>{formatM(profile.ele[scrub])}</span>
          <span>경사 {formatGrade(profile.grade[scrub])}</span>
        </>
      ) : selected ? (
        <>
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block font-semibold">{selected.title}</span>
            <span className="block text-xs text-muted-foreground">{selected.detail}</span>
          </span>
          <button
            type="button"
            onClick={() => setSelected(null)}
            className="-mr-2 flex size-9 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted"
            aria-label="선택 해제"
          >
            <X className="size-4" />
          </button>
        </>
      ) : (
        <span className="text-muted-foreground">
          {yearInfo.cancelled ? `${selectedYear} 취소 · 계획됐던 코스` : "아래 오르막이나 구간을 누르면 여기에 표시돼요"}
        </span>
      )}
    </div>
  );

  return (
    <main className="mx-auto w-full max-w-6xl px-4 pb-28">
      {/* 제목: 스크롤하면 올라간다 */}
      <div className="space-y-2 pt-3 pb-1">
        <Link href={`/preview/${eventId}`} className="-ml-1 inline-flex h-9 items-center gap-0.5 text-sm text-muted-foreground hover:text-foreground">
          <ChevronLeft className="size-4" aria-hidden />
          {eventName}
        </Link>
        <h1 className="text-2xl font-bold tracking-tight">{course.name} 코스</h1>
        {/* 종목: 제목 아래 밑줄 탭. 연도(칩)보다 한 단계 위. 넘치면 좌우로 민다 */}
        {courses.length > 1 ? (
          <ScrollRow as="nav" aria-label="종목" selectedKey={course.id} className="gap-4 border-b pb-0">
            {courses.map((c) => (
              <Link
                key={c.id}
                href={`/preview/${eventId}/course/${c.id}${yearQuery}`}
                aria-current={c.id === course.id ? "page" : undefined}
                className={`-mb-px flex h-10 shrink-0 items-center border-b-2 px-1 text-sm whitespace-nowrap ${
                  c.id === course.id
                    ? "border-foreground font-semibold text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                {c.name}
              </Link>
            ))}
          </ScrollRow>
        ) : null}
        {/* 연도: 코스와 보급소는 해마다 바뀔 수 있다. 최신이 먼저 */}
        {years.length > 1 ? (
          <ScrollRow as="nav" aria-label="연도" selectedKey={selectedYear}>
            {years.map((y, i) => {
              const sel = y.year === selectedYear;
              return (
                <Link
                  key={y.year}
                  href={`/preview/${eventId}/course/${course.id}${i === 0 ? "" : `?year=${y.year}`}`}
                  aria-current={sel ? "page" : undefined}
                  className={`flex h-9 shrink-0 items-center gap-1 rounded-md border px-3 text-sm kf-num ${
                    sel ? "border-foreground bg-foreground font-semibold text-background" : ""
                  }`}
                >
                  {y.year}
                  {y.cancelled || y.changed ? (
                    <span className={`text-xs font-normal ${sel ? "opacity-80" : "text-muted-foreground"}`}>
                      {y.cancelled ? "취소" : "코스 변경"}
                    </span>
                  ) : null}
                </Link>
              );
            })}
          </ScrollRow>
        ) : null}

        <p className="flex flex-wrap gap-x-2 text-sm text-muted-foreground kf-num">
          <span className="font-semibold text-foreground">{selectedYear}</span>
          <span className="text-foreground">{formatKm(yearInfo.distanceKm)}</span>
          <span className="text-foreground">↑{yearInfo.elevationM ? formatM(yearInfo.elevationM) : "정보 없음"}</span>
          {yearInfo.changed ? (
            <span>
              · {yearInfo.changed.fromYear} 대비 {signed(yearInfo.changed.dKm, (v) => formatKm(v))}, 상승{" "}
              {signed(yearInfo.changed.dEle, (v) => formatM(v))}
            </span>
          ) : null}
        </p>

        {/* 취소된 해: 공지를 먼저, 계획됐던 코스는 그 아래에 흐리게 */}
        {yearInfo.cancelled ? (
          <div className="border-l-4 border-foreground bg-muted/60 px-3 py-2 text-sm" role="note">
            <p className="font-semibold">
              {selectedYear} {course.name}는 취소되었습니다
            </p>
            {yearInfo.notice ? <p className="mt-0.5">{yearInfo.notice}</p> : null}
            <p className="mt-1 text-xs text-muted-foreground">아래는 그해 계획되었던 코스예요.</p>
          </div>
        ) : null}

        {/* 기준 연도: 그해 파일·정보가 없으면 무엇으로 대신했는지 적는다 */}
        {profile ? (
          <ul className="space-y-0.5 text-xs text-muted-foreground kf-num">
            <li>거리·상승고도는 주최측 발표 기준. 프로필·오르막·구간표는 GPX로 계산해 조금 다를 수 있어요.</li>
            <li>
              {profile.gpxYear === selectedYear
                ? `코스 파일: ${selectedYear}년 GPX`
                : `코스 파일: ${selectedYear}년 파일이 없어 ${profile.gpxYear}년 GPX로 표시해요. 그해 코스와 다를 수 있어요.`}
            </li>
            {profile.fixedRanges.length > 0 ? (
              <li>
                GPX 고도 오류 {profile.fixedRanges.length}곳을 앞뒤 값으로 메웠어요(
                {profile.fixedRanges.map((r) => `${r.fromKm}~${r.toKm}km`).join(", ")}, 프로필의 점선 상자).
              </li>
            ) : null}
            <li>
              {profile.supplyYear != null ? (
                <>
                  보급소: {profile.supplyYear}년 기준 <span className="kf-fake-tag">예시</span>
                </>
              ) : (
                `보급소: ${selectedYear}년 정보 없음`
              )}
            </li>
          </ul>
        ) : null}
      </div>

      {profileState === "loading" ? (
        <div className="space-y-3 pt-2">
          <Skeleton h={180} />
          <Skeleton h={44} />
          <Skeleton h={240} />
        </div>
      ) : profileState === "error" ? (
        <AreaError what="코스 정보" onRetry={retryProfile} retrying={refreshing} />
      ) : profileState === "empty" || !profile ? (
        <AreaEmpty title="코스 파일이 아직 없어요">
          {formatKm(course.distanceKm)} · 상승 {course.elevationM ? formatM(course.elevationM) : "정보 없음"}. 고도 프로필은 GPX가
          올라오면 보입니다.
        </AreaEmpty>
      ) : (
        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] lg:gap-8">
          <div>
            {/* 고도 프로필: 화면 위에 고정. 메뉴 바로 아래 */}
            <div className="sticky top-16 z-30 -mx-4 border-b bg-background px-4 pb-2 lg:mx-0 lg:px-0">
              {infoLine}
              <div className={yearInfo.cancelled ? "opacity-60" : undefined}>
                <ElevationProfile profile={profile} scrubIndex={scrub} onScrub={setScrub} range={range} compact />
              </div>
              <GradeLegend />
            </div>

            <div className="space-y-3 pt-3">
              {profile.summits.length === 0 && profile.supplies.length === 0 ? (
                <p className="text-sm text-muted-foreground">고개 정상·보급소 정보 준비 중. 프로필과 오르막은 GPX에서 계산했어요.</p>
              ) : profile.supplies.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {selectedYear}년 보급소 정보가 없어 프로필에 보급소를 표시하지 않았어요.
                </p>
              ) : (
                <FakeDataNotice>고개 이름과 보급소 위치·컷오프는 화면 확인용입니다.</FakeDataNotice>
              )}

              {/* 휴대폰: 지도는 접어 둔다 */}
              {!isDesktop ? (
                <div className="space-y-2">
                  <button
                    type="button"
                    aria-expanded={mapOpen}
                    onClick={() => setMapOpen((o) => !o)}
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-md border text-sm font-semibold"
                  >
                    <MapIcon className="size-4" aria-hidden />
                    {mapOpen ? "지도 접기" : "지도 보기"}
                  </button>
                  {mapOpen ? map : null}
                </div>
              ) : null}

              <div role="tablist" aria-label="코스 목록" className="grid grid-cols-2 rounded-md bg-muted p-1">
                {(
                  [
                    ["climbs", `오르막 ${profile.climbs.length}곳`],
                    ["stops", "구간표"],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    id={`tab-${id}`}
                    aria-selected={tab === id}
                    aria-controls={`panel-${id}`}
                    onClick={() => setTab(id)}
                    className={`h-10 rounded text-sm ${tab === id ? "bg-background font-semibold shadow-sm" : "text-muted-foreground"}`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {tab === "climbs" ? (
                <div role="tabpanel" id="panel-climbs" aria-labelledby="tab-climbs" className="space-y-2">
                  <p className="text-xs text-muted-foreground">
                    GPX에서 계산. 등급은 Strava 기준: 길이(m) × 평균 경사(%)가 8,000 초과 4급, 16,000 3급, 32,000 2급, 64,000 1급,
                    80,000 HC.
                  </p>
                  {profile.climbs.length === 0 ? (
                    <p className="text-sm text-muted-foreground">4급 이상 오르막이 없습니다.</p>
                  ) : (
                    <ul className="divide-y rounded-lg border kf-num">
                      {profile.climbs.map((c, i) => {
                        const key = `climb-${c.startKm}`;
                        const sel = selected?.key === key;
                        return (
                          <li key={key}>
                            <button
                              type="button"
                              aria-pressed={sel}
                              onClick={() =>
                                toggle({
                                  key,
                                  fromKm: c.startKm,
                                  toKm: c.endKm,
                                  title: `오르막 ${i + 1} (${CATEGORY_LABEL[c.category]})`,
                                  detail: `${c.startKm.toFixed(1)}~${c.endKm.toFixed(1)}km · ${formatKm(c.lengthKm)} · ${formatGrade(c.avgGrade)} · +${formatM(c.gainM)}`,
                                })
                              }
                              className={`grid min-h-14 w-full grid-cols-[2.75rem_minmax(0,1fr)_auto] items-center gap-x-3 border-l-4 px-3 py-2 text-left text-sm ${
                                sel ? "border-foreground bg-muted" : "border-transparent hover:bg-muted/50"
                              }`}
                            >
                              <span className="rounded border px-1.5 py-0.5 text-center text-xs font-semibold">
                                {CATEGORY_LABEL[c.category]}
                              </span>
                              <span className="min-w-0">
                                <span className="block font-semibold">
                                  {c.startKm.toFixed(1)}~{c.endKm.toFixed(1)}km
                                </span>
                                <span className="block text-xs text-muted-foreground">
                                  꼭대기 {formatM(c.topEleM)}
                                </span>
                              </span>
                              <span className="text-right">
                                <span className="block">
                                  {formatKm(c.lengthKm)} · {formatGrade(c.avgGrade)}
                                </span>
                                <span className="block text-xs text-muted-foreground">+{formatM(c.gainM)}</span>
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              ) : (
                <div role="tabpanel" id="panel-stops" aria-labelledby="tab-stops" className="space-y-2">
                  <p className="text-xs text-muted-foreground">출발부터 결승까지 고개 정상과 보급소를 km 순으로. 줄을 누르면 다음 지점까지가 표시돼요.</p>
                  <ul className="divide-y rounded-lg border kf-num">
                    {stops.map((s, i) => {
                      const next = stops[i + 1];
                      const key = `stop-${s.km}-${s.name}`;
                      const sel = selected?.key === key;
                      const gain = next ? gainBetween(s.km, next.km) : 0;
                      const body = (
                        <>
                          <span className="font-semibold">{s.km.toFixed(1)}</span>
                          <span className="min-w-0">
                            <span className="flex flex-wrap items-center gap-1">
                              <span className="font-semibold">{s.name}</span>
                              {s.fake ? <span className="kf-fake-tag">예시</span> : null}
                            </span>
                            {s.kind ? <span className="block text-xs text-muted-foreground">{s.kind}</span> : null}
                          </span>
                          <span className="text-right">
                            <span className="block">{formatM(s.eleM)}</span>
                            {next ? (
                              <span className="block text-xs text-muted-foreground">
                                다음까지 {formatKm(next.km - s.km)} · +{formatM(gain)}
                              </span>
                            ) : null}
                          </span>
                        </>
                      );
                      const cls = `grid min-h-14 w-full grid-cols-[3rem_minmax(0,1fr)_auto] items-center gap-x-3 border-l-4 px-3 py-2 text-left text-sm`;
                      return (
                        <li key={key}>
                          {next ? (
                            <button
                              type="button"
                              aria-pressed={sel}
                              onClick={() =>
                                toggle({
                                  key,
                                  fromKm: s.km,
                                  toKm: next.km,
                                  title: `${s.name} → ${next.name}`,
                                  detail: `${s.km.toFixed(1)}~${next.km.toFixed(1)}km · ${formatKm(next.km - s.km)} · +${formatM(gain)}`,
                                })
                              }
                              className={`${cls} ${sel ? "border-foreground bg-muted" : "border-transparent hover:bg-muted/50"}`}
                            >
                              {body}
                            </button>
                          ) : (
                            <div className={`${cls} border-transparent`}>{body}</div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              <nav aria-label="다음으로" className="divide-y rounded-lg border">
                {[
                  [`/preview/${eventId}`, `${eventName} 대회 페이지`],
                  ...(isLatest ? [] : [[`/preview/${eventId}/course/${course.id}`, `${course.name} 최신 코스 (${years[0].year})`]]),
                  [`/preview/${eventId}#find`, "내 기록 찾기"],
                ].map(([href, label]) => (
                  <Link key={href} href={href} className="flex min-h-12 items-center justify-between px-3 hover:bg-muted/50">
                    <span className="font-semibold">{label}</span>
                    <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
                  </Link>
                ))}
              </nav>
              <PreviewFooterNote />
            </div>
          </div>

          {/* 데스크톱: 지도는 오른쪽 열 */}
          {isDesktop ? (
            <aside className="pt-2">
              <div className="sticky top-20">{map}</div>
            </aside>
          ) : null}
        </div>
      )}

      <DevStateSwitch
        value={dev}
        onChange={setDev}
        areas={[
          ["profile", "고도 프로필·목록"],
          ["pois", "정상·보급소 (빈 값만)"],
        ]}
        options={{ mapFail: true }}
        many={{ value: many, onChange: setMany }}
      />
    </main>
  );
}
