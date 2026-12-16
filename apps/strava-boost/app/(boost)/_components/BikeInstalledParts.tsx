"use client";

import { ChevronDown, Layers, Plus } from "lucide-react";
import { useState } from "react";
import {
	bikeTypeOrGuess,
	bikeTypes,
	configurationAt,
	coveredSlots,
	type Garage,
	installedSince,
	partUsage,
	recordInstallation,
	type Slot,
	slots,
	slotsForBike,
} from "@/lib/equipment";
import type { StravaActivity } from "@/types/strava";
import {
	defaultInstallTime,
	type InstallTime,
	InstallTimeChoice,
	installTimeAt,
} from "./InstallTimeChoice";
import { Modal, ModalActions } from "./Modal";
import { PartInstallationForm } from "./PartInstallationForm";

const sinceLabel = (time: number) =>
	`${new Date(time).toLocaleDateString("ko-KR", { year: "numeric", month: "short", day: "numeric" })}부터`;

const amount = new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 0 });
const hoursFormat = new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 1 });

type BikeInstalledPartsProps = {
	garage: Garage;
	activities: StravaActivity[];
	bikeId: string;
	busy: boolean;
	save: (garage: Garage) => Promise<boolean>;
};

/** Every slot of the bike in one list, each with its own install, replace or detach action. */
export function BikeInstalledParts({
	garage,
	activities,
	bikeId,
	busy,
	save,
}: BikeInstalledPartsProps) {
	const [showAll, setShowAll] = useState(false);
	const [partChange, setPartChange] = useState<{ slot: Slot; intent: "install" | "detach" } | null>(
		null,
	);
	const [bulk, setBulk] = useState<"preset" | "detachAll" | null>(null);
	const presets = garage.presets.filter((preset) => preset.bikeId === bikeId);
	const installed = configurationAt(garage, bikeId, new Date().toISOString());
	const installedCount = Object.keys(installed).length;
	const bike = garage.bikes.find((item) => item.id === bikeId);
	// Until a type is saved, the bike's ride sports pick the rows, so an MTB shows its fork.
	const typical = new Set(
		slotsForBike(bike && { type: bikeTypeOrGuess(garage, activities, bike) }),
	);
	// The bike type decides the default list; a mounted part always keeps its row.
	const visible = (Object.keys(slots) as Slot[]).filter(
		(slot) => typical.has(slot) || installed[slot],
	);
	const others = (Object.keys(slots) as Slot[]).filter((slot) => !visible.includes(slot));
	const rows = showAll ? [...visible, ...others] : visible;
	// A crankset or power meter that brings its own chainring leaves no separate part to mount.
	const covered = coveredSlots(garage, installed);

	return (
		<section className="boost-installation-history" aria-labelledby="bike-parts-title">
			<div className="boost-section-head">
				<div>
					<h2 id="bike-parts-title">장착 부품</h2>
					<p className="boost-muted">
						언제 바꿨는지 남기면 개별 배정하지 않은 라이딩의 부품 거리에 반영됩니다.
					</p>
				</div>
				<div className="boost-toolbar">
					{presets.length > 0 && (
						<button
							type="button"
							className="boost-secondary"
							disabled={busy}
							onClick={() => setBulk("preset")}
						>
							<Layers size={16} aria-hidden /> 저장한 조합으로 바꾸기
						</button>
					)}
					{installedCount > 0 && (
						<button
							type="button"
							className="boost-text boost-danger"
							disabled={busy}
							onClick={() => setBulk("detachAll")}
						>
							모두 분리
						</button>
					)}
				</div>
			</div>
			<ul className="boost-slot-list">
				{rows.map((slot) => {
					const part = garage.parts.find((item) => item.id === installed[slot]);
					const since = part ? installedSince(garage, bikeId, slot) : null;
					const usage = part ? partUsage(garage, activities, part.id) : null;
					const owner = !part
						? garage.parts.find((item) => item.id === covered.get(slot))
						: undefined;
					return (
						<li key={slot} className="boost-slot-row" data-empty={!part || undefined}>
							<span className="boost-slot-label">{slots[slot].label}</span>
							<span className="boost-slot-part">
								{part ? (
									<>
										<strong>{part.name}</strong>
										<small>
											{usage && (
												<b className="boost-slot-usage">
													{amount.format(usage.km)}km · {hoursFormat.format(usage.hours)}시간
												</b>
											)}
											{since !== null && sinceLabel(since)}
										</small>
									</>
								) : owner ? (
									<span className="boost-slot-covered">‘{owner.name}’에 포함</span>
								) : (
									<span className="boost-muted">비어 있음</span>
								)}
							</span>
							<span className="boost-slot-actions">
								{owner ? null : part ? (
									<>
										<button
											type="button"
											className="boost-secondary"
											disabled={busy}
											aria-label={`${slots[slot].label} 교체`}
											onClick={() => setPartChange({ slot, intent: "install" })}
										>
											교체
										</button>
										<button
											type="button"
											className="boost-text"
											disabled={busy}
											aria-label={`${slots[slot].label} 분리`}
											onClick={() => setPartChange({ slot, intent: "detach" })}
										>
											분리
										</button>
									</>
								) : (
									<button
										type="button"
										className="boost-secondary"
										disabled={busy}
										aria-label={`${slots[slot].label} 장착`}
										onClick={() => setPartChange({ slot, intent: "install" })}
									>
										<Plus size={15} aria-hidden /> 장착
									</button>
								)}
							</span>
						</li>
					);
				})}
			</ul>
			{others.length > 0 && (
				<button
					type="button"
					className="boost-text boost-slot-more"
					aria-expanded={showAll}
					onClick={() => setShowAll((value) => !value)}
				>
					<ChevronDown size={15} aria-hidden data-open={showAll || undefined} />
					{showAll
						? "자주 쓰지 않는 위치 접기"
						: `다른 부품 위치 ${others.length}개 더 보기 (${others
								.slice(0, 3)
								.map((slot) => slots[slot].label)
								.join(", ")} 등)`}
				</button>
			)}
			{!bike?.type && (
				<p className="boost-muted boost-slot-hint">
					{bike && bikeTypeOrGuess(garage, activities, bike)
						? `라이딩 종목을 보고 ${bikeTypes[bikeTypeOrGuess(garage, activities, bike)!]}에 맞는 위치를 먼저 보여 줍니다. 기본 정보에서 종류를 저장하면 이 안내가 사라집니다.`
						: "기본 정보에서 자전거 종류를 고르면 포크·쇽·배터리처럼 그 자전거에 맞는 위치를 먼저 보여 줍니다."}
				</p>
			)}
			{partChange && (
				<PartInstallationForm
					bikeId={bikeId}
					slot={partChange.slot}
					intent={partChange.intent}
					close={() => setPartChange(null)}
				/>
			)}
			{bulk && (
				<BulkInstallation
					garage={garage}
					bikeId={bikeId}
					mode={bulk}
					busy={busy}
					save={save}
					close={() => setBulk(null)}
				/>
			)}
		</section>
	);
}

