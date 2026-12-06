import { expect, test } from "bun:test";
import type { Preset } from "@/lib/equipment";
import { orderedBikePresets } from "./workbench-preset";

const presets: Preset[] = [
	{ id: "road", bikeId: "a", name: "로드", parts: { wheelset: "w1" } },
	{ id: "gravel", bikeId: "a", name: "그래블", parts: { wheelset: "w2" } },
	{ id: "other", bikeId: "b", name: "다른 자전거", parts: { chain: "c1" } },
];

test("currently used combinations appear before ended ones without changing saved order", () => {
	const choices: Preset[] = [
		{ ...presets[0], id: "ended", usedUntil: "2025-10-25" },
		{ ...presets[0], id: "current", usedFrom: "2025-10-26" },
		{ ...presets[0], id: "also-current", usedFrom: "2026-04-18" },
	];
	const original = structuredClone(choices);

	const ordered = orderedBikePresets(choices, "a", "2026-11-08");

	expect(ordered.map((preset) => preset.id)).toEqual(["current", "also-current", "ended"]);
	expect(choices).toEqual(original);
});

test("a combination ending today remains current while a future combination follows current choices", () => {
	const choices: Preset[] = [
		{ ...presets[0], id: "future", usedFrom: "2026-11-09" },
		{ ...presets[0], id: "last-day", usedUntil: "2026-11-08" },
		{ ...presets[0], id: "undated" },
		presets[2],
	];

	expect(orderedBikePresets(choices, "a", "2026-11-08").map((preset) => preset.id)).toEqual([
		"last-day",
		"undated",
		"future",
	]);
});

test("the combinations list includes every bike by default and only the chosen bikes when filtered", () => {
	const choices = [...presets, { ...presets[0], id: "third", bikeId: "c" }];
	const ids = (bikes: string[]) =>
		orderedBikePresets(choices, bikes, "2026-12-06").map((preset) => preset.id);
	expect(ids([])).toEqual(["road", "gravel", "other", "third"]);
	expect(ids(["a", "c"])).toEqual(["road", "gravel", "third"]);
});
