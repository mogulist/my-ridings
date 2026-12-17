import type { StravaActivity } from "@/types/strava";
import { countsCalendarDays } from "./maintenance-methods";

/**
 * Every mounting position. The first nine existed from the start; the rest were added so
 * suspension, e-bike and contact parts can be tracked. Stored keys must never be renamed.
 */
export const slots = {
	handlebar: { label: "핸들바", kind: "handlebar" },
	wheelset: { label: "휠셋", kind: "wheelset" },
	tire_front: { label: "앞 타이어", kind: "tire" },
	tire_rear: { label: "뒤 타이어", kind: "tire" },
	chain: { label: "체인", kind: "chain" },
	cassette: { label: "스프라켓", kind: "cassette" },
	derailleur: { label: "뒷변속기", kind: "derailleur" },
	brake_front: { label: "앞 브레이크", kind: "brake" },
	brake_rear: { label: "뒤 브레이크", kind: "brake" },
	// The crank area splits three ways; one part can also include the others (see includableSlots).
	crankset: { label: "크랭크", kind: "crankset" },
	power_meter: { label: "파워미터·스파이더", kind: "power_meter" },
	chainring: { label: "체인링", kind: "chainring" },
	pad_front: { label: "앞 브레이크 패드", kind: "brake_pad" },
	pad_rear: { label: "뒤 브레이크 패드", kind: "brake_pad" },
	rotor_front: { label: "앞 로터", kind: "rotor" },
	rotor_rear: { label: "뒤 로터", kind: "rotor" },
	fork: { label: "서스펜션 포크", kind: "fork" },
	shock: { label: "리어 쇽", kind: "shock" },
	dropper: { label: "드로퍼 포스트", kind: "dropper" },
	saddle: { label: "안장", kind: "saddle" },
	pedals: { label: "페달", kind: "pedals" },
	battery: { label: "배터리", kind: "battery" },
	motor: { label: "드라이브 유닛", kind: "motor" },
} as const;
export type Slot = keyof typeof slots;
export type PartKind = (typeof slots)[Slot]["kind"];
export type Configuration = Partial<Record<Slot, string>>;

export const bikeTypes = {
	road: "로드",
	gravel: "그래블",
	mtb: "MTB",
	emtb: "e-MTB·e-bike",
	city: "생활·통근",
} as const;
export type BikeType = keyof typeof bikeTypes;

/** Positions shown by default for each kind of bike; any other slot can still be opened. */
export const bikeTypeSlots: Record<BikeType, Slot[]> = {
	road: [
		"handlebar",
		"wheelset",
		"tire_front",
		"tire_rear",
		"chain",
		"cassette",
		"derailleur",
		"crankset",
		"power_meter",
		"chainring",
		"brake_front",
		"brake_rear",
		"pad_front",
		"pad_rear",
		"rotor_front",
		"rotor_rear",
		"saddle",
		"pedals",
	],
	gravel: [
		"handlebar",
		"wheelset",
		"tire_front",
		"tire_rear",
		"chain",
		"cassette",
		"derailleur",
		"crankset",
		"power_meter",
		"chainring",
		"brake_front",
		"brake_rear",
		"pad_front",
		"pad_rear",
		"rotor_front",
		"rotor_rear",
		"dropper",
		"saddle",
		"pedals",
	],
	mtb: [
		"fork",
		"shock",
		"dropper",
		"handlebar",
		"wheelset",
		"tire_front",
		"tire_rear",
		"chain",
		"cassette",
		"derailleur",
		"crankset",
		"power_meter",
		"chainring",
		"brake_front",
		"brake_rear",
		"pad_front",
		"pad_rear",
		"rotor_front",
		"rotor_rear",
		"saddle",
		"pedals",
	],
	emtb: [
		"battery",
		"motor",
		"fork",
		"shock",
		"dropper",
		"handlebar",
		"wheelset",
		"tire_front",
		"tire_rear",
		"chain",
		"cassette",
		"derailleur",
		"crankset",
		"power_meter",
		"chainring",
		"brake_front",
		"brake_rear",
		"pad_front",
		"pad_rear",
		"rotor_front",
		"rotor_rear",
		"saddle",
		"pedals",
	],
	city: [
		"handlebar",
		"wheelset",
		"tire_front",
		"tire_rear",
		"chain",
		"brake_front",
		"brake_rear",
		"pad_front",
		"pad_rear",
		"saddle",
		"pedals",
	],
};

/** Bikes without a type keep the original nine positions until the user picks one. */
export const legacySlots: Slot[] = [
	"handlebar",
	"wheelset",
	"tire_front",
	"tire_rear",
	"chain",
	"cassette",
	"derailleur",
	"brake_front",
	"brake_rear",
];

export const slotsForBike = (bike: Pick<Bike, "type"> | undefined): Slot[] =>
	bike?.type ? bikeTypeSlots[bike.type] : legacySlots;

export type Bike = {
	id: string;
	name: string;
	stravaGearId: string | null;
	/** Decides which positions the bike page offers by default. */
	type?: BikeType;
	usedFrom?: string | null;
	usedUntil?: string | null;
	favorite?: boolean;
	note?: string;
};
export type Part = {
	id: string;
	name: string;
	kind: PartKind;
	startedAt: string;
	initialKm: number;
	/** Riding hours before tracking started, for parts serviced by hours. */
	initialHours?: number;
	/**
	 * Positions built into this part, such as a crankset with its power meter and chainring, or
	 * a power meter with an integrated chainring. Those positions take no separate part.
	 */
	includes?: Slot[];
	retiredAt: string | null;
	note?: string;
};
export type Installation = {
	id: string;
	bikeId: string;
	at: string;
	parts: Configuration;
	changedSlots?: Slot[];
};
export type Assignment = {
	activityId: number;
	bikeId: string;
	presetId?: string;
	parts: Configuration;
};
export type Preset = {
	id: string;
	bikeId: string;
	name: string;
	parts: Configuration;
	usedFrom?: string | null;
	usedUntil?: string | null;
	estimated?: boolean;
	note?: string;
};
export const chainServiceNames = {
	"chain-waxing": "체인 왁싱",
	"chain-oiling": "체인 오일링",
} as const;
export type ChainServiceType = keyof typeof chainServiceNames;

