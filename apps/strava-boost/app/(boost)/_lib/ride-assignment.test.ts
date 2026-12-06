import { expect, test } from "bun:test";
import {
	emptyGarage,
	partDistance,
	recordInstallation,
	type Garage,
	type Preset,
} from "@/lib/equipment";
import type { StravaActivity } from "@/types/strava";
import { assignPresetToRides } from "./ride-assignment";

function fixture() {
	const garage: Garage = emptyGarage();
	garage.bikes = [{ id: "bike", name: "자전거", stravaGearId: null }];
	garage.parts = [
		{
			id: "wheel",
			name: "휠셋",
			kind: "wheelset",
			startedAt: "2025-01-01T00:00:00Z",
			initialKm: 0,
			retiredAt: null,
		},
	];
	const preset: Preset = { id: "road", bikeId: "bike", name: "로드", parts: { wheelset: "wheel" } };
	garage.presets = [preset];
	garage.assignments = [
		{ activityId: 1, bikeId: "bike", parts: {} },
		{ activityId: 3, bikeId: "bike", parts: {} },
	];
	const ride = (id: number, date = "2026-01-01T00:00:00Z") =>
		({
			id,
			name: `라이딩 ${id}`,
			type: "Ride",
			start_date: date,
			start_date_local: date,
		}) as StravaActivity;
	return { garage, preset, ride };
}

test("selecting two rides replaces their assignments together and preserves all other records", () => {
	const { garage, preset, ride } = fixture();
	const original = structuredClone(garage);

	const next = assignPresetToRides(garage, [ride(1), ride(2)], preset);

	expect(next.assignments).toEqual([
		{ activityId: 3, bikeId: "bike", parts: {} },
		{ activityId: 1, bikeId: "bike", presetId: "road", parts: { wheelset: "wheel" } },
		{ activityId: 2, bikeId: "bike", presetId: "road", parts: { wheelset: "wheel" } },
	]);
	expect(garage).toEqual(original);
	expect(next.installations).toBe(garage.installations);
	expect(next.presets).toBe(garage.presets);
});

test("if one selected ride predates a part, no ride assignment is changed and the error identifies that ride", () => {
	const { garage, preset, ride } = fixture();
	const original = structuredClone(garage);

	expect(() =>
		assignPresetToRides(garage, [ride(1), ride(2, "2024-12-31T00:00:00Z")], preset),
	).toThrow("라이딩 2 (2024-12-31): 휠셋 ‘휠셋’의 사용 시작일");
	expect(garage).toEqual(original);
});

test("editing the saved combination later does not rewrite either assigned ride's parts", () => {
	const { garage, preset, ride } = fixture();
	const next = assignPresetToRides(garage, [ride(1), ride(2)], preset);

	preset.parts.wheelset = "another-wheel";
	next.assignments.find((item) => item.activityId === 1)!.parts.chain = "chain";

	expect(next.assignments.find((item) => item.activityId === 1)?.parts.wheelset).toBe("wheel");
	expect(next.assignments.find((item) => item.activityId === 2)?.parts).toEqual({
		wheelset: "wheel",
	});
});

test("a retired part is available for a ride before retirement but cannot be assigned on the retirement date", () => {
	const { garage, preset, ride } = fixture();
	garage.parts[0].retiredAt = "2026-01-02T00:00:00Z";

	expect(
		assignPresetToRides(garage, [ride(1)], preset).assignments.find((item) => item.activityId === 1)
			?.parts,
	).toEqual({ wheelset: "wheel" });
	expect(() => assignPresetToRides(garage, [ride(2, "2026-01-02T00:00:00Z")], preset)).toThrow(
		"휠셋 ‘휠셋’의 사용 종료일",
	);
});

test("a historical ride uses its replacement rear tire while the saved combination keeps the newer tire", () => {
	const { garage, preset, ride } = fixture();
	garage.parts.push(
		{
			id: "new",
			name: "25-A",
			kind: "tire",
			startedAt: "2025-08-05T00:00:00Z",
			retiredAt: null,
			initialKm: 0,
		},
		{
			id: "old",
			name: "24-B",
			kind: "tire",
			startedAt: "2024-08-31T00:00:00Z",
			retiredAt: "2025-08-05T00:00:00Z",
			initialKm: 0,
		},
	);
	preset.parts.tire_rear = "new";

	const next = assignPresetToRides(garage, [ride(2, "2025-07-27T00:00:00Z")], preset, {
		...preset.parts,
		tire_rear: "old",
	});

	expect(next.assignments.find((item) => item.activityId === 2)).toEqual({
		activityId: 2,
		bikeId: "bike",
		presetId: "road",
		parts: { wheelset: "wheel", tire_rear: "old" },
	});
	expect(next.presets[0].parts.tire_rear).toBe("new");
});

test("assigning the same wheels across a chain replacement credits each ride to the chain installed that day", () => {
	const { garage, preset, ride } = fixture();
	for (const id of ["old-chain", "new-chain"])
		garage.parts.push({ ...garage.parts[0], id, kind: "chain" });
	const first = recordInstallation(garage, "bike", "2025-02-01", { chain: "old-chain" });
	const second = recordInstallation(first, "bike", "2025-03-01", { chain: "new-chain" });
	const rides = [
		{ ...ride(8, "2025-02-10"), distance: 15000 },
		{ ...ride(9, "2025-03-10"), distance: 27000 },
	];
	const assigned = assignPresetToRides(second, rides, preset);
	const corrected = recordInstallation(assigned, "bike", "2025-02-05", { chain: null });
	expect(partDistance(corrected, rides, "old-chain")).toBe(15);
	expect(partDistance(corrected, rides, "new-chain")).toBe(27);
	expect(partDistance(corrected, rides, "wheel")).toBe(42);
	expect(preset.parts).toEqual({ wheelset: "wheel" });
});
