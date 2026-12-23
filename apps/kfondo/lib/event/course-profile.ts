import { addCumulativeDistance, parseGpxToPoints, type GpxPoint } from "@/lib/gpx";
import type { CoursePoint, CourseSegment, Event } from "@/lib/types";
import { isSameDistance } from "./course-change";
import { makeFakePois, type FakeSummit } from "./fake-pois";

/** 고도 프로필을 그릴 때 쓰는 간격(km). 100m마다 한 점 */
const STEP_KM = 0.1;
/** 오르막이 끝났다고 보는 내리막 깊이(m) */
const CLIMB_DROP_M = 30;
/** 이 값 이상 한 번에 바뀌면 GPX 고도 오류로 본다(100m 안에서) */
const SPIKE_M = 40;
/** GPX 길이가 코스 거리와 이 비율 넘게 다르면 화면에 알린다 */
const LENGTH_MISMATCH_RATIO = 0.1;

export type ClimbCategory = "HC" | "1" | "2" | "3" | "4";

export type Climb = {
  startKm: number;
  endKm: number;
  lengthKm: number;
  gainM: number;
  avgGrade: number;
  topEleM: number;
  category: ClimbCategory;
};

/** 프로필에 그리는 보급소. 지명과 메모는 이미 화면 언어로 바뀌어 있다 */
export type ProfileSupply = {
  id: string;
  /** km 순서 번호. 화면에서 "1보급소"처럼 붙인다 */
  number: number;
  /** 지명(없을 수 있다) */
  name?: string;
  km: number;
  kind?: CoursePoint["aidKind"];
  cutoff?: string;
  note?: string;
  isFake: boolean;
};

/** 보급소가 아닌 지점(컷오프, 화장실, 분기 등). 이름·메모는 화면 언어로 바뀌어 있다 */
export type ProfilePoint = {
  id: string;
  kind: Exclude<CoursePoint["kind"], "aid">;
  km: number;
  name?: string;
  cutoff?: string;
  note?: string;
};

/** KOM·계측 등 구간 */
export type ProfileSegment = {
  id: string;
  kind: CourseSegment["kind"];
  fromKm: number;
  toKm: number;
  name?: string;
  note?: string;
};

export type CourseProfile = {
  courseId: string;
  /** 이 GPX가 속한 대회 연도 */
  gpxYear: number;
  /** 화면에서 고른 연도. 그해 GPX가 없으면 gpxYear와 다르다 */
  requestedYear: number;
  /** 보급소·지점·구간의 기준 연도. 그해 정보가 하나도 없으면 null */
  supplyYear: number | null;
  totalKm: number;
  /** GPX 길이가 코스 거리와 10% 넘게 다르다 */
  lengthMismatch: boolean;
  gainM: number;
  km: number[];
  ele: number[];
  grade: number[];
  lat: number[];
  lng: number[];
  /** 고도가 0m로 떨어지거나 튀어서 보간한 구간 */
  fixedRanges: { fromKm: number; toKm: number }[];
  climbs: Climb[];
  summits: FakeSummit[];
  supplies: ProfileSupply[];
  points: ProfilePoint[];
  segments: ProfileSegment[];
  rideWithGpsUrl?: string;
  stravaUrl?: string;
};

/** Strava 기준: 길이(m) × 평균 경사(%) */
function categorize(lengthM: number, grade: number): ClimbCategory | null {
  const score = lengthM * grade;
  if (score > 80000) return "HC";
  if (score > 64000) return "1";
  if (score > 32000) return "2";
  if (score > 16000) return "3";
  if (score > 8000) return "4";
  return null;
}

const round = (v: number, d: number) => Math.round(v * 10 ** d) / 10 ** d;

