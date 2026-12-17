import { expect, test } from "bun:test";
import { isIndoorRide, validateGarage } from "@/lib/equipment";
import { personaActivities, personaData } from "./generate";
import { findPersona, personas } from "./index";

const now = Date.parse("2026-12-16T12:00:00Z");

test("every persona builds a valid first-sign-in state with no equipment", () => {
	for (const persona of personas) {
		const { garage, activities } = personaData(persona, now);
		validateGarage(garage);
		expect(garage.parts).toEqual([]);
		expect(activities.length).toBeGreaterThan(20);
		expect(new Set(activities.map((a) => a.id)).size).toBe(activities.length);
		expect(activities.every((a) => Date.parse(a.start_date) <= now)).toBe(true);
	}
});

test("the same day gives the same rides", () => {
	const persona = findPersona("07");
	if (!persona) throw new Error("persona 07 missing");
	expect(personaActivities(persona, now)).toEqual(personaActivities(persona, now));
});

test("persona 07 has four Strava bikes and rides only within each bike's years", () => {
	const persona = findPersona("07");
	if (!persona) throw new Error("persona 07 missing");
	const { garage, activities } = personaData(persona, now);
	expect(garage.bikes.map((bike) => bike.name)).toEqual([
		"다운힐 MTB",
		"엔듀런스 로드",
		"에어로 로드",
		"카본 그래블",
	]);
	// A new user sees no dates yet: the sold bike still looks current.
	expect(garage.bikes.every((bike) => !bike.usedFrom && !bike.usedUntil)).toBe(true);
	const on = (gear: string) => activities.filter((a) => a.gear_id === gear);
	const days = (gear: string) =>
		on(gear)
			.map((a) => a.start_date_local.slice(0, 10))
			.sort();
	expect(days("b702")[0] >= "2020-04-01").toBe(true);
	expect(days("b702").at(-1)! <= "2024-11-30").toBe(true);
	expect(days("b703")[0] >= "2024-12-01").toBe(true);
	expect(days("b704")[0] >= "2026-08-01").toBe(true);
	expect(on("b704").every((a) => a.sport_type === "GravelRide")).toBe(true);
	// The downhill bike is barely ridden after 2021.
	expect(days("b701").filter((day) => day >= "2022").length).toBeLessThan(15);
	expect(on("b703").some(isIndoorRide)).toBe(true);
});

test("rides without a Strava bike create no bike", () => {
	const persona = findPersona("06");
	if (!persona) throw new Error("persona 06 missing");
	const { garage, activities } = personaData(persona, now);
	expect(garage.bikes).toEqual([]);
	expect(activities.every((a) => a.gear_id === null)).toBe(true);
});

test("some indoor rides of persona 05 land on the outdoor bike or lack the trainer flag", () => {
	const persona = findPersona("05");
	if (!persona) throw new Error("persona 05 missing");
	const indoor = personaActivities(persona, now).filter((a) => a.sport_type === "VirtualRide");
	expect(indoor.some((a) => a.gear_id === "b501")).toBe(true);
	expect(indoor.some((a) => !a.trainer)).toBe(true);
});
