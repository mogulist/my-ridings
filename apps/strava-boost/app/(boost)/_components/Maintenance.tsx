"use client";

import * as Popover from "@radix-ui/react-popover";
import { Ellipsis, Plus, Settings2, Trash2 } from "lucide-react";
import { useState } from "react";
import {
	type ChainServiceType,
	currentPlacement,
	eventTask,
	ruleTasks,
	type ServiceRule,
	serviceStatus,
	type TaskStatus,
} from "@/lib/equipment";
import { PartForm } from "./EquipmentForms";
import { MaintenanceEmptyState } from "./MaintenanceEmptyState";
import {
	MaintenanceRecordForm,
	MaintenanceRuleForm,
	type MaintenanceSetup,
} from "./MaintenanceForms";
import { useWorkspace } from "./WorkspaceContext";

type MaintenanceDialog =
	| MaintenanceSetup
	| { kind: "register" }
	| { kind: "record"; rule: ServiceRule; taskId: string };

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

const metricFormat = new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 1 });
const shortDate = new Intl.DateTimeFormat("ko-KR", { month: "numeric", day: "numeric" });

type Reading = { value: number; limit: number; unit: string };

/** The reading closest to its limit leads the row; the other is shown beside it. */
function readingsFor(status: TaskStatus) {
	const readings: Reading[] = [];
	if (status.task.km !== null)
		readings.push({ value: status.km, limit: status.task.km, unit: "km" });
	if (status.task.days !== null)
		readings.push({ value: status.days, limit: status.task.days, unit: "일" });
	return readings.sort((a, b) => b.value / b.limit - a.value / a.limit);
}

function remaining({ value, limit, unit }: Reading) {
	const difference = limit - value;
	if (difference === 0) return "기준 도달";
	return `${metricFormat.format(Math.abs(difference))}${unit} ${difference > 0 ? "남음" : "초과"}`;
}

const fraction = ({ value, limit, unit }: Reading) =>
	`${metricFormat.format(value)} / ${metricFormat.format(limit)}${unit}`;

const stateLabels = { soon: "곧 정비", due: "정비할 때" } as const;

type MaintenanceCardProps = {
	rule: ServiceRule;
	status: TaskStatus;
	/** Shown before the rule name when the card is not under its target's heading. */
	targetName: string;
	showTargetName: boolean;
	busy: boolean;
	edit: () => void;
	record: () => void;
	remove: () => void;
};

