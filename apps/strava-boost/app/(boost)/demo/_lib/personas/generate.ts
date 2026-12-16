import { emptyGarage, type Garage } from "@/lib/equipment";
import type { StravaActivity } from "@/types/strava";

/** A Strava bike as it arrives on the first sync: only its gear id and name. */
export type PersonaBike = {
	gearId: string;
	name: string;
	/** Retired in Strava. Trace does not read this flag yet; kept so the gap stays visible. */
	stravaRetired?: boolean;
};

export type RideSport =
	| "Ride"
	| "GravelRide"
	| "MountainBikeRide"
	| "EMountainBikeRide"
	| "VirtualRide";

/** One habit from a persona's "라이딩 데이터" section. */
export type RidePattern = {
	sport: RideSport;
	/** Strava gear id, `null` for rides with no bike, or weighted choices such as 80/20. */
	gear: string | null | [gearId: string, weight: number][];
	from: string;
	until?: string;
	/** Months of the year (1–12) the habit applies to. All months when omitted. */
	months?: number[];
	days?: "weekday" | "weekend" | "any";
	/** Average rides per week, month or year; exactly one is used. */
	perWeek?: number;
	perMonth?: number;
	perYear?: number;
	/** Rides on consecutive days once it starts, such as a 2–4 day bikepacking trip. */
	streak?: [min: number, max: number];
	/** Rides in one day, such as a commute there and back. */
	timesPerDay?: number;
	km: [min: number, max: number];
	/** Moving speed in km/h. Slow speeds model trail riding where time matters more than distance. */
	kmh: [min: number, max: number];
	/** Chance that Strava sets the trainer flag. Indoor apps do not always set it. */
	trainer?: number;
	/** Climbing per km in metres. */
	climb?: number;
	names: string[];
};

export type PersonaSpec = {
	id: string;
	/** Shown in the demo banner. */
	label: string;
	seed: number;
	bikes: PersonaBike[];
	rides: RidePattern[];
};

const DAY = 86_400_000;
/** Persona rides are in Korea; Strava keeps local time beside UTC. */
const KST = 9 * 3_600_000;

/** Small deterministic generator so every evaluation sees the same rides. */
function random(seed: number) {
	let state = seed >>> 0;
	return () => {
		state = (state + 0x6d2b79f5) >>> 0;
		let t = state;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
	};
}

const between = (next: () => number, [min, max]: [number, number]) => min + (max - min) * next();

function weeklyRate(pattern: RidePattern) {
	if (pattern.perWeek !== undefined) return pattern.perWeek;
	if (pattern.perMonth !== undefined) return (pattern.perMonth * 12) / 52;
	return (pattern.perYear ?? 0) / 52;
}

function eligible(pattern: RidePattern, day: Date) {
	const weekday = day.getUTCDay();
	const weekend = weekday === 0 || weekday === 6;
	if (pattern.days === "weekday" && weekend) return false;
	if (pattern.days === "weekend" && !weekend) return false;
	return !pattern.months || pattern.months.includes(day.getUTCMonth() + 1);
}

function pickGear(pattern: RidePattern, next: () => number) {
	if (!Array.isArray(pattern.gear)) return pattern.gear;
	const total = pattern.gear.reduce((sum, [, weight]) => sum + weight, 0);
	let roll = next() * total;
	for (const [gearId, weight] of pattern.gear) {
		roll -= weight;
		if (roll < 0) return gearId;
	}
	return pattern.gear.at(-1)?.[0] ?? null;
}

/** Strava activities for every habit, from its start up to `now`. */
export function personaActivities(spec: PersonaSpec, now = Date.now()): StravaActivity[] {
	const activities: StravaActivity[] = [];
	// Today in Korea, as a UTC midnight so day arithmetic ignores the time zone.
	const today = Math.floor((now + KST) / DAY) * DAY;
	spec.rides.forEach((pattern, index) => {
		const next = random(spec.seed * 31 + index);
		const daysPerWeek = pattern.days === "weekday" ? 5 : pattern.days === "weekend" ? 2 : 7;
		const streak = pattern.streak ? (pattern.streak[0] + pattern.streak[1]) / 2 : 1;
		const chance = weeklyRate(pattern) / daysPerWeek / streak;
		const last = Math.min(pattern.until ? Date.parse(pattern.until) : today, today);
		let left = 0;
		for (let at = Date.parse(pattern.from); at <= last; at += DAY) {
			const day = new Date(at);
			if (!left) {
				if (!eligible(pattern, day) || next() >= chance) continue;
				left = pattern.streak ? Math.round(between(next, pattern.streak)) : 1;
			}
			left -= 1;
			const weekend = day.getUTCDay() === 0 || day.getUTCDay() === 6;
			for (let time = 0; time < (pattern.timesPerDay ?? 1); time++) {
				const km = between(next, pattern.km);
				const kmh = between(next, pattern.kmh);
				const moving = Math.round((km / kmh) * 3600);
				// Weekday rides start in the evening, weekend rides in the morning; a second ride of the
				// day is the trip home.
				const hour = pattern.timesPerDay ? 8 + time * 10 : weekend ? 7 : 19;
				const local = at + hour * 3_600_000 + Math.floor(next() * 50) * 60_000;
				if (local > now + KST) continue;
				const id = Number(spec.id) * 1_000_000 + activities.length + 1;
				const name = pattern.names[Math.floor(next() * pattern.names.length)];
				const trainer = pattern.trainer !== undefined && next() < pattern.trainer;
				activities.push({
					id,
					name,
					distance: Math.round(km * 1000),
					moving_time: moving,
					elapsed_time: Math.round(moving * (1.1 + next() * 0.3)),
					type: pattern.sport === "VirtualRide" ? "VirtualRide" : "Ride",
					sport_type: pattern.sport,
					start_date: new Date(local - KST).toISOString(),
					start_date_local: new Date(local).toISOString(),
					gear_id: pickGear(pattern, next),
					average_speed: km / (moving / 1000),
					max_speed: (kmh / 3.6) * 1.8,
					total_elevation_gain: Math.round(km * (pattern.climb ?? 8) * (0.6 + next() * 0.8)),
					...(trainer ? { trainer: true } : {}),
				});
			}
		}
	});
	return activities.sort((a, b) => Date.parse(b.start_date) - Date.parse(a.start_date));
}

/**
 * The state right after the first sign-in: bikes Strava had rides for, named as in Strava, with
 * no dates, parts or maintenance. Evaluations start here, as a new user would.
 */
export function personaData(spec: PersonaSpec, now = Date.now()) {
	const activities = personaActivities(spec, now);
	const ridden = new Set(activities.map((a) => a.gear_id));
	const garage: Garage = emptyGarage();
	garage.bikes = spec.bikes
		.filter((bike) => ridden.has(bike.gearId))
		.map((bike) => ({ id: `bike-${bike.gearId}`, name: bike.name, stravaGearId: bike.gearId }));
	return { garage, activities };
}
