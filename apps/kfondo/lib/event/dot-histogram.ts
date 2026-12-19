/**
 * 점 히스토그램 배치 계산.
 * 가로는 완주 시간, 같은 시간 칸에 든 사람은 바닥에서 위로만 쌓는다. 높이는 "그 시간대에 들어온 사람 수" 하나만 뜻한다.
 * 모든 줄(종목)이 같은 시간축을 쓴다. 한 칸이 줄 높이를 넘으면 점 하나가 여러 명을 뜻하게 한다(점 1개 = n명).
 */
import type { Gender, RiderPoint } from "./records";

const HOUR = 3600000;
const MINUTE = 60000;
/** 기록이 이 폭(분)보다 좁게 모여 있으면(KOM 구간 기록 등) 축을 분 단위로 나눈다 */
const MINUTE_AXIS_MAX_SPAN_MIN = 90;
/** 분 단위 축 눈금 간격 후보(분). 눈금이 8개 이하가 되는 가장 좁은 간격을 쓴다 */
const MINUTE_TICK_CHOICES = [1, 2, 5, 10, 15, 20, 30];
/** 시간 칸 후보(분). 넓은 화면에서는 잘게 나눠 칸 폭이 점 크기에 가깝게 한다(칸 사이가 비어 보이지 않게) */
const BIN_CHOICES_MIN = [0.25, 0.5, 1, 2, 3, 5, 10, 15, 20, 30];
/** 칸 폭이 이보다 좁으면 시간 칸을 넓힌다(px) */
const MIN_COL = 6;
/** 칸 수 상한. 넓은 화면에서도 칸을 너무 잘게 나누면 모양이 들쭉날쭉해진다. 대신 한 칸에 점을 여러 개 나란히 쌓는다 */
const MAX_COLS = 60;
/** 점 간격 상한(px). 데스크톱에서 점이 지나치게 커지지 않게 */
const MAX_PITCH = 7;

export type HistogramRowInput = {
  pts: RiderPoint[];
  /** 점이 쌓일 수 있는 높이(px) */
  plotHeight: number;
};

export type Dot = {
  x: number;
  /** 바닥에서의 칸 번호(0부터) */
  level: number;
  g: Gender;
  /** 이 점에 든 사람들의 완주 시간 범위 */
  fromMs: number;
  toMs: number;
  people: number;
};

export type HistogramRow = {
  dots: Dot[];
  /** 점 1개가 뜻하는 사람 수 */
  unit: number;
  maxLevel: number;
  /** 칸마다 쌓인 점 수 */
  colHeights: number[];
  /** 축 끝(endMs)을 넘어 점으로 그리지 않은 사람 수 */
  overflow: number;
};

export type HistogramLayout = {
  startMs: number;
  endMs: number;
  binMin: number;
  /** 시간 칸 폭(ms). 드래그 구간도 이 칸과 같다 */
  binMs: number;
  /** 점 사이 간격(=칸 폭, px) */
  pitch: number;
  padL: number;
  plotW: number;
  toX: (ms: number) => number;
  colOf: (ms: number) => number;
  /** 눈금. 분 단위 축이면 minute(0시부터 센 분)으로 이름을 붙인다 */
  ticks: { x: number; hour: number; minute: number }[];
  tickUnit: "hour" | "minute";
  rows: HistogramRow[];
};

/** 느린 쪽 0.5%는 축 범위를 정할 때 빼고 본다 */
const TAIL_CUT = 0.005;

const GENDER_ORDER: Record<Gender, number> = { M: 0, F: 1, U: 2 };