/** 0m 추락·급변 점을 찾아 앞뒤 정상 점 사이로 선형 보간한다 */
function repairElevation(points: (GpxPoint & { distanceKm: number })[]) {
  const ele = points.map((p) => p.ele);
  const bad = new Array(points.length).fill(false);
  const valid = ele.filter((e): e is number => e !== undefined && e > 0);
  const typical = valid.length ? valid.sort((a, b) => a - b)[Math.floor(valid.length / 2)] : 0;

  for (let i = 0; i < points.length; i++) {
    const e = ele[i];
    if (e === undefined || (typical > 50 && e <= 0)) bad[i] = true;
  }
  // 이전 정상 점 대비 짧은 거리에서 크게 튀는 점
  let lastGood = bad.indexOf(false);
  for (let i = lastGood + 1; i < points.length; i++) {
    if (bad[i]) continue;
    const dKm = points[i].distanceKm - points[lastGood].distanceKm;
    const dE = Math.abs((ele[i] as number) - (ele[lastGood] as number));
    if (dKm < STEP_KM && dE > SPIKE_M) {
      bad[i] = true;
      continue;
    }
    lastGood = i;
  }

  const fixedRanges: { fromKm: number; toKm: number }[] = [];
  let i = 0;
  while (i < points.length) {
    if (!bad[i]) {
      i++;
      continue;
    }
    const from = i;
    while (i < points.length && bad[i]) i++;
    const to = i - 1;
    const prev = from - 1;
    const next = i < points.length ? i : -1;
    for (let k = from; k <= to; k++) {
      if (prev >= 0 && next >= 0) {
        const a = points[prev];
        const b = points[next];
        const t = (points[k].distanceKm - a.distanceKm) / (b.distanceKm - a.distanceKm || 1);
        ele[k] = (a.ele as number) + t * ((b.ele as number) - (a.ele as number));
      } else {
        ele[k] = prev >= 0 ? ele[prev] : next >= 0 ? ele[next] : 0;
      }
    }
    const fromKm = round(points[from].distanceKm, 1);
    const toKm = round(points[to].distanceKm, 1);
    // 100m로 반올림하면 겹치거나 맞닿는 구간은 하나로 합친다
    const last = fixedRanges[fixedRanges.length - 1];
    if (last && fromKm <= last.toKm) last.toKm = toKm;
    else fixedRanges.push({ fromKm, toKm });
  }
  return { ele: ele as number[], fixedRanges };
}

function resample(points: (GpxPoint & { distanceKm: number })[], ele: number[]) {
  const totalKm = points[points.length - 1].distanceKm;
  const n = Math.floor(totalKm / STEP_KM) + 1;
  const out = { km: [] as number[], ele: [] as number[], lat: [] as number[], lng: [] as number[] };
  let j = 0;
  for (let s = 0; s < n; s++) {
    const target = Math.min(s * STEP_KM, totalKm);
    while (j < points.length - 2 && points[j + 1].distanceKm < target) j++;
    const a = points[j];
    const b = points[j + 1] ?? a;
    const span = b.distanceKm - a.distanceKm || 1;
    const t = Math.max(0, Math.min(1, (target - a.distanceKm) / span));
    out.km.push(target);
    out.ele.push(ele[j] + t * ((ele[j + 1] ?? ele[j]) - ele[j]));
    out.lat.push(a.lat + t * (b.lat - a.lat));
    out.lng.push(a.lng + t * (b.lng - a.lng));
  }
  return { ...out, totalKm };
}

function smooth(values: number[], radius: number) {
  return values.map((_, i) => {
    let sum = 0;
    let count = 0;
    for (let k = i - radius; k <= i + radius; k++) {
      if (k < 0 || k >= values.length) continue;
      sum += values[k];
      count++;
    }
    return sum / count;
  });
}

function findClimbs(km: number[], ele: number[]): Climb[] {
  const climbs: Climb[] = [];
  const emit = (s0: number, p: number) => {
    if (p <= s0) return;
    // 앞쪽 평지를 잘라낸다: 평균 경사 3% 이상을 지키면서 가장 많이 오르는 시작점
    let s = -1;
    for (let k = s0; k < p; k++) {
      const g = ((ele[p] - ele[k]) / ((km[p] - km[k]) * 1000)) * 100;
      if (g >= 3 && (s < 0 || ele[k] < ele[s])) s = k;
    }
    if (s < 0) return;
    const lengthKm = km[p] - km[s];
    const gainM = ele[p] - ele[s];
    if (lengthKm <= 0 || gainM <= 0) return;
    const avgGrade = (gainM / (lengthKm * 1000)) * 100;
    if (avgGrade < 3) return;
    const category = categorize(lengthKm * 1000, avgGrade);
    if (!category) return;
    climbs.push({
      startKm: round(km[s], 1),
      endKm: round(km[p], 1),
      lengthKm: round(lengthKm, 1),
      gainM: Math.round(gainM),
      avgGrade: round(avgGrade, 1),
      topEleM: Math.round(ele[p]),
      category,
    });
  };
  let s = 0;
  let p = 0;
  for (let i = 1; i < ele.length; i++) {
    if (ele[i] > ele[p]) p = i;
    // 긴 오르막 중간의 짧은 내리막은 끊지 않는다: 오른 높이의 15%까지 허용
    else if (ele[p] - ele[i] > Math.max(CLIMB_DROP_M, (ele[p] - ele[s]) * 0.15)) {
      emit(s, p);
      s = i;
      p = i;
    }
    if (p === s && ele[i] < ele[s]) {
      s = i;
      p = i;
    }
  }
  emit(s, p);
  return climbs;
}

