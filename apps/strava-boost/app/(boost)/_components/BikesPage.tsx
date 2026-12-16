"use client";
import { useWorkspace } from "./WorkspaceContext";
import { BikeManagement } from "./BikeManagement";
import { bikeChoices, bikeSummaries } from "@/lib/equipment";

export function BikesPage() {
	const { garage, activities, busy, sync, save, openBikeRegistration, base } = useWorkspace();
	const choices = bikeChoices(garage, activities);
	const summaries = bikeSummaries(garage, activities);

	return (
		<>
			<div className="boost-page-title">
				<h1>자전거</h1>
				<div className="boost-toolbar">
					<button className="boost-secondary" disabled={busy} onClick={sync}>
						Strava에서 자전거 가져오기
					</button>
					<button className="boost-primary" disabled={busy} onClick={openBikeRegistration}>
						자전거 등록
					</button>
				</div>
			</div>
			<BikeManagement
				base={base}
				summaries={summaries}
				unassigned={summaries.get("")}
				currentBikes={choices.current}
				retiredBikes={choices.retired}
				busy={busy}
				toggleFavorite={(id) => {
					void save({
						...garage,
						bikes: garage.bikes.map((bike) =>
							bike.id === id ? { ...bike, favorite: !bike.favorite } : bike,
						),
					});
				}}
			/>
		</>
	);
}
