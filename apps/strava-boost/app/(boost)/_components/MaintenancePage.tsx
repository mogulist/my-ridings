"use client";
import { useWorkspace } from "./WorkspaceContext";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { isRide } from "@/lib/equipment";
import { Maintenance } from "./Maintenance";

export function MaintenancePage() {
	const { garage, activities, busy, save, base, demo, sync } = useWorkspace();

	const rides = activities
		.filter(isRide)
		.sort((a, b) => Date.parse(b.start_date) - Date.parse(a.start_date));

	return (
		<>
			<div className="boost-page-title">
				<h1>정비 현황</h1>
			</div>
			<Maintenance garage={garage} activities={activities} save={save} busy={busy} />
			<section className="boost-recent">
				<div className="boost-section-head">
					<h2>최근 라이딩</h2>
					<Link className="boost-text" href={base + "/rides/assignments"}>
						조합 일괄 배정 <ChevronRight size={15} />
					</Link>
				</div>
				{rides.slice(0, 3).map((ride) => (
					<Link
						className="boost-ride-row"
						key={ride.id}
						href={demo ? base + "/rides/assignments?ride=" + ride.id : "/activity/" + ride.id}
					>
						<span>
							<small>{new Date(ride.start_date).toLocaleDateString("ko-KR")}</small>
							<strong>{ride.name}</strong>
							{demo && <small>조합 배정</small>}
						</span>
						<b>{(ride.distance / 1000).toFixed(1)} km</b>
					</Link>
				))}
				{!rides.length && (
					<div className="boost-empty">
						<p>Strava 활동을 가져와 첫 라이딩을 확인하세요.</p>
						<button type="button" className="boost-primary" disabled={busy} onClick={sync}>
							{busy ? "가져오는 중…" : "라이딩 가져오기"}
						</button>
					</div>
				)}
			</section>
		</>
	);
}
