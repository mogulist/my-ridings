import { bikeSummaries, type Garage, type UsageTotals } from "@/lib/equipment";
import type { StravaActivity } from "@/types/strava";

const km = new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 0 });
const count = new Intl.NumberFormat("ko-KR");

export const formatHours = (hours: number) => {
	const whole = Math.floor(hours);
	const minutes = Math.round((hours - whole) * 60);
	if (!whole) return `${minutes}분`;
	return minutes && whole < 100
		? `${count.format(whole)}시간 ${minutes}분`
		: `${count.format(whole)}시간`;
};

/** "1,234km · 56시간 · 78회" with the indoor share on a second line when there is one. */
function Totals({ label, totals }: { label: string; totals: UsageTotals | undefined }) {
	return (
		<div className="boost-usage-cell">
			<dt>{label}</dt>
			{totals?.rides ? (
				<dd>
					<strong>{km.format(totals.km)}km</strong>
					<span>
						{formatHours(totals.hours)} · {count.format(totals.rides)}회
					</span>
					{totals.indoorRides > 0 && (
						<small>
							실내 {km.format(totals.indoorKm)}km · {count.format(totals.indoorRides)}회 포함
						</small>
					)}
				</dd>
			) : (
				<dd>
					<span className="boost-muted">라이딩 없음</span>
				</dd>
			)}
		</div>
	);
}

type BikeUsageSummaryProps = {
	garage: Garage;
	activities: StravaActivity[];
	bikeId: string;
};

/**
 * This year, last year and all-time riding for one bike. Rides count for the bike they were
 * assigned to in Trace, falling back to the linked Strava bike.
 */
export function BikeUsageSummary({ garage, activities, bikeId }: BikeUsageSummaryProps) {
	const summary = bikeSummaries(garage, activities).get(bikeId);
	const year = new Date().getFullYear();
	return (
		<section className="boost-installation-history" aria-labelledby="bike-usage-title">
			<div className="boost-section-head">
				<div>
					<h2 id="bike-usage-title">탄 거리</h2>
					<p className="boost-muted">
						실내는 트레이너·가상 라이딩(Zwift 등)입니다. 부품마다 실내 반영 여부는 다릅니다.
					</p>
				</div>
			</div>
			<dl className="boost-usage-grid">
				<Totals label={`올해 (${year})`} totals={summary?.byYear.get(year)} />
				<Totals label={`작년 (${year - 1})`} totals={summary?.byYear.get(year - 1)} />
				<Totals label="전체" totals={summary?.total} />
			</dl>
		</section>
	);
}
