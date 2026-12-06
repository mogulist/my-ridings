import { expect, test } from "bun:test";
import { bikeMonograms } from "./bike-monogram";

test("Factor models have distinguishable initials and colors even when their IDs hash to the same tone", () => {
	const bikes = [
		{ id: "a", name: "Factor Ostro VAM 2.0" },
		{ id: "g", name: "Factor Sarana" },
	];
	const icons = bikeMonograms(bikes);
	expect(icons.get("a")?.initial).toBe("O");
	expect(icons.get("g")?.initial).toBe("S");
	expect(icons.get("a")?.tone).not.toBe(icons.get("g")?.tone);
	expect(bikeMonograms(bikes)).toEqual(icons);
});

test("Korean nicknames use their first syllable and single Factor bikes still use the model initial", () => {
	const icons = bikeMonograms([
		{ id: "first", name: "여름 자전거" },
		{ id: "second", name: "Factor Ostro VAM" },
	]);
	expect(icons.get("first")?.initial).toBe("여");
	expect(icons.get("second")?.initial).toBe("O");
});
