"use client";

import { useQuery } from "@tanstack/react-query";
import { boostRequest } from "@/app/(boost)/_lib/boost-client";
import type { Garage } from "@/lib/equipment";
import { getGearInfos } from "@/lib/gear-cache";
import { getLastSyncTime, getStoredActivities } from "@/lib/sync";
import type { StravaActivity } from "@/types/strava";

export const rideQueryKeys = {
	activities: ["stored-activities"],
	lastSync: ["last-sync-time"],
};

/** Rides already synced into this browser, kept in the query cache between page visits. */
export function useStoredActivities(enabled: boolean) {
	return useQuery({ queryKey: rideQueryKeys.activities, queryFn: getStoredActivities, enabled });
}

export function useLastSyncTime(enabled: boolean) {
	return useQuery({ queryKey: rideQueryKeys.lastSync, queryFn: getLastSyncTime, enabled });
}

/**
 * The Trace garage, so statistics can use the bike names the user gave in Trace. Statistics still
 * work from Strava names when it cannot be loaded.
 */
export function useGarage(enabled: boolean) {
	return useQuery({
		queryKey: ["boost-garage"],
		queryFn: async () => (await boostRequest<{ garage: Garage }>("garage")).garage,
		enabled,
		staleTime: 5 * 60 * 1000,
		retry: false,
	});
}

/** Strava gear id to bike name, for showing and searching the bike of each ride. */
export function useGearNames(activities: StravaActivity[], garage?: Garage) {
	const ids = [
		...new Set(
			activities.map((activity) => activity.gear_id).filter((id): id is string => Boolean(id)),
		),
	].sort();
	const { data } = useQuery({
		queryKey: ["gear-names", ids],
		queryFn: async () => {
			const infos = await getGearInfos(ids);
			return new Map([...infos].map(([id, info]) => [id, info.name]));
		},
		enabled: ids.length > 0,
	});
	const names = new Map(data ?? []);
	// A bike renamed in Trace keeps that name here too.
	for (const bike of garage?.bikes ?? [])
		if (bike.stravaGearId && ids.includes(bike.stravaGearId))
			names.set(bike.stravaGearId, bike.name);
	return names;
}
