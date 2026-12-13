"use client";

import { useState } from "react";
import {
	configurationAt,
	type Garage,
	recordInstallation,
	type Slot,
	slots,
} from "@/lib/equipment";
import { localDateTime } from "../_lib/local-date-time";
import { PartInstallationForm } from "./PartInstallationForm";
import { DateInput } from "./DateInput";
import { Modal, ModalActions } from "./Modal";

type BikeInstalledPartsProps = {
	garage: Garage;
	bikeId: string;
	busy: boolean;
	save: (garage: Garage) => Promise<boolean>;
};

export function BikeInstalledParts({ garage, bikeId, busy, save }: BikeInstalledPartsProps) {
	const [partChange, setPartChange] = useState<{ slot?: Slot } | null>(null);
	const [recording, setRecording] = useState(false);
	const presets = garage.presets.filter((preset) => preset.bikeId === bikeId);
	const [presetId, setPresetId] = useState("");
	const preset = presets.find((item) => item.id === presetId);
	const detachAll = presetId === "";
	const [effective, setEffective] = useState("");
	const [editedTime, setEditedTime] = useState(false);
	const [error, setError] = useState("");
	const installed = configurationAt(garage, bikeId, new Date().toISOString());

	async function record() {
		if (busy || (!detachAll && !preset)) return;
		try {
			// The date control shows minutes; default-now records still need distinct timestamps.
			const at = editedTime ? new Date(effective).toISOString() : new Date().toISOString();
			if (Date.parse(at) > Date.now()) throw new Error("장착 일시는 미래로 지정할 수 없습니다.");
			if (
				await save(recordInstallation(garage, bikeId, at, detachAll ? "detachAll" : preset!.parts))
			)
				setRecording(false);
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : "장착 일시를 확인해 주세요.");
		}
	}

	return (
		<section className="boost-installation-history">
			<h2>현재 장착 구성</h2>
			<p className="boost-muted">
				변경 시점을 기록하면 개별 배정하지 않은 라이딩의 부품 사용 거리 계산에 반영됩니다.
			</p>
			<dl className="boost-configuration-summary">
				{(Object.keys(slots) as Slot[])
					.filter((slot) => installed[slot])
					.map((slot) => (
						<div key={slot}>
							<dt>{slots[slot].label}</dt>
							<dd className="boost-installed-part">
								<span>{garage.parts.find((p) => p.id === installed[slot])?.name}</span>
								<button
									className="boost-text"
									type="button"
									disabled={busy}
									aria-label={slots[slot].label + " 교체·분리"}
									onClick={() => setPartChange({ slot })}
								>
									교체·분리
								</button>
							</dd>
						</div>
					))}
			</dl>
			{!Object.keys(installed).length && <p>아직 장착한 부품이 없습니다.</p>}
			<button
				className="boost-primary"
				type="button"
				disabled={busy}
				onClick={() => setPartChange({})}
			>
				부품 장착
			</button>
			{partChange && (
				<PartInstallationForm
					bikeId={bikeId}
					initialSlot={partChange.slot}
					close={() => setPartChange(null)}
				/>
			)}
			<button
				type="button"
				className="boost-text"
				disabled={busy || (!presets.length && !Object.keys(installed).length)}
				onClick={() => {
					setEffective(localDateTime(new Date()));
					setEditedTime(false);
					setPresetId(presets[0]?.id ?? "");
					setError("");
					setRecording(true);
				}}
			>
				조합 장착·전체 분리
			</button>
			{recording && (
				<Modal title="장착 변경 기록" close={() => setRecording(false)} busy={busy}>
					<form
						className="boost-form"
						onSubmit={(event) => {
							event.preventDefault();
							void record();
						}}
					>
						{presets.length > 0 && (
							<label className="boost-field">
								변경할 구성
								<select
									disabled={busy}
									value={presetId}
									onChange={(event) => setPresetId(event.target.value)}
								>
									{presets.map((item) => (
										<option key={item.id} value={item.id}>
											{item.name}
										</option>
									))}
									<option value="">모든 부품 분리</option>
								</select>
							</label>
						)}
						{detachAll && (
							<p>이 시점부터 장착된 부품이 없는 상태로 기록합니다. 과거 사용 기록은 유지됩니다.</p>
						)}
						<div className="boost-field">
							장착 변경 일시
							<DateInput
								label="장착 변경 일시"
								withTime
								required
								disabled={busy}
								value={effective}
								max={localDateTime(new Date())}
								onChange={(value) => {
									setEffective(value);
									setEditedTime(true);
								}}
							/>
						</div>
						{error && (
							<p role="alert" className="boost-error">
								{error}
							</p>
						)}
						<ModalActions busy={busy}>
							<button className="boost-primary" disabled={busy}>
								{busy ? "저장 중…" : "장착 변경 기록"}
							</button>
						</ModalActions>
					</form>
				</Modal>
			)}
		</section>
	);
}
