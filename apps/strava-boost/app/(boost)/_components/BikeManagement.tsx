import Link from "next/link";
import { Bike as BikeIcon, ChevronRight, Star } from "lucide-react";
import type { Bike } from "@/lib/equipment";

type BikeManagementProps = {
	base: string;
	currentBikes: Bike[];
	retiredBikes: Bike[];
	busy: boolean;
	editBike: (id: string) => void;
	toggleFavorite: (id: string) => void;
};

export function BikeManagement({
	base,
	currentBikes,
	retiredBikes,
	busy,
	editBike,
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

	const groups = [
		{ label: "현재 사용 중", bikes: currentBikes },
		{ label: "사용 종료", bikes: retiredBikes },
	];

	return (
		<div className="boost-bike-list">
			{groups
				.filter(({ bikes }) => bikes.length > 0)
				.map(({ label, bikes }) => (
					<section key={label} aria-label={label}>
						<h2>{label}</h2>
						{bikes.map((bike) => (
							<div className="boost-bike-list-row" key={bike.id}>
								<Link
									href={base + "/equipment/bikes/" + encodeURIComponent(bike.id)}
									className="boost-inventory-row"
								>
									<BikeIcon size={20} aria-hidden="true" />
									<span>
										<strong>{bike.name}</strong>
										{(bike.usedFrom || bike.usedUntil) && (
											<small>
												{bike.usedFrom || "시작일 미상"} ~ {bike.usedUntil || "현재"}
											</small>
										)}
									</span>
									<ChevronRight size={16} aria-hidden="true" />
								</Link>
								<button className="boost-text" disabled={busy} onClick={() => editBike(bike.id)}>
									정보 수정
								</button>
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
		</div>
	);
}
