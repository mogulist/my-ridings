"use client";

import { useState } from "react";
import { type ChainServiceType, chainServiceNames, type ServiceRule } from "@/lib/equipment";
import { Modal, ModalActions } from "./Modal";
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

export function MaintenanceRuleForm({ setup, targetName, close }: MaintenanceRuleFormProps) {
	const { garage, busy, save } = useWorkspace();
	const rule = setup.kind === "edit" ? setup.rule : null;
	const [method, setMethod] = useState<ChainServiceType>();
	const serviceName = setup.kind === "edit" ? setup.rule.name : "체인 관리";
	const [name, setName] = useState(serviceName);
	const [km, setKm] = useState(rule?.km ? String(rule.km) : "");
	const [days, setDays] = useState(rule?.days ? String(rule.days) : "");
	const [lastServiceAt, setLastServiceAt] = useState<Date>();
	const [targetId, setTargetId] = useState(setup.kind === "create" ? setup.targetId : "");

	return (
		<Modal busy={busy} title={rule ? `${serviceName} 주기 수정` : "체인 관리 설정"} close={close}>
			<form
				className="boost-form"
				onSubmit={async (event) => {
					event.preventDefault();
					if (
						busy ||
						!name.trim() ||
						(setup.kind === "create" ? !method : !setup.serviceType && !km && !days)
					)
						return;

					const thresholds = { km: km ? Number(km) : null, days: days ? Number(days) : null };
					const next: ServiceRule =
						setup.kind === "edit"
							? {
									...setup.rule,
									...thresholds,
									name: name.trim(),
									...(setup.serviceType && { type: setup.serviceType }),
								}
							: {
									id: crypto.randomUUID(),
									targetId,
									type: method,
									name: chainServiceNames[method!],
									...thresholds,
								};
					const rules = rule
						? garage.rules.map((item) => (item.id === rule.id ? next : item))
						: [...garage.rules, next];
					const services = lastServiceAt
						? [
								...garage.services,
								{
									id: crypto.randomUUID(),
									ruleId: next.id,
									at: lastServiceAt.toISOString(),
									note: "",
								},
							]
						: garage.services;

					if (await save({ ...garage, rules, services })) close();
				}}
			>
				{setup.kind === "create" && setup.choices ? (
					<label className="boost-field">
						체인 선택
						<select value={targetId} onChange={(event) => setTargetId(event.target.value)}>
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
				{setup.kind === "create" && (
					<fieldset className="boost-service-date">
						<legend>관리 방식</legend>
						{(["chain-waxing", "chain-oiling"] as const).map((type) => (
							<label className="boost-method-choice" key={type}>
								<input
									type="radio"
									name="method"
									required
									checked={method === type}
									onChange={() => setMethod(type)}
								/>
								{chainServiceNames[type]}
							</label>
						))}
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
				{!rule && (
					<fieldset className="boost-field boost-service-date">
						<legend>마지막 정비 날짜 · 선택</legend>
						<ServiceDatePicker value={lastServiceAt} onChange={setLastServiceAt} />
						<span className="boost-muted">
							선택한 날짜의 라이딩부터 해당 체인의 주행 거리를 집계합니다.
						</span>
					</fieldset>
				)}
				<fieldset className="boost-field boost-service-date">
					<legend>
						다음 정비 안내{setup.kind === "create" || setup.serviceType ? " · 선택" : ""}
					</legend>
					<p className="boost-muted">
						마지막 정비 이후 입력한 거리나 기간에 도달하면 정비 현황에 표시합니다. 둘 다 입력하면
						먼저 도달한 기준을 적용합니다.
					</p>
					<div className="boost-form-grid">
						<label className="boost-field">
							몇 km 주행 후
							<input
								type="number"
								min="1"
								step="1"
								value={km}
								onChange={(event) => setKm(event.target.value)}
							/>
						</label>
						<label className="boost-field">
							며칠 후
							<input
								type="number"
								min="1"
								step="1"
								value={days}
								onChange={(event) => setDays(event.target.value)}
							/>
						</label>
					</div>
				</fieldset>
				<ModalActions busy={busy}>
					<button
						className="boost-primary"
						disabled={
							busy ||
							!name.trim() ||
							(setup.kind === "create" ? !method : !setup.serviceType && !km && !days)
						}
					>
						설정 저장
					</button>
				</ModalActions>
			</form>
		</Modal>
	);
}

type MaintenanceRecordFormProps = {
	rule: ServiceRule;
	targetName: string;
	close: () => void;
};

export function MaintenanceRecordForm({ rule, targetName, close }: MaintenanceRecordFormProps) {
	const { garage, busy, save } = useWorkspace();
	const [at, setAt] = useState<Date | undefined>(todayAtMidnight);
	const [note, setNote] = useState("");

	return (
		<Modal busy={busy} title={`${rule.name} 기록`} close={close}>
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
									at: at.toISOString(),
									note: note.trim(),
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
				</p>
				<fieldset className="boost-field boost-service-date">
					<legend>정비 날짜</legend>
					<ServiceDatePicker required value={at} onChange={setAt} />
				</fieldset>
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