/**
 * One action the user can record for a rule, such as a hot wax or a drip-wax top-up.
 * `km` and `days` say how long the action lasts: the latest action sets the next service.
 */
export type ServiceTask = {
	id: string;
	name: string;
	/** Distance the action lasts (유효 거리). */
	km: number | null;
	/** Days on a bike the action lasts (유효 기간). */
	days: number | null;
	/** Riding hours the action lasts, for suspension and e-bike service. */
	hours?: number | null;
	/** Count calendar days even while the part is off the bike, e.g. drying tire sealant. */
	calendarDays?: boolean;
};

/**
 * One counter of maintenance for one target. Its tasks are interchangeable actions with
 * different lifetimes; something that accumulates separately, like a periodic deep clean,
 * is its own rule. Rules without `tasks` were stored before tasks existed: their own name,
 * km and days describe the only task.
 */
export type ServiceRule = {
	id: string;
	targetId: string;
	name: string;
	/** Older clients read this to accept chain rules; it no longer drives behaviour. */
	type?: ChainServiceType;
	/** Catalog method the tasks were created from, kept for display and later defaults. */
	method?: string;
	tasks?: ServiceTask[];
	km: number | null;
	days: number | null;
};
export type ServiceEvent = {
	id: string;
	ruleId: string;
	/** Missing on records made before tasks existed: they count as the rule's first task. */
	taskId?: string;
	at: string;
	note: string;
	/** Product as the user typed it, reused as a suggestion for later records. */
	product?: string;
};
export type Garage = {
	bikes: Bike[];
	parts: Part[];
	installations: Installation[];
	assignments: Assignment[];
	presets: Preset[];
	rules: ServiceRule[];
	services: ServiceEvent[];
};
export const emptyGarage = (): Garage => ({
	bikes: [],
	parts: [],
	installations: [],
	assignments: [],
	presets: [],
	rules: [],
	services: [],
});
export const kindLabels: Record<PartKind, string> = {
	handlebar: "핸들바",
	wheelset: "휠셋",
	tire: "타이어",
	chain: "체인",
	cassette: "스프라켓",
	derailleur: "뒷변속기",
	brake: "브레이크",
	crankset: "크랭크셋·크랭크 암",
	power_meter: "파워미터·스파이더",
	chainring: "체인링",
	brake_pad: "브레이크 패드",
	rotor: "로터",
	fork: "서스펜션 포크",
	shock: "리어 쇽",
	dropper: "드로퍼 포스트",
	saddle: "안장",
	pedals: "페달",
	battery: "배터리",
	motor: "드라이브 유닛",
};
export const isRide = (a: StravaActivity) => /ride$/i.test(a.sport_type || a.type);
/**
 * The one indoor rule for every screen: a trainer ride or a virtual ride. Zwift and similar apps
 * often upload VirtualRide without the trainer flag, so both are checked.
 */
export const isIndoorRide = (a: Pick<StravaActivity, "trainer" | "type" | "sport_type">) =>
	Boolean(a.trainer || (a.sport_type || a.type) === "VirtualRide");
/** Drivetrain and contact parts wear on a trainer too; wheels, tires, brakes and suspension do not. */
const indoorSlots = new Set<Slot>([
	"chain",
	"cassette",
	"derailleur",
	"crankset",
	"power_meter",
	"chainring",
	"saddle",
	"pedals",
]);
export const appliesIndoors = (slot: Slot) => indoorSlots.has(slot);

/** Which positions a part of each kind may include: a crank can come with everything outboard. */
export const includableSlots: Partial<Record<PartKind, Slot[]>> = {
	crankset: ["power_meter", "chainring"],
	power_meter: ["chainring"],
};
/** The positions a part covers besides its own, limited to what its kind can include. */
export const partIncludes = (part: Pick<Part, "kind" | "includes"> | undefined): Slot[] =>
	part?.includes?.filter((slot) => includableSlots[part.kind]?.includes(slot)) ?? [];
/**
 * Lay a combination or per-ride change over what was mounted. A crankset that brings its own
 * power meter or chainring empties those positions instead of clashing with the old parts.
 */
export function overlayConfiguration(
	garage: Garage,
	base: Configuration,
	overrides: Configuration,
) {
	const result: Configuration = { ...base, ...overrides };
	for (const id of Object.values(overrides))
		for (const slot of partIncludes(garage.parts.find((part) => part.id === id)))
			if (!(slot in overrides)) delete result[slot];
	return result;
}
/** Positions on a configuration that are part of another mounted part, with that part's id. */
export function coveredSlots(garage: Garage, config: Configuration) {
	const covered = new Map<Slot, string>();
	for (const id of Object.values(config)) {
		const part = garage.parts.find((item) => item.id === id);
		for (const slot of partIncludes(part)) covered.set(slot, id!);
	}
	return covered;
}
/** Whether rides on a trainer count for this kind of part. */
export const kindAppliesIndoors = (kind: PartKind) =>
	(Object.keys(slots) as Slot[]).some((slot) => slots[slot].kind === kind && appliesIndoors(slot));
export const activityTime = (a: StravaActivity) => Date.parse(a.start_date);

