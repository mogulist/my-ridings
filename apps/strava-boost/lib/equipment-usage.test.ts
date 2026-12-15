import { expect, test } from "bun:test";
import type { StravaActivity } from "@/types/strava";
import {
	bikeSummaries,
	emptyGarage,
	type Garage,
	isIndoorRide,
	kindAppliesIndoors,
	partUsage,
	serviceStatus,
	slotsForBike,
	validateGarage,
} from "./equipment";
import { methodsFor } from "./maintenance-methods";

function ride(id: number, date: string, overrides: Partial<StravaActivity> = {}): StravaActivity {
	return {
		id,
		name: "테스트",
		distance: 20_000,
		gear_id: "b1",
		start_date: date,
		start_date_local: date,
		type: "Ride",
		sport_type: "Ride",
		trainer: false,
		moving_time: 3600,
		elapsed_time: 3600,
		average_speed: 1,
		max_speed: 1,
		...overrides,
	};
}

/** A road bike with a chain, a rear tire and a fork, all mounted on New Year's Day. */
function garage(): Garage {
	const g = emptyGarage();
	g.bikes = [{ id: "road", name: "로드", stravaGearId: "b1", type: "mtb" }];
	const part = (id: string, kind: Garage["parts"][number]["kind"]) => ({
		id,
		name: id,
		kind,
		startedAt: "2026-01-01T00:00:00Z",
		initialKm: 0,
		retiredAt: null,
	});
	g.parts = [part("chain", "chain"), part("tire", "tire"), part("fork", "fork")];
	g.installations = [
		{
			id: "i1",
			bikeId: "road",
			at: "2026-01-01T00:00:00Z",
			parts: { chain: "chain", tire_rear: "tire", fork: "fork" },
		},
	];
	return g;
}

const zwift = (id: number, date: string) =>
	ride(id, date, { type: "VirtualRide", sport_type: "VirtualRide", trainer: false });

test("a Zwift ride counts as indoor even without the trainer flag", () => {
	expect(isIndoorRide(zwift(1, "2026-02-01T00:00:00Z"))).toBe(true);
	expect(isIndoorRide(ride(2, "2026-02-01T00:00:00Z", { trainer: true }))).toBe(true);
	expect(isIndoorRide(ride(3, "2026-02-01T00:00:00Z"))).toBe(false);
});

test("part usage adds riding hours and reports indoor rides it skipped", () => {
	const g = garage();
	const rides = [ride(1, "2026-02-01T00:00:00Z"), zwift(2, "2026-02-02T00:00:00Z")];
	expect(partUsage(g, rides, "chain")).toMatchObject({ km: 40, hours: 2, rides: 2 });
	expect(partUsage(g, rides, "tire")).toMatchObject({
		km: 20,
		hours: 1,
		rides: 1,
		skippedIndoorRides: 1,
		skippedIndoorKm: 20,
	});
	g.parts[2].initialHours = 10;
	expect(partUsage(g, rides, "fork").hours).toBe(11);
	expect(kindAppliesIndoors("chain")).toBe(true);
	expect(kindAppliesIndoors("fork")).toBe(false);
});

test("bike summaries split years and indoor distance, and keep rides with no bike apart", () => {
	const g = garage();
	const summaries = bikeSummaries(g, [
		ride(1, "2025-06-01T00:00:00Z"),
		ride(2, "2026-06-01T00:00:00Z"),
		zwift(3, "2026-12-01T00:00:00Z"),
		ride(4, "2026-06-02T00:00:00Z", { gear_id: null }),
		ride(5, "2026-06-03T00:00:00Z", { type: "Run", sport_type: "Run" }),
	]);
	const road = summaries.get("road")!;
	expect(road.total).toMatchObject({ km: 60, rides: 3, indoorKm: 20, indoorRides: 1 });
	expect(road.byYear.get(2025)?.km).toBe(20);
	expect(road.byYear.get(2026)).toMatchObject({ km: 40, indoorRides: 1 });
	expect(summaries.get("")?.total.rides).toBe(1);
});

test("an hour-based suspension service becomes due by riding time", () => {
	const g = garage();
	const [service] = methodsFor("fork");
	g.rules = [
		{
			id: "r1",
			targetId: "fork",
			name: service.name,
			method: service.id,
			tasks: service.tasks,
			km: null,
			days: null,
		},
	];
	g.services = [{ id: "s1", ruleId: "r1", at: "2026-01-01T00:00:00Z", note: "" }];
	const rides = Array.from({ length: 50 }, (_, index) =>
		ride(index + 1, new Date(Date.parse("2026-02-01T00:00:00Z") + index * 86400000).toISOString()),
	);
	const status = serviceStatus(g, rides, g.rules[0], Date.parse("2026-04-01T00:00:00Z"));
	expect(status.hours).toBe(50);
	expect(status.state).toBe("due");
	validateGarage(g);
});

test("new bike types and part kinds are accepted, unknown ones are refused", () => {
	expect(slotsForBike({ type: "emtb" })).toContain("battery");
	expect(slotsForBike(undefined)).not.toContain("fork");
	const g = garage();
	g.parts.push({
		id: "pad",
		name: "패드",
		kind: "brake_pad",
		startedAt: "2026-01-01T00:00:00Z",
		initialKm: 0,
		retiredAt: null,
	});
	validateGarage(g);
	const wrongType = structuredClone(g);
	(wrongType.bikes[0] as { type: string }).type = "tandem";
	expect(() => validateGarage(wrongType)).toThrow();
	const wrongHours = structuredClone(g);
	wrongHours.parts[0].initialHours = -1;
	expect(() => validateGarage(wrongHours)).toThrow();
});

test("every part kind offers the free-form maintenance", () => {
	expect(methodsFor("brake_pad").map((method) => method.id)).toEqual([
		"pad-check",
		"pad-replace",
		"custom",
	]);
	expect(methodsFor("saddle").map((method) => method.id)).toEqual(["custom"]);
});