/** 이 코스의 GPX가 있는 연도들(최신이 먼저) */
function gpxCourses(event: Event, courseId: string) {
  return [...event.years]
    .sort((a, b) => b - a)
    .flatMap((year) => {
      const course = event.yearDetails[year]?.courses.find((c) => c.id === courseId);
      return course?.gpxBlobUrl ? [{ year, course }] : [];
    });
}

/** 그해, 없으면 가장 가까운 이전 연도, 그것도 없으면 가장 가까운 다음 연도. list는 최신이 먼저 */
function nearestYear<T extends { year: number }>(list: T[], year: number) {
  return (
    list.find((x) => x.year === year) ??
    list.find((x) => x.year < year) ??
    [...list].reverse().find((x) => x.year > year) ??
    null
  );
}

/**
 * 코스 GPX 고르기. year가 없으면 GPX가 있는 가장 최근 연도.
 * year가 있으면 그해 파일. 없으면 코스 거리가 같은 해 중에서 가장 가까운 이전 연도, 그다음 가장 가까운 다음 연도.
 */
export function pickCourseGpx(event: Event, courseId: string, year?: number) {
  const all = gpxCourses(event, courseId);
  if (year == null) return all[0] ?? null;
  const distance = event.yearDetails[year]?.courses.find((c) => c.id === courseId)?.distance;
  const usable = all.filter(
    (g) => g.year === year || (distance != null && isSameDistance(g.course.distance, distance)),
  );
  return nearestYear(usable, year);
}

/** 그해에 쓸 GPX가 없지만 길이가 다른 해 파일은 있을 때 그 연도. 그해 코스 페이지로 안내한다 */
export function findOtherLengthGpxYear(event: Event, courseId: string, year: number) {
  if (pickCourseGpx(event, courseId, year)) return null;
  return nearestYear(gpxCourses(event, courseId), year)?.year ?? null;
}

/**
 * 고른 연도의 이 코스 보급소·지점·구간. 그해 정보가 하나도 없으면 supplyYear는 null.
 * GPX가 다른 해 것이면 길이가 조금 다를 수 있어 km를 코스 끝으로 맞춘다.
 * 보급소는 km 순서로 1번부터 번호를 붙인다.
 */
export function pickCoursePoints(event: Event, courseId: string, year: number, totalKm: number) {
  const course = event.yearDetails[year]?.courses.find((c) => c.id === courseId);
  const clamp = (km: number) => round(Math.min(Math.max(km, 0), totalKm), 1);
  const all = [...(course?.points ?? [])].sort((a, b) => a.km - b.km);
  const supplies: ProfileSupply[] = all
    .filter((p) => p.kind === "aid")
    .map((p, i) => ({
      id: p.id,
      number: i + 1,
      name: p.name,
      km: clamp(p.km),
      kind: p.aidKind,
      cutoff: p.cutoff,
      note: p.note,
      isFake: false,
    }));
  const points: ProfilePoint[] = all
    .filter((p): p is CoursePoint & { kind: ProfilePoint["kind"] } => p.kind !== "aid")
    .map((p) => ({ id: p.id, kind: p.kind, km: clamp(p.km), name: p.name, cutoff: p.cutoff, note: p.note }));
  const segments: ProfileSegment[] = [...(course?.segments ?? [])]
    .sort((a, b) => a.fromKm - b.fromKm)
    .map((g) => ({ id: g.id, kind: g.kind, fromKm: clamp(g.fromKm), toKm: clamp(g.toKm), name: g.name, note: g.note }))
    .filter((g) => g.toKm > g.fromKm);
  const any = supplies.length + points.length + segments.length > 0;
  return { supplies, points, segments, supplyYear: any ? year : null };
}

