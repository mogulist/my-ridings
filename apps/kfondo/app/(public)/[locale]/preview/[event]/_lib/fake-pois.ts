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

export function makeFakePois(climbs: Climb[], totalKm: number, year: number) {
  const summits: FakeSummit[] = climbs
    .filter((c) => c.category !== "4")
    .map((c, i) => ({
      id: `fake-summit-${i + 1}`,
      name: `예시 고개 ${i + 1}`,
      km: c.endKm,
      eleM: c.topEleM,
      isFake: true as const,
    }));

  const count = totalKm > 150 ? 4 : 2;
  const kinds: SupplyKind[] = count === 4 ? ["water", "snack", "meal", "snack"] : ["snack", "meal"];
  const cutoffs = count === 4 ? [undefined, "11:30", "14:00", "16:30"] : [undefined, "12:00"];
  const supplies: FakeSupply[] = kinds.map((kind, i) => ({
    id: `fake-supply-${i + 1}`,
    name: `예시 보급소 ${i + 1}`,
    km: Math.round((totalKm * (i + 1)) / (count + 1)),
    kind,
    cutoff: cutoffs[i],
    year,
    isFake: true as const,
  }));

  return { summits, supplies };
}