function MaintenanceCard({
	rule,
	status,
	targetName,
	showTargetName,
	busy,
	edit,
	record,
	remove,
}: MaintenanceCardProps) {
	const [menuOpen, setMenuOpen] = useState(false);
	const state = status.state === "soon" || status.state === "due" ? status.state : undefined;
	const [lead, other] = readingsFor(status);
	const title = showTargetName ? `${targetName} · ${rule.name}` : rule.name;
	const since = status.last
		? `${ruleTasks(rule).length > 1 ? status.task.name : "마지막 정비"} · ${shortDate.format(new Date(status.last))}`
		: "정비 기록 없음";
	return (
		<article className="boost-service" data-state={status.state}>
			<div className="boost-service-title">
				<h4>
					{title}
					{state && (
						<span className="boost-service-state" data-state={state}>
							{stateLabels[state]}
						</span>
					)}
				</h4>
				<p>{since}</p>
			</div>
			<div className="boost-service-reading">
				{status.last && lead ? (
					<>
						<p>
							<strong>{remaining(lead)}</strong>
							<small>
								{fraction(lead)}
								{other && ` · ${remaining(other)}`}
							</small>
						</p>
						<progress
							aria-label={`${status.task.name} 이후`}
							aria-valuetext={fraction(lead)}
							value={Math.min(lead.value, lead.limit)}
							max={lead.limit}
						/>
					</>
				) : (
					<p>
						<strong>기록 대기</strong>
						<small>
							{lead
								? `${status.task.name} · ${metricFormat.format(lead.limit)}${lead.unit}마다`
								: ""}
						</small>
					</p>
				)}
			</div>
			<div className="boost-service-actions">
				<button
					type="button"
					className="boost-secondary"
					disabled={busy}
					onClick={record}
					aria-label={`정비 기록, ${targetName} ${rule.name}`}
				>
					<Plus size={15} aria-hidden /> 기록
				</button>
				<Popover.Root open={menuOpen} onOpenChange={setMenuOpen}>
					<Popover.Trigger asChild>
						<button
							type="button"
							className="boost-icon"
							disabled={busy}
							aria-label={`더 보기, ${targetName} ${rule.name}`}
							title="더 보기"
						>
							<Ellipsis size={18} aria-hidden />
						</button>
					</Popover.Trigger>
					<Popover.Portal>
						<Popover.Content className="boost-service-menu" align="end" sideOffset={4}>
							<button
								type="button"
								onClick={() => {
									setMenuOpen(false);
									edit();
								}}
							>
								<Settings2 size={15} aria-hidden /> 관리 설정
							</button>
							<button
								type="button"
								data-danger
								onClick={() => {
									setMenuOpen(false);
									remove();
								}}
							>
								<Trash2 size={15} aria-hidden /> 정비 삭제
							</button>
						</Popover.Content>
					</Popover.Portal>
				</Popover.Root>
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
		.map((item) => ({
			...item,
			// Method-based rules on a chain, such as a separate deep clean, sit with that chain.
			onChain: chainIds.has(item.rule.targetId) && Boolean(item.rule.method || item.serviceType),
		}))
		.sort((a, b) => b.status.ratio - a.status.ratio);
	const otherRules = sortedRules.filter((item) => !item.onChain);
	const closeDialog = () => setDialog(null);
	const isEmpty = !garage.rules.length;

	function placementLabel(targetId: string) {
		if (!garage.parts.some((part) => part.id === targetId)) return undefined;
		const placement = currentPlacement(garage, targetId);
		if (!placement) return "보관 중";
		const bike = garage.bikes.find((item) => item.id === placement.bikeId);
		return `${bike?.name ?? "자전거"}에 장착 중`;
	}

	function removeRule(rule: ServiceRule, targetName: string) {
		if (
			!window.confirm(
				`${targetName} · ${rule.name} 정비를 삭제할까요? 이 정비의 기록도 함께 삭제되며, 부품은 삭제되지 않습니다.`,
			)
		)
			return;
		void save({
			...garage,
			rules: garage.rules.filter((item) => item.id !== rule.id),
			services: garage.services.filter((item) => item.ruleId !== rule.id),
		});
	}

	function renderCard(
		{ rule, status, serviceType }: (typeof sortedRules)[number],
		showTargetName: boolean,
	) {
		return (
			<MaintenanceCard
				key={rule.id}
				rule={rule}
				status={status}
				targetName={targetNames.get(rule.targetId) ?? "보관된 부품"}
				showTargetName={showTargetName}
				busy={busy}
				edit={() => setDialog({ kind: "edit", rule, serviceType })}
				record={() => setDialog({ kind: "record", rule, taskId: status.task.id })}
				remove={() => removeRule(rule, targetNames.get(rule.targetId) ?? "보관된 부품")}
			/>
		);
	}

	return (
		<section className="boost-maintenance" aria-label="정비 주기">
			{isEmpty && (
				<MaintenanceEmptyState
					busy={busy}
					onChain={() =>
						setDialog(
							chains.length
								? {
										kind: "create",
										targetId: chains[0].id,
										choices: chains.length > 1 ? chains : undefined,
									}
								: { kind: "register" },
						)
					}
				/>
			)}
			{!isEmpty && (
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
								(item) => item.rule.targetId === chain.id && item.onChain,
							);
							return (
								<article key={chain.id} className="boost-chain-entry">
									<header>
										<h3>{chain.name}</h3>
										<span>{placementLabel(chain.id)}</span>
									</header>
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
			)}
			{otherRules.length > 0 && (
				<section
					className="boost-service-section boost-service-other"
					aria-labelledby="other-service"
				>
					<div className="boost-section-head">
						<h2 id="other-service">그 외 정비</h2>
					</div>
					<div className="boost-chain-entry">
						{otherRules.map((item) => renderCard(item, true))}
					</div>
				</section>
			)}
			{!isEmpty && (
				<p className="boost-footnote">
					거리와 기간 중 먼저 도달한 기준을 표시합니다. 정비 후 거리는 해당 부품을 사용한
					라이딩으로, 장착 기간은 자전거에 장착되어 있던 날만 계산합니다.
				</p>
			)}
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
										{targetNames.get(rule?.targetId ?? "") ?? "보관된 부품"} ·{" "}
										{rule?.tasks ? eventTask(rule, event).name : rule?.name}
									</strong>
									{event.product && <p>사용 제품 · {event.product}</p>}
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
					taskId={dialog.taskId}
					targetName={targetNames.get(dialog.rule.targetId) ?? "보관된 부품"}
					close={closeDialog}
				/>
			)}
		</section>
	);
}
