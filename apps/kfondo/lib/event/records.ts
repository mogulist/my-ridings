/**
 * 완주 기록(sorted-msec JSON)을 브라우저에서 읽고 점 차트용 점으로 바꾼다.
 * 순위 계산은 lib/find-by-record-data.ts와 같은 식을 쓴다: 나보다 빠른 사람 수 + 1.
 */

export type SortedJson = Record<string, number[]>;
export type Gender = "M" | "F" | "U";
export type RiderPoint = { ms: number; g: Gender };

const cache = new Map<string, Promise<SortedJson>>();

/** 같은 주소는 한 번만 받는다. 실패하면 캐시에서 지워 '다시 시도'가 새로 받게 한다 */
export function loadSorted(url: string, { fresh = false }: { fresh?: boolean } = {}) {
  if (fresh) cache.delete(url);
  let p = cache.get(url);
  if (!p) {
    p = fetch(url, fresh ? { cache: "reload" } : undefined).then((r) => {
      if (!r.ok) throw new Error(String(r.status));
      return r.json() as Promise<SortedJson>;
    });
    p.catch(() => cache.delete(url));
    cache.set(url, p);
  }
  return p;
}

export function rankOf(sorted: number[], ms: number) {
  let ahead = 0;
  for (const v of sorted) {
    if (v < ms) ahead++;
    else break;
  }
  return { rank: ahead + 1, pct: sorted.length ? (ahead / sorted.length) * 100 : 0, ahead };
}

export type CourseRecords = {
  all: number[];
  male: number[];
  female: number[];
  /** 완주 시간 오름차순 */
  pts: RiderPoint[];
};

export function buildCourseRecords(json: SortedJson, key: string): CourseRecords {
  const all = json[key] ?? [];
  const male = json[`${key}_M`] ?? [];
  const female = json[`${key}_F`] ?? [];
  const pts: RiderPoint[] = [
    ...male.map((ms) => ({ ms, g: "M" as Gender })),
    ...female.map((ms) => ({ ms, g: "F" as Gender })),
  ];
  // 성별이 없는 기록: 전체에서 남·여를 뺀 나머지
  const counts = new Map<number, number>();
  for (const v of all) counts.set(v, (counts.get(v) ?? 0) + 1);
  for (const v of [...male, ...female]) counts.set(v, (counts.get(v) ?? 0) - 1);
  for (const [ms, c] of counts) for (let i = 0; i < c; i++) pts.push({ ms, g: "U" });
  pts.sort((a, b) => a.ms - b.ms);
  return { all, male, female, pts };
}

/**
 * ⚠️ 화면 확인용 가짜 종목. 종목이 3개인 대회에서 점 차트가 깨지지 않는지 보려고 만든다.
 * 받은 종목의 기록을 줄이고 흔들어 짧은 종목처럼 만든다. 같은 입력이면 늘 같은 결과.
 */
export function makeFakeCourse(src: CourseRecords, scale = 0.58): CourseRecords {
  let seed = 7;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const pts = src.pts
    .filter((_, i) => i % 2 === 0)
    .map((p) => ({ ms: Math.round(p.ms * scale + (rand() - 0.5) * 20 * 60000), g: p.g }))
    .sort((a, b) => a.ms - b.ms);
  const all = pts.map((p) => p.ms);
  return {
    all,
    male: pts.filter((p) => p.g === "M").map((p) => p.ms),
    female: pts.filter((p) => p.g === "F").map((p) => p.ms),
    pts,
  };
}

/** KOM 기록 JSON의 키. lib/find-by-record-data.ts의 resolveSortedCourseKeys와 같은 규칙 */
export function resolveKomKey(json: SortedJson, courseName: string): string | null {
  const norm = (s: string) => s.replace(/\s+/g, "").toLowerCase();
  const isGender = (k: string) => k.endsWith("_M") || k.endsWith("_F");
  const expected = norm(`${courseName}(kom)`);
  const keys = Object.keys(json).filter((k) => !isGender(k));
  return (
    keys.find((k) => norm(k) === expected) ??
    keys.find((k) => norm(k).endsWith("(kom)") && norm(k).startsWith(norm(courseName))) ??
    null
  );
}
