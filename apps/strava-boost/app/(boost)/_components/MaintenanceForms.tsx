"use client";

import { useState } from "react";
import {
	type Bike,
	type ChainServiceType,
	configurationAt,
	currentPlacement,
	kindLabels,
	onlySlotFor,
	partPeriods,
	recordInstallation,
	ruleTasks,
	type ServiceRule,
	type ServiceTask,
	serviceProducts,
	validateGarage,
} from "@/lib/equipment";
import {
	countsCalendarDays,
	customMethod,
	deepCleanMethod,
	findServiceMethod,
	methodsFor,
	methodTasks,
} from "@/lib/maintenance-methods";
import { localDateTime } from "../_lib/local-date-time";
import { DatePickerField, todayAtMidnight } from "./DatePickerField";
import {
	applyMount,
	defaultMount,
	MaintenancePlacement,
	type MountChoice,
	mountFloor,
	mountTime,
} from "./MaintenancePlacement";
import { Modal, ModalActions } from "./Modal";
import { useWorkspace } from "./WorkspaceContext";

export type MaintenanceSetup =
	| {
			kind: "create";
			serviceType?: never;
			targetId: string;
			/** When given, the form lets the user choose which target to set up. */
			choices?: { id: string; name: string }[];
			/** Shown as the dialog title, such as "브레이크 패드 관리 설정". */
			title?: string;
			/** Opens straight on this method, such as the free-form one. */
			methodId?: string;
	  }
	| { kind: "edit"; rule: ServiceRule; serviceType?: ChainServiceType };

type MaintenanceRuleFormProps = {
	setup: MaintenanceSetup;
	targetName: string;
	close: () => void;
};

type Interval = { km: string; days: string; hours: string };

/** "3년" or "6개월" for whole years or months of days, so 1,095 days need no arithmetic. */
function daysInUnits(days: number) {
	if (days >= 365 && days % 365 === 0) return `${days / 365}년`;
	if (days >= 30 && days < 365 && days % 30 === 0) return `${days / 30}개월`;
	return "";
}

/** "400km", "60일", "50시간" or a combination; empty when the task has no lifetime yet. */
function intervalText(task: ServiceTask) {
	return [
		task.km && `${task.km}km`,
		task.hours && `${task.hours}시간`,
		task.days && (daysInUnits(task.days) || `${task.days}일`),
	]
		.filter(Boolean)
		.join(" / ");
}

/** For choosing between tasks: "400km 유지". */
function lifetime(task: ServiceTask) {
	const text = intervalText(task);
	return text ? `${text} 유지` : "유효 거리 미설정";
}

const toInput = (value: number | null) => (value ? String(value) : "");
const toNumber = (value: string) => (value ? Number(value) : null);