export function computeHistogram(
  rows: HistogramRowInput[],
  width: number,
  {
    padL = 8,
    padR = 8,
    shareUnit = true,
    tailCut = TAIL_CUT,
    includeMs,
  }: {
    padL?: number;
    padR?: number;
    shareUnit?: boolean;
    /** 느린 쪽 끝에서 축 범위에 넣지 않을 비율. 극단값 몇 명 때문에 축이 길어지지 않게 */
    tailCut?: number;
    /** 축에 꼭 넣을 시간(내 기록) */
    includeMs?: number;
  } = {},
): HistogramLayout | null {
  const nonEmpty = rows.filter((r) => r.pts.length > 0);
  if (nonEmpty.length === 0 || width <= padL + padR + 20) return null;

  let minMs = Infinity;
  let maxMs = -Infinity;
  for (const r of nonEmpty) {
    minMs = Math.min(minMs, r.pts[0].ms);
    // 빠른 쪽은 자르지 않는다(상위권이 중요). 느린 쪽은 tailCut만큼 뺀 지점까지
    const lastIn = Math.max(0, Math.ceil(r.pts.length * (1 - tailCut)) - 1);
    maxMs = Math.max(maxMs, r.pts[lastIn].ms);
  }
  if (includeMs != null) {
    minMs = Math.min(minMs, includeMs);
    maxMs = Math.max(maxMs, includeMs);
  }
  // 축 간격: 완주 기록처럼 몇 시간에 걸치면 1시간, KOM처럼 짧게 모이면 분 단위
  const tickUnit: HistogramLayout["tickUnit"] = maxMs - minMs <= MINUTE_AXIS_MAX_SPAN_MIN * MINUTE ? "minute" : "hour";
  let tickMs = HOUR;
  if (tickUnit === "minute") {
    const spanMin = Math.max(1, (maxMs - minMs) / MINUTE);
    const step = MINUTE_TICK_CHOICES.find((s) => Math.ceil(spanMin / s) + 1 <= 8) ?? 30;
    tickMs = step * MINUTE;
  }
  const startMs = Math.floor(minMs / tickMs) * tickMs;
  const endMs = Math.max(startMs + tickMs, Math.ceil(maxMs / tickMs) * tickMs);
  const plotW = width - padL - padR;
  const spanMin = (endMs - startMs) / 60000;

  // 칸 폭이 MIN_COL 이상이고 칸 수가 MAX_COLS 이하인 가장 좁은 시간 칸
  let binMin = BIN_CHOICES_MIN[BIN_CHOICES_MIN.length - 1];
  for (const b of BIN_CHOICES_MIN) {
    if (plotW / (spanMin / b) >= MIN_COL && spanMin / b <= MAX_COLS) {
      binMin = b;
      break;
    }
  }
  const binMs = binMin * 60000;
  const cols = Math.ceil((endMs - startMs) / binMs);
  const colW = plotW / cols;
  // 한 칸에 가로로 놓는 점 수. 칸을 빈틈없이 채우도록 점 간격을 칸 폭에 맞춘다
  const perRow = Math.max(1, Math.ceil(colW / MAX_PITCH));
  const pitch = colW / perRow;
  const colOf = (ms: number) => Math.max(0, Math.min(cols - 1, Math.floor((ms - startMs) / binMs)));
  const toX = (ms: number) => padL + ((ms - startMs) / (endMs - startMs)) * plotW;

  // 칸마다 사람 모으기
  const binned = rows.map((r) => {
    const bins: RiderPoint[][] = Array.from({ length: cols }, () => []);
    let overflow = 0;
    for (const p of r.pts) {
      // 축 끝을 넘은 기록은 점으로 그리지 않고 수만 센다
      if (p.ms >= endMs) overflow++;
      else bins[colOf(p.ms)].push(p);
    }
    const peak = bins.reduce((m, b) => Math.max(m, b.length), 0);
    const levelsFit = Math.max(1, Math.floor(r.plotHeight / pitch));
    const capacity = levelsFit * perRow;
    return { bins, overflow, unitNeeded: Math.max(1, Math.ceil(peak / capacity)), plotHeight: r.plotHeight };
  });

  // 높이가 같은 줄끼리는 같은 단위를 써서 높이를 서로 비교할 수 있게 한다
  const units = binned.map((b) =>
    shareUnit
      ? Math.max(...binned.filter((o) => o.plotHeight === b.plotHeight).map((o) => o.unitNeeded))
      : b.unitNeeded,
  );

  const outRows: HistogramRow[] = binned.map(({ bins, overflow }, ri) => {
    const unit = units[ri];
    const dots: Dot[] = [];
    const colHeights: number[] = [];
    let maxLevel = 0;
    bins.forEach((people, c) => {
      // 같은 성별끼리 묶어 점 하나에 담는다(점 색 = 그 점에 든 사람의 성별)
      const sorted = [...people].sort((a, b) => GENDER_ORDER[a.g] - GENDER_ORDER[b.g] || a.ms - b.ms);
      const left = padL + c * colW;
      let n = 0;
      for (let i = 0; i < sorted.length; i += unit) {
        const chunk = sorted.slice(i, i + unit);
        let from = Infinity;
        let to = -Infinity;
        const counts = { M: 0, F: 0, U: 0 };
        for (const p of chunk) {
          from = Math.min(from, p.ms);
          to = Math.max(to, p.ms);
          counts[p.g]++;
        }
        const g = (Object.keys(counts) as Gender[]).sort((a, b) => counts[b] - counts[a])[0];
        // 아래 줄부터 왼쪽에서 오른쪽으로 채운다
        const x = left + ((n % perRow) + 0.5) * pitch;
        dots.push({ x, level: Math.floor(n / perRow), g, fromMs: from, toMs: to, people: chunk.length });
        n++;
      }
      const level = Math.ceil(n / perRow);
      colHeights.push(level);
      maxLevel = Math.max(maxLevel, level);
    });
    return { dots, unit, maxLevel, colHeights, overflow };
  });

  const ticks: HistogramLayout["ticks"] = [];
  for (let ms = startMs; ms <= endMs; ms += tickMs) {
    ticks.push({ x: toX(ms), hour: Math.floor(ms / HOUR), minute: Math.round(ms / MINUTE) });
  }

  return { startMs, endMs, binMin, binMs, pitch, padL, plotW, toX, colOf, ticks, tickUnit, rows: outRows };
}

/** 가장 많은 사람이 들어온 stepMin분 구간의 시작(분). KOM처럼 짧은 기록의 글 요약용 */
export function peakMinutes(pts: RiderPoint[], stepMin = 5): number | null {
  if (pts.length === 0) return null;
  const bins = new Map<number, number>();
  for (const p of pts) {
    const m = Math.floor(p.ms / (stepMin * MINUTE)) * stepMin;
    bins.set(m, (bins.get(m) ?? 0) + 1);
  }
  return [...bins.entries()].sort((a, b) => b[1] - a[1])[0][0];
}

/** 가장 많은 사람이 들어온 1시간 구간(글 요약용) */
export function peakHour(pts: RiderPoint[]): number | null {
  if (pts.length === 0) return null;
  const bins = new Map<number, number>();
  for (const p of pts) {
    const h = Math.floor(p.ms / HOUR);
    bins.set(h, (bins.get(h) ?? 0) + 1);
  }
  return [...bins.entries()].sort((a, b) => b[1] - a[1])[0][0];
}
