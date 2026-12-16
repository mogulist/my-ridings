import { expect, test } from "bun:test";
import type { StravaActivity } from "@/types/strava";
import {
	fieldValues,
	formatActivityQuery,
	matchesActivityQuery,
	parseActivityQuery,
	withFieldValues,
} from "./activity-query";

const ride = (overrides: Partial<StravaActivity>) =>
	({
		id: 1,
		name: "설악 그란폰도",
		type: "Ride",
		distance: 120_000,
		trainer: false,
		gear_id: "b1",
		device_name: null,
		start_date_local: "2025-05-18T07:00:00Z",
		...overrides,
	}) as StravaActivity;

const context = {
	gearNames: new Map([
		["b1", "Canyon Aeroad"],
		["b2", "Trek Domane"],
	]),
};

const names = (query: string, activities: StravaActivity[]) =>
	activities
		.filter((activity) => matchesActivityQuery(activity, parseActivityQuery(query), context))
		.map((activity) => activity.name);

const activities = [
	ride({ id: 1, name: "설악 그란폰도" }),
	ride({ id: 2, name: "한강 회복", distance: 35_000, gear_id: "b2" }),
	ride({
		id: 3,
		name: "Zwift 인터벌",
		type: "VirtualRide",
		trainer: true,
		gear_id: "b1",
		device_name: "Zwift",
		distance: 30_000,
		start_date_local: "2023-12-01T19:00:00Z",
	}),
];

test("words search names while fields narrow by type, bike name, place and trainer, all together", () => {
	expect(names("그란폰도", activities)).toEqual(["설악 그란폰도"]);
	expect(names('bike:"canyon aeroad" location:outdoor', activities)).toEqual(["설악 그란폰도"]);
	expect(names("type:VirtualRide trainer:zwift", activities)).toEqual(["Zwift 인터벌"]);
	expect(names("location:실내", activities)).toEqual(["Zwift 인터벌"]);
});

test("commas and an upper-case OR widen the search, and a leading minus excludes", () => {
	expect(names("bike:domane,aeroad -location:indoor", activities)).toEqual([
		"설악 그란폰도",
		"한강 회복",
	]);
	expect(names("distance:>100 OR type:VirtualRide", activities)).toEqual([
		"설악 그란폰도",
		"Zwift 인터벌",
	]);
	expect(names("year:2024..2025 distance:30..50", activities)).toEqual(["한강 회복"]);
});

test("a query is rewritten with quotes where needed and an unfinished field is ignored", () => {
	const query = parseActivityQuery('bike:"Trek Domane",aeroad 그란폰도 type: OR -year:2023');
	expect(formatActivityQuery(query)).toBe('bike:"Trek Domane",aeroad 그란폰도 OR -year:2023');
});

test("the filter panel edits one field in place and refuses queries it cannot show", () => {
	const query = parseActivityQuery("그란폰도 type:Ride location:outdoor");
	expect(fieldValues(query, "type")).toEqual(["Ride"]);
	expect(formatActivityQuery(withFieldValues(query, "type", ["Ride", "EBikeRide"]))).toBe(
		"그란폰도 type:Ride,EBikeRide location:outdoor",
	);
	expect(formatActivityQuery(withFieldValues(query, "location", []))).toBe("그란폰도 type:Ride");
	expect(fieldValues(parseActivityQuery("type:Ride OR type:Run"), "type")).toBeNull();
	expect(fieldValues(parseActivityQuery("-type:Ride"), "type")).toBeNull();
});

test("indoor includes virtual rides without the trainer flag, and sport:rides drops runs", () => {
	const list = [
		ride({ id: 10, name: "Zwift 플래그 없음", type: "VirtualRide", trainer: false }),
		ride({ id: 11, name: "임도", sport_type: "GravelRide" }),
		ride({ id: 12, name: "아침 러닝", type: "Run", sport_type: "Run", gear_id: null }),
	];
	expect(names("location:indoor", list)).toEqual(["Zwift 플래그 없음"]);
	expect(names("location:outdoor", list)).toEqual(["임도", "아침 러닝"]);
	expect(names("sport:rides", list)).toEqual(["Zwift 플래그 없음", "임도"]);
	expect(names("sport:GravelRide", list)).toEqual(["임도"]);
	expect(names("type:Ride", list)).toEqual(["임도"]);
	expect(names("bike:none", list)).toEqual(["아침 러닝"]);
});