export function MaintenanceRuleForm({ setup, targetName, close }: MaintenanceRuleFormProps) {
	const { garage, activities, busy, save } = useWorkspace();
	const rule = setup.kind === "edit" ? setup.rule : null;
	const [targetId, setTargetId] = useState(
		setup.kind === "create" ? setup.targetId : setup.rule.targetId,
	);
	const part = garage.parts.find((item) => item.id === targetId);
	const methods = methodsFor(part?.kind);
	const [methodId, setMethodId] = useState<string | undefined>(
		setup.kind === "create" ? setup.methodId : undefined,
	);
	const method = findServiceMethod(methodId);
	const custom = !rule && method?.id === customMethod.id;
	const [deepClean, setDeepClean] = useState(false);
	const [name, setName] = useState(rule?.name ?? "");
	const [intervals, setIntervals] = useState<Record<string, Interval>>({});
	// New setups usually keep the defaults; editing an existing rule is mostly about these numbers.
	const [showIntervals, setShowIntervals] = useState(
		Boolean(rule) || (setup.kind === "create" && setup.methodId === customMethod.id),
	);
	const [lastServiceAt, setLastServiceAt] = useState<Date>();
	const [lastTaskId, setLastTaskId] = useState<string>();
	const [mount, setMount] = useState<MountChoice | null>(() =>
		part ? defaultMount(garage, activities, part) : null,
	);
	const [error, setError] = useState("");

	const baseTasks: ServiceTask[] = rule ? ruleTasks(rule) : method ? methodTasks(method) : [];
	const withIntervals = (task: ServiceTask) => {
		const value = intervals[task.id];
		return value
			? {
					...task,
					km: toNumber(value.km),
					days: toNumber(value.days),
					hours: toNumber(value.hours),
				}
			: task;
	};
	const tasks = baseTasks.map(withIntervals);
	// A periodic deep clean builds up regardless of lubrication, so it becomes a rule of its own.
	const cleaning =
		!rule && method?.allowsDeepClean && deepClean
			? methodTasks(deepCleanMethod).map(withIntervals)
			: [];
	const lastTask = tasks.find((task) => task.id === lastTaskId) ?? tasks[0];
	// Rules stored before methods could rely on their chain type without thresholds.
	const intervalsOptional = Boolean(rule && !rule.tasks && rule.type);
	const ready =
		Boolean(tasks.length) &&
		(rule || custom ? Boolean(name.trim()) : Boolean(method)) &&
		(intervalsOptional ||
			[...tasks, ...cleaning].every((task) => task.km || task.days || task.hours)) &&
		// A part cannot go on a bike before that bike was in use.
		!(part && mount?.bikeId && mount.date < mountFloor(garage, activities, part, mount.bikeId));

	function changeTarget(id: string) {
		setTargetId(id);
		const next = garage.parts.find((item) => item.id === id);
		setMount(next ? defaultMount(garage, activities, next) : null);
		setError("");
	}

	function buildRule(): ServiceRule {
		if (rule) {
			const updated = { ...rule, name: name.trim() };
			if (rule.tasks) return { ...updated, tasks };
			return { ...updated, km: tasks[0].km, days: tasks[0].days };
		}
		const named = custom ? tasks.map((task) => ({ ...task, name: name.trim() })) : tasks;
		return {
			id: crypto.randomUUID(),
			targetId,
			name: custom ? name.trim() : method!.name,
			method: method!.id,
			...(method!.legacyType && { type: method!.legacyType }),
			tasks: named,
			km: null,
			days: null,
		};
	}

	async function submit() {
		if (busy || !ready) return;
		try {
			const next = buildRule();
			const extra: ServiceRule[] = cleaning.length
				? [
						{
							id: crypto.randomUUID(),
							targetId,
							name: deepCleanMethod.name,
							method: deepCleanMethod.id,
							tasks: cleaning,
							km: null,
							days: null,
						},
					]
				: [];
			const mounted = part ? applyMount(garage, part, mount) : garage;
			const changed = {
				...mounted,
				rules: rule
					? garage.rules.map((item) => (item.id === rule.id ? next : item))
					: [...garage.rules, next, ...extra],
				services:
					lastServiceAt && lastTask
						? [
								...garage.services,
								{
									id: crypto.randomUUID(),
									ruleId: next.id,
									taskId: next.tasks ? lastTask.id : undefined,
									at: lastServiceAt.toISOString(),
									note: "",
								},
							]
						: garage.services,
			};
			validateGarage(changed);
			if (await save(changed)) close();
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : "정비 설정을 저장하지 못했습니다.");
		}
	}

	return (
		<Modal
			busy={busy}
			title={
				rule
					? `${rule.name} 설정`
					: (setup.kind === "create" && setup.title) ||
						(part ? `${kindLabels[part.kind]} 관리 설정` : "정비 설정")
			}
			close={close}
		>
			<form
				className="boost-form"
				onSubmit={(event) => {
					event.preventDefault();
					void submit();
				}}
			>
				{setup.kind === "create" && setup.choices ? (
					<label className="boost-field">
						{part ? `${kindLabels[part.kind]} 선택` : "부품 선택"}
						<select value={targetId} onChange={(event) => changeTarget(event.target.value)}>
							{setup.choices.map((choice) => (
								<option key={choice.id} value={choice.id}>
									{choice.name}
								</option>
							))}
						</select>
					</label>
				) : (
					<p>
						<strong>{targetName}</strong>
					</p>
				)}
				{part && (
					<MaintenancePlacement
						garage={garage}
						activities={activities}
						part={part}
						mount={mount}
						onChange={(value) => {
							setMount(value);
							setError("");
						}}
						busy={busy}
						suggestedDate={lastServiceAt}
					/>
				)}
				{!rule && (
					<fieldset className="boost-service-date">
						<legend>관리 방식</legend>
						<div className="boost-method-list" data-compact>
							{methods.map((item) => (
								<label className="boost-method-option" key={item.id}>
									<input
										type="radio"
										name="method"
										required
										checked={methodId === item.id}
										onChange={() => {
											setMethodId(item.id);
											setIntervals({});
											if (item.id === customMethod.id) setShowIntervals(true);
										}}
									/>
									<strong>{item.name}</strong>
								</label>
							))}
						</div>
						{/* Only the chosen method's description, so five cards don't stack up. */}
						{method && <p className="boost-muted boost-method-note">{method.description}</p>}
						{method?.allowsDeepClean && (
							<label className="boost-check">
								<input
									type="checkbox"
									checked={deepClean}
									onChange={(event) => setDeepClean(event.target.checked)}
								/>
								주기적으로 완전 세척하기 · 윤활과 따로 셉니다
							</label>
						)}
					</fieldset>
				)}
				{(rule || custom) && (
					<label className="boost-field">
						정비 이름
						<input
							required
							maxLength={100}
							value={name}
							onChange={(event) => setName(event.target.value)}
							placeholder={custom ? "예: BB 그리스, 헤드셋 베어링" : undefined}
						/>
					</label>
				)}
				{tasks.length > 0 && (
					<fieldset className="boost-field boost-service-date">
						<legend>유효 거리·기간</legend>
						{showIntervals ? (
							<>
								<div className="boost-interval-table">
									{[...tasks, ...cleaning].map((task) => {
										const value = {
											km: intervals[task.id]?.km ?? toInput(task.km),
											days: intervals[task.id]?.days ?? toInput(task.days),
											hours: intervals[task.id]?.hours ?? toInput(task.hours ?? null),
										};
										const set = (next: Partial<Interval>) =>
											setIntervals((current) => ({ ...current, [task.id]: { ...value, ...next } }));
										return (
											<div className="boost-interval-row" data-hours key={task.id}>
												<span>{custom ? name.trim() || "정비" : task.name}</span>
												<label>
													<input
														type="number"
														min="1"
														step="1"
														aria-label={`${task.name} 유효 거리`}
														value={value.km}
														onChange={(event) => set({ km: event.target.value })}
													/>
													km
												</label>
												<label>
													<input
														type="number"
														min="1"
														step="1"
														aria-label={`${task.name} 유효 시간`}
														value={value.hours}
														onChange={(event) => set({ hours: event.target.value })}
													/>
													시간
												</label>
												<label>
													<input
														type="number"
														min="1"
														step="1"
														aria-label={`${task.name} 유효 기간`}
														value={value.days}
														onChange={(event) => set({ days: event.target.value })}
													/>
													일
												</label>
												<span
													className="boost-day-presets"
													aria-label={`${task.name} 기간 빠르게 고르기`}
												>
													{[90, 180, 365, 730, 1095].map((days) => (
														<button
															key={days}
															type="button"
															className="boost-chip"
															aria-pressed={value.days === String(days)}
															onClick={() => set({ days: String(days) })}
														>
															{daysInUnits(days)}
														</button>
													))}
												</span>
											</div>
										);
									})}
								</div>
								<p className="boost-muted">
									마지막에 한 작업의 거리·탄 시간·기간 중 먼저 도달한 쪽으로 안내합니다. 비운 칸은
									쓰지 않습니다. 탄 시간은 Strava 이동 시간이고, 기간은{" "}
									{!part ||
									tasks.every((task) => countsCalendarDays(rule?.method ?? methodId, task))
										? "보관 중에도 날짜로"
										: "자전거에 장착된 날만"}{" "}
									셉니다.
								</p>
							</>
						) : (
							<div className="boost-interval-summary">
								<span>
									{[...tasks, ...cleaning]
										.map((task) => `${task.name} ${intervalText(task)}`)
										.join(" · ")}
								</span>
								<button type="button" className="boost-text" onClick={() => setShowIntervals(true)}>
									변경
								</button>
							</div>
						)}
					</fieldset>
				)}
				{!rule && lastTask && (
					<fieldset className="boost-field boost-service-date">
						<legend>마지막 정비 · 선택</legend>
						<div className="boost-last-service">
							<DatePickerField
								label="마지막 정비 날짜"
								placeholder="날짜 선택 안 함"
								value={lastServiceAt}
								onChange={setLastServiceAt}
							/>
							{/* Which task was done only matters once there is a date to count from. */}
							{lastServiceAt && tasks.length > 1 && (
								<select
									aria-label="그때 한 작업"
									value={lastTask.id}
									onChange={(event) => setLastTaskId(event.target.value)}
								>
									{tasks.map((task) => (
										<option key={task.id} value={task.id}>
											{task.name}
										</option>
									))}
								</select>
							)}
						</div>
						<span className="boost-muted">
							{lastServiceAt
								? "이날 한 작업의 유효 거리로, 이날 라이딩부터 다시 셉니다."
								: "비워 두면 첫 정비를 기록할 때부터 셉니다."}
						</span>
					</fieldset>
				)}
				{error && (
					<p role="alert" className="boost-error">
						{error}
					</p>
				)}
				<ModalActions busy={busy}>
					<button className="boost-primary" disabled={busy || !ready}>
						설정 저장
					</button>
				</ModalActions>
			</form>
		</Modal>
	);
}

