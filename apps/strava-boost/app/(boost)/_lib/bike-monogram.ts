import type { Bike } from "@/lib/equipment";

const tones = ["teal", "plum", "blue", "ochre", "indigo", "green"] as const;

export function bikeMonograms(bikes: Pick<Bike, "id" | "name">[]) {
	const names = bikes.map((bike) => bike.name.normalize("NFC").match(/[\p{L}\p{N}]+/gu) ?? []);
	const used = new Set<number>();
	return new Map(
		bikes.map((bike, index) => {
			const words = names[index];
			let model = 0;
			// Prefer the model when bikes share a brand or a longer name prefix.
			while (
				model + 1 < words.length &&
				((model === 0 && /^(factor|팩터|팩토)$/i.test(words[0])) ||
					names.some(
						(other, i) =>
							i !== index &&
							other.length > model + 1 &&
							words
								.slice(0, model + 1)
								.every((word, j) => word.toLowerCase() === other[j].toLowerCase()),
					))
			)
				model++;
			const initial = Array.from(words[model] ?? "•")[0].toUpperCase();

			// Use the saved garage order to resolve collisions independently of filters and favorites.
			let tone = 0;
			for (const char of bike.id) tone = (tone * 31 + char.charCodeAt(0)) % tones.length;
			if (used.size === tones.length) used.clear();
			while (used.has(tone)) tone = (tone + 1) % tones.length;
			used.add(tone);
			return [bike.id, { initial, tone: tones[tone] }] as const;
		}),
	);
}