/**
 * GPX 글에서 100m 간격 고도·경사를 만든다. 서버(코스 페이지)와 브라우저(어드민)에서 같이 쓴다.
 * 점이 두 개보다 적으면 null.
 */
export function buildProfileSeries(gpxText: string) {
  const raw = addCumulativeDistance(parseGpxToPoints(gpxText));
  if (raw.length < 2) return null;

  const { ele: repaired, fixedRanges } = repairElevation(raw);
  const sampled = resample(raw, repaired);
  const smoothEle = smooth(sampled.ele, 3);
  const grade = smoothEle.map((_, i) => {
    // 경사는 앞뒤 300m(총 600m) 구간으로 본다. 100m 단위는 색이 줄무늬처럼 튄다
    const a = Math.max(0, i - 3);
    const b = Math.min(smoothEle.length - 1, i + 3);
    const dKm = sampled.km[b] - sampled.km[a];
    return dKm > 0 ? ((smoothEle[b] - smoothEle[a]) / (dKm * 1000)) * 100 : 0;
  });
  let gainM = 0;
  for (let i = 1; i < smoothEle.length; i++) {
    const d = smoothEle[i] - smoothEle[i - 1];
    if (d > 0) gainM += d;
  }
  return { sampled, smoothEle, grade, gainM, fixedRanges };
}

export async function loadCourseProfile(event: Event, courseId: string, year?: number): Promise<CourseProfile | null> {
  const picked = pickCourseGpx(event, courseId, year);
  if (!picked) return null;
  const { year: gpxYear, course } = picked;
  const requestedYear = year ?? gpxYear;
  try {
    const res = await fetch(course.gpxBlobUrl as string, { next: { revalidate: 2592000 } });
    if (!res.ok) return null;
    const series = buildProfileSeries(await res.text());
    if (!series) return null;
    const { sampled, smoothEle, grade, gainM, fixedRanges } = series;
    const climbs = findClimbs(sampled.km, smoothEle);
    const courseKm = event.yearDetails[requestedYear]?.courses.find((c) => c.id === courseId)?.distance;
    const lengthMismatch = !!courseKm && Math.abs(sampled.totalKm - courseKm) > courseKm * LENGTH_MISMATCH_RATIO;
    const latestYear = Math.max(...event.years);
    // 고개 정상 데이터는 아직 없다. KFONDO_FAKE_POIS=1일 때만 화면 확인용 예시를 채운다(운영은 비움).
    // 보급소는 실제 데이터를 쓰고, 그해 보급소가 없을 때만 같은 스위치로 예시를 채운다.
    const fake =
      process.env.KFONDO_FAKE_POIS === "1" ? makeFakePois(climbs, sampled.totalKm, requestedYear, latestYear) : null;
    const summits = fake?.summits ?? [];
    const real = pickCoursePoints(event, courseId, requestedYear, sampled.totalKm);
    const { supplies, supplyYear } =
      real.supplies.length > 0 || !fake
        ? real
        : { supplies: fake.supplies as ProfileSupply[], supplyYear: real.supplyYear ?? fake.supplyYear };

    return {
      courseId,
      gpxYear,
      requestedYear,
      supplyYear,
      totalKm: round(sampled.totalKm, 1),
      lengthMismatch,
      gainM: Math.round(gainM),
      km: sampled.km.map((v) => round(v, 2)),
      ele: smoothEle.map((v) => round(v, 1)),
      grade: grade.map((v) => round(v, 1)),
      lat: sampled.lat.map((v) => round(v, 5)),
      lng: sampled.lng.map((v) => round(v, 5)),
      fixedRanges,
      climbs,
      summits,
      supplies,
      points: real.points,
      segments: real.segments,
      rideWithGpsUrl: course.rideWithGpsUrl,
      stravaUrl: course.stravaUrl,
    };
  } catch {
    return null;
  }
}