type MaintenanceRecordFormProps = {
	rule: ServiceRule;
	/** The task to preselect, normally the one recorded last time. */
	taskId?: string;
	targetName: string;
	close: () => void;
};

export function MaintenanceRecordForm({
	rule,
	taskId: initialTaskId,
	targetName,
	close,
}: MaintenanceRecordFormProps) {
	const { garage, activities, busy, save } = useWorkspace();
	const tasks = ruleTasks(rule);
	const recordedBefore = garage.services.some((event) => event.ruleId === rule.id);
	// A stored part, such as a freshly waxed spare chain, often goes straight back on a bike.
	const part = garage.parts.find((item) => item.id === rule.targetId && !item.retiredAt);
	const slot = part ? onlySlotFor(part.kind) : undefined;
	const stored = Boolean(part && slot && !currentPlacement(garage, part.id));
	const lastBikeId = part
		? partPeriods(garage, part.id)
				.filter((period) =>
					garage.bikes.some((bike) => bike.id === period.bikeId && !bike.usedUntil),
				)
				.sort((a, b) => b.end - a.end)[0]?.bikeId
		: undefined;
	const [mountBikeId, setMountBikeId] = useState("");
	const [taskId, setTaskId] = useState(
		tasks.some((task) => task.id === initialTaskId) ? initialTaskId! : tasks[0].id,
	);
	const task = tasks.find((item) => item.id === taskId) ?? tasks[0];
	const [at, setAt] = useState<Date | undefined>(todayAtMidnight);
	const [product, setProduct] = useState("");
	const [note, setNote] = useState("");
	const sameTask = serviceProducts(garage, task.name);
	const suggestions = [
		...sameTask,
		...serviceProducts(garage).filter((item) => !sameTask.includes(item)),
	];

	return (
		<Modal busy={busy} title={tasks.length > 1 ? "정비 기록" : `${rule.name} 기록`} close={close}>
			<form
				className="boost-form"
				onSubmit={async (event) => {
					event.preventDefault();
					if (busy || !at) return;
					const date = localDateTime(at).slice(0, 10);
					let next = garage;
					if (stored && part && slot && mountBikeId) {
						const floor = mountFloor(garage, activities, part, mountBikeId);
						// Mounted the day it was serviced, or from the bike's start if that is later.
						next = recordInstallation(
							garage,
							mountBikeId,
							mountTime(part, date < floor ? floor : date),
							{
								[slot]: part.id,
							},
						);
					}

					if (
						await save({
							...next,
							services: [
								...next.services,
								{
									id: crypto.randomUUID(),
									ruleId: rule.id,
									...(rule.tasks && { taskId: task.id }),
									at: at.toISOString(),
									note: note.trim(),
									...(product.trim() && { product: product.trim() }),
								},
							],
						})
					) {
						close();
					}
				}}
			>
				<p>
					<strong>{targetName}</strong>
					{tasks.length > 1 && <span className="boost-muted"> · {rule.name}</span>}
				</p>
				{tasks.length > 1 && (
					<fieldset className="boost-service-date">
						<legend>어떤 작업을 했나요?</legend>
						<div className="boost-method-list">
							{tasks.map((item) => (
								<label className="boost-method-option" key={item.id}>
									<input
										type="radio"
										name="task"
										checked={item.id === task.id}
										onChange={() => setTaskId(item.id)}
									/>
									<span>
										<strong>{item.name}</strong>
										<small>
											{lifetime(item)}
											{recordedBefore && item.id === initialTaskId && " · 지난번에 한 작업"}
										</small>
									</span>
								</label>
							))}
						</div>
						<p className="boost-muted">고른 작업의 유효 거리·기간으로 다음 정비를 다시 셉니다.</p>
					</fieldset>
				)}
				<fieldset className="boost-field boost-service-date">
					<legend>정비 날짜</legend>
					<DatePickerField label="정비 날짜" required value={at} onChange={setAt} />
				</fieldset>
				{stored && part && slot && (
					<MountAfterService
						bikes={garage.bikes.filter((bike) => !bike.usedUntil)}
						lastBikeId={lastBikeId}
						value={mountBikeId}
						onChange={setMountBikeId}
						replacedName={
							mountBikeId && at
								? garage.parts.find(
										(item) =>
											item.id ===
											configurationAt(
												garage,
												mountBikeId,
												mountTime(part, localDateTime(at).slice(0, 10)),
											)[slot],
									)?.name
								: undefined
						}
						busy={busy}
					/>
				)}
				<div className="boost-field">
					<label htmlFor="boost-service-product">사용한 제품 · 선택</label>
					<input
						id="boost-service-product"
						list="boost-service-products"
						maxLength={80}
						placeholder="예: 사용한 왁스나 오일 이름"
						value={product}
						onChange={(event) => setProduct(event.target.value)}
					/>
					<datalist id="boost-service-products">
						{suggestions.map((item) => (
							<option key={item} value={item} />
						))}
					</datalist>
					{sameTask.length > 0 && (
						<span className="boost-chips">
							{sameTask.slice(0, 4).map((item) => (
								<button
									type="button"
									key={item}
									className="boost-chip"
									aria-pressed={product === item}
									onClick={() => setProduct(item)}
								>
									{item}
								</button>
							))}
						</span>
					)}
				</div>
				<label className="boost-field">
					메모 · 선택
					<textarea
						rows={3}
						maxLength={2000}
						value={note}
						onChange={(event) => setNote(event.target.value)}
					/>
				</label>
				<p className="boost-muted">
					정비 후 거리·기간을 다시 계산합니다. 부품의 전체 사용 거리는 유지됩니다.
				</p>
				<ModalActions busy={busy}>
					<button className="boost-primary" disabled={busy}>
						정비 기록 저장
					</button>
				</ModalActions>
			</form>
		</Modal>
	);
}

