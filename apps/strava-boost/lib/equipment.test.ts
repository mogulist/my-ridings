import { expect, test } from "bun:test";
import type { StravaActivity } from "@/types/strava";
import {
	assignmentFor,
	bikeChoices,
	bikeEndSuggestion,
	bikeStart,
	compareServiceUrgency,
	configurationAt,
	currentPlacement,
	emptyGarage,
	endBikeParts,
	type Garage,
	guessBikeType,
	installedSince,
	installSince,
	mountFrom,
	moveInstallation,
	onlySlotFor,
	partDistance,
	partPeriods,
	partUsage,
	preferredBikeId,
	recordInstallation,
	removeInstallation,
	serviceProducts,
	serviceStatus,
	type TaskStatus,
	validateConfiguration,
	validateGarage,
} from "./equipment";
import { findServiceMethod, methodTasks, serviceMethods } from "./maintenance-methods";

test("current bikes rank favorites then recent ride frequency, ignoring retired bikes", () => {
	const g = fixture();
	g.bikes = [
		{ id: "old", name: "Emonda", stravaGearId: "b0", usedUntil: "2020-03-28", favorite: true },
		{ id: "sarana", name: "Sarana", stravaGearId: "b1" },
		{ id: "ostro", name: "Ostro", stravaGearId: "b2" },
		{ id: "spare", name: "Spare", stravaGearId: "b3" },
	];
	g.assignments = [{ activityId: 4, bikeId: "ostro", parts: {} }];
	const now = Date.parse("2026-11-08T00:00:00Z");
	const activities = [
		ride(1, "2026-11-01T00:00:00Z", 1000, "b1"),
		ride(2, "2026-11-02T00:00:00Z", 1000, "b2"),
		ride(3, "2026-11-03T00:00:00Z", 1000, "b2"),
		ride(4, "2026-11-04T00:00:00Z", 1000, "b1"),
		ride(5, "2025-11-04T00:00:00Z", 1000, "b1"),
		{ ...ride(6, "2026-11-07T00:00:00Z", 1000, "b1"), type: "Run" },
	];
	const original = structuredClone(g.bikes);
	expect(bikeChoices(g, activities, now).current.map((b) => b.id)).toEqual([
		"ostro",
		"sarana",
		"spare",
	]);
	expect(bikeChoices(g, activities, now).retired.map((b) => b.id)).toEqual(["old"]);
	expect(g.bikes).toEqual(original);
	g.bikes[1].favorite = true;
	expect(bikeChoices(g, activities, now).current[0].id).toBe("sarana");
});

test("opening without a selection defaults to a current bike", () => {
	const g = fixture();
	g.bikes[0].usedUntil = "2020-03-28";

	expect(preferredBikeId(g, [])).toBe("b");
});

test("adding an end date to the selected bike keeps its ID selected", () => {
	const g = fixture();
	g.bikes[0].usedUntil = "2020-03-28";

	expect(preferredBikeId(g, [], "a")).toBe("a");
});

test("a missing selected bike falls back to a current bike", () => {
	const g = fixture();
	g.bikes = g.bikes.filter((b) => b.id !== "a");

	expect(preferredBikeId(g, [], "a")).toBe("b");
});

test("opening with only retired bikes leaves the selection empty", () => {
	const g = fixture();
	for (const bike of g.bikes) bike.usedUntil = "2020-03-28";

	expect(preferredBikeId(g, [])).toBe("");
});

test("bike favorites are optional booleans at the server boundary", () => {
	const g = fixture();
	g.bikes[0].favorite = true;
	expect(() => validateGarage(g)).not.toThrow();
	Object.assign(g.bikes[0], { favorite: "true" });
	expect(() => validateGarage(g)).toThrow("자전거 정보");
});

test("optional part notes support old documents and free-form purchase details", () => {
	const g = fixture();
	expect(() => validateGarage(g)).not.toThrow();
	g.parts[0].note = "2026.8.19 Bike24 구매\nA·B 합계 130유로. 8.27 장착.";
	const restored = JSON.parse(JSON.stringify(g));
	expect(() => validateGarage(restored)).not.toThrow();
	expect(restored.parts[0].note).toBe(g.parts[0].note);
	g.parts[0].note = "";
	expect(() => validateGarage(g)).not.toThrow();
});

test("part notes reject non-text and oversized values at the server boundary", () => {
	for (const note of [123, null, {}, "x".repeat(4001)]) {
		const g = fixture();
		Object.assign(g.parts[0], { note });
		expect(() => validateGarage(g)).toThrow("부품 정보");
	}
});