/** Rank current bikes without changing the stored order or historical assignments. */
export function bikeChoices(garage: Garage, activities: StravaActivity[], now = Date.now()) {
	const recent = now - 90 * 86400000;
	const counts = new Map<string, number>();
	const latest = new Map<string, number>();
	const explicit = new Map(garage.assignments.map((a) => [a.activityId, a.bikeId]));
	const linked = new Map(
		garage.bikes.filter((b) => b.stravaGearId).map((b) => [b.stravaGearId, b.id]),
	);
	const seen = new Set<number>();
	for (const a of activities) {
		const at = activityTime(a);
		if (!isRide(a) || !Number.isFinite(at) || at < recent || at > now || seen.has(a.id)) continue;
		seen.add(a.id);
		const id = explicit.get(a.id) ?? linked.get(a.gear_id);
		if (!id) continue;
		counts.set(id, (counts.get(id) ?? 0) + 1);
		latest.set(id, Math.max(latest.get(id) ?? 0, at));
	}
	const current = garage.bikes
		.filter((b) => !b.usedUntil)
		.sort(
			(a, b) =>
				Number(Boolean(b.favorite)) - Number(Boolean(a.favorite)) ||
				(counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0) ||
				(latest.get(b.id) ?? 0) - (latest.get(a.id) ?? 0),
		);
	return { current, retired: garage.bikes.filter((b) => Boolean(b.usedUntil)) };
}

/** Keep an existing selection; use current-bike ranking only when choosing a default. */
export function preferredBikeId(garage: Garage, activities: StravaActivity[], selected = "") {
	if (garage.bikes.some((b) => b.id === selected)) return selected;
	return bikeChoices(garage, activities).current[0]?.id ?? "";
}

export function partPeriods(garage: Garage, partId: string, now = Date.now()) {
	const part = garage.parts.find((p) => p.id === partId);
	if (!part) return [];
	const periods: { bikeId: string; start: number; end: number; current: boolean }[] = [];
	for (const bike of garage.bikes) {
		const history = garage.installations
			.filter((i) => i.bikeId === bike.id)
			.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
		for (let index = 0; index < history.length; index++) {
			if (!Object.values(history[index].parts).includes(partId)) continue;
			const start = Math.max(Date.parse(history[index].at), Date.parse(part.startedAt));
			const end = Math.min(
				history[index + 1] ? Date.parse(history[index + 1].at) : now,
				part.retiredAt ? Date.parse(part.retiredAt) : now,
				now,
			);
			if (end <= start) continue;
			const current = !history[index + 1] && !part.retiredAt;
			const previous = periods.at(-1);
			if (previous?.bikeId === bike.id && previous.end === start) {
				previous.end = end;
				previous.current = current;
			} else periods.push({ bikeId: bike.id, start, end, current });
		}
	}
	return periods.sort((a, b) => b.start - a.start);
}

/** Where a part is mounted now, or null while it is off every bike. */
export function currentPlacement(garage: Garage, partId: string, now = Date.now()) {
	const period = partPeriods(garage, partId, now).find((item) => item.current);
	return period ? { bikeId: period.bikeId, since: period.start } : null;
}

/** The single slot a part kind fits, or undefined when the user must pick (front or rear tire). */
export function onlySlotFor(kind: PartKind) {
	const matches = (Object.keys(slots) as Slot[]).filter((slot) => slots[slot].kind === kind);
	return matches.length === 1 ? matches[0] : undefined;
}

export function configurationAt(garage: Garage, bikeId: string, at: string): Configuration {
	return (
		garage.installations
			.filter((i) => i.bikeId === bikeId && Date.parse(i.at) <= Date.parse(at))
			.sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0]?.parts ?? {}
	);
}

function replaceSlots(
	installed: Configuration,
	changedSlots: Slot[],
	replacements: Partial<Record<Slot, string | null>>,
) {
	const result = { ...installed };
	for (const slot of changedSlots) {
		const partId = replacements[slot];
		if (partId) result[slot] = partId;
		else delete result[slot];
	}
	return result;
}

/** A dated full snapshot stays readable by older clients. changedSlots identifies what to carry forward on a backdated edit. */
export function recordInstallation(
	garage: Garage,
	bikeId: string,
	at: string,
	changes: Partial<Record<Slot, string | null>> | "detachAll",
): Garage {
	const time = Date.parse(at);
	if (!Number.isFinite(time) || time > Date.now()) throw new Error("장착 일시를 확인해 주세요.");
	const history = garage.installations
		.filter((record) => record.bikeId === bikeId)
		.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
	const simultaneous = history.find((record) => Date.parse(record.at) === time);
	const entry: Installation = {
		id: simultaneous?.id ?? crypto.randomUUID(),
		bikeId,
		at,
		parts: {},
	};
	if (changes !== "detachAll") {
		// Mounting a crankset with its own power meter and chainring takes those positions too.
		changes = { ...changes };
		for (const id of Object.values(changes))
			for (const slot of partIncludes(garage.parts.find((part) => part.id === id)))
				if (!(slot in changes)) changes[slot] = null;
		const slotsToChange = Object.keys(changes) as Slot[];
		entry.parts = replaceSlots(configurationAt(garage, bikeId, at), slotsToChange, changes);
		if (!simultaneous || simultaneous.changedSlots)
			entry.changedSlots = [...new Set([...(simultaneous?.changedSlots ?? []), ...slotsToChange])];
	}

	let installed = entry.parts;
	const updated = new Map<string, Installation>();
	if (simultaneous) updated.set(simultaneous.id, entry);
	for (const next of history) {
		if (Date.parse(next.at) <= time) continue;
		// An older full-bike record or explicit full removal resets every slot.
		if (!next.changedSlots) break;
		installed = replaceSlots(installed, next.changedSlots, next.parts);
		updated.set(next.id, { ...next, parts: installed });
	}
	const installations = garage.installations.map((record) => updated.get(record.id) ?? record);
	if (!simultaneous) installations.push(entry);
	return { ...garage, installations };
}

/**
 * The day of a bike's last ride when it has not been ridden for a year and has no end date,
 * as a likely end date for a bike that was sold or retired. Null otherwise.
 */
