"use client";

import * as Popover from "@radix-ui/react-popover";
import { Bike, Cog, Ellipsis, Link2, Plus, Settings2, Trash2 } from "lucide-react";
import { useState } from "react";
import {
	type ChainServiceType,
	currentPlacement,
	kindLabels,
	eventTask,
	ruleTasks,
	type ServiceRule,
	serviceStatus,
	type TaskStatus,
} from "@/lib/equipment";
import { PartForm } from "./EquipmentForms";
import { MaintenanceAddStrip, MaintenanceEmptyState } from "./MaintenanceEmptyState";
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

/** What the card is about, at a glance: the part kind, or the bike for bike-level rules. */
export type ServiceSubject = "chain" | "bike" | "part";

const subjectIcons = { chain: Link2, bike: Bike, part: Cog } as const;

type MaintenanceCardProps = {
	rule: ServiceRule;
	status: TaskStatus;
	subject: ServiceSubject;
	/** Spelled-out kind ("체인", "자전거"), so the icon is not the only clue. */
	kindLabel: string;
	targetName: string;
	/** Where the target part is now; undefined for bike-level rules. */
	placement?: { bikeName?: string };
	busy: boolean;
	edit: () => void;
	record: () => void;
	remove: () => void;
};

function MaintenanceCard({
	rule,
	status,
	subject,
	kindLabel,
	targetName,
	placement,
	busy,
	edit,
	record,
	remove,
}: MaintenanceCardProps) {
	const [menuOpen, setMenuOpen] = useState(false);
	const state = status.state === "soon" || status.state === "due" ? status.state : undefined;
	const [lead, other] = readingsFor(status);
	const since = status.last
		? `${ruleTasks(rule).length > 1 ? status.task.name : "마지막 정비"} ${shortDate.format(new Date(status.last))}`
		: "기록 없음";
	const Icon = subjectIcons[subject];
	return (
		<article className="boost-service" data-state={status.state}>
			<span className="boost-service-icon" data-subject={subject} aria-hidden>
				<Icon size={18} strokeWidth={1.9} />
			</span>
			{/* The part is what tells cards apart; how it is maintained and where it sits are chips. */}
			<div className="boost-service-title">
				<h3>
					{targetName}
					{state && (
						<span className="boost-service-state" data-state={state}>
							{stateLabels[state]}
						</span>
					)}
				</h3>
				<p className="boost-service-meta">
					<span className="boost-service-chip" data-kind="subject" data-subject={subject}>
						{kindLabel}
					</span>
					<span className="boost-service-chip" data-kind="method">
						{rule.name}
					</span>
					{placement && (
						<span
							className="boost-service-chip"
							data-kind="place"
							data-stored={!placement.bikeName}
						>
							{placement.bikeName ? (
								<>
									<Bike size={13} aria-hidden /> {placement.bikeName}
								</>
							) : (
								"보관 중"
							)}
						</span>
					)}
					<span className="boost-service-since">{since}</span>
				</p>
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
					className="boost-secondary boost-service-record"
					disabled={busy}
					onClick={record}
					aria-label={`정비 기록, ${targetName} ${rule.name}`}
					title="정비 기록"
				>
					<Plus size={16} aria-hidden />
					<span>기록</span>
				</button>
				{/* Wide screens show every action; narrow ones fold the rarer two into a menu. */}
				<button
					type="button"
					className="boost-secondary boost-service-wide"
					disabled={busy}
					onClick={edit}
					aria-label={`관리 설정, ${targetName} ${rule.name}`}
				>
					<Settings2 size={15} aria-hidden /> 설정
				</button>
				<button
					type="button"
					className="boost-icon boost-service-wide boost-service-remove"
					disabled={busy}
					onClick={remove}
					aria-label={`정비 삭제, ${targetName} ${rule.name}`}
					title="정비 삭제"
				>
					<Trash2 size={17} aria-hidden />
				</button>
				<Popover.Root open={menuOpen} onOpenChange={setMenuOpen}>
					<Popover.Trigger asChild>
						<button
							type="button"
							className="boost-icon boost-service-narrow"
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
	const retiredIds = new Set(garage.parts.filter((part) => part.retiredAt).map((part) => part.id));
	const targetNames = new Map(
		[...garage.parts, ...garage.bikes].map((target) => [target.id, target.name]),
	);
	const stateOrder = { due: 0, soon: 1, ok: 2, unknown: 3 } as const;
	const items = garage.rules
		.filter((rule) => !retiredIds.has(rule.targetId))
		.map((rule) => {
			const part = garage.parts.find((item) => item.id === rule.targetId);
			return {
				rule,
				part,
				status: serviceStatus(garage, activities, rule),
				serviceType: part?.kind === "chain" ? chainServiceTypeForRule(rule) : undefined,
			};
		})
		// Most urgent first, whatever the part: a chain and a brake pad can sit side by side.
		.sort(
			(a, b) =>
				stateOrder[a.status.state] - stateOrder[b.status.state] || b.status.ratio - a.status.ratio,
		);
	const managed = new Set(garage.rules.map((rule) => rule.targetId));
	const unmanagedChains = chains.filter((chain) => !managed.has(chain.id));
	const dueCount = items.filter((item) => item.status.state === "due").length;
	const soonCount = items.filter((item) => item.status.state === "soon").length;
	const closeDialog = () => setDialog(null);
	const isEmpty = !items.length;

	function placementOf(targetId: string) {
		const placement = currentPlacement(garage, targetId);
		if (!placement) return {};
		return {
			bikeName: garage.bikes.find((item) => item.id === placement.bikeId)?.name ?? "자전거",
		};
	}

	function startChain() {
		if (!chains.length) return setDialog({ kind: "register" });
		const first = unmanagedChains[0] ?? chains[0];
		setDialog({
			kind: "create",
			targetId: first.id,
			choices:
				chains.length > 1 ? [first, ...chains.filter((chain) => chain !== first)] : undefined,
		});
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

	return (
		<section className="boost-maintenance" aria-label="정비 주기">
			{isEmpty ? (
				<MaintenanceEmptyState busy={busy} onChain={startChain} />
			) : (
				<section className="boost-service-section" aria-labelledby="service-list">
					<div className="boost-section-head">
						<h2 id="service-list">정비 목록 · {items.length}개</h2>
						{(dueCount > 0 || soonCount > 0) && (
							<p className="boost-service-counts">
								{dueCount > 0 && <span data-state="due">정비할 때 {dueCount}</span>}
								{soonCount > 0 && <span data-state="soon">곧 정비 {soonCount}</span>}
							</p>
						)}
					</div>
					<div className="boost-service-list">
						{items.map(({ rule, part, status, serviceType }) => {
							const targetName = targetNames.get(rule.targetId) ?? "보관된 부품";
							return (
								<MaintenanceCard
									key={rule.id}
									rule={rule}
									status={status}
									subject={part ? (part.kind === "chain" ? "chain" : "part") : "bike"}
									kindLabel={part ? kindLabels[part.kind] : "자전거"}
									targetName={targetName}
									placement={part ? placementOf(part.id) : undefined}
									busy={busy}
									edit={() => setDialog({ kind: "edit", rule, serviceType })}
									record={() => setDialog({ kind: "record", rule, taskId: status.task.id })}
									remove={() => removeRule(rule, targetName)}
								/>
							);
						})}
					</div>
					<p className="boost-footnote">
						위에서부터 정비가 임박한 순서입니다. 거리와 기간 중 기준에 더 가까운 쪽을 표시하며, 정비
						후 거리는 해당 부품을 사용한 라이딩으로, 장착 기간은 자전거에 장착되어 있던 날만
						계산합니다.
					</p>
				</section>
			)}
			{!isEmpty && (
				<MaintenanceAddStrip
					busy={busy}
					onChain={startChain}
					unmanagedChains={unmanagedChains}
					onSetup={(targetId) => setDialog({ kind: "create", targetId })}
					onRegister={() => setDialog({ kind: "register" })}
				/>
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