test("bike purchase and sale notes are optional, persist as text and reject invalid input", () => {
	const g = fixture();
	expect(() => validateGarage(g)).not.toThrow();
	g.bikes[0].note = "2019-11-04 대구에서 중고 구매, 100만원.\n2020-03-28 중고 판매, 88만원.";
	const restored = JSON.parse(JSON.stringify(g));
	expect(() => validateGarage(restored)).not.toThrow();
	expect(restored.bikes[0].note).toBe(g.bikes[0].note);
	for (const note of ["", "x".repeat(4000)]) {
		g.bikes[0].note = note;
		expect(() => validateGarage(g)).not.toThrow();
	}
	for (const note of [123, null, {}, "x".repeat(4001)]) {
		Object.assign(g.bikes[0], { note });
		expect(() => validateGarage(g)).toThrow("자전거 정보");
	}
});

function fixture(): Garage {
	const g = emptyGarage();
	g.bikes = [
		{ id: "a", name: "A", stravaGearId: "b1" },
		{ id: "b", name: "B", stravaGearId: "b2" },
	];
	g.parts = [
		{
			id: "t1",
			name: "동일 모델 01",
			kind: "tire",
			startedAt: "2026-01-01T00:00:00Z",
			initialKm: 500,
			retiredAt: null,
		},
		{
			id: "t2",
			name: "동일 모델 02",
			kind: "tire",
			startedAt: "2026-02-01T00:00:00Z",
			initialKm: 0,
			retiredAt: null,
		},
		{
			id: "c1",
			name: "체인",
			kind: "chain",
			startedAt: "2026-01-01T00:00:00Z",
			initialKm: 1000,
			retiredAt: null,
		},
	];
	g.installations = [
		{
			id: "i1",
			bikeId: "a",
			at: "2026-02-01T00:00:00Z",
			parts: { tire_front: "t1", tire_rear: "t2", chain: "c1" },
		},
	];
	return g;
}

test("bike usage periods are optional and retain historical installations", () => {
	const g = fixture();
	const installations = structuredClone(g.installations);
	Object.assign(g.bikes[0], { usedFrom: "2020-02-15", usedUntil: "2026-08-27" });
	expect(() => validateGarage(g)).not.toThrow();
	expect(g.installations).toEqual(installations);
	expect(JSON.parse(JSON.stringify(g)).bikes[0].usedUntil).toBe("2026-08-27");
	g.bikes[0].usedFrom = null;
	expect(() => validateGarage(g)).not.toThrow();
});

