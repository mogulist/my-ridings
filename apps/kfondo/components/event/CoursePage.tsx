"use client";

import { ChevronLeft, ChevronRight, GripHorizontal, MapIcon, Mountain, Rows2, Spline, Timer, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { Link, useRouter } from "@/i18n/navigation";
import type { CourseProfile } from "@/lib/event/course-profile";
import { formatGrade, formatKm, formatM } from "@/lib/event/format";
import { autoEnds, POINT_COLOR, SEGMENT_COLOR } from "@/lib/event/point-style";
import type { MapMarker, MapPath } from "@/components/NaverMap";
import type { EventCourse } from "@/lib/event/load-event-data";
import { coursePath, eventPath } from "@/lib/event/routes";
import { AreaEmpty, AreaError, FakeDataNotice, Skeleton } from "./AreaState";
import { FAKE_COURSE, fakeOlderYears } from "@/lib/event/dev-fake";
import { DevStateSwitch, useDevMany, useDevState } from "./DevStateSwitch";
import { ElevationProfile } from "./ElevationProfile";
import { GradeLegend } from "./GradeLegend";
import { CourseMap } from "./CourseMap";
import { ScrollRow } from "./ScrollRow";

type Props = {
  eventId: string;
  eventName: string;
  course: EventCourse;
  /** 종목 탭. years: 그 종목이 열린 연도(없는 해를 고르면 최신으로) */
  courses: { id: string; name: string; years?: number[] }[];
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

type Selection = {
  key: string;
  fromKm: number;
  toKm: number;
  title: string;
  detail: string;
};
type Stop = {
  km: number;
  name: string;
  eleM: number;
  kind: string;
  fake: boolean;
};

/**
 * 고정 프로필이 화면 위에 붙었는지. 붙으면 휴대폰에서 버튼 줄 뒤를 바탕색으로 덮어
 * 그 아래로 지나가는 목록이 버튼 사이로 비치지 않게 한다.
 */
function useStuck() {
  const sentinel = useRef<HTMLDivElement>(null);
  const sticky = useRef<HTMLDivElement>(null);
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    let frame = 0;
    const check = () => {
      frame = 0;
      const a = sentinel.current?.getBoundingClientRect();
      const b = sticky.current?.getBoundingClientRect();
      if (a && b) setStuck(a.top < b.top - 0.5);
    };
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(check);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);
  return { sentinel, sticky, stuck };
}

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

/** 위에 고정해 둘 것: 고도 프로필, 지도, 또는 둘 다 */
type ViewMode = "profile" | "map" | "both";
const VIEW_MODES: ViewMode[] = ["profile", "map", "both"];

/**
 * 고른 보기를 브라우저에 기억한다. 휴대폰과 데스크톱은 따로 기억하고,
 * 처음에는 휴대폰은 프로필만, 데스크톱은 둘 다 보여 준다.
 */
function useViewMode(isDesktop: boolean) {
  const key = isDesktop ? "kf-course-view-desktop" : "kf-course-view-mobile";
  const fallback: ViewMode = isDesktop ? "both" : "profile";
  const stored = useSyncExternalStore(subscribeView, () => readView(key), () => null);
  const view = stored ?? fallback;
  const setView = (mode: ViewMode) => {
    try {
      window.localStorage.setItem(key, mode);
    } catch {
      // 저장하지 못하면 바뀌지 않는다(사생활 보호 모드 등 드문 경우)
    }
    window.dispatchEvent(new Event(VIEW_EVENT));
  };
  return [view, setView] as const;
}

const VIEW_EVENT = "kf-course-view";

/** 데스크톱 지도 높이(px) 한계 */
const MAP_MIN_H = 160;
const mapMaxH = () => Math.round(window.innerHeight * 0.75);
const clampMapH = (h: number) => Math.round(Math.min(mapMaxH(), Math.max(MAP_MIN_H, h)));

/** 데스크톱에서 사용자가 정한 지도 높이. 보기(지도만·둘 다)마다 따로 기억한다. null이면 기본 높이 */
function useMapHeight(view: ViewMode) {
  const key = `kf-course-map-h-${view}`;
  const stored = useSyncExternalStore(
    subscribeView,
    () => {
      try {
        const n = Number(window.localStorage.getItem(key));
        return n > 0 ? n : null;
      } catch {
        return null;
      }
    },
    () => null,
  );
  const save = (h: number | null) => {
    try {
      if (h == null) window.localStorage.removeItem(key);
      else window.localStorage.setItem(key, String(h));
    } catch {
      // 저장하지 못하면 이번 끌기만 반영되지 않는다
    }
    window.dispatchEvent(new Event(VIEW_EVENT));
  };
  return [stored, save] as const;
}

/**
 * 지도 아래 손잡이. 끌거나 위아래 화살표로 지도 높이를 바꾸고, 두 번 누르면 처음 높이로 돌아간다.
 * 끄는 동안은 onDrag로 화면만 바꾸고, 놓을 때 onCommit으로 저장한다.
 */
function MapResizeHandle({
  label,
  currentHeight,
  onDrag,
  onCommit,
}: {
  label: string;
  currentHeight: () => number;
  onDrag: (h: number) => void;
  onCommit: (h: number | null) => void;
}) {
  const drag = useRef<{ y: number; h: number; last: number } | null>(null);
  return (
    <div
      role="separator"
      aria-orientation="horizontal"
      aria-label={label}
      title={label}
      tabIndex={0}
      onPointerDown={(e) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        const h = currentHeight();
        drag.current = { y: e.clientY, h, last: h };
      }}
      onPointerMove={(e) => {
        if (!drag.current) return;
        const h = clampMapH(drag.current.h + e.clientY - drag.current.y);
        drag.current.last = h;
        onDrag(h);
      }}
      onPointerUp={() => {
        if (drag.current && drag.current.last !== drag.current.h) onCommit(drag.current.last);
        drag.current = null;
      }}
      onPointerCancel={() => {
        drag.current = null;
        onCommit(clampMapH(currentHeight()));
      }}
      onDoubleClick={() => onCommit(null)}
      onKeyDown={(e) => {
        if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
        e.preventDefault();
        onCommit(clampMapH(currentHeight() + (e.key === "ArrowDown" ? 24 : -24)));
      }}
      className="group flex h-4 cursor-row-resize touch-none select-none items-center justify-center rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
    >
      <GripHorizontal className="size-4 text-muted-foreground group-hover:text-foreground" aria-hidden />
    </div>
  );
}
function subscribeView(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(VIEW_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(VIEW_EVENT, onChange);
  };
}
function readView(key: string): ViewMode | null {
  try {
    const v = window.localStorage.getItem(key);
    return v && (VIEW_MODES as string[]).includes(v) ? (v as ViewMode) : null;
  } catch {
    return null;
  }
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
  const t = useTranslations("eventUi.course");
  const tp = useTranslations("eventUi.profile");
  // 종류 이름은 키를 조합해 찾는다
  const tk = useCallback((key: string) => tp(key as Parameters<typeof tp>[0]), [tp]);
  const cat = (c: string) => (c === "HC" ? "HC" : t("category", { v0: c }));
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
  // 다른 종목으로 갈 때 같은 연도를 유지한다. 그 종목에 그해가 없으면 최신 코스로
  const courseHref = (c: Props["courses"][number]) =>
    coursePath(eventId, c.id, !isLatest && (!c.years || c.years.includes(selectedYear)) ? selectedYear : undefined);
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const { dev, setDev, stateFor, clear } = useDevState();
  const isDesktop = useIsDesktop();
  const [tab, setTab] = useState<"climbs" | "stops">("climbs");
  const [selected, setSelected] = useState<Selection | null>(null);
  const [scrub, setScrub] = useState<number | null>(null);
  const [view, setView] = useViewMode(isDesktop);
  const [savedMapH, saveMapH] = useMapHeight(view);
  // 끄는 동안의 높이. 놓으면 저장한 값으로 돌아간다
  const [dragMapH, setDragMapH] = useState<number | null>(null);
  const mapBox = useRef<HTMLDivElement>(null);
  const mapH = isDesktop ? (dragMapH ?? savedMapH ?? undefined) : undefined;
  const { sentinel, sticky, stuck } = useStuck();

  const profileState = stateFor("profile");
  const poiState = stateFor("pois");
  // 개발 스위치 '빈 값'을 정상·보급소에 걸면 그 표시만 빠진다
  const profile = useMemo(
    () =>
      realProfile && poiState === "empty"
        ? {
            ...realProfile,
            summits: [],
            supplies: [],
            points: [],
            segments: [],
          }
        : realProfile,
    [realProfile, poiState],
  );

  const stops = useMemo<Stop[]>(() => {
    if (!profile) return [];
    const eleAt = (km: number) => profile.ele[Math.min(profile.ele.length - 1, Math.round(km / 0.1))];
    // 직접 넣은 출발·도착 지점이 있으면 그 km와 이름을 쓴다
    const manualStart = profile.points.find((p) => p.kind === "start");
    const manualFinish = profile.points.find((p) => p.kind === "finish");
    const startKm = manualStart?.km ?? 0;
    const finishKm = manualFinish?.km ?? profile.totalKm;
    return [
      {
        km: startKm,
        name: manualStart?.name || t("start"),
        eleM: eleAt(startKm),
        kind: "",
        fake: false,
      },
      ...profile.points
        .filter((p) => p.kind !== "start" && p.kind !== "finish")
        .map((p) => ({
          km: p.km,
          name: p.name || tk(`pointKind.${p.kind}`),
          eleM: eleAt(p.km),
          kind: [
            p.name ? tk(`pointKind.${p.kind}`) : null,
            p.cutoff ? tp("cutoff", { v0: p.cutoff }) : null,
            p.note ?? null,
          ]
            .filter(Boolean)
            .join(" · "),
          fake: false,
        })),
      ...profile.summits.map((s) => ({
        km: s.km,
        name: s.name,
        eleM: s.eleM,
        kind: t("summit"),
        fake: s.isFake,
      })),
      ...profile.supplies.map((s) => ({
        km: s.km,
        name: [tp("aidNumber", { v0: s.number }), s.name].filter(Boolean).join(" · "),
        eleM: eleAt(s.km),
        kind: [
          t("supply"),
          s.kind ? tp(`supplyKind.${s.kind}`) : null,
          s.cutoff ? tp("cutoff", { v0: s.cutoff }) : null,
          s.note ?? null,
        ]
          .filter(Boolean)
          .join(" · "),
        fake: s.isFake,
      })),
      {
        km: finishKm,
        name: manualFinish?.name || t("finish"),
        eleM: eleAt(finishKm),
        kind: "",
        fake: false,
      },
    ].sort((a, b) => a.km - b.km);
  }, [profile, t, tp, tk]);

  // 지도 표시: GPX 처음·끝의 출발·도착(직접 넣은 것이 있으면 그것), 보급소, 다른 지점, 구간 색칠
  const mapMarkers = useMemo<MapMarker[]>(() => {
    if (!profile) return [];
    const at = (km: number): [number, number] => {
      const i = Math.max(0, Math.min(profile.lat.length - 1, Math.round(km / 0.1)));
      return [profile.lat[i], profile.lng[i]];
    };
    const has = (k: string) => profile.points.some((p) => p.kind === k);
    const ends = autoEnds(profile.lat, profile.lng, has("start"), has("finish")).map((e) => ({
      key: `auto-${e.kind}`,
      position: e.position,
      text: e.kind === "both" ? tp("startFinish") : tk(`pointKind.${e.kind}`),
      color: POINT_COLOR.start,
      priority: 0,
      zIndex: 10,
    }));
    const supplies = profile.supplies.map((s) => ({
      key: `s-${s.id}`,
      position: at(s.km),
      text: tp("aidShort", { v0: s.number }),
      color: POINT_COLOR.aid,
      title: `${[tp("aidNumber", { v0: s.number }), s.name].filter(Boolean).join(" · ")} ${s.km}km`,
      priority: 1,
      zIndex: 30,
    }));
    const points = profile.points.map((p) => ({
      key: `p-${p.id}`,
      position: at(p.km),
      text: tk(`pointKind.${p.kind}`),
      color: POINT_COLOR[p.kind],
      title: `${[tk(`pointKind.${p.kind}`), p.name].filter(Boolean).join(" · ")} ${p.km}km`,
      priority: 2,
      zIndex: 20,
    }));
    return [...ends, ...points, ...supplies];
  }, [profile, tp, tk]);

  const mapPaths = useMemo<MapPath[]>(() => {
    if (!profile) return [];
    return profile.segments.map((g) => {
      const a = Math.max(0, Math.round(g.fromKm / 0.1));
      const b = Math.min(profile.lat.length - 1, Math.round(g.toKm / 0.1));
      const path: [number, number][] = [];
      for (let i = a; i <= b; i++) path.push([profile.lat[i], profile.lng[i]]);
      return { key: g.id, path, color: SEGMENT_COLOR[g.kind] };
    });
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
    <CourseMap
      height={mapH}
      heightClass={
        isDesktop ? (view === "map" ? "h-[min(30rem,50vh)]" : "h-[min(22rem,30vh)]") : view === "map" ? "h-56" : "h-48"
      }
      lat={profile.lat}
      lng={profile.lng}
      highlight={highlight}
      range={range}
      forceFail={dev.mapFail}
      rideWithGpsUrl={profile.rideWithGpsUrl}
      stravaUrl={profile.stravaUrl}
      markers={mapMarkers}
      paths={mapPaths}
    />
  ) : null;

  // 휴대폰: 고른 것·짚은 곳은 위쪽 버튼 사이 캡슐에 한 줄로 보여 고정 영역 높이를 아낀다
  const capsuleLine =
    scrub != null && profile ? (
      <span className="truncate">
        <span className="font-semibold">{formatKm(profile.km[scrub])}</span> · {formatM(profile.ele[scrub])} ·{" "}
        {t("grade", { v0: formatGrade(profile.grade[scrub]) })}
      </span>
    ) : selected ? (
      <span className="truncate">
        <span className="font-semibold">{selected.title}</span>{" "}
        <span className="text-xs opacity-80">{selected.detail}</span>
      </span>
    ) : null;

  const infoLine = (
    <div className="flex min-h-11 items-center gap-2 py-1 text-sm kf-num" aria-live="polite">
      {scrub != null && profile ? (
        <>
          <span className="font-semibold">{formatKm(profile.km[scrub])}</span>
          <span>{formatM(profile.ele[scrub])}</span>
          <span>{t("grade", { v0: formatGrade(profile.grade[scrub]) })}</span>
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
            aria-label={t("clearSelection")}
          >
            <X className="size-4" />
          </button>
        </>
      ) : (
        <span className="text-muted-foreground">
          {yearInfo.cancelled ? t("cancelledPlanned", { v0: selectedYear }) : t("infoHint")}
        </span>
      )}
    </div>
  );

  return (
    <main className="mx-auto w-full max-w-6xl px-4 pb-28">
      {/* 제목: 스크롤하면 올라간다. "‹ 대회명"은 데스크톱에서만(휴대폰은 위쪽 뒤로 버튼) */}
      <div className="space-y-2 pt-3 pb-1">
        <Link
          href={eventPath(eventId)}
          className="-ml-1 hidden h-9 items-center md:inline-flex gap-0.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ChevronLeft className="size-4" aria-hidden />
          {eventName}
        </Link>
        <h1 id="page-title" className="text-2xl font-bold tracking-tight">
          {t("title", { v0: course.name })}
        </h1>
        {/* 종목: 제목 아래 밑줄 탭. 연도(칩)보다 한 단계 위. 넘치면 좌우로 민다 */}
        {courses.length > 1 ? (
          <ScrollRow as="nav" aria-label={t("courseAria")} selectedKey={course.id} className="gap-4 border-b pb-0">
            {courses.map((c) => (
              <Link
                key={c.id}
                href={courseHref(c)}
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
          <ScrollRow as="nav" aria-label={t("yearAria")} selectedKey={selectedYear}>
            {years.map((y, i) => {
              const sel = y.year === selectedYear;
              return (
                <Link
                  key={y.year}
                  href={coursePath(eventId, course.id, i === 0 ? undefined : y.year)}
                  aria-current={sel ? "page" : undefined}
                  className={`flex h-9 shrink-0 items-center gap-1 rounded-md border px-3 text-sm kf-num ${
                    sel ? "border-foreground bg-foreground font-semibold text-background" : ""
                  }`}
                >
                  {y.year}
                  {y.cancelled || y.changed ? (
                    <span className={`text-xs font-normal ${sel ? "opacity-80" : "text-muted-foreground"}`}>
                      {y.cancelled ? t("cancelled") : t("changed")}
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
          <span className="text-foreground">↑{yearInfo.elevationM ? formatM(yearInfo.elevationM) : t("noInfo")}</span>
          {yearInfo.changed ? (
            <span>
              ·{" "}
              {t("changedFrom", {
                v0: yearInfo.changed.fromYear,
                v1: signed(yearInfo.changed.dKm, (v) => formatKm(v)),
                v2: signed(yearInfo.changed.dEle, (v) => formatM(v)),
              })}
            </span>
          ) : null}
        </p>

        {/* 취소된 해: 공지를 먼저, 계획됐던 코스는 그 아래에 흐리게 */}
        {yearInfo.cancelled ? (
          <div className="border-l-4 border-foreground bg-muted/60 px-3 py-2 text-sm" role="note">
            <p className="font-semibold">{t("cancelledTitle", { v0: selectedYear, v1: course.name })}</p>
            {yearInfo.notice ? <p className="mt-0.5">{yearInfo.notice}</p> : null}
            <p className="mt-1 text-xs text-muted-foreground">{t("cancelledBelow")}</p>
          </div>
        ) : null}

        {/* 기준 연도: 그해 파일·정보가 없으면 무엇으로 대신했는지 적는다 */}
        {profile ? (
          <ul className="space-y-0.5 text-xs text-muted-foreground kf-num">
            <li>{t("officialNote")}</li>
            <li>
              {profile.gpxYear === selectedYear
                ? t("gpxSame", { v0: selectedYear })
                : t("gpxOther", { v0: selectedYear, v1: profile.gpxYear })}
            </li>
            {profile.fixedRanges.length > 0 ? (
              <li>
                {t("gpxFixed", {
                  v0: profile.fixedRanges.length,
                  v1: profile.fixedRanges.map((r) => `${r.fromKm}~${r.toKm}km`).join(", "),
                })}
              </li>
            ) : null}
            {profile.supplyYear != null ? (
              <li>
                {profile.points.length + profile.segments.length > 0
                  ? t("pointsYear", { v0: profile.supplyYear })
                  : t("supplyYear", { v0: profile.supplyYear })}{" "}
                {profile.supplies.some((s) => s.isFake) ? <span className="kf-fake-tag">{tp("fake")}</span> : null}
              </li>
            ) : null}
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
        <AreaError what={t("what")} onRetry={retryProfile} retrying={refreshing} />
      ) : profileState === "empty" || !profile ? (
        <AreaEmpty title={t("noGpxTitle")}>
          {t("noGpxBody", {
            v0: formatKm(yearInfo.distanceKm),
            v1: yearInfo.elevationM ? formatM(yearInfo.elevationM) : t("noInfo"),
          })}
        </AreaEmpty>
      ) : (
        <div>
          <div>
            {/* 고도 프로필·지도: 헤더(--kf-header-h) 바로 아래에 고정. 무엇을 고정할지는 오른쪽 아래 단추로 고른다.
                휴대폰에서 가리는 높이(프로필만) = 버튼 줄 56 + 프로필 102(보급소 줄 있으면 126) + 범례 줄 28 + 여백 5 */}
            <div ref={sentinel} aria-hidden />
            <div
              ref={sticky}
              className="sticky top-[var(--kf-header-h)] z-30 -mx-4 border-b bg-background px-4 pb-1 md:pb-2 lg:mx-0 lg:px-0"
            >
              {stuck ? (
                <div
                  aria-hidden
                  className="absolute inset-x-0 bottom-full h-[var(--kf-header-h)] bg-background md:hidden"
                />
              ) : null}
              <div className="hidden md:block">{infoLine}</div>
              {view !== "profile" ? (
                <div ref={mapBox} className={view === "both" && !isDesktop ? "pb-1" : undefined}>
                  {map}
                  {/* 데스크톱: 지도 아래 손잡이로 높이 조절 */}
                  {isDesktop ? (
                    <MapResizeHandle
                      label={t("mapResize")}
                      currentHeight={() => mapBox.current?.firstElementChild?.getBoundingClientRect().height ?? 300}
                      onDrag={setDragMapH}
                      onCommit={(h) => {
                        saveMapH(h);
                        setDragMapH(null);
                      }}
                    />
                  ) : null}
                </div>
              ) : null}
              {view !== "map" ? (
                <div className={yearInfo.cancelled ? "opacity-60" : undefined}>
                  <ElevationProfile profile={profile} scrubIndex={scrub} onScrub={setScrub} range={range} compact />
                </div>
              ) : null}
              <div className="flex items-center justify-between gap-2 pt-1">
                {view !== "map" ? <GradeLegend /> : <span />}
                <div
                  role="radiogroup"
                  aria-label={t("viewAria")}
                  className="flex shrink-0 rounded-md bg-muted p-0.5"
                >
                  {(
                    [
                      ["profile", Mountain, t("viewProfile")],
                      ["map", MapIcon, t("viewMap")],
                      ["both", Rows2, t("viewBoth")],
                    ] as const
                  ).map(([mode, Icon, label]) => (
                    <button
                      key={mode}
                      type="button"
                      role="radio"
                      aria-checked={view === mode}
                      aria-label={label}
                      title={label}
                      onClick={() => setView(mode)}
                      className={`flex h-6 w-8 items-center justify-center rounded ${
                        view === mode ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <Icon className="size-3.5" aria-hidden />
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* 휴대폰: 아무것도 고르지 않았을 때만 안내 문구(고정하지 않음) */}
            {scrub == null && !selected ? (
              <p className="pt-2 text-xs text-muted-foreground md:hidden">
                {yearInfo.cancelled ? t("cancelledPlanned", { v0: selectedYear }) : t("infoHint")}
              </p>
            ) : null}
            {/* 휴대폰: 고른 것은 버튼 사이 캡슐에 */}
            <div
              aria-live="polite"
              className="pointer-events-none fixed inset-x-[60px] z-[51] flex justify-center md:hidden"
              style={{ top: "calc(env(safe-area-inset-top, 0px) + 8px)" }}
            >
              {capsuleLine ? (
                <div className="kf-glass pointer-events-auto flex h-10 max-w-full items-center gap-1 rounded-full pl-4 pr-1 text-sm kf-num">
                  {capsuleLine}
                  {selected && scrub == null ? (
                    <button
                      type="button"
                      onClick={() => setSelected(null)}
                      aria-label={t("clearSelection")}
                      className="flex size-8 shrink-0 items-center justify-center rounded-full hover:bg-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:hover:bg-white/10 dark:focus-visible:ring-emerald-400"
                    >
                      <X className="size-4" aria-hidden />
                    </button>
                  ) : (
                    <span className="w-3" />
                  )}
                </div>
              ) : null}
            </div>

            <div className="space-y-3 pt-3">
              {profile.summits.length === 0 &&
              profile.supplies.length === 0 &&
              profile.points.length === 0 &&
              profile.segments.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("poiPending")}</p>
              ) : profile.supplies.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("noSupplyYear", { v0: selectedYear })}</p>
              ) : profile.supplies.some((s) => s.isFake) ? (
                <FakeDataNotice>{t("fakeNotice")}</FakeDataNotice>
              ) : null}

              <div role="tablist" aria-label={t("listAria")} className="grid grid-cols-2 rounded-md bg-muted p-1">
                {(
                  [
                    ["climbs", t("climbsTab", { v0: profile.climbs.length })],
                    ["stops", t("stopsTab")],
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
                  {profile.segments.length > 0 ? (
                    <div className="space-y-2 pb-2">
                      <h2 className="text-sm font-semibold">{t("segmentsTitle")}</h2>
                      <ul className="divide-y rounded-lg border kf-num">
                        {profile.segments.map((g) => {
                          const key = `segment-${g.id}`;
                          const sel = selected?.key === key;
                          const kindLabel = tk(`segmentKind.${g.kind}`);
                          const title = [kindLabel, g.name].filter(Boolean).join(" · ");
                          const len = g.toKm - g.fromKm;
                          const gain = gainBetween(g.fromKm, g.toKm);
                          const grade = len > 0 ? (gain / (len * 1000)) * 100 : 0;
                          return (
                            <li key={key}>
                              <button
                                type="button"
                                aria-pressed={sel}
                                onClick={() =>
                                  toggle({
                                    key,
                                    fromKm: g.fromKm,
                                    toKm: g.toKm,
                                    title,
                                    detail: `${g.fromKm.toFixed(1)}~${g.toKm.toFixed(1)}km · ${formatKm(len)} · +${formatM(gain)}`,
                                  })
                                }
                                className={`grid min-h-14 w-full grid-cols-[2.75rem_minmax(0,1fr)_auto] items-center gap-x-3 border-l-4 px-3 py-2 text-left text-sm ${
                                  sel ? "border-foreground bg-muted" : "border-transparent hover:bg-muted/50"
                                }`}
                              >
                                <span
                                  className="flex h-6 items-center justify-center rounded text-xs font-semibold text-white"
                                  style={{ background: SEGMENT_COLOR[g.kind] }}
                                >
                                  {g.kind === "kom" ? (
                                    "KOM"
                                  ) : g.kind === "timing" ? (
                                    <Timer className="size-3.5" aria-hidden />
                                  ) : (
                                    <Spline className="size-3.5" aria-hidden />
                                  )}
                                </span>
                                <span className="min-w-0">
                                  <span className="block font-semibold">{g.name || kindLabel}</span>
                                  <span className="block text-xs text-muted-foreground">
                                    {g.fromKm.toFixed(1)}~{g.toKm.toFixed(1)}km
                                    {g.note ? ` · ${g.note}` : ""}
                                  </span>
                                </span>
                                <span className="text-right">
                                  <span className="block">
                                    {formatKm(len)} · {formatGrade(grade)}
                                  </span>
                                  <span className="block text-xs text-muted-foreground">+{formatM(gain)}</span>
                                </span>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ) : null}
                  <p className="text-xs text-muted-foreground">{t("climbNote")}</p>
                  {profile.climbs.length === 0 ? (
                    <p className="text-sm text-muted-foreground">{t("noClimbs")}</p>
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
                                  title: t("climbTitle", {
                                    v0: i + 1,
                                    v1: cat(c.category),
                                  }),
                                  detail: `${c.startKm.toFixed(1)}~${c.endKm.toFixed(1)}km · ${formatKm(c.lengthKm)} · ${formatGrade(c.avgGrade)} · +${formatM(c.gainM)}`,
                                })
                              }
                              className={`grid min-h-14 w-full grid-cols-[2.75rem_minmax(0,1fr)_auto] items-center gap-x-3 border-l-4 px-3 py-2 text-left text-sm ${
                                sel ? "border-foreground bg-muted" : "border-transparent hover:bg-muted/50"
                              }`}
                            >
                              <span className="rounded border px-1.5 py-0.5 text-center text-xs font-semibold">
                                {cat(c.category)}
                              </span>
                              <span className="min-w-0">
                                <span className="block font-semibold">
                                  {c.startKm.toFixed(1)}~{c.endKm.toFixed(1)}km
                                </span>
                                <span className="block text-xs text-muted-foreground">
                                  {t("top", { v0: formatM(c.topEleM) })}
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
                  <p className="text-xs text-muted-foreground">{t("stopsNote")}</p>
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
                              {s.fake ? <span className="kf-fake-tag">{tp("fake")}</span> : null}
                            </span>
                            {s.kind ? <span className="block text-xs text-muted-foreground">{s.kind}</span> : null}
                          </span>
                          <span className="text-right">
                            <span className="block">{formatM(s.eleM)}</span>
                            {next ? (
                              <span className="block text-xs text-muted-foreground">
                                {t("toNext", {
                                  v0: formatKm(next.km - s.km),
                                  v1: formatM(gain),
                                })}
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

              <nav aria-label={t("nextAria")} className="divide-y rounded-lg border">
                {[
                  [eventPath(eventId), t("eventPage", { v0: eventName })],
                  ...(isLatest
                    ? []
                    : [
                        [
                          coursePath(eventId, course.id),
                          t("latestCourse", {
                            v0: course.name,
                            v1: years[0].year,
                          }),
                        ],
                      ]),
                  [`${eventPath(eventId)}#find`, t("findMine")],
                ].map(([href, label]) => (
                  <Link
                    key={href}
                    href={href}
                    className="flex min-h-12 items-center justify-between px-3 hover:bg-muted/50"
                  >
                    <span className="font-semibold">{label}</span>
                    <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
                  </Link>
                ))}
              </nav>
            </div>
          </div>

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