type BulkInstallationProps = {
	garage: Garage;
	bikeId: string;
	mode: "preset" | "detachAll";
	busy: boolean;
	save: (garage: Garage) => Promise<boolean>;
	close: () => void;
};

/** Swap every slot at once: to a saved combination, or to nothing. */
function BulkInstallation({ garage, bikeId, mode, busy, save, close }: BulkInstallationProps) {
	const presets = garage.presets.filter((preset) => preset.bikeId === bikeId);
	const [presetId, setPresetId] = useState(presets[0]?.id ?? "");
	const [time, setTime] = useState<InstallTime>(() =>
		defaultInstallTime(garage.bikes.find((bike) => bike.id === bikeId)?.usedUntil),
	);
	const [error, setError] = useState("");
	const preset = presets.find((item) => item.id === presetId);

	async function record() {
		if (busy || (mode === "preset" && !preset)) return;
		try {
			const changes = mode === "detachAll" ? "detachAll" : preset!.parts;
			if (await save(recordInstallation(garage, bikeId, installTimeAt(time, null), changes)))
				close();
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : "장착 일시를 확인해 주세요.");
		}
	}

	return (
		<Modal
			title={mode === "preset" ? "저장한 조합으로 바꾸기" : "모든 부품 분리"}
			close={close}
			busy={busy}
		>
			<form
				className="boost-form"
				onSubmit={(event) => {
					event.preventDefault();
					void record();
				}}
			>
				{mode === "preset" ? (
					<label className="boost-field">
						조합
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
						</select>
					</label>
				) : (
					<p>이 시점부터 장착된 부품이 없는 상태로 기록합니다. 지난 사용 기록은 그대로 남습니다.</p>
				)}
				<InstallTimeChoice value={time} onChange={setTime} disabled={busy} />
				{error && (
					<p role="alert" className="boost-error">
						{error}
					</p>
				)}
				<ModalActions busy={busy}>
					<button className="boost-primary" disabled={busy}>
						{mode === "preset" ? "조합 장착 기록" : "분리 기록"}
					</button>
				</ModalActions>
			</form>
		</Modal>
	);
}
