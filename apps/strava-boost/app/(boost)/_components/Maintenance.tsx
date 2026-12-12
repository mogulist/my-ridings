"use client";

import { Check, Plus } from "lucide-react";
import { useState } from "react";
import {
	type ChainServiceType,
	type ServiceRule,
	serviceStatus,
} from "@/lib/equipment";
import { PartForm } from "./EquipmentForms";
import {
	MaintenanceRecordForm,
	MaintenanceRuleForm,
	type MaintenanceSetup,
} from "./MaintenanceForms";
import { useWorkspace } from "./WorkspaceContext";

type MaintenanceDialog =
	| MaintenanceSetup
	| { kind: "register" }
	| { kind: "record"; rule: ServiceRule };

function chainServiceTypeForRule(rule: ServiceRule): ChainServiceType | undefined {
	if (rule.type) return rule.type;

	// Existing rules stored only a user-entered name.
	switch (rule.name.replace(/\s+/g, "").toLowerCase()) {
		case "체인왁싱":
		case "핫왁싱":
		case "왁싱":
		case "chainwaxing":
		case "waxing":
			return "chain-waxing";
		case "체인오일링":
		case "체인오일":
		case "체인윤활":
		case "오일링":
		case "chainoiling":
		case "oiling":
			return "chain-oiling";
	}
}

const serviceStatuses = {
	due: "정비 기준 도달",
	soon: "곧 정비",
	ok: "여유 있음",
	unknown: "이전 정비일 필요",
};

type MaintenanceCardProps = {
	rule: ServiceRule;
	status: ReturnType<typeof serviceStatus>;
	targetName: string;
	showRuleName: boolean;
	busy: boolean;
	edit: () => void;
	record: () => void;
};

function MaintenanceCard({
	rule,
	status,
	targetName,
	showRuleName,
	busy,
	edit,
	record,
}: MaintenanceCardProps) {
	return (
		<article className={`boost-service is-${status.state}`}>
			<div>
				<span className="boost-service-state">
					{status.last && !rule.km && !rule.days
						? "주행 거리 추적 중"
						: serviceStatuses[status.state]}
				</span>
				<h3>{showRuleName ? `${targetName} · ${rule.name}` : rule.name}</h3>
				<p>
					{status.last
						? `마지막 정비 ${new Date(status.last).toLocaleDateString("ko-KR")} · 이후 주행 ${status.km.toFixed(1)}km`
						: "마지막 정비를 기록하면 주기 추적을 시작합니다."}
				</p>
				{(rule.km || rule.days) && (
					<small>
						정비 기준 {rule.km ? `${rule.km.toLocaleString()}km` : ""}
						{rule.km && rule.days ? " 또는 " : ""}
						{rule.days ? `${rule.days}일` : ""}
					</small>
				)}
			</div>
			<div className="boost-service-actions">
				<button
					type="button"
					className="boost-text"
					aria-label={`주기 수정, ${targetName} ${rule.name}`}
					disabled={busy}
					onClick={edit}
				>
					주기 수정
				</button>
				<button
					type="button"
					className="boost-secondary"
					aria-label={`정비 기록, ${targetName} ${rule.name}`}
					disabled={busy}
					onClick={record}
				>
					<Check size={16} aria-hidden />
					정비 기록
				</button>
			</div>
		</article>
	);
}

