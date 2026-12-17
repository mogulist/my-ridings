"use client";
import { ChevronRight } from "lucide-react";
import { useState } from "react";
import { currentPlacement, kindLabels, type PartKind, partUsage } from "@/lib/equipment";
import { PartIcon } from "./PartIcon";

const dateText = (date: string | number) => new Date(date).toLocaleDateString("ko-KR");

import { useWorkspace } from "./WorkspaceContext";

export function PartsPage() {
	const { garage, activities, editPart, busy } = useWorkspace();
	const [partKind, setPartKind] = useState<PartKind | "">("");
	const [bikeId, setBikeId] = useState("");
	const ownedKinds = new Set(garage.parts.map((part) => part.kind));
	const placements = new Map(
		garage.parts.map((part) => [part.id, currentPlacement(garage, part.id)]),
	);
	const bikeName = (id: string) => garage.bikes.find((bike) => bike.id === id)?.name ?? "자전거";
	const shown = garage.parts.filter(
		(part) =>
			(!partKind || part.kind === partKind) &&
			(!bikeId ||
				(bikeId === "stored"
					? !placements.get(part.id)
					: placements.get(part.id)?.bikeId === bikeId)),
	);

	return (
		<>
			<div className="boost-page-title">
				<h1>부품</h1>
				<button className="boost-primary" disabled={busy} onClick={() => editPart()}>
					부품 등록
				</button>
			</div>
			<section className="boost-inventory">
				<fieldset className="boost-categories" aria-label="부품 종류">
					<button
						type="button"
						className="boost-chip"
						aria-pressed={!partKind}
						onClick={() => setPartKind("")}
					>
						전체
					</button>
					{(Object.keys(kindLabels) as PartKind[])
						.filter((kind) => ownedKinds.has(kind) || kind === partKind)
						.map((kind) => (
							<button
								type="button"
								key={kind}
								className="boost-chip"
								aria-pressed={partKind === kind}
								onClick={() => setPartKind(kind)}
							>
								{kindLabels[kind]}
							</button>
						))}
				</fieldset>
				<label className="boost-field boost-parts-bike-filter">
					장착 위치
					<select value={bikeId} onChange={(event) => setBikeId(event.target.value)}>
						<option value="">모든 자전거와 보관함</option>
						{garage.bikes.map((bike) => (
							<option key={bike.id} value={bike.id}>
								{bike.name}
							</option>
						))}
						<option value="stored">보관 중</option>
					</select>
				</label>
				<h2 className="boost-equipment-group-title">
					{partKind ? kindLabels[partKind] : "모든 부품"}{" "}
					<span className="boost-count">{shown.length}</span>
				</h2>
				{shown.map((p) => {
					const usage = partUsage(garage, activities, p.id);
					const placement = placements.get(p.id);
					return (
						<button
							type="button"
							className="boost-inventory-row"
							key={p.id}
							onClick={() => editPart(p.id)}
						>
							<PartIcon kind={p.kind} />
							<span>
								<strong>{p.name}</strong>
								<small>
									{kindLabels[p.kind]} ·{" "}
									<span className="boost-part-bike">
										{p.retiredAt
											? "사용 종료"
											: placement
												? `${bikeName(placement.bikeId)}에 장착`
												: "보관 중"}
									</span>{" "}
									{/* The date says what it is, so a tracking start never reads as a mount date. */}
									·{" "}
									{p.retiredAt
										? `${dateText(p.startedAt)} ~ ${dateText(p.retiredAt)}`
										: placement
											? `${dateText(placement.since)} 장착`
											: `추적 ${dateText(p.startedAt)}부터`}
								</small>
							</span>
							<b>
								{usage.km.toLocaleString("ko-KR", { maximumFractionDigits: 1 })}km
								<small>
									{usage.hours.toLocaleString("ko-KR", { maximumFractionDigits: 1 })}시간
								</small>
							</b>
							<ChevronRight size={16} />
						</button>
					);
				})}
				{!shown.length && (
					<p className="boost-empty-small">등록된 부품이 없습니다. 부품 등록으로 추가해 주세요.</p>
				)}
			</section>
		</>
	);
}
