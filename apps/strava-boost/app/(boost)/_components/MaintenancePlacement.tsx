"use client";

import {
	bikeChoices,
	configurationAt,
	currentPlacement,
	type Garage,
	onlySlotFor,
	type Part,
	recordInstallation,
	slotsForBike,
} from "@/lib/equipment";
import type { StravaActivity } from "@/types/strava";
import { localDateTime } from "../_lib/local-date-time";
import { DatePickerField } from "./DatePickerField";

export type MountChoice = { bikeId: string; date: string };

const dateLabel = (time: number) => new Date(time).toLocaleDateString("ko-KR");

/** Local midnight of a picked day, never before the part started being used. */
function mountTime(part: Part, date: string) {
	return new Date(Math.max(Date.parse(`${date}T00:00`), Date.parse(part.startedAt))).toISOString();
}

/** A default that counts the part's whole use: its start date on the most likely bike without one. */
export function defaultMount(
	garage: Garage,
	activities: StravaActivity[],
	part: Part,
): MountChoice | null {
	if (currentPlacement(garage, part.id)) return null;
	const slot = onlySlotFor(part.kind);
	const today = localDateTime(new Date()).slice(0, 10);
	const started = localDateTime(new Date(part.startedAt)).slice(0, 10);
	const freeBikes = bikeChoices(garage, activities).current.filter(
		(bike) => slot && !configurationAt(garage, bike.id, new Date().toISOString())[slot],
	);
	// A fork belongs on the MTB rather than on the most-ridden road bike.
	const free = freeBikes.find((bike) => slot && slotsForBike(bike).includes(slot)) ?? freeBikes[0];
	return { bikeId: free?.id ?? "", date: started < today ? started : today };
}

/** Apply a mount through the same installation history the equipment pages use. */
export function applyMount(garage: Garage, part: Part, mount: MountChoice | null) {
	const slot = onlySlotFor(part.kind);
	if (!mount?.bikeId || !slot) return garage;
	return recordInstallation(garage, mount.bikeId, mountTime(part, mount.date), {
		[slot]: part.id,
	});
}

type MaintenancePlacementProps = {
	garage: Garage;
	activities: StravaActivity[];
	part: Part;
	mount: MountChoice | null;
	onChange: (mount: MountChoice) => void;
	busy: boolean;
};

export function MaintenancePlacement({
	garage,
	activities,
	part,
	mount,
	onChange,
	busy,
}: MaintenancePlacementProps) {
	const placement = currentPlacement(garage, part.id);
	const slot = onlySlotFor(part.kind);
	if (placement) {
		const bike = garage.bikes.find((item) => item.id === placement.bikeId);
		return (
			<p className="boost-placement" data-mounted>
				<strong>{bike?.name ?? "자전거"}</strong>에 장착 중 · {dateLabel(placement.since)}부터
			</p>
		);
	}
	if (!slot || !mount) return null;

	const bikes = bikeChoices(garage, activities).current;
	const today = localDateTime(new Date()).slice(0, 10);
	const started = localDateTime(new Date(part.startedAt)).slice(0, 10);
	const replaced = mount.bikeId
		? garage.parts.find(
				(item) =>
					item.id === configurationAt(garage, mount.bikeId, mountTime(part, mount.date))[slot],
			)
		: undefined;

	return (
		<fieldset className="boost-field boost-service-date boost-placement-form">
			<legend>장착할 자전거</legend>
			<p className="boost-muted">
				아직 어느 자전거에도 장착되지 않았습니다. 장착한 날부터 그 자전거의 라이딩을 이 부품 거리로
				계산합니다.
			</p>
			<select
				disabled={busy}
				value={mount.bikeId}
				onChange={(event) => onChange({ ...mount, bikeId: event.target.value })}
			>
				<option value="">지금은 장착하지 않음 · 보관 중</option>
				{bikes.map((bike) => (
					<option key={bike.id} value={bike.id}>
						{bike.name}
					</option>
				))}
			</select>
			{mount.bikeId && (
				<div className="boost-field">
					장착한 날짜
					<DatePickerField
						label="장착한 날짜"
						required
						disabled={busy}
						value={new Date(`${mount.date}T00:00`)}
						min={new Date(`${started < today ? started : today}T00:00`)}
						onChange={(day) => day && onChange({ ...mount, date: localDateTime(day).slice(0, 10) })}
					/>
					{replaced && (
						<span className="boost-muted">
							이 날짜에 장착되어 있던 ‘{replaced.name}’은 분리된 것으로 기록합니다.
						</span>
					)}
				</div>
			)}
		</fieldset>
	);
}
