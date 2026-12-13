"use client";

import { Plus, Settings2, Trash2 } from "lucide-react";
import { useState } from "react";
import {
	type ChainServiceType,
	currentPlacement,
	eventTask,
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

type ServiceMetricProps = {
	label: string;
	unit: string;
	value: number;
	limit: number | null;
	hasRecord: boolean;
};

function ServiceMetric({ label, unit, value, limit, hasRecord }: ServiceMetricProps) {
	const current = metricFormat.format(value);
	const difference = limit === null ? 0 : limit - value;
	return (
		<div className="boost-service-metric">
			<div className="boost-metric-line">
				<span>{label}</span>
				<strong>
					{hasRecord ? current + unit : "기록 대기"}
					{limit !== null && (
						<small>
							{" "}
							/ {metricFormat.format(limit)}
							{unit}
						</small>
					)}
				</strong>
			</div>
			{limit !== null && hasRecord && (
				<>
					<progress
						aria-label={label}
						aria-valuetext={current + unit + " / " + limit + unit}
						value={Math.min(value, limit)}
						max={limit}
						data-reached={difference <= 0}
					/>
					<small>
						{difference === 0
							? "기준 도달"
							: metricFormat.format(Math.abs(difference)) +
								unit +
								(difference > 0 ? " 남음" : " 초과")}
					</small>
				</>
			)}
		</div>
	);
}

const stateLabels = { soon: "곧 정비", due: "정비할 때" } as const;

/** One line per secondary task, e.g. "핫 왁싱 · 240km / 800km". */
function taskSummary({ task, last, km, days }: TaskStatus) {
	if (!last) return "기록 대기";
	const parts = [];
	if (task.km) parts.push(`${metricFormat.format(km)}km / ${metricFormat.format(task.km)}km`);
	if (task.days) parts.push(`${days}일 / ${task.days}일`);
	return parts.join(" · ");
}

type MaintenanceCardProps = {
	rule: ServiceRule;
	status: ReturnType<typeof serviceStatus>;
	targetName: string;
	/** Where the target part is now; undefined for bike-level rules. */
	placement?: string;
	showRuleName: boolean;
	busy: boolean;
	edit: () => void;
	record: () => void;
	remove: () => void;
};

function MaintenanceCard({
	rule,
	status,
	targetName,
	placement,
	showRuleName,
	busy,
	edit,
	record,
	remove,
}: MaintenanceCardProps) {
	const others = status.tasks.filter((item) => item.task.id !== status.task.id);
	const state = status.state === "soon" || status.state === "due" ? status.state : undefined;
	return (
		<article className="boost-service">
			<div className="boost-service-summary">
				<h3>
					{showRuleName ? `${targetName} · ${rule.name}` : rule.name}
					{state && (
						<span className="boost-service-state" data-state={state}>
							{stateLabels[state]}
						</span>
					)}
				</h3>
				{placement && <p className="boost-service-placement">{placement}</p>}
				<p>
					{status.last
						? `마지막 정비 · ${new Date(status.last).toLocaleDateString("ko-KR")}`
						: "최근 정비 날짜를 기록하세요."}
				</p>
				<button
					type="button"
					className="boost-primary"
					disabled={busy}
					onClick={record}
					aria-label={`정비 기록 추가, ${targetName} ${rule.name}`}
				>
					<Plus size={16} aria-hidden /> 정비 기록 추가
				</button>
			</div>
			<div className="boost-service-readings">
				<div className="boost-reading-header">
					<strong>
						{status.tasks.length > 1 ? `다음 작업 · ${status.task.name}` : "마지막 정비 이후"}
					</strong>
					<button
						type="button"
						className="boost-text"
						disabled={busy}
						onClick={edit}
						aria-label={`안내 기준 설정, ${targetName} ${rule.name}`}
					>
						<Settings2 size={15} aria-hidden /> 안내 기준 설정
					</button>
					<button
						type="button"
						className="boost-icon boost-service-remove"
						disabled={busy}
						onClick={remove}
						aria-label={`정비 삭제, ${targetName} ${rule.name}`}
						title="정비 삭제"
					>
						<Trash2 size={18} aria-hidden />
					</button>
				</div>
				<ServiceMetric
					label="주행 거리"
					unit="km"
					value={status.km}
					limit={status.task.km}
					hasRecord={Boolean(status.last)}
				/>
				<ServiceMetric
					label={status.daysBasis === "mounted" ? "장착 기간" : "경과 기간"}
					unit="일"
					value={status.days}
					limit={status.task.days}
					hasRecord={Boolean(status.last)}
				/>
				{others.length > 0 && (
					<ul className="boost-task-others">
						{others.map((item) => (
							<li key={item.task.id}>
								<span>{item.task.name}</span>
								<span>{taskSummary(item)}</span>
							</li>
						))}
					</ul>
				)}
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
	const isEmpty = !garage.rules.length;

	function placementLabel(targetId: string) {
		if (!garage.parts.some((part) => part.id === targetId)) return undefined;
		const placement = currentPlacement(garage, targetId);
		if (!placement) return "보관 중 · 장착하면 다시 거리를 셉니다";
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
		showRuleName: boolean,
	) {
		return (
			<MaintenanceCard
				key={rule.id}
				rule={rule}
				status={status}
				placement={placementLabel(rule.targetId)}
				targetName={targetNames.get(rule.targetId) ?? "보관된 부품"}
				showRuleName={showRuleName}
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
			)}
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
