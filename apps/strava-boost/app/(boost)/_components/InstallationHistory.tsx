"use client";

import { useState } from "react";
import {
	type Garage,
	type Installation,
	moveInstallation,
	removeInstallation,
	slots,
	validateGarage,
} from "@/lib/equipment";
import { localDateTime } from "../_lib/local-date-time";
import { ConfigurationSummary } from "./ConfigurationSummary";
import { DateInput } from "./DateInput";

type Save = (garage: Garage) => Promise<boolean>;

function recordTitle(garage: Garage, record: Installation) {
	const changed = record.changedSlots;
	if (changed?.length === 1) {
		const partId = record.parts[changed[0]];
		const name = garage.parts.find((part) => part.id === partId)?.name;
		return `${slots[changed[0]].label} ${partId ? "장착" : "분리"}${name ? ` · ${name}` : ""}`;
	}
	return Object.keys(record.parts).length ? "장착 구성" : "모든 부품 분리";
}

/** A bike's installation records, newest first, each of which can be moved or deleted. */
export function InstallationHistory({
	garage,
	bikeId,
	busy,
	save,
}: {
	garage: Garage;
	bikeId: string;
	busy: boolean;
	save: Save;
}) {
	const records = garage.installations
		.filter((record) => record.bikeId === bikeId)
		.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
	return (
		<section>
			<h2>장착 변경 이력</h2>
			{records.length ? (
				records.map((record) => (
					<HistoryRecord key={record.id} garage={garage} record={record} busy={busy} save={save} />
				))
			) : (
				<p>아직 장착 변경 기록이 없습니다.</p>
			)}
		</section>
	);
}

function HistoryRecord({
	garage,
	record,
	busy,
	save,
}: {
	garage: Garage;
	record: Installation;
	busy: boolean;
	save: Save;
}) {
	const [editing, setEditing] = useState(false);
	const [at, setAt] = useState("");
	const [error, setError] = useState("");
	const title = recordTitle(garage, record);

	// Check first so a refused change explains itself here instead of in the page banner.
	async function apply(next: Garage) {
		try {
			validateGarage(next);
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : "기록을 바꾸지 못했습니다.");
			return;
		}
		setError("");
		if (await save(next)) setEditing(false);
	}

	return (
		<details className="boost-install-record">
			<summary>
				{new Date(record.at).toLocaleString("ko-KR")} · {title}
			</summary>
			<ConfigurationSummary garage={garage} parts={record.parts} />
			{editing ? (
				<form
					className="boost-install-record-edit"
					onSubmit={(event) => {
						event.preventDefault();
						if (at) void apply(moveInstallation(garage, record.id, new Date(at).toISOString()));
					}}
				>
					<DateInput
						label="장착 일시"
						withTime
						required
						value={at}
						max={localDateTime(new Date())}
						onChange={setAt}
						disabled={busy}
					/>
					<div className="boost-install-record-actions">
						<button type="submit" className="boost-primary" disabled={busy || !at}>
							일시 저장
						</button>
						<button
							type="button"
							className="boost-secondary"
							disabled={busy}
							onClick={() => {
								setEditing(false);
								setError("");
							}}
						>
							취소
						</button>
					</div>
				</form>
			) : (
				<div className="boost-install-record-actions">
					<button
						type="button"
						className="boost-text"
						disabled={busy}
						onClick={() => {
							setAt(localDateTime(new Date(record.at)));
							setError("");
							setEditing(true);
						}}
					>
						일시 변경
					</button>
					<button
						type="button"
						className="boost-text"
						disabled={busy}
						onClick={() => {
							if (
								window.confirm(
									`‘${title}’ 기록을 삭제할까요? 이 기록이 없었던 것으로 이후 장착 구성과 부품 거리를 다시 계산합니다.`,
								)
							)
								void apply(removeInstallation(garage, record.id));
						}}
					>
						기록 삭제
					</button>
				</div>
			)}
			{error && (
				<p role="alert" className="boost-error">
					{error}
				</p>
			)}
		</details>
	);
}