export function bikeEndSuggestion(
	garage: Garage,
	activities: StravaActivity[],
	bikeId: string,
	now = Date.now(),
) {
	const bike = garage.bikes.find((item) => item.id === bikeId);
	if (!bike || bike.usedUntil) return null;
	let last = Number.NEGATIVE_INFINITY;
	for (const activity of activities)
		if (assignmentFor(garage, activity)?.bikeId === bikeId)
			last = Math.max(last, activityTime(activity));
	if (!Number.isFinite(last) || now - last < 365 * 86_400_000) return null;
	const day = new Date(last);
	day.setHours(0, 0, 0, 0);
	return day.toISOString();
}

/**
 * When a bike started being ridden: its saved start date, otherwise the day of its first ride or
 * first installation record, whichever is earlier. Parts that came with the bike start here.
 */
export function bikeStart(garage: Garage, activities: StravaActivity[], bikeId: string) {
	const bike = garage.bikes.find((item) => item.id === bikeId);
	if (!bike) return null;
	if (bike.usedFrom)
		return { at: new Date(`${bike.usedFrom}T00:00`).toISOString(), source: "saved" as const };
	let firstRide = Number.POSITIVE_INFINITY;
	for (const activity of activities)
		if (assignmentFor(garage, activity)?.bikeId === bikeId)
			firstRide = Math.min(firstRide, activityTime(activity));
	const firstInstall = Math.min(
		...garage.installations
			.filter((record) => record.bikeId === bikeId)
			.map((record) => Date.parse(record.at)),
	);
	if (!Number.isFinite(firstRide) && !Number.isFinite(firstInstall)) return null;
	if (firstInstall <= firstRide)
		return { at: new Date(firstInstall).toISOString(), source: "firstInstall" as const };
	const day = new Date(firstRide);
	day.setHours(0, 0, 0, 0);
	return { at: day.toISOString(), source: "firstRide" as const };
}

/** Since when the part now in a slot has been there, or null when the slot is empty. */
export function installedSince(garage: Garage, bikeId: string, slot: Slot, now = Date.now()) {
	const history = garage.installations
		.filter((record) => record.bikeId === bikeId && Date.parse(record.at) <= now)
		.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
	let current: string | undefined;
	let since: number | null = null;
	for (const record of history) {
		const partId = record.parts[slot];
		if (partId === current) continue;
		current = partId;
		since = partId ? Date.parse(record.at) : null;
	}
	return since;
}

/**
 * Mounts a part from `at`, keeping it through later full records of the bike that leave its slot
 * empty only because they were saved before this backdated mount.
 */
export function mountFrom(garage: Garage, bikeId: string, at: string, slot: Slot, partId: string) {
	const installed = recordInstallation(garage, bikeId, at, { [slot]: partId });
	const later = installed.installations
		.filter((record) => record.bikeId === bikeId && Date.parse(record.at) > Date.parse(at))
		.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
	const carried = new Set<string>();
	for (const record of later) {
		const cleared = !record.changedSlots && !Object.keys(record.parts).length;
		if (cleared || record.changedSlots?.includes(slot) || record.parts[slot]) break;
		carried.add(record.id);
	}
	return {
		...installed,
		installations: installed.installations.map((record) =>
			carried.has(record.id) ? { ...record, parts: { ...record.parts, [slot]: partId } } : record,
		),
	};
}

/**
 * Installs a part as having been on the bike since `at`, such as a part that came with the bike.
 * A part registered later has its start date moved back so its distance counts from then.
 */
export function installSince(
	garage: Garage,
	bikeId: string,
	at: string,
	slot: Slot,
	partId: string,
) {
	const parts = garage.parts.map((part) =>
		part.id === partId && Date.parse(part.startedAt) > Date.parse(at)
			? { ...part, startedAt: at }
			: part,
	);
	return mountFrom({ ...garage, parts }, bikeId, at, slot, partId);
}

export type EndingPartChoice = "store" | "retire" | "keep";

/**
 * Sorts out the parts still on a bike when it is sold or retired at `at`: each is taken off into
 * storage, taken off and retired with the bike, or left on (sold with the bike, for example).
 */
export function endBikeParts(
	garage: Garage,
	bikeId: string,
	at: string,
	choices: Record<string, EndingPartChoice>,
): Garage {
	const mounted = configurationAt(garage, bikeId, at);
	const off = (Object.keys(mounted) as Slot[]).filter(
		(slot) => (choices[mounted[slot]!] ?? "keep") !== "keep",
	);
	if (!off.length) return garage;
	const detached = recordInstallation(
		garage,
		bikeId,
		at,
		Object.fromEntries(off.map((slot) => [slot, null])),
	);
	return {
		...detached,
		parts: detached.parts.map((part) =>
			choices[part.id] === "retire" && off.some((slot) => mounted[slot] === part.id)
				? { ...part, retiredAt: at }
				: part,
		),
	};
}

/**
 * Deletes one installation record, as if it had never been entered. Later records that only
 * changed some slots are rebuilt from the configuration before it, up to the next full record.
 */
export function removeInstallation(garage: Garage, installationId: string): Garage {
	const removed = garage.installations.find((record) => record.id === installationId);
	if (!removed) return garage;
	const time = Date.parse(removed.at);
	const others = garage.installations.filter((record) => record.id !== installationId);
	const rest = { ...garage, installations: others };
	let installed = configurationAt(rest, removed.bikeId, removed.at);
	const updated = new Map<string, Installation>();
	const later = others
		.filter((record) => record.bikeId === removed.bikeId && Date.parse(record.at) > time)
		.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
	for (const next of later) {
		if (!next.changedSlots) break;
		installed = replaceSlots(installed, next.changedSlots, next.parts);
		updated.set(next.id, { ...next, parts: installed });
	}
	return { ...rest, installations: others.map((record) => updated.get(record.id) ?? record) };
}

