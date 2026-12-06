"use client";
import { useWorkspace } from "./WorkspaceContext";
import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { kindLabels, partDistance, type PartKind } from "@/lib/equipment";
import { PartIcon } from "./PartIcon";

export function PartsPage() {
	const { garage, activities, editPart, busy } = useWorkspace();
	const [partKind, setPartKind] = useState<PartKind | "">("");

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
					{(Object.keys(kindLabels) as PartKind[]).map((kind) => (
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
				<div className="boost-section-head">
					<h2>
						{partKind ? kindLabels[partKind] : "모든 부품"}{" "}
						<span className="boost-count">
							{garage.parts.filter((part) => !partKind || part.kind === partKind).length}
						</span>
					</h2>
				</div>
				{garage.parts
					.filter((part) => !partKind || part.kind === partKind)
					.map((p) => (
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
									{kindLabels[p.kind]} · {new Date(p.startedAt).toLocaleDateString("ko-KR")}
									부터{p.retiredAt ? " · 사용 종료" : ""}
								</small>
							</span>
							<b>
								{partDistance(garage, activities, p.id).toLocaleString("ko-KR", {
									maximumFractionDigits: 1,
								})}
								km
							</b>
							<ChevronRight size={16} />
						</button>
					))}
				{!garage.parts.some((part) => !partKind || part.kind === partKind) && (
					<p className="boost-empty-small">등록된 부품이 없습니다. 부품 등록으로 추가해 주세요.</p>
				)}
			</section>
		</>
	);
}
