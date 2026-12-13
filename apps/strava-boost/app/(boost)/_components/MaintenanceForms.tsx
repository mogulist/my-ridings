"use client";

import { useState } from "react";
import {
	type ChainServiceType,
	type ServiceRule,
	type ServiceTask,
	ruleTasks,
	serviceProducts,
	validateGarage,
} from "@/lib/equipment";
import { findServiceMethod, methodTasks, serviceMethods } from "@/lib/maintenance-methods";
import { Modal, ModalActions } from "./Modal";
import {
	applyMount,
	defaultMount,
	MaintenancePlacement,
	type MountChoice,
} from "./MaintenancePlacement";
import { ServiceDatePicker, todayAtMidnight } from "./ServiceDatePicker";
import { useWorkspace } from "./WorkspaceContext";

export type MaintenanceSetup =
	| {
			kind: "create";
			serviceType?: never;
			targetId: string;
			/** When given, the form lets the user choose which target to set up. */
			choices?: { id: string; name: string }[];
	  }
	| { kind: "edit"; rule: ServiceRule; serviceType?: ChainServiceType };

type MaintenanceRuleFormProps = {
	setup: MaintenanceSetup;
	targetName: string;
	close: () => void;
};

type Interval = { km: string; days: string };
const toInput = (value: number | null) => (value ? String(value) : "");
const toNumber = (value: string) => (value ? Number(value) : null);