test("bike usage periods reject reversed ranges and invalid calendar dates", () => {
	for (const period of [
		{ usedFrom: "2026-08-27", usedUntil: "2020-02-15" },
		{ usedFrom: "2026-02-30" },
		{ usedUntil: "not-a-date" },
		{ usedFrom: 2026 },
	]) {
		const g = fixture();
		Object.assign(g.bikes[0], period);
		expect(() => validateGarage(g)).toThrow("자전거 정보");
	}
});
function ride(
	id: number,
	date: string,
	distance = 100000,
	gear = "b1",
	trainer = false,
): StravaActivity {
	return {
		id,
		name: "테스트",
		distance,
		gear_id: gear,
		start_date: date,
		start_date_local: date,
		type: "Ride",
		trainer,
		moving_time: 1,
		elapsed_time: 1,
		average_speed: 1,
		max_speed: 1,
	};
}
test("same-model tires have independent age and initial mileage", () => {
	const g = fixture(),
		a = [ride(1, "2026-02-02T00:00:00Z")];
	expect(partDistance(g, a, "t1")).toBe(600);
	expect(partDistance(g, a, "t2")).toBe(100);
});
test("late uploads use riding time and installation history, never today's configuration", () => {
	const g = fixture();
	g.installations.push({
		id: "i2",
		bikeId: "a",
		at: "2026-03-01T00:00:00Z",
		parts: { chain: "c1" },
	});
	expect(
		partDistance(g, [ride(1, "2026-02-10T00:00:00Z"), ride(2, "2026-03-02T00:00:00Z")], "t2"),
	).toBe(100);
	expect(configurationAt(g, "a", "2026-01-02T00:00:00Z")).toEqual({});
});
test("confirmed ride survives preset, current installation, and Strava gear changes", () => {
	const g = fixture();
	g.assignments = [{ activityId: 1, bikeId: "a", parts: { tire_front: "t1" } }];
	g.installations = [];
	const activity = ride(1, "2026-04-01T00:00:00Z", 100000, "b2");
	expect(assignmentFor(g, activity)?.bikeId).toBe("a");
	expect(partDistance(g, [activity], "t1")).toBe(600);
});
test("indoor trainer counts chain and cassette, excludes tires and wheels", () => {
	const g = fixture(),
		activities = [ride(1, "2026-02-10T00:00:00Z", 100000, "b1", true)];
	expect(partDistance(g, activities, "t2")).toBe(0);
	expect(partDistance(g, activities, "c1")).toBe(1100);
});
test("activity correction and deletion recalculate usage without accumulated drift", () => {
	const g = fixture();
	expect(partDistance(g, [ride(1, "2026-02-02T00:00:00Z", 50000)], "t2")).toBe(50);
	expect(partDistance(g, [ride(1, "2026-02-02T00:00:00Z", 25000)], "t2")).toBe(25);
	expect(partDistance(g, [], "t2")).toBe(0);
});
test("duplicate component and incompatible slots are rejected", () => {
	const g = fixture();
	expect(() => validateConfiguration(g, { tire_front: "t1", tire_rear: "t1" })).toThrow("두 위치");
	expect(() => validateConfiguration(g, { wheelset: "t1" })).toThrow("종류");
	expect(() => validateConfiguration(g, { tire_front: "t2" }, "2026-01-02T00:00:00Z")).toThrow(
		"앞 타이어 ‘동일 모델 02’의 사용 시작일",
	);
	expect(() => validateConfiguration(g, { constructor: "t1" } as never)).toThrow("위치");
});
test("bike handoff preserves total use, and overlapping installation is blocked", () => {
	const g = fixture();
	g.installations.push({
		id: "i2",
		bikeId: "b",
		at: "2026-03-01T00:00:00Z",
		parts: { tire_front: "t1" },
	});
	expect(() => validateGarage(g)).toThrow("여러 자전거");
	g.installations.push({
		id: "i3",
		bikeId: "a",
		at: "2026-03-01T00:00:00Z",
		parts: { chain: "c1" },
	});
	expect(() => validateGarage(g)).not.toThrow();
	expect(
		partDistance(
			g,
			[ride(1, "2026-02-10T00:00:00Z"), ride(2, "2026-03-10T00:00:00Z", 100000, "b2")],
			"t1",
		),
	).toBe(700);
});
test("service resets its counter while keeping lifetime distance; either threshold can trigger", () => {
	const g = fixture();
	const r = { id: "wax", targetId: "c1", name: "왁싱", km: 300, days: 10 };
	g.rules = [r];
	g.services = [{ id: "s1", ruleId: r.id, at: "2026-02-05T00:00:00Z", note: "" }];
	const activities = [ride(1, "2026-02-02T00:00:00Z"), ride(2, "2026-02-07T00:00:00Z")];
	expect(serviceStatus(g, activities, r, Date.parse("2026-02-08T00:00:00Z"))).toMatchObject({
		km: 100,
		days: 3,
		state: "ok",
	});
	expect(serviceStatus(g, activities, r, Date.parse("2026-02-16T00:00:00Z")).state).toBe("due");
	expect(
		serviceStatus(g, activities, { ...r, km: 80 }, Date.parse("2026-02-08T00:00:00Z")).state,
	).toBe("due");
	expect(partDistance(g, activities, "c1")).toBe(1200);
});
test("no service baseline stays unknown and invalid rule references are rejected", () => {
	const g = fixture();
	const r = { id: "wax", targetId: "c1", name: "왁싱", km: 300, days: null };
	expect(serviceStatus(g, [], r).state).toBe("unknown");
	g.rules = [{ ...r, targetId: "someone-elses-part" }];
	expect(() => validateGarage(g)).toThrow("대상");
});

test("a chain can track waxing and oiling alongside an existing bike service rule", () => {
	const garage = fixture();
	garage.rules = [
		{ id: "wax", type: "chain-waxing", targetId: "c1", name: "체인 왁싱", km: 300, days: null },
		{ id: "oil", type: "chain-oiling", targetId: "c1", name: "체인 오일링", km: null, days: 14 },
		{ id: "bleed", targetId: "a", name: "브레이크 블리딩", km: null, days: 180 },
	];

	expect(() => validateGarage(garage)).not.toThrow();
});

test.each([
	["a tire", "t1"],
	["a whole bike", "a"],
])("a chain waxing schedule cannot target %s", (_, targetId) => {
	const garage = fixture();
	garage.rules = [
		{ id: "wax", type: "chain-waxing", targetId, name: "체인 왁싱", km: 300, days: null },
	];

	expect(() => validateGarage(garage)).toThrow("정비 대상");
});