/** The change one record made, so it can be entered again at another time. */
function installationChanges(garage: Garage, record: Installation) {
	if (record.changedSlots)
		return Object.fromEntries(
			record.changedSlots.map((slot) => [slot, record.parts[slot] ?? null]),
		) as Partial<Record<Slot, string | null>>;
	if (!Object.keys(record.parts).length) return "detachAll" as const;
	// A full record replaces every slot, including those it leaves empty.
	const before = configurationAt(removeInstallation(garage, record.id), record.bikeId, record.at);
	const changes: Partial<Record<Slot, string | null>> = {};
	for (const slot of Object.keys({ ...before, ...record.parts }) as Slot[])
		changes[slot] = record.parts[slot] ?? null;
	return changes;
}

/** Moves one installation record to another time, keeping the parts it changed. */
export function moveInstallation(garage: Garage, installationId: string, at: string): Garage {
	const record = garage.installations.find((item) => item.id === installationId);
	if (!record) return garage;
	const changes = installationChanges(garage, record);
	const rest = removeInstallation(garage, installationId);
	const known = new Set(rest.installations.map((item) => item.id));
	const moved = recordInstallation(rest, record.bikeId, at, changes);
	// Keep the record's id unless it merged into another record at the same time.
	return {
		...moved,
		installations: moved.installations.map((item) =>
			known.has(item.id) ? item : { ...item, id: record.id },
		),
	};
}

const sportBikeTypes: Record<string, BikeType> = {
	Ride: "road",
	GravelRide: "gravel",
	MountainBikeRide: "mtb",
	EMountainBikeRide: "emtb",
	EBikeRide: "emtb",
};

/**
 * The kind of bike its outdoor rides point to, such as an MTB for mostly MountainBikeRide, or
 * undefined with too few rides or no clear majority. Strava gear carries no type of its own.
 */
export function guessBikeType(
	garage: Garage,
	activities: StravaActivity[],
	bikeId: string,
): BikeType | undefined {
	const counts = new Map<BikeType, number>();
	let total = 0;
	for (const activity of activities) {
		if (isIndoorRide(activity) || assignmentFor(garage, activity)?.bikeId !== bikeId) continue;
		const type = sportBikeTypes[activity.sport_type || activity.type];
		if (!type) continue;
		counts.set(type, (counts.get(type) ?? 0) + 1);
		total++;
	}
	const [type, count] = [...counts].sort((a, b) => b[1] - a[1])[0] ?? [];
	return type && total >= 3 && count! / total >= 0.6 ? type : undefined;
}

/** The bike's saved type, or the one its rides suggest. */
export const bikeTypeOrGuess = (garage: Garage, activities: StravaActivity[], bike: Bike) =>
	bike.type ?? guessBikeType(garage, activities, bike.id);

export function assignmentFor(garage: Garage, activity: StravaActivity): Assignment | null {
	if (!isRide(activity)) return null;
	const explicit = garage.assignments.find((a) => a.activityId === activity.id);
	if (explicit) return explicit;
	const bike = garage.bikes.find((b) => b.stravaGearId && b.stravaGearId === activity.gear_id);
	if (!bike) return null;
	return {
		activityId: activity.id,
		bikeId: bike.id,
		parts: configurationAt(garage, bike.id, activity.start_date),
	};
}

export type PartUsage = {
	/** Distance including the distance entered before tracking started (unless `since` is given). */
	km: number;
	/** Moving time of the counted rides, plus hours entered before tracking. */
	hours: number;
	rides: number;
	/** Indoor rides the part was on but which do not wear it, such as tires on a trainer. */
	skippedIndoorKm: number;
	skippedIndoorRides: number;
};

/** Distance, riding time and ride count for one part, with indoor rides counted per position. */
export function partUsage(
	garage: Garage,
	activities: StravaActivity[],
	partId: string,
	since?: string,
	/** Ends the count early, such as at the end of one installation period. */
	before?: number,
): PartUsage {
	const usage: PartUsage = { km: 0, hours: 0, rides: 0, skippedIndoorKm: 0, skippedIndoorRides: 0 };
	const part = garage.parts.find((p) => p.id === partId);
	if (!part) return usage;
	const from = Math.max(Date.parse(part.startedAt), since ? Date.parse(since) : -Infinity);
	const until = Math.min(
		part.retiredAt ? Date.parse(part.retiredAt) : Infinity,
		before ?? Infinity,
	);
	let meters = 0;
	let seconds = 0;
	let skipped = 0;
	for (const a of activities) {
		if (activityTime(a) < from || activityTime(a) >= until) continue;
		const assignment = assignmentFor(garage, a);
		const mounted = Object.entries(assignment?.parts ?? {}).filter(([, id]) => id === partId);
		if (!mounted.length) continue;
		const indoor = isIndoorRide(a);
		if (indoor && !mounted.some(([slot]) => appliesIndoors(slot as Slot))) {
			skipped += a.distance;
			usage.skippedIndoorRides++;
			continue;
		}
		meters += a.distance;
		seconds += a.moving_time || 0;
		usage.rides++;
	}
	usage.km = meters / 1000 + (since ? 0 : part.initialKm);
	usage.hours = seconds / 3600 + (since ? 0 : (part.initialHours ?? 0));
	usage.skippedIndoorKm = skipped / 1000;
	return usage;
}

export function partDistance(
	garage: Garage,
	activities: StravaActivity[],
	partId: string,
	since?: string,
): number {
	return partUsage(garage, activities, partId, since).km;
}

export type UsageTotals = {
	km: number;
	hours: number;
	rides: number;
	indoorKm: number;
	indoorRides: number;
};
const emptyTotals = (): UsageTotals => ({ km: 0, hours: 0, rides: 0, indoorKm: 0, indoorRides: 0 });

/** The calendar year of a ride where it was ridden, as Strava reports it. */
const rideYear = (a: StravaActivity) => Number((a.start_date_local || a.start_date).slice(0, 4));

export type BikeYearSummary = {
	total: UsageTotals;
	byYear: Map<number, UsageTotals>;
	lastRideAt: number | null;
};

