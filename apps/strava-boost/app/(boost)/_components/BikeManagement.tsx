import { Bike as BikeIcon, ChevronRight, Star } from "lucide-react";
import Link from "next/link";
import { type Bike, type BikeYearSummary, bikeTypes } from "@/lib/equipment";

const km = new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 0 });

type BikeManagementProps = {
	base: string;
	summaries: Map<string, BikeYearSummary>;
	/** Rides with no bike in Strava or Trace, so their distance is not silently lost. */
	unassigned?: BikeYearSummary;
	currentBikes: Bike[];
	retiredBikes: Bike[];
	busy: boolean;
	toggleFavorite: (id: string) => void;
};

export function BikeManagement({
	base,
	summaries,
	unassigned,
	currentBikes,
	retiredBikes,
	busy,
	toggleFavorite,
}: BikeManagementProps) {
	if (!currentBikes.length && !retiredBikes.length) {
		return (
			<div className="boost-empty">
				<BikeIcon size={42} aria-hidden="true" />
				<h2>등록된 자전거가 없습니다.</h2>
				<p>Strava 라이딩에서 가져오거나 직접 등록할 수 있습니다.</p>
			</div>
		);
	}

	const year = new Date().getFullYear();
	const yearKm = (summary: BikeYearSummary | undefined, value: number) =>
		summary?.byYear.get(value)?.km ?? 0;
	const groups = [
		{ label: "현재 사용 중", bikes: currentBikes },
		{ label: "사용 종료", bikes: retiredBikes },
	];

	return (
		<div className="boost-equipment-groups">
			<div className="boost-bike-list-head" aria-hidden>
				<span>자전거</span>
				<span>{year}년</span>
				<span>{year - 1}년</span>
				<span>전체</span>
			</div>
			{groups
				.filter(({ bikes }) => bikes.length > 0)
				.map(({ label, bikes }) => (
					<section key={label} aria-label={label}>
						<h2 className="boost-equipment-group-title">{label}</h2>
						{bikes.map((bike) => (
							<div className="boost-bike-list-row" key={bike.id}>
								<Link
									href={base + "/equipment/bikes/" + encodeURIComponent(bike.id)}
									className="boost-inventory-row"
								>
									<BikeIcon size={20} aria-hidden="true" />
									<span>
										<strong>{bike.name}</strong>
										{(bike.type || bike.usedFrom || bike.usedUntil) && (
											<small>
												{[
													bike.type && bikeTypes[bike.type],
													(bike.usedFrom || bike.usedUntil) &&
														`${bike.usedFrom || "시작일 미상"} ~ ${bike.usedUntil || "현재"}`,
												]
													.filter(Boolean)
													.join(" · ")}
											</small>
										)}
									</span>
									<span className="boost-bike-km">
										<span className="sr-only">{year}년 </span>
										{km.format(yearKm(summaries.get(bike.id), year))}km
									</span>
									<span className="boost-bike-km">
										<span className="sr-only">{year - 1}년 </span>
										{km.format(yearKm(summaries.get(bike.id), year - 1))}km
									</span>
									<span className="boost-bike-km" data-total>
										<span className="sr-only">전체 </span>
										{km.format(summaries.get(bike.id)?.total.km ?? 0)}km
									</span>
									<ChevronRight size={16} aria-hidden="true" />
								</Link>

								<button
									type="button"
									className="boost-icon boost-bike-favorite"
									aria-label={`${bike.name} 즐겨찾기`}
									aria-pressed={Boolean(bike.favorite)}
									disabled={busy}
									onClick={() => toggleFavorite(bike.id)}
								>
									<Star
										size={20}
										fill={bike.favorite ? "currentColor" : "none"}
										aria-hidden="true"
									/>
								</button>
							</div>
						))}
					</section>
				))}
			{unassigned && unassigned.total.rides > 0 && (
				<p className="boost-muted boost-unassigned-note">
					자전거가 지정되지 않은 라이딩 {unassigned.total.rides.toLocaleString("ko-KR")}회(
					{km.format(unassigned.total.km)}km)는 위 합계에 들어가지 않습니다. 조합 일괄 배정에서
					‘자전거 미지정’을 골라 자전거를 정할 수 있습니다.
				</p>
			)}
		</div>
	);
}