export function MaintenanceRuleForm({ setup, targetName, close }: MaintenanceRuleFormProps) {
	const { garage, activities, busy, save } = useWorkspace();
	const rule = setup.kind === "edit" ? setup.rule : null;
	const [targetId, setTargetId] = useState(
		setup.kind === "create" ? setup.targetId : setup.rule.targetId,
	);
	const part = garage.parts.find((item) => item.id === targetId);
	const methods = (part && serviceMethods[part.kind]) ?? [];
	const [methodId, setMethodId] = useState<string>();
	const method = findServiceMethod(methodId);
	const [deepClean, setDeepClean] = useState(false);
	const [name, setName] = useState(rule?.name ?? "");
	const [intervals, setIntervals] = useState<Record<string, Interval>>({});
	const [lastServiceAt, setLastServiceAt] = useState<Date>();
	const [mount, setMount] = useState<MountChoice | null>(() =>
		part ? defaultMount(garage, activities, part) : null,
	);
	const [error, setError] = useState("");

	const baseTasks: ServiceTask[] = rule
		? ruleTasks(rule)
		: method
			? methodTasks(method, { deepClean })
			: [];
	const tasks = baseTasks.map((task) => {
		const value = intervals[task.id];
		return value ? { ...task, km: toNumber(value.km), days: toNumber(value.days) } : task;
	});
	const top = tasks.reduce<ServiceTask | undefined>(
		(best, task) => (!best || task.level > best.level ? task : best),
		undefined,
	);
	// Rules stored before methods could rely on their chain type without thresholds.
	const intervalsOptional = Boolean(rule && !rule.tasks && rule.type);
	const ready =
		Boolean(tasks.length) &&
		(rule ? Boolean(name.trim()) : Boolean(method)) &&
		(intervalsOptional || tasks.every((task) => task.km || task.days));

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
		return {
			id: crypto.randomUUID(),
			targetId,
			name: method!.name + (method!.allowsDeepClean && deepClean ? " + 정기 세척" : ""),
			method: method!.id,
			...(method!.legacyType && { type: method!.legacyType }),
			tasks,
			km: null,
			days: null,
		};
	}

	async function submit() {
		if (busy || !ready) return;
		try {
			const next = buildRule();
			const mounted = part ? applyMount(garage, part, mount) : garage;
			const changed = {
				...mounted,
				rules: rule
					? garage.rules.map((item) => (item.id === rule.id ? next : item))
					: [...garage.rules, next],
				services:
					lastServiceAt && top
						? [
								...garage.services,
								{
									id: crypto.randomUUID(),
									ruleId: next.id,
									taskId: next.tasks ? top.id : undefined,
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
		<Modal busy={busy} title={rule ? `${rule.name} 설정` : "체인 관리 설정"} close={close}>
			<form
				className="boost-form"
				onSubmit={(event) => {
					event.preventDefault();
					void submit();
				}}
			>
				{setup.kind === "create" && setup.choices ? (
					<label className="boost-field">
						체인 선택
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
					/>
				)}
				{!rule && (
					<fieldset className="boost-service-date">
						<legend>관리 방식</legend>
						<div className="boost-method-list">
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
										}}
									/>
									<span>
										<strong>{item.name}</strong>
										<small>{item.description}</small>
									</span>
								</label>
							))}
						</div>
						{method?.allowsDeepClean && (
							<label className="boost-check">
								<input
									type="checkbox"
									checked={deepClean}
									onChange={(event) => setDeepClean(event.target.checked)}
								/>
								주기적으로 완전 세척하기
							</label>
						)}
					</fieldset>
				)}
				{rule && (
					<label className="boost-field">
						정비 이름
						<input
							required
							maxLength={100}
							value={name}
							onChange={(event) => setName(event.target.value)}
						/>
					</label>
				)}
				{tasks.length > 0 && (
					<fieldset className="boost-field boost-service-date">
						<legend>다음 정비 안내</legend>
						<p className="boost-muted">
							마지막 정비 이후 거리나 장착 기간이 기준에 도달하면 알려 드립니다. 둘 다 입력하면 먼저
							도달한 기준을 적용합니다.
						</p>
						{tasks.map((task) => (
							<div className="boost-task-interval" key={task.id}>
								{tasks.length > 1 && <strong>{task.name}</strong>}
								<div className="boost-form-grid">
									<label className="boost-field">
										몇 km 주행 후
										<input
											type="number"
											min="1"
											step="1"
											value={intervals[task.id]?.km ?? toInput(task.km)}
											onChange={(event) =>
												setIntervals((current) => ({
													...current,
													[task.id]: {
														km: event.target.value,
														days: current[task.id]?.days ?? toInput(task.days),
													},
												}))
											}
										/>
									</label>
									<label className="boost-field">
										{part && !task.calendarDays ? "장착 며칠 후" : "며칠 후"}
										<input
											type="number"
											min="1"
											step="1"
											value={intervals[task.id]?.days ?? toInput(task.days)}
											onChange={(event) =>
												setIntervals((current) => ({
													...current,
													[task.id]: {
														km: current[task.id]?.km ?? toInput(task.km),
														days: event.target.value,
													},
												}))
											}
										/>
									</label>
								</div>
							</div>
						))}
						{tasks.length > 1 && top && (
							<p className="boost-muted">
								{top.name}을 하면{" "}
								{tasks
									.filter((task) => task.level < top.level)
									.map((task) => task.name)
									.join(", ")}
								도 처음부터 다시 셉니다.
							</p>
						)}
					</fieldset>
				)}
				{!rule && top && (
					<fieldset className="boost-field boost-service-date">
						<legend>마지막 {top.name} 날짜 · 선택</legend>
						<ServiceDatePicker value={lastServiceAt} onChange={setLastServiceAt} />
						<span className="boost-muted">
							선택한 날짜의 라이딩부터 다시 셉니다. 비워 두면 첫 정비를 기록할 때부터 셉니다.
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
	/** The task to preselect, normally the one coming due first. */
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
	const { garage, busy, save } = useWorkspace();
	const tasks = ruleTasks(rule);
	const [taskId, setTaskId] = useState(
		tasks.some((task) => task.id === initialTaskId) ? initialTaskId! : tasks[0].id,
	);
	const task = tasks.find((item) => item.id === taskId) ?? tasks[0];
	const restarted = tasks.filter((item) => item.id !== task.id && item.level <= task.level);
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

					if (
						await save({
							...garage,
							services: [
								...garage.services,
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
										{item.id === initialTaskId && <small>다음 차례인 작업</small>}
									</span>
								</label>
							))}
						</div>
						{restarted.length > 0 && (
							<p className="boost-muted">
								{restarted.map((item) => item.name).join(", ")}도 처음부터 다시 셉니다.
							</p>
						)}
					</fieldset>
				)}
				<fieldset className="boost-field boost-service-date">
					<legend>정비 날짜</legend>
					<ServiceDatePicker required value={at} onChange={setAt} />
				</fieldset>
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