test("retirement excludes rides after removal and requires detaching first", () => {
	const g = fixture();
	g.parts[0].retiredAt = "2026-03-01T00:00:00Z";
	expect(() => validateGarage(g)).toThrow("분리");
	g.installations.push({ id: "i2", bikeId: "a", at: "2026-03-01T00:00:00Z", parts: {} });
	expect(() => validateGarage(g)).not.toThrow();
	expect(
		partDistance(g, [ride(1, "2026-02-10T00:00:00Z"), ride(2, "2026-03-10T00:00:00Z")], "t1"),
	).toBe(600);
});

test("mounted duration excludes storage and follows a component between bikes", () => {
	const g = fixture();
	g.installations.push({ id: "remove", bikeId: "a", at: "2026-02-10T00:00:00Z", parts: {} });
	g.installations.push({
		id: "reinstall",
		bikeId: "b",
		at: "2026-02-20T00:00:00Z",
		parts: { tire_front: "t1" },
	});
	const windows = partPeriods(g, "t1", Date.parse("2026-02-25T00:00:00Z"));
	expect(windows).toHaveLength(2);
	expect(windows.reduce((sum, p) => sum + p.end - p.start, 0) / 86400000).toBe(14);
	expect(windows[0].bikeId).toBe("b");
});

test("virtual rides without a trainer flag still exclude tires and count the drivetrain", () => {
	const g = fixture();
	const activities = [
		{ ...ride(1, "2026-02-02T00:00:00Z"), sport_type: "VirtualRide", trainer: undefined },
	];
	expect(partDistance(g, activities, "t2")).toBe(0);
	expect(partDistance(g, activities, "c1")).toBe(1100);
});

test("rear derailleurs can be installed and count indoor drivetrain use", () => {
	const g = fixture();
	g.parts.push({
		id: "rd",
		name: "GX Eagle AXS Transmission",
		kind: "derailleur",
		startedAt: "2026-01-01T00:00:00Z",
		initialKm: 0,
		retiredAt: null,
	});
	g.installations[0].parts.derailleur = "rd";
	expect(() => validateGarage(g)).not.toThrow();
	expect(partDistance(g, [{ ...ride(10, "2026-02-02T00:00:00Z"), trainer: true }], "rd")).toBe(100);
	expect(() => validateConfiguration(g, { derailleur: "t1" })).toThrow();
});

test("backdating a handlebar installation keeps it through a later tire change until its own replacement", () => {
	const garage = fixture();
	for (const id of ["bar1", "bar2"])
		garage.parts.push({
			id,
			name: id,
			kind: "handlebar",
			startedAt: "2026-01-01",
			initialKm: 0,
			retiredAt: null,
		});
	const afterTire = recordInstallation(garage, "a", "2026-02-10", { tire_front: null });
	const afterReplacement = recordInstallation(afterTire, "a", "2026-02-15", { handlebar: "bar2" });
	const backdated = recordInstallation(afterReplacement, "a", "2026-02-03", { handlebar: "bar1" });
	validateGarage(backdated);
	expect(configurationAt(backdated, "a", "2026-02-11")).toMatchObject({
		handlebar: "bar1",
		chain: "c1",
	});
	expect(configurationAt(backdated, "a", "2026-02-11").tire_front).toBeUndefined();
	expect(configurationAt(backdated, "a", "2026-02-16").handlebar).toBe("bar2");
	expect(partPeriods(backdated, "bar1")).toEqual([
		{ bikeId: "a", start: Date.parse("2026-02-03"), end: Date.parse("2026-02-15"), current: false },
	]);
});

test("deleting a wrong mount lets the part go on the right bike, keeping later changes", () => {
	const garage = fixture();
	garage.parts.push({
		id: "fork",
		name: "포크",
		kind: "fork",
		startedAt: "2026-01-01",
		initialKm: 0,
		retiredAt: null,
	});
	const wrong = recordInstallation(garage, "a", "2026-02-05T00:00:00Z", { fork: "fork" });
	const later = recordInstallation(wrong, "a", "2026-02-10T00:00:00Z", { chain: null });
	expect(() =>
		validateGarage(recordInstallation(later, "b", "2026-02-05T00:00:00Z", { fork: "fork" })),
	).toThrow("동시에 장착");
	const mistake = later.installations.find((i) => i.at === "2026-02-05T00:00:00Z")!;
	const removed = removeInstallation(later, mistake.id);
	expect(removed.installations).toHaveLength(2);
	expect(configurationAt(removed, "a", "2026-02-11T00:00:00Z")).toEqual({
		tire_front: "t1",
		tire_rear: "t2",
	});
	const fixed = recordInstallation(removed, "b", "2026-02-05T00:00:00Z", { fork: "fork" });
	expect(() => validateGarage(fixed)).not.toThrow();
	expect(currentPlacement(fixed, "fork")?.bikeId).toBe("b");
	expect(removeInstallation(later, "missing")).toBe(later);
});

