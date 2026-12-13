import { Suspense } from "react";
import StatisticsDashboard from "./_components/StatisticsDashboard";

// The dashboard reads its search from the address, which needs a Suspense boundary.
export default function Home() {
	return (
		<Suspense>
			<StatisticsDashboard />
		</Suspense>
	);
}
