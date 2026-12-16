"use client";

import { useState } from "react";
import {
	bikeStart,
	configurationAt,
	installSince,
	mountFrom,
	recordInstallation,
	type Slot,
	slots,
} from "@/lib/equipment";
import { localDateTime } from "../_lib/local-date-time";
import { PartForm } from "./EquipmentForms";
import {
	defaultInstallTime,
	type InstallTime,
	InstallTimeChoice,
	installTimeAt,
} from "./InstallTimeChoice";
import { Modal, ModalActions } from "./Modal";
import { useWorkspace } from "./WorkspaceContext";

const dayText = (iso: string) => new Date(iso).toLocaleDateString("ko-KR");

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
		intent === "install" && firstPartHere && start
			? { mode: "start" }
			: defaultInstallTime(garage.bikes.find((bike) => bike.id === bikeId)?.usedUntil),
	);
	const [timeTouched, setTimeTouched] = useState(false);
	const [choice, setChoice] = useState(intent === "detach" ? "detach" : "");
	const [registering, setRegistering] = useState(false);
	const [error, setError] = useState("");
	const chosen = garage.parts.find((part) => part.id === choice);
	// A start date after the bike's first day that the user typed (today is the form's default).
	const typedLaterStart = (startedAt: string) =>
		Boolean(start) &&
		Date.parse(startedAt) - Date.parse(start!.at) >= 86_400_000 &&
		Date.parse(startedAt) < new Date().setHours(0, 0, 0, 0);
	// A part whose own start date is days after the bike's was not on it from the bike's first ride.
	const partStart =
		intent === "install" && chosen && typedLaterStart(chosen.startedAt) ? chosen.startedAt : null;
	const fromStart = time.mode === "start" && choice !== "detach";
	const at = installTimeAt(time, start, partStart ?? undefined);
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
			// Each part brings its own start in this mode, so none is ruled out by another's date.
			(fromStart || time.mode === "part" || Date.parse(part.startedAt) <= Date.parse(at)) &&
			(!part.retiredAt || Date.parse(at) < Date.parse(part.retiredAt)),
	);
	// Parts on another bike can be moved here in one save; a move happens at one moment, not "since".
	const moveAt = time.mode === "now" || time.mode === "date" ? at : now;
	const movable = garage.bikes.flatMap((bike) => {
		if (bike.id === bikeId) return [];
		return Object.entries(configurationAt(garage, bike.id, moveAt)).flatMap(([from, partId]) => {
			const part = garage.parts.find((item) => item.id === partId);
			return part?.kind === slots[slot].kind &&
				(!part.retiredAt || Date.parse(moveAt) < Date.parse(part.retiredAt))
				? [{ part, bike, slot: from as Slot }]
				: [];
		});
	});
	const move = movable.find((item) => item.part.id === choice);
	function choose(id: string) {
		setChoice(id);
		setError("");
		if (movable.some((item) => item.part.id === id)) {
			if (time.mode === "start" || time.mode === "part") setTime({ mode: "now" });
			return;
		}
		const part = garage.parts.find((item) => item.id === id);
		const later = part ? typedLaterStart(part.startedAt) : false;
		// Keep the date the user typed for the part unless they picked a time themselves.
		if (!timeTouched && later && (time.mode === "start" || time.mode === "part"))
			setTime({ mode: "part" });
		if (!timeTouched && !later && time.mode === "part") setTime({ mode: "start" });
	}
	const canRecord =
		choice === "detach"
			? Boolean(current)
			: Boolean(move) || available.some((part) => part.id === choice);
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
				onCreated={choose}
				close={() => setRegistering(false)}
			/>
		);

	async function record() {
		if (!canRecord || busy) return;
		try {
			const changed =
				choice === "detach"
					? recordInstallation(garage, bikeId, at, { [slot]: null })
					: move
						? mountFrom(
								recordInstallation(garage, move.bike.id, at, { [move.slot]: null }),
								bikeId,
								at,
								slot,
								choice,
							)
						: fromStart
							? installSince(garage, bikeId, at, slot, choice)
							: mountFrom(garage, bikeId, at, slot, choice);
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
									onChange={(event) => choose(event.target.value)}
								>
									<option value="" disabled>
										{available.length || movable.length
											? "부품 선택"
											: "장착할 수 있는 부품이 없습니다"}
									</option>
									{available.map((part) => (
										<option key={part.id} value={part.id}>
											{part.name}
										</option>
									))}
									{movable.length > 0 && (
										<optgroup label="다른 자전거에서 옮기기">
											{movable.map(({ part, bike }) => (
												<option key={part.id} value={part.id}>
													{part.name} · {bike.name}에서
												</option>
											))}
										</optgroup>
									)}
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
						setTimeTouched(true);
						setError("");
					}}
					start={intent === "install" ? start : null}
					partStart={partStart}
					disabled={busy}
				/>
				{move && (
					<p className="boost-muted">
						{move.bike.name}에서 분리하고 같은 시각에 이 자전거에 장착합니다. 누적 거리와 정비
						주기는 이어집니다.
					</p>
				)}
				{fromStart && (
					<p className="boost-muted">
						{partStart && chosen && start
							? `처음부터 함께한 부품으로 기록하고, ${chosen.name}의 사용 시작일(${dayText(partStart)})을 ${dayText(start.at)}로 바꿉니다.`
							: "처음부터 함께한 부품으로 기록합니다."}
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
