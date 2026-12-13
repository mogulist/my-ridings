"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { ActivitySortOrder } from "@/app/(statistics)/_lib/sort";

const sortOrders: ActivitySortOrder[] = ["date-desc", "date-asc", "distance-desc", "duration-desc"];

/**
 * Search, selected years and sort order live in the address, so going into a ride and coming
 * back (or sharing the link) keeps the same view.
 */
export function useRideSearchParams() {
	const params = useSearchParams();
	const [query, setQuery] = useState(() => params.get("q") ?? "");
	const [years, setYears] = useState(() => params.get("years")?.split(",").filter(Boolean) ?? []);
	const [sort, setSort] = useState<ActivitySortOrder>(() => {
		const value = params.get("sort") as ActivitySortOrder | null;
		return value && sortOrders.includes(value) ? value : "date-desc";
	});

	useEffect(() => {
		const url = new URL(window.location.href);
		const set = (key: string, value: string) =>
			value ? url.searchParams.set(key, value) : url.searchParams.delete(key);
		set("q", query.trim());
		set("years", years.join(","));
		set("sort", sort === "date-desc" ? "" : sort);
		if (url.href !== window.location.href) window.history.replaceState(null, "", url);
	}, [query, years, sort]);

	const toggleYear = (year: string) =>
		setYears((current) =>
			current.includes(year) ? current.filter((item) => item !== year) : [...current, year],
		);

	return { query, setQuery, years, toggleYear, clearYears: () => setYears([]), sort, setSort };
}