test("retiring before the day's detach time says when the part came off", () => {
	const g = recordInstallation(fixture(), "a", "2026-03-01T14:50:00Z", { chain: null });
	g.parts[2].retiredAt = "2026-03-01T00:00:00Z";
	expect(() => validateGarage(g)).toThrow("분리했습니다. 사용 종료 일시를 그 뒤로");
	g.parts[2].retiredAt = "2026-03-01T15:00:00Z";
	expect(() => validateGarage(g)).not.toThrow();
	g.parts[2].retiredAt = "2026-02-20T00:00:00Z";
	g.installations = g.installations.slice(0, 1);
	expect(() => validateGarage(g)).toThrow("먼저 분리하고 종료해 주세요");
});

test("ride sports suggest a bike type only with a clear majority of outdoor rides", () => {
	const g = fixture();
	const sport = (id: number, sport_type: string, gear = "b1") => ({
		...ride(id, `2026-03-0${id}T00:00:00Z`, 1000, gear),
		sport_type,
	});
	const mtb = [1, 2, 3].map((id) => sport(id, "MountainBikeRide"));
	expect(guessBikeType(g, mtb, "a")).toBe("mtb");
	expect(guessBikeType(g, mtb.slice(0, 2), "a")).toBeUndefined();
	expect(guessBikeType(g, [...mtb, sport(4, "Ride"), sport(5, "Ride")], "a")).toBe("mtb");
	expect(
		guessBikeType(g, [...mtb, sport(4, "Ride"), sport(5, "Ride"), sport(6, "Ride")], "a"),
	).toBeUndefined();
	const indoor = [4, 5, 6, 7].map((id) => sport(id, "VirtualRide"));
	expect(guessBikeType(g, [...mtb, ...indoor], "a")).toBe("mtb");
	expect(guessBikeType(g, mtb, "b")).toBeUndefined();
});

test("a bike unridden for a year suggests its last ride day as the end date", () => {
	const g = fixture();
	const rides = [ride(1, "2024-11-30T03:00:00Z"), ride(2, "2024-06-01T03:00:00Z")];
	const now = Date.parse("2026-12-17T00:00:00Z");
	const end = bikeEndSuggestion(g, rides, "a", now);
	expect(end && new Date(end).toDateString()).toBe(new Date("2024-11-30T03:00:00Z").toDateString());
	expect(bikeEndSuggestion(g, rides, "a", Date.parse("2025-06-01T00:00:00Z"))).toBeNull();
	g.bikes[0].usedUntil = "2024-11-30";
	expect(bikeEndSuggestion(g, rides, "a", now)).toBeNull();
	expect(bikeEndSuggestion(g, rides, "b", now)).toBeNull();
});

test("ending a bike stores, retires or leaves each mounted part in one change", () => {
	const g = fixture();
	const at = "2026-03-01T14:59:00Z";
	const ended = endBikeParts(g, "a", at, { t1: "store", t2: "retire", c1: "keep" });
	expect(configurationAt(ended, "a", at)).toEqual({ chain: "c1" });
	expect(ended.installations).toHaveLength(2);
	expect(ended.parts.find((p) => p.id === "t2")?.retiredAt).toBe(at);
	expect(ended.parts.find((p) => p.id === "t1")?.retiredAt).toBeNull();
	expect(() => validateGarage(ended)).not.toThrow();
	expect(endBikeParts(g, "a", at, {})).toBe(g);
});

test("part usage can stop at the end of one period", () => {
	const g = fixture();
	const rides = [ride(1, "2026-02-02T00:00:00Z"), ride(2, "2026-02-20T00:00:00Z")];
	expect(partUsage(g, rides, "c1", "2026-02-01T00:00:00Z").km).toBe(200);
	expect(
		partUsage(g, rides, "c1", "2026-02-01T00:00:00Z", Date.parse("2026-02-10T00:00:00Z")).km,
	).toBe(100);
});

test("a backdated mount survives a later full record saved the same day", () => {
	const g = fixture();
	g.parts.push({
		id: "bar",
		name: "핸들바",
		kind: "handlebar",
		startedAt: "2026-01-01",
		initialKm: 0,
		retiredAt: null,
	});
	g.installations.push({
		id: "full",
		bikeId: "a",
		at: "2026-02-01T14:29:00Z",
		parts: { tire_front: "t1", tire_rear: "t2", chain: "c1" },
	});
	const plain = recordInstallation(g, "a", "2026-02-01T05:00:00Z", { handlebar: "bar" });
	expect(configurationAt(plain, "a", "2026-02-02T00:00:00Z").handlebar).toBeUndefined();
	const mounted = mountFrom(g, "a", "2026-02-01T05:00:00Z", "handlebar", "bar");
	expect(configurationAt(mounted, "a", "2026-02-02T00:00:00Z").handlebar).toBe("bar");
	expect(mounted.parts.find((p) => p.id === "bar")?.startedAt).toBe("2026-01-01");
	expect(() => validateGarage(mounted)).not.toThrow();
});

