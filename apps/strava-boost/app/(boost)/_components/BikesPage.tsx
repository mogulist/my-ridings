"use client";
import { useWorkspace } from "./WorkspaceContext";
import { BikeManagement } from "./BikeManagement";
import { bikeChoices } from "@/lib/equipment";

export function BikesPage() {
	const { garage, activities, busy, sync, save, editBike, base } = useWorkspace();
	const choices = bikeChoices(garage, activities);

	return (
		<>
			<div className="boost-page-title">
				<h1>자전거</h1>
				<div className="boost-toolbar">
					<button className="boost-secondary" disabled={busy} onClick={sync}>
						Strava 자전거 가져오기
					</button>
					<button className="boost-primary" disabled={busy} onClick={() => editBike()}>
						자전거 등록
					</button>
				</div>
			</div>
			<BikeManagement
				base={base}
				currentBikes={choices.current}
				retiredBikes={choices.retired}
				busy={busy}
				editBike={editBike}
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
