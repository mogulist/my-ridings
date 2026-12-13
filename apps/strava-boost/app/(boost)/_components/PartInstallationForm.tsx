"use client";

import { useState } from "react";
import { configurationAt, recordInstallation, slots, type Slot } from "@/lib/equipment";
import { localDateTime } from "../_lib/local-date-time";
import { DateInput } from "./DateInput";
import { PartForm } from "./EquipmentForms";
import { Modal, ModalActions } from "./Modal";
import { useWorkspace } from "./WorkspaceContext";

type PartInstallationFormProps = { bikeId: string; initialSlot?: Slot; close: () => void };

export function PartInstallationForm({ bikeId, initialSlot, close }: PartInstallationFormProps) {
	const { garage, activities, busy, save } = useWorkspace();
	const [slot, setSlot] = useState<Slot | undefined>(initialSlot);
	const [choice, setChoice] = useState("");
	const [effective, setEffective] = useState(() => localDateTime(new Date()));
	const [timeEdited, setTimeEdited] = useState(false);
	const [registering, setRegistering] = useState(false);
	const [error, setError] = useState("");
	const at = timeEdited ? new Date(effective).toISOString() : new Date().toISOString();
	const installed = configurationAt(garage, bikeId, at);
	const current = garage.parts.find((p) => slot && p.id === installed[slot]);
	const occupied = new Set(
		garage.bikes.flatMap((b) => Object.values(configurationAt(garage, b.id, at))),
	);
	const available = garage.parts.filter(
		(p) =>
			slot &&
			p.kind === slots[slot].kind &&
			!occupied.has(p.id) &&
			Date.parse(p.startedAt) <= Date.parse(at) &&
			(!p.retiredAt || Date.parse(at) < Date.parse(p.retiredAt)),
	);

	const canRecord =
		choice === "detach" ? Boolean(current) : available.some((part) => part.id === choice);

	if (registering && slot)
		return (
			<PartForm
				garage={garage}
				activities={activities}
				save={save}
				busy={busy}
				initialKind={slots[slot].kind}
				initialDate={effective.slice(0, 10)}
				onCreated={setChoice}
				close={() => setRegistering(false)}
			/>
		);

	async function record() {
		if (!slot || !canRecord || busy) return;
		try {
			const changed = recordInstallation(
				garage,
				bikeId,
				timeEdited ? at : new Date().toISOString(),
				{ [slot]: choice === "detach" ? null : choice },
			);
			if (await save(changed)) close();
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : "장착 변경을 기록하지 못했습니다.");
		}
	}

	return (
		<Modal
			title={initialSlot ? "부품 교체·분리" : "부품 장착"}
			busy={busy}
			close={close}
			hasChanges={Boolean(choice) || timeEdited}
		>
			<form
				className="boost-form"
				onSubmit={(e) => {
					e.preventDefault();
					void record();
				}}
			>
				<label className="boost-field">
					장착 위치
					<select
						required
						disabled={!!initialSlot || busy}
						value={slot ?? ""}
						onChange={(e) => {
							setSlot(e.target.value as Slot);
							setChoice("");
							setError("");
						}}
					>
						<option value="" disabled>
							위치 선택
						</option>
						{(Object.keys(slots) as Slot[]).map((key) => (
							<option value={key} key={key}>
								{slots[key].label}
							</option>
						))}
					</select>
				</label>
				<div className="boost-field">
					변경 일시
					<DateInput
						label="변경 일시"
						withTime
						required
						disabled={busy}
						value={effective}
						max={localDateTime(new Date())}
						onChange={(value) => {
							setEffective(value);
							setTimeEdited(true);
							setChoice("");
							setError("");
						}}
					/>
				</div>
				{slot && (
					<>
						<p className="boost-muted">변경 직전 부품 · {current?.name ?? "장착된 부품 없음"}</p>
						<label className="boost-field">
							변경할 부품
							<select
								required
								disabled={busy}
								value={choice}
								onChange={(e) => setChoice(e.target.value)}
							>
								<option value="" disabled>
									부품 선택
								</option>
								{available.map((part) => (
									<option key={part.id} value={part.id}>
										{part.name}
									</option>
								))}
								{current && <option value="detach">현재 부품 분리</option>}
							</select>
						</label>
						<button
							className="boost-secondary"
							type="button"
							disabled={busy}
							onClick={() => setRegistering(true)}
						>
							새 부품 등록
						</button>
					</>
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