test("moving a record keeps what it changed, for partial and full records alike", () => {
	const garage = fixture();
	const swap = recordInstallation(garage, "a", "2026-02-10T00:00:00Z", { chain: null });
	const record = swap.installations.find((i) => i.at === "2026-02-10T00:00:00Z")!;
	const moved = moveInstallation(swap, record.id, "2026-02-03T00:00:00Z");
	expect(moved.installations).toHaveLength(2);
	expect(moved.installations.map((i) => i.id).sort()).toEqual([record.id, "i1"].sort());
	expect(configurationAt(moved, "a", "2026-02-04T00:00:00Z").chain).toBeUndefined();
	expect(configurationAt(moved, "a", "2026-02-02T00:00:00Z").chain).toBe("c1");
	const full = moveInstallation(garage, "i1", "2026-02-02T00:00:00Z");
	expect(full.installations).toHaveLength(1);
	expect(configurationAt(full, "a", "2026-02-01T12:00:00Z")).toEqual({});
	expect(configurationAt(full, "a", "2026-02-03T00:00:00Z")).toEqual(garage.installations[0].parts);
	expect(() => validateGarage(moveInstallation(garage, "i1", "2026-01-20T00:00:00Z"))).toThrow(
		"사용 시작일",
	);
	expect(() => validateGarage(full)).not.toThrow();
});

test("the latest task's lifetime sets the next service, whichever task it was", () => {
	const g = fixture();
	const rule = {
		id: "wax",
		targetId: "c1",
		name: "핫 왁싱 + 드립 보충",
		method: "hot-wax-drip",
		type: "chain-waxing" as const,
		km: null,
		days: null,
		tasks: [
			{ id: "hot-wax", name: "핫 왁싱", km: 400, days: null },
			{ id: "drip-wax", name: "드립 왁스 보충", km: 150, days: null },
		],
	};
	g.rules = [rule];
	g.services = [
		{ id: "s1", ruleId: "wax", taskId: "hot-wax", at: "2026-02-03T00:00:00Z", note: "" },
	];
	expect(() => validateGarage(g)).not.toThrow();
	const activities = [
		ride(1, "2026-02-04T00:00:00Z", 300000),
		ride(2, "2026-02-08T00:00:00Z", 200000),
		ride(3, "2026-02-12T00:00:00Z", 100000),
	];
	// After a hot wax only its 400km lifetime matters, even past the drip-wax distance.
	expect(
		serviceStatus(g, activities.slice(0, 1), rule, Date.parse("2026-02-06T00:00:00Z")),
	).toMatchObject({
		task: { id: "hot-wax" },
		km: 300,
		state: "ok",
	});
	// Riding 500km and then choosing a drip top-up restarts the count with 150km.
	g.services.push({
		id: "s2",
		ruleId: "wax",
		taskId: "drip-wax",
		at: "2026-02-10T00:00:00Z",
		note: "",
	});
	expect(serviceStatus(g, activities, rule, Date.parse("2026-02-13T00:00:00Z"))).toMatchObject({
		task: { id: "drip-wax" },
		km: 100,
		state: "ok",
	});
});
test("records made before tasks existed count as the rule's first task", () => {
	const g = fixture();
	const rule = {
		id: "wax",
		targetId: "c1",
		name: "체인 왁싱",
		km: null,
		days: null,
		tasks: [
			{ id: "hot-wax", name: "핫 왁싱", km: 400, days: null },
			{ id: "drip-wax", name: "드립 왁스 보충", km: 150, days: null },
		],
	};
	g.rules = [rule];
	g.services = [{ id: "s1", ruleId: "wax", at: "2026-02-05T00:00:00Z", note: "핫 왁싱" }];
	expect(serviceStatus(g, [], rule, Date.parse("2026-02-08T00:00:00Z")).task.id).toBe("hot-wax");
});

