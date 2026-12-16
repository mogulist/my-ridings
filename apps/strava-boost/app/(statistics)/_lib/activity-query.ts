import { isIndoorRide, isRide } from "@/lib/equipment";
import { getSportTypeDisplayName } from "@/lib/sport-types";
import { getStravaLocalYear } from "@/lib/strava-date";
import type { StravaActivity } from "@/types/strava";

/**
 * A search box in the style of GitHub's issue filter.
 *
 * - Words are matched against the activity name: `그란폰도 설악`
 * - `key:value` narrows by a field: `type:Ride bike:"Canyon Aeroad" location:outdoor`
 * - Commas inside a value mean OR: `type:Ride,VirtualRide`
 * - A leading `-` excludes: `-location:indoor`
 * - Terms side by side must all match (AND); an upper-case `OR` between them joins alternatives:
 *   `bike:Aeroad location:outdoor OR type:VirtualRide`
 * - Numbers compare: `distance:>100`, `distance:50..100`, `year:2023..2025`
 * - `type:` is Strava's broad type (gravel and MTB rides are `Ride`); `sport:` is the detailed
 *   sport type such as `GravelRide`, and `sport:rides` keeps every kind of bike ride.
 * - Indoor means a trainer ride or a virtual ride (Zwift often omits the trainer flag).
 */

export const queryKeys = [
	"type",
	"sport",
	"bike",
	"location",
	"trainer",
	"year",
	"distance",
] as const;
export type QueryKey = (typeof queryKeys)[number];

export type QueryTerm =
	| { kind: "text"; value: string; negated: boolean }
	| { kind: "field"; key: QueryKey; values: string[]; negated: boolean };

/** Alternatives joined by OR; each one is a list of terms that must all match. */
export type ActivityQuery = QueryTerm[][];

export type QueryContext = {
	/** Strava gear id to the bike's name, so `bike:` can match by name. */
	gearNames: Map<string, string>;
};

const isQueryKey = (key: string): key is QueryKey => (queryKeys as readonly string[]).includes(key);