/**
 * Totals per Trace bike and year: explicit ride assignments first, then the linked Strava bike.
 * Rides with no bike are collected under the empty id "".
 */
export function bikeSummaries(garage: Garage, activities: StravaActivity[]) {
	const result = new Map<string, BikeYearSummary>();
	for (const a of activities) {
		if (!isRide(a)) continue;
		const id = assignmentFor(garage, a)?.bikeId ?? "";
		let summary = result.get(id);
		if (!summary) {
			summary = { total: emptyTotals(), byYear: new Map(), lastRideAt: null };
			result.set(id, summary);
		}
		const year = rideYear(a);
		let yearly = summary.byYear.get(year);
		if (!yearly) {
			yearly = emptyTotals();
			summary.byYear.set(year, yearly);
		}
		const indoor = isIndoorRide(a);
		for (const totals of [summary.total, yearly]) {
			totals.km += a.distance / 1000;
			totals.hours += (a.moving_time || 0) / 3600;
			totals.rides++;
			if (indoor) {
				totals.indoorKm += a.distance / 1000;
				totals.indoorRides++;
			}
		}
		summary.lastRideAt = Math.max(summary.lastRideAt ?? 0, activityTime(a));
	}
	return result;
}

/** Every rule as tasks: a rule stored before methods existed becomes one task with its own id. */
export function ruleTasks(rule: ServiceRule): ServiceTask[] {
	if (rule.tasks?.length) return rule.tasks;
	return [{ id: rule.id, name: rule.name, km: rule.km, days: rule.days }];
}

/** The task an event recorded; records without a known task count as the rule's first task. */
export function eventTask(rule: ServiceRule, event: ServiceEvent): ServiceTask {
	const tasks = ruleTasks(rule);
	return tasks.find((task) => task.id === event.taskId) ?? tasks[0];
}

const DAY = 86400000;

/** Days since `since`, counting only time on a bike unless the task follows the calendar. */
function usageDays(
	garage: Garage,
	part: Part | undefined,
	since: number,
	now: number,
	calendarDays = false,
) {
	const calendar = {
		days: Math.max(0, Math.floor((now - since) / DAY)),
		basis: "calendar" as const,
	};
	if (!part || calendarDays) return calendar;
	const periods = partPeriods(garage, part.id, now);
	// Parts tracked only through ride assignments have no installation history to follow.
	if (!periods.length) return calendar;
	const mounted = periods.reduce(
		(sum, period) => sum + Math.max(0, period.end - Math.max(period.start, since)),
		0,
	);
	return { days: Math.floor(mounted / DAY), basis: "mounted" as const };
}

export type ServiceState = "unknown" | "ok" | "soon" | "due";
export type TaskStatus = {
	/** The latest recorded task, whose lifetime sets the next service; the first task before any record. */
	task: ServiceTask;
	last: string | null;
	km: number;
	/** Riding hours since the latest record. */
	hours: number;
	days: number;
	/** "mounted" skips days the part spent off every bike. */
	daysBasis: "mounted" | "calendar";
	ratio: number;
	state: ServiceState;
};

const stateFor = (ratio: number): ServiceState =>
	ratio >= 1 ? "due" : ratio >= 0.8 ? "soon" : "ok";

/** Distance and time since the latest record, measured against that record's task lifetime. */
export function serviceStatus(
	garage: Garage,
	activities: StravaActivity[],
	rule: ServiceRule,
	now = Date.now(),
): TaskStatus {
	const part = garage.parts.find((p) => p.id === rule.targetId);
	const event = garage.services
		.filter((e) => e.ruleId === rule.id && Date.parse(e.at) <= now)
		.sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0];
	// Existing mileage does not establish a last service date. Ask for a baseline.
	if (!event)
		return {
			task: ruleTasks(rule)[0],
			last: null,
			km: 0,
			hours: 0,
			days: 0,
			daysBasis: "calendar",
			ratio: 0,
			state: "unknown",
		};
	const task = eventTask(rule, event);
	const last = event.at;
	let km = 0;
	let hours = 0;
	if (part) {
		const usage = partUsage(garage, activities, part.id, last);
		km = usage.km;
		hours = usage.hours;
	} else
		for (const a of activities) {
			if (activityTime(a) < Date.parse(last) || isIndoorRide(a)) continue;
			if (assignmentFor(garage, a)?.bikeId !== rule.targetId) continue;
			km += a.distance / 1000;
			hours += (a.moving_time || 0) / 3600;
		}
	const used = usageDays(
		garage,
		part,
		Date.parse(last),
		now,
		countsCalendarDays(rule.method, task),
	);
	const ratio = Math.max(
		task.km ? km / task.km : 0,
		task.days ? used.days / task.days : 0,
		task.hours ? hours / task.hours : 0,
	);
	return {
		task,
		last,
		km,
		hours,
		days: used.days,
		daysBasis: used.basis,
		ratio,
		state: stateFor(ratio),
	};
}

const urgencyOrder: Record<ServiceState, number> = { due: 0, soon: 1, ok: 2, unknown: 3 };

/**
 * Sort order for the maintenance list: due, then soon, then fine, then never recorded;
 * within a state, the one closest to its limit first. Part kinds are mixed on purpose.
 */
export function compareServiceUrgency(a: TaskStatus, b: TaskStatus) {
	return urgencyOrder[a.state] - urgencyOrder[b.state] || b.ratio - a.ratio;
}

/** Products the user typed before, most recent first, optionally for one task name. */
export function serviceProducts(garage: Garage, taskName?: string) {
	const rules = new Map(garage.rules.map((rule) => [rule.id, rule]));
	const products: string[] = [];
	for (const event of [...garage.services].sort((a, b) => Date.parse(b.at) - Date.parse(a.at))) {
		const rule = rules.get(event.ruleId);
		if (!event.product || !rule) continue;
		if (taskName && eventTask(rule, event).name !== taskName) continue;
		if (!products.includes(event.product)) products.push(event.product);
	}
	return products;
}