test("before any record the status is unknown and shows the first task", () => {
	const g = fixture();
	const rule = {
		id: "wax",
		targetId: "c1",
		name: "왁싱",
		km: null,
		days: null,
		tasks: [
			{ id: "hot-wax", name: "핫 왁싱", km: 400, days: null },
			{ id: "drip-wax", name: "드립 왁스 보충", km: 150, days: null },
		],
	};
	expect(serviceStatus(g, [], rule)).toMatchObject({ task: { id: "hot-wax" }, state: "unknown" });
});
test("a single-task rule stored before methods keeps its own name and thresholds", () => {
	const g = fixture();
	const rule = { id: "wax", targetId: "c1", name: "체인 왁싱", km: 300, days: 30 };
	g.rules = [rule];
	g.services = [{ id: "s1", ruleId: "wax", taskId: "wax", at: "2026-02-05T00:00:00Z", note: "" }];
	expect(() => validateGarage(g)).not.toThrow();
	expect(serviceStatus(g, [], rule).task).toEqual({
		id: "wax",
		name: "체인 왁싱",
		km: 300,
		days: 30,
	});
});

test("suspension oil ages in storage, even on rules saved before the catalog said so", () => {
	const g = fixture();
	g.installations.push({ id: "off", bikeId: "a", at: "2026-02-10T00:00:00Z", parts: {} });
	const task = { id: "lower-service", name: "기본 정비", km: null, days: 365, hours: 50 };
	const rule = {
		id: "r",
		targetId: "c1",
		name: "기본 정비",
		method: "lower-service",
		km: null,
		days: null,
		tasks: [task],
	};
	g.rules = [rule];
	g.services = [{ id: "s1", ruleId: "r", at: "2026-02-05T00:00:00Z", note: "" }];
	const now = Date.parse("2026-02-25T00:00:00Z");
	expect(serviceStatus(g, [], rule, now)).toMatchObject({ days: 20, daysBasis: "calendar" });
	rule.tasks = [{ ...task, calendarDays: false } as typeof task];
	expect(serviceStatus(g, [], rule, now)).toMatchObject({ days: 5, daysBasis: "mounted" });
});

test("service days skip storage unless the task follows the calendar", () => {
	const g = fixture();
	g.installations.push({ id: "off", bikeId: "a", at: "2026-02-10T00:00:00Z", parts: {} });
	const task = { id: "t", name: "왁싱", km: null, days: 30 };
	const rule = { id: "r", targetId: "c1", name: "왁싱", km: null, days: null, tasks: [task] };
	g.rules = [rule];
	g.services = [{ id: "s1", ruleId: "r", at: "2026-02-05T00:00:00Z", note: "" }];
	const now = Date.parse("2026-02-25T00:00:00Z");
	expect(serviceStatus(g, [], rule, now)).toMatchObject({ days: 5, daysBasis: "mounted" });
	rule.tasks = [{ ...task, calendarDays: true }];
	expect(serviceStatus(g, [], rule, now)).toMatchObject({ days: 20, daysBasis: "calendar" });
});

test("typed products are remembered per task, newest first, and validated", () => {
	const g = fixture();
	const rule = {
		id: "wax",
		targetId: "c1",
		name: "핫 왁싱 + 드립 보충",
		km: null,
		days: null,
		tasks: [
			{ id: "hot-wax", name: "핫 왁싱", km: 800, days: null },
			{ id: "drip-wax", name: "드립 왁스 보충", km: 150, days: null },
		],
	};
	g.rules = [rule];
	g.services = [
		{
			id: "s1",
			ruleId: "wax",
			taskId: "hot-wax",
			at: "2026-02-01T00:00:00Z",
			note: "",
			product: "왁스 A",
		},
		{
			id: "s2",
			ruleId: "wax",
			taskId: "drip-wax",
			at: "2026-02-03T00:00:00Z",
			note: "",
			product: "드립 B",
		},
		{
			id: "s3",
			ruleId: "wax",
			taskId: "hot-wax",
			at: "2026-02-05T00:00:00Z",
			note: "",
			product: "왁스 C",
		},
	];
	expect(() => validateGarage(g)).not.toThrow();
	expect(serviceProducts(g, "핫 왁싱")).toEqual(["왁스 C", "왁스 A"]);
	expect(serviceProducts(g)).toEqual(["왁스 C", "드립 B", "왁스 A"]);
	g.services[0].taskId = "missing";
	expect(() => validateGarage(g)).toThrow("정비 기록");
});