/** Splits on spaces while keeping quoted parts together: `bike:"Canyon Aeroad"` stays one token. */
function tokenize(input: string) {
	return input.match(/(?:[^\s"]+|"[^"]*"?)+/g) ?? [];
}

const unquote = (value: string) => value.replace(/"/g, "");

/** Values separated by commas, where a quoted value may itself contain spaces or commas. */
function splitValues(raw: string) {
	return (raw.match(/"[^"]*"?|[^,]+/g) ?? []).map(unquote).filter(Boolean);
}

export function parseActivityQuery(input: string): ActivityQuery {
	const groups: ActivityQuery = [[]];
	for (const token of tokenize(input.trim())) {
		if (token === "OR") {
			if (groups[groups.length - 1].length) groups.push([]);
			continue;
		}
		const negated = token.startsWith("-") && token.length > 1;
		const body = negated ? token.slice(1) : token;
		const colon = body.indexOf(":");
		const key = colon > 0 ? body.slice(0, colon).toLowerCase() : "";
		const term: QueryTerm = isQueryKey(key)
			? { kind: "field", key, values: splitValues(body.slice(colon + 1)), negated }
			: { kind: "text", value: unquote(body), negated };
		if (term.kind === "field" && !term.values.length) continue;
		if (term.kind === "text" && !term.value) continue;
		groups[groups.length - 1].push(term);
	}
	return groups.filter((group, index) => group.length || index === 0);
}

const quoteIfNeeded = (value: string) =>
	/[\s,"]/.test(value) ? `"${value.replace(/"/g, "")}"` : value;

export function formatQueryTerm(term: QueryTerm) {
	const prefix = term.negated ? "-" : "";
	if (term.kind === "text") return prefix + quoteIfNeeded(term.value);
	return `${prefix}${term.key}:${term.values.map(quoteIfNeeded).join(",")}`;
}

export function formatActivityQuery(query: ActivityQuery) {
	return query
		.map((group) => group.map(formatQueryTerm).join(" "))
		.filter(Boolean)
		.join(" OR ");
}

/** `>100`, `>=100`, `<50`, `50..100` or an exact number. */
function compareNumber(actual: number, pattern: string) {
	const range = pattern.match(/^(\d+(?:\.\d+)?)?\.\.(\d+(?:\.\d+)?)?$/);
	if (range) {
		const [, from, to] = range;
		return (!from || actual >= Number(from)) && (!to || actual <= Number(to));
	}
	const comparison = pattern.match(/^(>=|<=|>|<)?(\d+(?:\.\d+)?)$/);
	if (!comparison) return false;
	const [, operator, raw] = comparison;
	const limit = Number(raw);
	if (operator === ">") return actual > limit;
	if (operator === ">=") return actual >= limit;
	if (operator === "<") return actual < limit;
	if (operator === "<=") return actual <= limit;
	return Math.round(actual) === Math.round(limit);
}

const indoorWords = ["indoor", "실내", "인도어"];
/** `sport:rides` matches every bike ride, indoor or out, so totals can leave runs out. */
export const allRidesValue = "rides";
const rideWords = [allRidesValue, "ride*", "라이딩"];
const outdoorWords = ["outdoor", "실외", "야외", "아웃도어"];

function matchesValue(
	activity: StravaActivity,
	key: QueryKey,
	value: string,
	context: QueryContext,
) {
	const wanted = value.toLowerCase();
	switch (key) {
		case "type":
			return (
				activity.type.toLowerCase() === wanted ||
				getSportTypeDisplayName(activity.type).toLowerCase() === wanted
			);
		case "sport": {
			if (rideWords.includes(wanted)) return isRide(activity);
			const sport = activity.sport_type || activity.type;
			return (
				sport.toLowerCase() === wanted || getSportTypeDisplayName(sport).toLowerCase() === wanted
			);
		}
		case "bike": {
			if (!activity.gear_id) return wanted === "none" || wanted === "없음";
			const name = context.gearNames.get(activity.gear_id)?.toLowerCase() ?? "";
			return activity.gear_id.toLowerCase() === wanted || name.includes(wanted);
		}
		case "location":
			if (indoorWords.includes(wanted)) return isIndoorRide(activity);
			if (outdoorWords.includes(wanted)) return !isIndoorRide(activity);
			return false;
		case "trainer":
			return Boolean(activity.device_name?.toLowerCase().includes(wanted));
		case "year":
			return compareNumber(Number(getStravaLocalYear(activity.start_date_local)), wanted);
		case "distance":
			return compareNumber(activity.distance / 1000, wanted);
	}
}

function matchesTerm(activity: StravaActivity, term: QueryTerm, context: QueryContext) {
	const hit =
		term.kind === "text"
			? activity.name.toLowerCase().includes(term.value.toLowerCase())
			: term.values.some((value) => matchesValue(activity, term.key, value, context));
	return term.negated ? !hit : hit;
}

export function matchesActivityQuery(
	activity: StravaActivity,
	query: ActivityQuery,
	context: QueryContext,
) {
	return query.some((group) => group.every((term) => matchesTerm(activity, term, context)));
}

/**
 * The positive values for one field when the query has no OR, for the structured controls.
 * Returns null when the field cannot be edited as a simple list (OR groups or exclusions).
 */
export function fieldValues(query: ActivityQuery, key: QueryKey): string[] | null {
	if (query.length > 1) return null;
	const terms = query[0].filter((term) => term.kind === "field" && term.key === key);
	if (terms.some((term) => term.negated) || terms.length > 1) return null;
	const [term] = terms;
	return term?.kind === "field" ? term.values : [];
}

/** Replaces one field's values, keeping every other term in place. Empty values remove it. */
export function withFieldValues(query: ActivityQuery, key: QueryKey, values: string[]) {
	const [group] = query;
	const index = group.findIndex((term) => term.kind === "field" && term.key === key);
	const next = group.filter((term) => !(term.kind === "field" && term.key === key));
	if (values.length) {
		const term: QueryTerm = { kind: "field", key, values, negated: false };
		next.splice(index < 0 ? next.length : index, 0, term);
	}
	return [next];
}
