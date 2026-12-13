"use client";

import { useQuery } from "@tanstack/react-query";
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

/** Strava gear id to bike name, for showing and searching the bike of each ride. */
export function useGearNames(activities: StravaActivity[]) {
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
	return data ?? new Map<string, string>();
}
