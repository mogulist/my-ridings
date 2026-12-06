"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useWorkspace } from "./WorkspaceContext";
import { InstallationHistory } from "./InstallationHistory";
import { ConfigurationSummary } from "./ConfigurationSummary";

export function BikeDetailPage() {
	const { garage, busy, save, base, editBike } = useWorkspace();
	const { bikeId: id } = useParams<{ bikeId: string }>();
	const bike = garage.bikes.find((b) => b.id === id);
	if (!bike)
		return (
			<>
				<h1>자전거를 찾을 수 없습니다.</h1>
				<Link href={base + "/equipment/bikes"}>자전거 목록</Link>
			</>
		);
	const records = garage.installations
		.filter((i) => i.bikeId === id)
		.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));

	return (
		<>
			<div className="boost-page-title">
				<h1>{bike.name}</h1>
				<div className="boost-toolbar">
					<button
						type="button"
						className="boost-primary"
						disabled={busy}
						onClick={() => editBike(id)}
					>
						정보 수정
					</button>
					<Link
						className="boost-text"
						href={base + "/equipment/combinations?bike=" + encodeURIComponent(id)}
					>
						저장한 조합 보기
					</Link>
				</div>
			</div>
			<InstallationHistory key={id} garage={garage} bikeId={id} busy={busy} save={save} />
			<section>
				<h2>장착 변경 이력</h2>
				{records.length ? (
					records.map((i) => (
						<details key={i.id}>
							<summary>
								{new Date(i.at).toLocaleString("ko-KR")} ·{" "}
								{Object.keys(i.parts).length ? "장착 구성" : "모든 부품 분리"}
							</summary>
							<ConfigurationSummary garage={garage} parts={i.parts} />
						</details>
					))
				) : (
					<p>아직 장착 변경 기록이 없습니다.</p>
				)}
			</section>
		</>
	);
}
