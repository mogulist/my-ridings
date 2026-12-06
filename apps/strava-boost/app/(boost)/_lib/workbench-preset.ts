import { type Configuration, type Preset, type Slot, slots } from "@/lib/equipment";

export function sameConfiguration(a: Configuration, b: Configuration) {
	return (Object.keys(slots) as Slot[]).every((key) => a[key] === b[key]);
}

export function matchesPresetSlots(parts: Configuration, preset: Preset) {
	return Object.entries(preset.parts).every(([slot, id]) => parts[slot as Slot] === id);
}

/** Preserve saved order within each group; undated combinations remain available. */
export function orderedBikePresets(presets: Preset[], bikes: string | string[], today: string) {
	const currentlyUsed = (preset: Preset) =>
		(!preset.usedFrom || preset.usedFrom <= today) &&
		(!preset.usedUntil || preset.usedUntil >= today);

	const bikeIds = new Set(typeof bikes === "string" ? [bikes] : bikes);
	return presets
		.filter((preset) => !bikeIds.size || bikeIds.has(preset.bikeId))
		.sort((a, b) => Number(currentlyUsed(b)) - Number(currentlyUsed(a)));
}