type MountAfterServiceProps = {
	bikes: Bike[];
	/** The bike the part was on last, offered first because spares rotate on one bike. */
	lastBikeId?: string;
	value: string;
	onChange: (bikeId: string) => void;
	replacedName?: string;
	busy: boolean;
};

/** Mount a stored part on the service date, so rotating spares need no separate step. */
function MountAfterService({
	bikes,
	lastBikeId,
	value,
	onChange,
	replacedName,
	busy,
}: MountAfterServiceProps) {
	const ordered = [...bikes].sort(
		(a, b) => Number(b.id === lastBikeId) - Number(a.id === lastBikeId),
	);
	return (
		<fieldset className="boost-field boost-service-date">
			<legend>정비하고 바로 장착했나요? · 선택</legend>
			<select
				aria-label="장착한 자전거"
				disabled={busy}
				value={value}
				onChange={(event) => onChange(event.target.value)}
			>
				<option value="">보관함에 그대로 둠</option>
				{ordered.map((bike) => (
					<option key={bike.id} value={bike.id}>
						{bike.name}에 장착{bike.id === lastBikeId ? " · 지난번 자전거" : ""}
					</option>
				))}
			</select>
			<span className="boost-muted">
				{value
					? replacedName
						? `정비 날짜에 장착하고, 그때 달려 있던 ‘${replacedName}’은 보관함으로 옮깁니다. 이후 라이딩은 이 부품으로 계산합니다.`
						: "정비 날짜에 장착합니다. 이후 라이딩은 이 부품으로 계산합니다."
					: "번갈아 쓰는 체인이라면 여기서 장착까지 한 번에 기록하세요. 조합에는 체인을 넣지 않아도 됩니다."}
			</span>
		</fieldset>
	);
}
