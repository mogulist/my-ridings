/**
 * ⚠️ 화면 확인용 가짜 데이터.
 * 고개 정상과 보급소 데이터는 아직 없다. 정상 위치는 GPX에서 찾은 오르막 꼭대기에 두고,
 * 이름은 "예시 고개 n"으로, 보급소는 코스 길이를 나눈 임의의 지점에 둔다.
 * 실제 페이지에 적용할 때는 이 파일을 지우고 정상·보급소 테이블을 읽는다.
 */
import type { Climb } from "./course-profile";

export type FakeSummit = {
  id: string;
  name: string;
  km: number;
  eleM: number;
  isFake: true;
};

export type SupplyKind = "water" | "snack" | "meal";

export type FakeSupply = {
  id: string;
  name: string;
  km: number;
  kind: SupplyKind;
  /** 컷오프 시각 "HH:MM" */
  cutoff?: string;
  /** 보급소 위치의 기준 연도 */
  year: number;
  isFake: true;
};

export const SUPPLY_KIND_LABEL: Record<SupplyKind, string> = {
  water: "물",
  snack: "간식",
  meal: "식사",
};

/**
 * 보급소는 연도마다 다를 수 있다는 것을 보여 주려고 연도에 따라 위치를 조금씩 옮긴다.
 * 가장 최근 연도보다 3년 이상 앞선 해는 "보급소 정보 없음"을 보여 주려고 비워 둔다.
 */
export function makeFakePois(climbs: Climb[], totalKm: number, year: number, latestYear: number) {
  const summits: FakeSummit[] = climbs
    .filter((c) => c.category !== "4")
    .map((c, i) => ({
      id: `fake-summit-${i + 1}`,
      name: `예시 고개 ${i + 1}`,
      km: c.endKm,
      eleM: c.topEleM,
      isFake: true as const,
    }));

  if (latestYear - year >= 3) return { summits, supplies: [] as FakeSupply[], supplyYear: null };

  // 최근 해는 4곳(긴 코스), 그 전 해들은 한 곳을 빼거나 몇 km씩 옮긴다
  const age = latestYear - year;
  const baseCount = totalKm > 150 ? 4 : 2;
  const count = Math.max(1, baseCount - (age === 2 ? 1 : 0));
  const kinds: SupplyKind[] = (baseCount === 4 ? ["water", "snack", "meal", "snack"] : ["snack", "meal"]).slice(0, count) as SupplyKind[];
  const cutoffs = (baseCount === 4 ? [undefined, "11:30", "14:00", "16:30"] : [undefined, "12:00"]).slice(0, count);
  const shiftKm = age * 4;
  const supplies: FakeSupply[] = kinds.map((kind, i) => ({
    id: `fake-supply-${year}-${i + 1}`,
    name: `예시 보급소 ${i + 1}`,
    km: Math.min(Math.round(totalKm) - 2, Math.round((totalKm * (i + 1)) / (count + 1)) + (i % 2 === 0 ? shiftKm : -shiftKm)),
    kind,
    cutoff: cutoffs[i],
    year,
    isFake: true as const,
  }));

  return { summits, supplies, supplyYear: year };
}
