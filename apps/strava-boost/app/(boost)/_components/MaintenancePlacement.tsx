"use client";

import {
	bikeChoices,
	bikeStart,
	bikeTypeOrGuess,
	configurationAt,
	currentPlacement,
	type Garage,
	mountFrom,
	onlySlotFor,
	type Part,
	slotsForBike,
} from "@/lib/equipment";
import type { StravaActivity } from "@/types/strava";
import { localDateTime } from "../_lib/local-date-time";
import { DatePickerField } from "./DatePickerField";

export type MountChoice = { bikeId: string; date: string };

const dateLabel = (time: number) => new Date(time).toLocaleDateString("ko-KR");
const day = (time: number | string) => localDateTime(new Date(time)).slice(0, 10);

const startSources = {
	saved: "저장한 사용 시작일",
	firstInstall: "첫 장착 기록 기준",
	firstRide: "첫 라이딩 기준",
} as const;

/**
 * The earliest day the part can have been on the bike: neither before the part was tracked nor
 * before the bike was in use, and never in the future.
 */
export function mountFloor(
	garage: Garage,
	activities: StravaActivity[],
	part: Part,
	bikeId: string,
) {
	const today = day(Date.now());
	const bikeFrom = bikeId ? bikeStart(garage, activities, bikeId) : null;
	const floor = [day(part.startedAt), bikeFrom ? day(bikeFrom.at) : ""].sort().at(-1) ?? today;
	return floor < today ? floor : today;
}

/** Local midnight of a picked day, never before the part started being used. */
export function mountTime(part: Part, date: string) {
	return new Date(Math.max(Date.parse(`${date}T00:00`), Date.parse(part.startedAt))).toISOString();
}

/**
 * A default that counts the part's whole use on the most likely bike without one: from the part's
 * start, or from the bike's start when the bike came later.
 */
export function defaultMount(
	garage: Garage,
	activities: StravaActivity[],
	part: Part,
): MountChoice | null {
	if (currentPlacement(garage, part.id)) return null;
	const slot = onlySlotFor(part.kind);
	const freeBikes = bikeChoices(garage, activities).current.filter(
		(bike) => slot && !configurationAt(garage, bike.id, new Date().toISOString())[slot],
	);
	// A fork belongs on the MTB rather than on the most-ridden road bike.
	// Bikes imported from Strava have no type yet, so their rides tell an MTB from a road bike.
	const free =
		freeBikes.find(
			(bike) =>
				slot && slotsForBike({ type: bikeTypeOrGuess(garage, activities, bike) }).includes(slot),
		) ?? freeBikes[0];
	const bikeId = free?.id ?? "";
	return { bikeId, date: mountFloor(garage, activities, part, bikeId) };
}

/** Apply a mount through the same installation history the equipment pages use. */
export function applyMount(garage: Garage, part: Part, mount: MountChoice | null) {
	const slot = onlySlotFor(part.kind);
	if (!mount?.bikeId || !slot) return garage;
	return mountFrom(garage, mount.bikeId, mountTime(part, mount.date), slot, part.id);
}

type MaintenancePlacementProps = {
	garage: Garage;
	activities: StravaActivity[];
	part: Part;
	mount: MountChoice | null;
	onChange: (mount: MountChoice) => void;
	busy: boolean;
	/** A likelier day to offer in one click, such as the service date entered in the same form. */
	suggestedDate?: Date;
};

export function MaintenancePlacement({
	garage,
	activities,
	part,
	mount,
	onChange,
	busy,
	suggestedDate,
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
	const floor = mountFloor(garage, activities, part, mount.bikeId);
	const bikeFrom = mount.bikeId ? bikeStart(garage, activities, mount.bikeId) : null;
	const chosenBike = garage.bikes.find((bike) => bike.id === mount.bikeId);
	const suggested = suggestedDate ? day(suggestedDate.getTime()) : undefined;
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
				onChange={(event) => {
					const bikeId = event.target.value;
					const next = mountFloor(garage, activities, part, bikeId);
					// Moving to a bike that came later pulls the date up to that bike's start.
					onChange({ bikeId, date: mount.date < next ? next : mount.date });
				}}
			>
				<option value="">지금은 장착하지 않음 · 보관 중</option>
				{bikes.map((bike) => (
					<option key={bike.id} value={bike.id}>
						{bike.name}
					</option>
				))}
			</select>
			{chosenBike && (
				<p className="boost-muted boost-bike-start">
					{bikeFrom
						? `${chosenBike.name} · ${dateLabel(Date.parse(bikeFrom.at))}부터 사용 (${startSources[bikeFrom.source]})`
						: `${chosenBike.name} · 사용 시작일 미입력`}
				</p>
			)}
			{mount.bikeId && (
				<div className="boost-field">
					장착한 날짜
					<DatePickerField
						label="장착한 날짜"
						required
						disabled={busy}
						value={new Date(`${mount.date}T00:00`)}
						min={new Date(`${floor}T00:00`)}
						onChange={(picked) =>
							picked && onChange({ ...mount, date: localDateTime(picked).slice(0, 10) })
						}
					/>
					{suggested && suggested >= floor && suggested !== mount.date && (
						<button
							type="button"
							className="boost-text boost-mount-suggest"
							disabled={busy}
							onClick={() => onChange({ ...mount, date: suggested })}
						>
							마지막 정비일({dateLabel(suggestedDate!.getTime())})에 장착
						</button>
					)}
					{mount.date < floor && (
						<span role="alert" className="boost-error">
							자전거를 쓰기 시작한 {dateLabel(Date.parse(`${floor}T00:00`))}보다 이른 날짜입니다.
						</span>
					)}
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