test("rule tasks need a name, a lifetime and unique ids", () => {
	const base = { id: "hot-wax", name: "핫 왁싱", km: 400, days: null };
	for (const tasks of [[], [{ ...base, name: "" }], [{ ...base, km: null }], [base, { ...base }]]) {
		const g = fixture();
		g.rules = [{ id: "wax", targetId: "c1", name: "왁싱", km: null, days: null, tasks }];
		expect(() => validateGarage(g)).toThrow("작업");
	}
});
test("catalog tasks are copies and deep cleaning is a method of its own", () => {
	const dry = serviceMethods.chain!.find((m) => m.id === "dry-oil")!;
	const tasks = methodTasks(dry);
	tasks[0].km = 1;
	expect(dry.tasks[0].km).toBe(150);
	expect(dry.allowsDeepClean).toBe(true);
	expect(findServiceMethod("deep-clean")?.tasks.map((t) => t.id)).toEqual(["deep-clean"]);
	expect(findServiceMethod("wet-oil")?.legacyType).toBe("chain-oiling");
});
test("current placement follows the latest installation and is empty in storage", () => {
	const g = fixture();
	const now = Date.parse("2026-02-25T00:00:00Z");
	expect(currentPlacement(g, "c1", now)).toEqual({
		bikeId: "a",
		since: Date.parse("2026-02-01T00:00:00Z"),
	});
	g.installations.push({ id: "off", bikeId: "a", at: "2026-02-10T00:00:00Z", parts: {} });
	expect(currentPlacement(g, "c1", now)).toBeNull();
	expect(onlySlotFor("chain")).toBe("chain");
	expect(onlySlotFor("tire")).toBeUndefined();
});
test("the maintenance list puts due work first, mixing part kinds, and never-recorded rules last", () => {
	const task = { id: "t", name: "작업", km: 100, days: null };
	const status = (state: TaskStatus["state"], ratio: number): TaskStatus => ({
		task,
		last: state === "unknown" ? null : "2026-01-01T00:00:00Z",
		km: ratio * 100,
		days: 0,
		daysBasis: "mounted",
		ratio,
		state,
	});
	const list = [
		{ name: "브레이크 패드 · 기록 없음", status: status("unknown", 0) },
		{ name: "체인 01 · 여유", status: status("ok", 0.3) },
		{ name: "체인 02 · 곧 정비", status: status("soon", 0.85) },
		{ name: "체인 03 · 여유지만 더 가까움", status: status("ok", 0.6) },
		{ name: "브레이크 패드 · 정비할 때", status: status("due", 1.2) },
	];

	const sorted = [...list].sort((a, b) => compareServiceUrgency(a.status, b.status));

	expect(sorted.map((item) => item.name)).toEqual([
		"브레이크 패드 · 정비할 때",
		"체인 02 · 곧 정비",
		"체인 03 · 여유지만 더 가까움",
		"체인 01 · 여유",
		"브레이크 패드 · 기록 없음",
	]);
});

test("a bike starts on its saved date, otherwise its first ride or installation, else unknown", () => {
	const g = fixture();
	g.installations = [];
	const activities = [
		ride(1, "2026-03-05T09:30:00Z", 1000, "b1"),
		ride(2, "2026-01-20T09:30:00Z", 1000, "b1"),
	];
	const firstDay = new Date("2026-01-20T09:30:00Z");
	firstDay.setHours(0, 0, 0, 0);
	expect(bikeStart(g, activities, "a")).toEqual({
		at: firstDay.toISOString(),
		source: "firstRide",
	});
	expect(bikeStart(g, activities, "b")).toBeNull();
	g.installations = fixture().installations;
	g.installations[0].at = "2026-01-10T08:00:00Z";
	expect(bikeStart(g, activities, "a")).toEqual({
		at: "2026-01-10T08:00:00.000Z",
		source: "firstInstall",
	});
	g.bikes[0].usedFrom = "2025-12-24";
	expect(bikeStart(g, activities, "a")).toEqual({
		at: new Date("2025-12-24T00:00").toISOString(),
		source: "saved",
	});
});

test("a part that came with the bike is installed from the bike's start and its start date moves back", () => {
	const g = fixture();
	g.parts.push({
		id: "w1",
		name: "순정 휠셋",
		kind: "wheelset",
		startedAt: "2026-11-01T00:00:00Z",
		initialKm: 0,
		retiredAt: null,
	});
	const now = Date.parse("2026-11-10T00:00:00Z");

	const next = installSince(g, "a", "2026-01-15T00:00:00Z", "wheelset", "w1");

	expect(next.parts.find((part) => part.id === "w1")?.startedAt).toBe("2026-01-15T00:00:00Z");
	expect(installedSince(next, "a", "wheelset", now)).toBe(Date.parse("2026-01-15T00:00:00Z"));
	// The later full record keeps the wheelset too, so the tires and chain are unchanged.
	expect(configurationAt(next, "a", "2026-11-01T00:00:00Z")).toEqual({
		tire_front: "t1",
		tire_rear: "t2",
		chain: "c1",
		wheelset: "w1",
	});
	expect(installedSince(next, "a", "chain", now)).toBe(Date.parse("2026-02-01T00:00:00Z"));
	expect(installedSince(next, "a", "handlebar", now)).toBeNull();
});