export function validateConfiguration(garage: Garage, config: Configuration, at?: string): void {
	const used = new Set<string>();
	for (const [slot, id] of Object.entries(config)) {
		if (!Object.hasOwn(slots, slot) || typeof id !== "string")
			throw new Error("잘못된 부품 위치입니다.");
		const part = garage.parts.find((p) => p.id === id);
		if (!part || part.kind !== slots[slot as Slot].kind)
			throw new Error("부품 종류와 장착 위치가 맞지 않습니다.");
		if (used.has(id)) throw new Error("같은 부품을 두 위치에 동시에 사용할 수 없습니다.");
		if (at) {
			const beforeStart = Date.parse(at) < Date.parse(part.startedAt);
			const boundary = beforeStart ? part.startedAt : part.retiredAt;
			if (boundary && (beforeStart || Date.parse(at) >= Date.parse(boundary))) {
				const date = new Date(boundary).toLocaleDateString("ko-KR");
				throw new Error(
					`${slots[slot as Slot].label} ‘${part.name}’의 사용 ${beforeStart ? "시작일" : "종료일"}(${date}) ${beforeStart ? "이전" : "이후(종료 시점 포함)"}입니다.`,
				);
			}
		}
		used.add(id);
	}
	for (const [slot, owner] of coveredSlots(garage, config))
		if (config[slot]) {
			const name = garage.parts.find((p) => p.id === owner)?.name ?? "다른 부품";
			throw new Error(`${slots[slot].label}는 ‘${name}’에 포함되어 있어 따로 장착할 수 없습니다.`);
		}
}

const calendarDate = (v: unknown): v is string =>
	typeof v === "string" &&
	/^\d{4}-\d{2}-\d{2}$/.test(v) &&
	Number.isFinite(Date.parse(v)) &&
	new Date(v).toISOString().slice(0, 10) === v;

export function validatePresetUsage(
	preset: Pick<Preset, "usedFrom" | "usedUntil" | "estimated" | "note">,
) {
	if (
		(preset.usedFrom != null && !calendarDate(preset.usedFrom)) ||
		(preset.usedUntil != null && !calendarDate(preset.usedUntil)) ||
		(preset.usedFrom != null && preset.usedUntil != null && preset.usedFrom > preset.usedUntil) ||
		(preset.estimated !== undefined && typeof preset.estimated !== "boolean") ||
		(preset.note !== undefined && (typeof preset.note !== "string" || preset.note.length > 4000))
	)
		throw new Error("조합의 시작일·종료일과 메모를 확인해 주세요.");
}

