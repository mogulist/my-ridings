import Link from "next/link";
import {
	appliesIndoors,
	assignmentFor,
	type Garage,
	isIndoorRide,
	type Slot,
	slots,
} from "@/lib/equipment";
import type { StravaActivity } from "@/types/strava";
import { matchesPresetSlots, sameConfiguration } from "../_lib/workbench-preset";

type RideEquipmentSummaryProps = {
	garage: Garage;
	ride: StravaActivity;
	changeHref?: string;
};

export function RideEquipmentSummary({ garage, ride, changeHref }: RideEquipmentSummaryProps) {
	const assignment = assignmentFor(garage, ride);
	const bike = garage.bikes.find((b) => b.id === assignment?.bikeId);
	const explicit = garage.assignments.some((a) => a.activityId === ride.id);
	const parts = assignment?.parts ?? {};
	const hasParts = Object.values(parts).some(Boolean);
	const matching = garage.presets.filter(
		(p) => p.bikeId === bike?.id && sameConfiguration(parts, p.parts),
	);
	const preset = assignment?.presetId
		? garage.presets.find((p) => p.id === assignment.presetId)
		: matching.length === 1
			? matching[0]
			: undefined;
	const indoor = isIndoorRide(ride);
	return (
		<section className="rounded-lg bg-white p-4 border border-gray-200">
			<h2 className="font-semibold">이날 사용한 장비</h2>
			<p>
				{bike?.name ?? "자전거 미지정"}
				{preset && " · " + preset.name}
				{preset && !matchesPresetSlots(parts, preset) && " · 개별 구성"}
			</p>
			<p className="text-sm text-gray-600">
				{explicit ? "라이딩에 직접 지정" : hasParts ? "장착 이력 기준" : "장비 확인 필요"}
			</p>
			{indoor && hasParts && (
				<p className="mt-1 text-sm text-violet-800">
					실내 라이딩이라 구동계·안장·페달만 거리에 더하고, 흐리게 표시한 부품은 더하지 않습니다.
				</p>
			)}
			{hasParts && (
				<dl className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
					{(Object.keys(slots) as Slot[])
						.filter((slot) => parts[slot])
						.map((slot) => (
							<div
								key={slot}
								className={indoor && !appliesIndoors(slot) ? "opacity-45" : undefined}
								title={indoor && !appliesIndoors(slot) ? "실내 라이딩 거리 제외" : undefined}
							>
								<dt className="inline text-gray-600">{slots[slot].label} </dt>
								<dd className="inline">{garage.parts.find((p) => p.id === parts[slot])?.name}</dd>
							</div>
						))}
				</dl>
			)}
			{changeHref && (
				<Link className="mt-2 inline-block text-blue-700 underline" href={changeHref}>
					이 라이딩의 조합 변경
				</Link>
			)}
		</section>
	);
}
