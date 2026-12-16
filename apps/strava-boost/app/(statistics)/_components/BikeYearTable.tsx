"use client";

import { isIndoorRide, isRide } from "@/lib/equipment";
import { getStravaLocalYear } from "@/lib/strava-date";
import type { StravaActivity } from "@/types/strava";

type Cell = { km: number; count: number; indoorKm: number };
type Row = { key: string; name: string; byYear: Map<string, Cell>; total: Cell };

const km = new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 0 });
const emptyCell = (): Cell => ({ km: 0, count: 0, indoorKm: 0 });

function add(cell: Cell, activity: StravaActivity) {
	cell.km += activity.distance / 1000;
	cell.count += 1;
	if (isIndoorRide(activity)) cell.indoorKm += activity.distance / 1000;
}

type BikeYearTableProps = {
	/** Rides matching every condition except the bike, so all bikes can be compared. */
	activities: StravaActivity[];
	gearNames: Map<string, string>;
	/** Bike names currently in the bike filter. */
	selectedBikes: string[] | null;
	onSelectBike: (name: string | null) => void;
};

/**
 * Distance per bike for this year, last year and all time, side by side. Each bike is a row so
 * the user no longer has to switch the bike filter one bike at a time.
 */
export function BikeYearTable({
	activities,
	gearNames,
	selectedBikes,
	onSelectBike,
}: BikeYearTableProps) {
	const year = String(new Date().getFullYear());
	const lastYear = String(Number(year) - 1);
	const rows = new Map<string, Row>();
	for (const activity of activities) {
		if (!isRide(activity)) continue;
		const key = activity.gear_id ?? "";
		let row = rows.get(key);
		if (!row) {
			row = {
				key,
				name: key ? (gearNames.get(key) ?? "이름을 불러오는 중") : "자전거 미지정",
				byYear: new Map(),
				total: emptyCell(),
			};
			rows.set(key, row);
		}
		const rideYear = getStravaLocalYear(activity.start_date_local);
		let cell = row.byYear.get(rideYear);
		if (!cell) {
			cell = emptyCell();
			row.byYear.set(rideYear, cell);
		}
		add(cell, activity);
		add(row.total, activity);
	}
	const sorted = [...rows.values()].sort(
		(a, b) =>
			Number(!a.key) - Number(!b.key) ||
			(b.byYear.get(year)?.km ?? 0) - (a.byYear.get(year)?.km ?? 0) ||
			b.total.km - a.total.km,
	);
	if (!sorted.length) return null;

	const value = (cell: Cell | undefined) =>
		cell?.count ? (
			<>
				<span className="font-semibold text-gray-900">{km.format(cell.km)}</span>
				<span className="text-gray-500"> km</span>
				<span className="block text-xs text-gray-500">
					{cell.count}회{cell.indoorKm > 0 && ` · 실내 ${km.format(cell.indoorKm)}km`}
				</span>
			</>
		) : (
			<span className="text-gray-400">—</span>
		);

	return (
		<section className="bg-white rounded-lg shadow p-4 sm:p-6" aria-labelledby="bike-year-title">
			<div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
				<h2 id="bike-year-title" className="text-lg sm:text-xl font-semibold">
					자전거별 거리
				</h2>
				<p className="text-xs text-gray-500">
					라이딩만 · 검색 조건 적용 · 자전거 이름을 누르면 그 자전거만 봅니다
				</p>
			</div>
			<div className="overflow-x-auto">
				<table className="w-full text-sm tabular-nums">
					<thead>
						<tr className="text-left text-xs text-gray-500 border-b border-gray-200">
							<th scope="col" className="py-2 pr-3 font-medium">
								자전거
							</th>
							<th scope="col" className="py-2 px-3 font-medium text-right">
								{year}년
							</th>
							<th scope="col" className="py-2 px-3 font-medium text-right">
								{lastYear}년
							</th>
							<th scope="col" className="py-2 pl-3 font-medium text-right">
								전체
							</th>
						</tr>
					</thead>
					<tbody>
						{sorted.map((row) => {
							const filterName = row.key ? row.name : "none";
							const active = selectedBikes?.length === 1 && selectedBikes[0] === filterName;
							return (
								<tr key={row.key || "none"} className="border-b border-gray-100 last:border-0">
									<th scope="row" className="py-2.5 pr-3 text-left font-medium">
										<button
											type="button"
											aria-pressed={active}
											onClick={() => onSelectBike(active ? null : filterName)}
											className="text-left text-blue-700 hover:underline aria-pressed:text-blue-900 aria-pressed:font-semibold"
										>
											{row.name}
										</button>
									</th>
									<td className="py-2.5 px-3 text-right">{value(row.byYear.get(year))}</td>
									<td className="py-2.5 px-3 text-right">{value(row.byYear.get(lastYear))}</td>
									<td className="py-2.5 pl-3 text-right">{value(row.total)}</td>
								</tr>
							);
						})}
					</tbody>
				</table>
			</div>
		</section>
	);
}
