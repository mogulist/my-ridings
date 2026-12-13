"use client";

import { useState } from "react";
import {
	bikeStart,
	configurationAt,
	installSince,
	recordInstallation,
	type Slot,
	slots,
} from "@/lib/equipment";
import { localDateTime } from "../_lib/local-date-time";
import { PartForm } from "./EquipmentForms";
import { type InstallTime, InstallTimeChoice, installTimeAt } from "./InstallTimeChoice";
import { Modal, ModalActions } from "./Modal";
import { useWorkspace } from "./WorkspaceContext";

type PartInstallationFormProps = {
	bikeId: string;
	slot: Slot;
	/** Detach opens straight on removing the current part. */
	intent: "install" | "detach";
	close: () => void;
};

export function PartInstallationForm({ bikeId, slot, intent, close }: PartInstallationFormProps) {
	const { garage, activities, busy, save } = useWorkspace();
	const start = bikeStart(garage, activities, bikeId);
	// A slot that never held a part on this bike most likely came with the bike.
	const firstPartHere = !garage.installations.some(
		(record) => record.bikeId === bikeId && record.parts[slot],
	);
	const [time, setTime] = useState<InstallTime>(() =>
		intent === "install" && firstPartHere && start ? { mode: "start" } : { mode: "now" },
	);
	const [choice, setChoice] = useState(intent === "detach" ? "detach" : "");
	const [registering, setRegistering] = useState(false);
	const [error, setError] = useState("");
	const fromStart = time.mode === "start" && choice !== "detach";
	const at = installTimeAt(time, start);
	const now = new Date().toISOString();
	const current = garage.parts.find(
		(part) => part.id === configurationAt(garage, bikeId, at)[slot],
	);
	// From the bike's start the part must be free both then and now.
	const occupied = new Set(
		garage.bikes.flatMap((bike) => [
			...Object.values(configurationAt(garage, bike.id, at)),
			...(fromStart ? Object.values(configurationAt(garage, bike.id, now)) : []),
		]),
	);
	const available = garage.parts.filter(
		(part) =>
			part.kind === slots[slot].kind &&
			!occupied.has(part.id) &&
			(fromStart || Date.parse(part.startedAt) <= Date.parse(at)) &&
			(!part.retiredAt || Date.parse(at) < Date.parse(part.retiredAt)),
	);
	const canRecord =
		choice === "detach" ? Boolean(current) : available.some((part) => part.id === choice);
	const label = slots[slot].label;

	if (registering)
		return (
			<PartForm
				garage={garage}
				activities={activities}
				save={save}
				busy={busy}
				initialKind={slots[slot].kind}
				initialDate={localDateTime(new Date(at)).slice(0, 10)}
				onCreated={setChoice}
				close={() => setRegistering(false)}
			/>
		);

	async function record() {
		if (!canRecord || busy) return;
		try {
			const recordedAt = installTimeAt(time, start);
			const changed =
				choice === "detach"
					? recordInstallation(garage, bikeId, recordedAt, { [slot]: null })
					: fromStart
						? installSince(garage, bikeId, recordedAt, slot, choice)
						: recordInstallation(garage, bikeId, recordedAt, { [slot]: choice });
			if (await save(changed)) close();
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : "장착 변경을 기록하지 못했습니다.");
		}
	}

	return (
		<Modal
			title={intent === "detach" ? `${label} 분리` : current ? `${label} 교체` : `${label} 장착`}
			busy={busy}
			close={close}
			hasChanges={choice !== (intent === "detach" ? "detach" : "")}
		>
			<form
				className="boost-form"
				onSubmit={(event) => {
					event.preventDefault();
					void record();
				}}
			>
				{intent === "detach" ? (
					<p>
						<strong>{current?.name ?? "장착된 부품 없음"}</strong>을(를) 이 자전거에서 분리합니다.
						지난 사용 거리는 그대로 남습니다.
					</p>
				) : (
					<>
						{current && <p className="boost-muted">지금 장착된 부품 · {current.name}</p>}
						<div className="boost-field">
							<label htmlFor="install-part">장착할 부품</label>
							<div className="boost-inline-field">
								<select
									id="install-part"
									required
									disabled={busy}
									value={choice}
									onChange={(event) => {
										setChoice(event.target.value);
										setError("");
									}}
								>
									<option value="" disabled>
										{available.length ? "부품 선택" : "장착할 수 있는 부품이 없습니다"}
									</option>
									{available.map((part) => (
										<option key={part.id} value={part.id}>
											{part.name}
										</option>
									))}
								</select>
								<button
									className="boost-secondary"
									type="button"
									disabled={busy}
									onClick={() => setRegistering(true)}
								>
									새 부품 등록
								</button>
							</div>
						</div>
					</>
				)}
				<InstallTimeChoice
					value={time}
					onChange={(next) => {
						setTime(next);
						setError("");
					}}
					start={intent === "install" ? start : null}
					disabled={busy}
				/>
				{fromStart && (
					<p className="boost-muted">
						처음부터 함께한 부품으로 기록합니다. 부품의 사용 시작일이 더 늦으면 이날로 맞춥니다.
					</p>
				)}
				{error && (
					<p role="alert" className="boost-error">
						{error}
					</p>
				)}
				<ModalActions busy={busy}>
					<button className="boost-primary" disabled={busy || !canRecord}>
						{choice === "detach" ? "분리 기록" : "장착 기록"}
					</button>
				</ModalActions>
			</form>
		</Modal>
	);
}