/** Validate all references at the server boundary, including imported documents. */
export function validateGarage(value: unknown): asserts value is Garage {
	if (!value || typeof value !== "object" || Array.isArray(value))
		throw new Error("장비 데이터 형식이 잘못되었습니다.");
	const g = value as Garage;
	const arrays = [
		"bikes",
		"parts",
		"installations",
		"assignments",
		"presets",
		"rules",
		"services",
	] as const;
	const text = (v: unknown, max = 160): v is string =>
		typeof v === "string" && v.trim().length > 0 && v.length <= max;
	const date = (v: unknown): v is string => typeof v === "string" && Number.isFinite(Date.parse(v));
	const number = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0;
	const interval = (v: unknown) => v === null || (number(v) && v > 0);
	for (const key of arrays) {
		if (
			!Array.isArray(g[key]) ||
			g[key].length > (key === "assignments" ? 20000 : 5000) ||
			g[key].some((v) => !v || typeof v !== "object" || Array.isArray(v))
		)
			throw new Error("장비 목록 형식이 잘못되었습니다.");
		const ids = g[key].map((v) =>
			key === "assignments" ? (v as Assignment).activityId : (v as { id: unknown }).id,
		);
		if (
			ids.some((id) =>
				key === "assignments" ? !(Number.isSafeInteger(id) && Number(id) > 0) : !text(id, 100),
			) ||
			new Set(ids).size !== ids.length
		)
			throw new Error("중복되거나 잘못된 식별자입니다.");
	}
	const bikeIds = new Set(g.bikes.map((b) => b.id));
	if (g.parts.some((p) => bikeIds.has(p.id)))
		throw new Error("자전거와 부품의 식별자는 서로 달라야 합니다.");
	for (const i of g.installations) {
		if (
			i.changedSlots !== undefined &&
			(!Array.isArray(i.changedSlots) ||
				!i.changedSlots.length ||
				i.changedSlots.some((slot) => !Object.hasOwn(slots, slot)))
		)
			throw new Error("변경한 장착 위치를 확인해 주세요.");
		if (!date(i.at) || Date.parse(i.at) > Date.now()) throw new Error("장착 일시를 확인해 주세요.");
	}
	for (const p of g.presets) if (!text(p.name)) throw new Error("조합 이름을 입력해 주세요.");
	for (const preset of g.presets) validatePresetUsage(preset);
	for (const b of g.bikes)
		if (
			!text(b.name) ||
			(b.type !== undefined && !Object.hasOwn(bikeTypes, b.type)) ||
			(b.stravaGearId !== null && !/^b\d+$/.test(b.stravaGearId)) ||
			(b.usedFrom != null && !calendarDate(b.usedFrom)) ||
			(b.usedUntil != null && !calendarDate(b.usedUntil)) ||
			(b.favorite !== undefined && typeof b.favorite !== "boolean") ||
			(b.note !== undefined && (typeof b.note !== "string" || b.note.length > 4000)) ||
			(b.usedFrom != null && b.usedUntil != null && b.usedFrom > b.usedUntil)
		)
			throw new Error("자전거 정보를 확인해 주세요.");
	const gearIds = g.bikes.map((b) => b.stravaGearId).filter(Boolean);
	if (new Set(gearIds).size !== gearIds.length)
		throw new Error("Strava 자전거는 한 대에만 연결할 수 있습니다.");
	for (const p of g.parts)
		if (
			!text(p.name) ||
			!Object.hasOwn(kindLabels, p.kind) ||
			!date(p.startedAt) ||
			Date.parse(p.startedAt) > Date.now() ||
			!number(p.initialKm) ||
			(p.initialHours !== undefined && !number(p.initialHours)) ||
			(p.includes !== undefined &&
				(!Array.isArray(p.includes) ||
					p.includes.some((slot) => !includableSlots[p.kind]?.includes(slot)))) ||
			(p.note !== undefined && (typeof p.note !== "string" || p.note.length > 4000)) ||
			(p.retiredAt !== null &&
				(!date(p.retiredAt) || Date.parse(p.retiredAt) < Date.parse(p.startedAt)))
		)
			throw new Error("부품 정보를 확인해 주세요.");
	for (const v of [...g.installations, ...g.presets, ...g.assignments]) {
		if (!bikeIds.has(v.bikeId) || !v.parts || typeof v.parts !== "object" || Array.isArray(v.parts))
			throw new Error("자전거 또는 조합이 잘못되었습니다.");
		if ("at" in v && (!date(v.at) || Date.parse(v.at) > Date.now()))
			throw new Error("장착 일시를 확인해 주세요.");
		if ("name" in v && !text(v.name)) throw new Error("조합 이름을 입력해 주세요.");
		if ("activityId" in v && (!Number.isSafeInteger(v.activityId) || v.activityId <= 0))
			throw new Error("라이딩 식별자가 잘못되었습니다.");
		if ("presetId" in v && !text(v.presetId, 100)) throw new Error("조합 식별자가 잘못되었습니다.");
		validateConfiguration(g, v.parts, "at" in v ? v.at : undefined);
	}
	// A physical part cannot be installed on two bikes during overlapping intervals.
	if (
		new Set(g.installations.map((i) => `${i.bikeId}:${Date.parse(i.at)}`)).size !==
		g.installations.length
	)
		throw new Error("같은 자전거의 장착 일시가 중복됩니다.");
	const ordered = [...g.installations].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
	const installed = new Map<string, Configuration>();
	const owners = new Map<string, string>();
	for (let index = 0; index < ordered.length; ) {
		let end = index + 1;
		while (end < ordered.length && Date.parse(ordered[end].at) === Date.parse(ordered[index].at))
			end++;
		const batch = ordered.slice(index, end);
		for (const item of batch)
			for (const id of Object.values(installed.get(item.bikeId) ?? {})) owners.delete(id);
		for (const item of batch) {
			for (const id of Object.values(item.parts)) {
				if (owners.has(id))
					throw new Error(
						"한 부품이 여러 자전거에 동시에 장착되어 있습니다. 기존 자전거에서 먼저 분리해 주세요.",
					);
				owners.set(id, item.bikeId);
			}
			installed.set(item.bikeId, item.parts);
		}
		index = end;
	}
	for (const part of g.parts.filter((p) => p.retiredAt)) {
		for (const bike of g.bikes) {
			if (!Object.values(configurationAt(g, bike.id, part.retiredAt!)).includes(part.id)) continue;
			const removed = g.installations
				.filter(
					(record) =>
						record.bikeId === bike.id &&
						Date.parse(record.at) > Date.parse(part.retiredAt!) &&
						!Object.values(record.parts).includes(part.id),
				)
				.sort((a, b) => Date.parse(a.at) - Date.parse(b.at))[0];
			throw new Error(
				removed
					? `‘${part.name}’은(는) ${new Date(removed.at).toLocaleString("ko-KR")}에 ${bike.name}에서 분리했습니다. 사용 종료 일시를 그 뒤로 정해 주세요.`
					: `‘${part.name}’이(가) ${bike.name}에 장착되어 있습니다. 자전거 상세에서 먼저 분리하고 종료해 주세요.`,
			);
		}
	}
	for (const r of g.rules) {
		const part = g.parts.find((p) => p.id === r.targetId);
		if (
			!text(r.name) ||
			(!bikeIds.has(r.targetId) && !part) ||
			(r.type !== undefined &&
				(typeof r.type !== "string" ||
					!Object.hasOwn(chainServiceNames, r.type) ||
					part?.kind !== "chain")) ||
			!interval(r.km) ||
			!interval(r.days) ||
			(r.method !== undefined && !text(r.method, 60)) ||
			(r.tasks === undefined && !r.type && !r.km && !r.days)
		)
			throw new Error("정비 대상과 거리 또는 기간을 입력해 주세요.");
		if (r.tasks !== undefined) {
			if (!Array.isArray(r.tasks) || !r.tasks.length || r.tasks.length > 6)
				throw new Error("정비 작업을 확인해 주세요.");
			for (const t of r.tasks)
				if (
					!t ||
					typeof t !== "object" ||
					!text(t.id, 100) ||
					!text(t.name, 60) ||
					!interval(t.km) ||
					!interval(t.days) ||
					(t.hours !== undefined && !interval(t.hours)) ||
					(!t.km && !t.days && !t.hours) ||
					(t.calendarDays !== undefined && typeof t.calendarDays !== "boolean")
				)
					throw new Error("정비 작업의 이름과 거리 또는 기간을 확인해 주세요.");
			if (new Set(r.tasks.map((t) => t.id)).size !== r.tasks.length)
				throw new Error("정비 작업이 중복됩니다.");
		}
	}
	const rules = new Map(g.rules.map((r) => [r.id, r]));
	for (const s of g.services) {
		const rule = rules.get(s.ruleId);
		if (
			!rule ||
			!date(s.at) ||
			Date.parse(s.at) > Date.now() ||
			typeof s.note !== "string" ||
			s.note.length > 2000 ||
			(s.taskId !== undefined && !ruleTasks(rule).some((t) => t.id === s.taskId)) ||
			(s.product !== undefined && !text(s.product, 80))
		)
			throw new Error("정비 기록을 확인해 주세요.");
	}
}