export function Maintenance() {
	const { garage, activities, save, busy } = useWorkspace();
	const [dialog, setDialog] = useState<MaintenanceDialog | null>(null);

	const chains = garage.parts.filter((part) => part.kind === "chain" && !part.retiredAt);
	const chainIds = new Set(chains.map((part) => part.id));
	const retiredIds = new Set(garage.parts.filter((part) => part.retiredAt).map((part) => part.id));
	const targetNames = new Map(
		[...garage.parts, ...garage.bikes].map((target) => [target.id, target.name]),
	);
	const sortedRules = garage.rules
		.filter((rule) => !retiredIds.has(rule.targetId))
		.map((rule) => ({
			rule,
			status: serviceStatus(garage, activities, rule),
			serviceType: chainIds.has(rule.targetId) ? chainServiceTypeForRule(rule) : undefined,
		}))
		.sort((a, b) => b.status.ratio - a.status.ratio);
	const otherRules = sortedRules.filter((item) => !item.serviceType);
	const closeDialog = () => setDialog(null);

	function renderCard(
		{ rule, status, serviceType }: (typeof sortedRules)[number],
		showRuleName: boolean,
	) {
		return (
			<MaintenanceCard
				key={rule.id}
				rule={rule}
				status={status}
				targetName={targetNames.get(rule.targetId) ?? "보관된 부품"}
				showRuleName={showRuleName}
				busy={busy}
				edit={() => setDialog({ kind: "edit", rule, serviceType })}
				record={() => setDialog({ kind: "record", rule })}
			/>
		);
	}

	return (
		<section className="boost-maintenance" aria-label="정비 주기">
			<section className="boost-service-section" aria-labelledby="chain-maintenance">
				<div className="boost-section-head">
					<h2 id="chain-maintenance">체인 관리 · {chains.length}개</h2>
					<button
						type="button"
						className="boost-secondary"
						disabled={busy}
						onClick={() => setDialog({ kind: "register" })}
					>
						<Plus size={16} aria-hidden />
						체인 등록
					</button>
				</div>
				{!chains.length && (
					<p className="boost-service-empty">체인을 등록해 왁싱이나 오일링 기록을 시작하세요.</p>
				)}
				<div className="boost-service-list">
					{chains.map((chain) => {
						const rules = sortedRules.filter(
							(item) => item.rule.targetId === chain.id && item.serviceType,
						);
						return (
							<article key={chain.id} className="boost-chain-entry">
								<h3>{chain.name}</h3>
								{rules.length ? (
									rules.map((item) => renderCard(item, false))
								) : (
									<div className="boost-service-unset">
										<span>관리 미설정</span>
										<button
											type="button"
											className="boost-secondary"
											disabled={busy}
											onClick={() => setDialog({ kind: "create", targetId: chain.id })}
										>
											관리 설정
										</button>
									</div>
								)}
							</article>
						);
					})}
				</div>
			</section>
			{otherRules.length > 0 && (
				<section
					className="boost-service-section boost-service-other"
					aria-labelledby="other-service"
				>
					<div className="boost-section-head">
						<h2 id="other-service">그 외 정비</h2>
					</div>
					<div className="boost-service-list">
						{otherRules.map((item) => renderCard(item, true))}
					</div>
				</section>
			)}
			<p className="boost-footnote">
				거리와 기간 중 먼저 도달한 기준을 표시합니다. 정비 후 거리는 해당 부품을 사용한 라이딩으로
				계산합니다.
			</p>
			{garage.services.length > 0 && (
				<details className="boost-history">
					<summary>정비 이력 · {garage.services.length}건</summary>
					{[...garage.services]
						.sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
						.map((event) => {
							const rule = garage.rules.find((item) => item.id === event.ruleId);
							return (
								<div className="boost-history-row" key={event.id}>
									<span>{new Date(event.at).toLocaleDateString("ko-KR")}</span>
									<strong>
										{targetNames.get(rule?.targetId ?? "") ?? "보관된 부품"} · {rule?.name}
									</strong>
									{event.note && <p>{event.note}</p>}
									<button
										type="button"
										className="boost-text"
										disabled={busy}
										onClick={() => {
											if (window.confirm("이 정비 기록을 삭제하고 정비 주기를 다시 계산할까요?")) {
												void save({
													...garage,
													services: garage.services.filter((item) => item.id !== event.id),
												});
											}
										}}
									>
										기록 삭제
									</button>
								</div>
							);
						})}
				</details>
			)}
			{dialog?.kind === "register" && (
				<PartForm
					garage={garage}
					activities={activities}
					save={save}
					busy={busy}
					initialKind="chain"
					onCreated={(targetId) => setDialog({ kind: "create", targetId })}
					close={() => {
						// PartForm also calls close after onCreated has opened the next dialog.
						setDialog((current) => (current?.kind === "register" ? null : current));
					}}
				/>
			)}
			{(dialog?.kind === "create" || dialog?.kind === "edit") && (
				<MaintenanceRuleForm
					setup={dialog}
					targetName={
						targetNames.get(dialog.kind === "create" ? dialog.targetId : dialog.rule.targetId) ??
						"보관된 부품"
					}
					close={closeDialog}
				/>
			)}
			{dialog?.kind === "record" && (
				<MaintenanceRecordForm
					rule={dialog.rule}
					targetName={targetNames.get(dialog.rule.targetId) ?? "보관된 부품"}
					close={closeDialog}
				/>
			)}
		</section>
	);
}
