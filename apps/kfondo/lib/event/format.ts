/**
 * UI 지침의 숫자 표기 원칙을 한곳에 모은다.
 * 완주 시간 5:30:00 · 거리 108.1km · 고도 2,231m · 경사 7.1% · 순위 459위 · 비율 37.8% · 날짜 2027. 5. 16 (일)
 */

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

/** "2026.06.20" 또는 "2026-06-20" → Date(한국 시간 자정) */
export function parseEventDate(value: string): Date | null {
  const m = /^(\d{4})[.-](\d{1,2})[.-](\d{1,2})$/.exec(value.trim());
  if (!m) return null;
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
}

export function formatDateKo(value: string): string {
  const d = parseEventDate(value);
  if (!d) return value;
  return `${d.getUTCFullYear()}. ${d.getUTCMonth() + 1}. ${d.getUTCDate()} (${WEEKDAYS[d.getUTCDay()]})`;
}

/** 캘린더 일 기준 D-Day. 양수면 남은 날, 음수면 지난 날 */
export function daysUntil(value: string, today: Date): number | null {
  const d = parseEventDate(value);
  if (!d) return null;
  const kst = new Date(today.getTime() + 9 * 3600 * 1000);
  const t = Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth(), kst.getUTCDate());
  return Math.round((d.getTime() - t) / 86400000);
}

export function formatDuration(ms: number): string {
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/** 주변 기록처럼 0.01초까지 가려야 할 때: 7:22:19.07 */
export function formatDurationCs(ms: number): string {
  const cs = Math.floor((ms % 1000) / 10);
  return `${formatDuration(ms)}.${String(cs).padStart(2, "0")}`;
}

/** 내 기록과의 차이: -7:40, +1:26, +1:02:03 */
export function formatDiff(diffMs: number): string {
  const sign = diffMs >= 0 ? "+" : "-";
  const abs = Math.floor(Math.abs(diffMs) / 1000);
  const h = Math.floor(abs / 3600);
  const m = Math.floor((abs % 3600) / 60);
  const s = abs % 60;
  return h > 0
    ? `${sign}${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
    : `${sign}${m}:${String(s).padStart(2, "0")}`;
}

export const formatKm = (km: number) => `${km.toFixed(1)}km`;
export const formatM = (m: number) => `${Math.round(m).toLocaleString("ko-KR")}m`;
export const formatGrade = (pct: number) => `${pct.toFixed(1)}%`;
export const formatRank = (rank: number) => `${rank.toLocaleString("ko-KR")}위`;
export const formatPct = (pct: number) => `${pct.toFixed(1)}%`;
export const formatCount = (n: number) => `${n.toLocaleString("ko-KR")}명`;

/**
 * 입력한 완주 시간을 ms로 바꾼다.
 * "5:30:00", "5:30", "53000", "053000" 모두 받는다. 해석할 수 없으면 null.
 */
export function parseFinishTime(input: string): number | null {
  const v = input.trim();
  if (!v) return null;
  let h: number;
  let m: number;
  let s = 0;
  if (v.includes(":")) {
    const parts = v.split(":").map((p) => p.trim());
    if (parts.length < 2 || parts.length > 3 || parts.some((p) => !/^\d+$/.test(p))) return null;
    [h, m] = [Number(parts[0]), Number(parts[1])];
    if (parts.length === 3) s = Number(parts[2]);
  } else {
    if (!/^\d{5,6}$/.test(v)) return null;
    const padded = v.padStart(6, "0");
    h = Number(padded.slice(0, 2));
    m = Number(padded.slice(2, 4));
    s = Number(padded.slice(4, 6));
  }
  if (m > 59 || s > 59 || h > 23) return null;
  const ms = (h * 3600 + m * 60 + s) * 1000;
  return ms > 0 ? ms : null;
}

/** 기록 찾기 결과 페이지 URL에 쓰는 HHMMSS 숫자 */
export function msToDigit(ms: number): string {
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return [h, m, s].map((n) => String(n).padStart(2, "0")).join("");
}
