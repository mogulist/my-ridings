"use client";
import { GripVertical, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
	type Configuration,
	coveredSlots,
	type Garage,
	kindLabels,
	overlayConfiguration,
	type PartKind,
	type Preset,
	partDistance,
	type Slot,
	slots,
	validateConfiguration,
	validateGarage,
} from "@/lib/equipment";
import type { StravaActivity } from "@/types/strava";
import { sameConfiguration } from "../_lib/workbench-preset";
import { Modal } from "./Modal";
import { PartIcon } from "./PartIcon";
import { PresetUsageEditor, sameUsage, type Usage } from "./PresetUsage";

type CombinationEditorProps = {
	list: string;
	filterQuery: string;
	preset?: Preset;
	copy?: Preset;
	garage: Garage;
	activities: StravaActivity[];
	bikeId: string;
	save: (garage: Garage) => Promise<boolean>;
	busy: boolean;
	editPart: (id: string) => void;
	onDirty: (dirty: boolean) => void;
};

export function CombinationEditor({
	garage,
	activities,
	bikeId,
	save,
	busy,
	editPart,
	onDirty,
	list,
	filterQuery,
	preset: selectedPreset,
	copy,
}: CombinationEditorProps) {
	const router = useRouter();
	const creatingPreset = !selectedPreset;
	const selectedPresetId = selectedPreset?.id;
	const listHref = list + filterQuery;
	const detail = (id: string) => list + "/" + encodeURIComponent(id) + filterQuery;
	const [editingOriginal] = useState(selectedPreset);
	const [draft, setDraft] = useState<Configuration>(() => ({ ...(copy ?? selectedPreset)?.parts }));
	const [slot, setSlot] = useState<Slot>("wheelset");
	const [category, setCategory] = useState<PartKind>("wheelset");
	const [over, setOver] = useState<Slot | null>(null);
	const [message, setMessage] = useState("");
	const [presetName, setPresetName] = useState((copy ?? selectedPreset)?.name ?? "");
	const [usage, setUsage] = useState<Usage>(() => {
		const { usedFrom, usedUntil, estimated, note } = editingOriginal ?? {};
		return { usedFrom, usedUntil, estimated, note };
	});
	const [deletingPreset, setDeletingPreset] = useState(false);
	const [expanded, setExpanded] = useState(false);
	const [picking, setPicking] = useState(false);
	const original = editingOriginal ?? selectedPreset;
	const presetChanged = Boolean(
		original &&
			(presetName.trim() !== original.name ||
				!sameConfiguration(draft, original.parts) ||
				!sameUsage(usage, original)),
	);
	const editingConflict = Boolean(
		editingOriginal &&
			(!selectedPreset ||
				selectedPreset.name !== editingOriginal.name ||
				!sameUsage(selectedPreset, editingOriginal) ||
				!sameConfiguration(selectedPreset.parts, editingOriginal.parts)),
	);
	const unsaved = creatingPreset
		? Boolean(presetName || Object.keys(draft).length || !sameUsage(usage, {}))
		: presetChanged;
	useEffect(() => {
		onDirty(unsaved);
		return () => onDirty(false);
	}, [unsaved, onDirty]);
	function cancelPresetChanges() {
		if (unsaved && !window.confirm("저장하지 않은 조합 변경을 버릴까요?")) return;
		const origin = editingOriginal ?? copy;
		router.replace(origin ? detail(origin.id) : listHref);
	}
	async function deletePreset() {
		if (!selectedPreset || busy || editingConflict) return;
		if (
			await save({ ...garage, presets: garage.presets.filter((p) => p.id !== selectedPreset.id) })
		)
			router.replace(listHref);
	}

	async function savePreset() {
		if (busy) return;
		try {
			if (editingConflict)
				throw new Error(
					"이 조합이 다른 창에서 변경되거나 삭제되었습니다. 작성 내용은 유지됩니다. 취소 후 최신 조합을 확인해 주세요.",
				);
			const name = presetName.trim();
			if (!name) throw new Error("조합 이름을 입력해 주세요.");
			if (!Object.keys(draft).length) throw new Error("부품을 하나 이상 선택해 주세요.");
			if (
				garage.presets.some(
					(preset) =>
						preset.bikeId === bikeId && preset.id !== selectedPresetId && preset.name === name,
				)
			)
				throw new Error("같은 이름의 조합이 있습니다.");
			validateConfiguration(garage, draft);
			const preset = {
				...selectedPreset,
				...usage,
				id: selectedPreset?.id ?? crypto.randomUUID(),
				bikeId,
				name,
				parts: { ...draft },
			};
			const presets = creatingPreset
				? [...garage.presets, preset]
				: garage.presets.map((item) => (item.id === preset.id ? preset : item));
			const next = { ...garage, presets };
			validateGarage(next);
			if (await save(next)) router.replace(detail(preset.id));
		} catch (cause) {
			setMessage(cause instanceof Error ? cause.message : "조합을 저장하지 못했습니다.");
		}
	}

	function select(id: string, target: Slot) {
		if (busy) return;
		// A crankset with its own chainring empties the chainring position rather than clashing.
		const next = overlayConfiguration(garage, draft, { [target]: id });
		try {
			validateConfiguration(garage, next);
			setDraft(next);
			setPicking(false);
			setMessage("");
		} catch (cause) {
			setMessage(cause instanceof Error ? cause.message : "부품을 선택하지 못했습니다.");
		}
	}

	// Definitions may include retired parts for historical combinations; dates are checked when applied.
	const available = garage.parts.filter((part) => part.kind === category);
	const library = (
		<>
			<div className="boost-section-head">
				<h2>부품 보관함</h2>
				<GripVertical size={18} aria-hidden="true" />
			</div>
			<p className="boost-muted">장착 위치를 고른 뒤 부품을 선택하거나 끌어 놓으세요.</p>
			<div className="boost-categories">
				{(Object.keys(kindLabels) as PartKind[]).map((kind) => (
					<button
						type="button"
						className="boost-chip"
						key={kind}
						aria-pressed={kind === category}
						onClick={() => {
							setCategory(kind);
							// Only wheels, tires and the chain show before the editor is expanded.
							if (kind !== "wheelset" && kind !== "tire" && kind !== "chain") setExpanded(true);
							if (slots[slot].kind !== kind)
								setSlot((Object.keys(slots) as Slot[]).find((s) => slots[s].kind === kind)!);
						}}
					>
						{kindLabels[kind]}
					</button>
				))}
			</div>
			<p className="boost-selected-target">
				선택 위치: <strong>{slots[slot].label}</strong>
			</p>
			{available.map((p) => (
				<div key={p.id} className="boost-part-row">
					<button
						type="button"
						className="boost-part"
						draggable
						onDragStart={(e) => {
							e.dataTransfer.setData("application/x-boost-part", p.id);
							e.dataTransfer.effectAllowed = "copy";
						}}
						aria-pressed={draft[slot] === p.id}
						onClick={() => select(p.id, slot)}
					>
						<span className="boost-part-figure">
							<PartIcon kind={p.kind} size={26} />
						</span>
						<span>
							<strong>{p.name}</strong>
							<small>
								{new Date(p.startedAt).toLocaleDateString("ko-KR")}부터 ·{" "}
								{partDistance(garage, activities, p.id).toLocaleString("ko-KR", {
									maximumFractionDigits: 1,
								})}
								km
							</small>
						</span>
						<GripVertical size={16} className="boost-grip" aria-hidden="true" />
					</button>
					<button
						type="button"
						className="boost-part-detail"
						aria-label={`${p.name} 상세 정보`}
						onClick={() => {
							setPicking(false);
							editPart(p.id);
						}}
					>
						상세
					</button>
				</div>
			))}
			{!available.length && (
				<div className="boost-empty-small">
					등록된 {kindLabels[category]}가 없습니다. 부품 등록으로 추가해 주세요.
				</div>
			)}
			<p className="boost-library-foot">
				같은 모델도 각각의 사용 이력을 추적합니다. 타이어는 앞·뒤 위치에 하나씩 배정합니다.
			</p>
		</>
	);
	return (
		<>
			<div className="boost-workspace">
				<section
					className="boost-build"
					aria-label={creatingPreset ? "새 조합 만들기" : "조합 수정"}
				>
					<label className="boost-field boost-combination-name">
						조합 이름
						<input
							value={presetName}
							maxLength={80}
							disabled={busy}
							onChange={(event) => setPresetName(event.target.value)}
							placeholder="예: 353 · 오천성"
						/>
					</label>
					<PresetUsageEditor usage={usage} busy={busy} onChange={setUsage} />
					<div className="boost-slots">
						{/* Positions built into another chosen part show that part instead of a picker. */}
						{(Object.entries(slots) as [Slot, (typeof slots)[Slot]][])
							.filter(
								([key]) =>
									expanded ||
									["wheelset", "tire_front", "tire_rear", "chain"].includes(key) ||
									draft[key],
							)
							.map(([key, definition]) => {
								const part = garage.parts.find((p) => p.id === draft[key]);
								const owner = part
									? undefined
									: garage.parts.find((p) => p.id === coveredSlots(garage, draft).get(key));
								return (
									<div
										key={key}
										className={`boost-slot ${key === slot ? "is-active" : ""} ${over === key ? "is-over" : ""} ${key === "wheelset" || key === "chain" || key === "cassette" || key === "derailleur" ? "is-wide" : ""}`}
										onDragOver={(e) => {
											e.preventDefault();
											setOver(key);
										}}
										onDragLeave={() => setOver(null)}
										onDrop={(e) => {
											e.preventDefault();
											setOver(null);
											select(e.dataTransfer.getData("application/x-boost-part"), key);
										}}
									>
										<button
											type="button"
											className="boost-slot-select"
											aria-pressed={key === slot}
											onClick={() => {
												setSlot(key);
												setCategory(definition.kind);
												if (window.matchMedia("(max-width: 720px)").matches) setPicking(true);
												setMessage("");
											}}
										>
											<span className="boost-slot-label">
												<PartIcon kind={definition.kind} size={16} />
												{definition.label}
											</span>
											<strong>
												{part?.name ?? (owner ? `‘${owner.name}’에 포함` : "부품 선택")}
											</strong>
											{part && (
												<small>
													누적{" "}
													{partDistance(garage, activities, part.id).toLocaleString("ko-KR", {
														maximumFractionDigits: 1,
													})}
													km
												</small>
											)}
										</button>
										{part && (
											<button
												type="button"
												disabled={busy}
												className="boost-remove"
												aria-label={`${definition.label} 분리`}
												onClick={() => {
													const next = { ...draft };
													delete next[key];
													setDraft(next);
												}}
											>
												<X size={14} />
											</button>
										)}
									</div>
								);
							})}
					</div>
					<button
						type="button"
						className="boost-text"
						aria-expanded={expanded}
						onClick={() => setExpanded((v) => !v)}
					>
						{expanded ? "추가 부품 접기" : "핸들바·스프라켓·뒷변속기·브레이크 펼치기"}
					</button>
					<label className="boost-field">
						메모
						<textarea
							disabled={busy}
							rows={4}
							maxLength={4000}
							value={usage.note ?? ""}
							onChange={(event) => setUsage({ ...usage, note: event.target.value })}
							placeholder="조합에 대해 기억할 내용을 입력하세요"
						/>
					</label>
					<div className="boost-combination-savebar">
						{selectedPreset && (
							<button
								type="button"
								className="boost-text boost-danger"
								disabled={busy || editingConflict}
								onClick={() => setDeletingPreset(true)}
							>
								조합 삭제
							</button>
						)}
						<div>
							<button
								type="button"
								className="boost-secondary"
								disabled={busy}
								onClick={cancelPresetChanges}
							>
								취소
							</button>
							<button
								type="button"
								className="boost-primary"
								disabled={
									busy ||
									editingConflict ||
									!presetName.trim() ||
									!Object.keys(draft).length ||
									(!creatingPreset && !presetChanged)
								}
								onClick={savePreset}
							>
								{busy ? "저장 중…" : "조합 저장"}
							</button>
						</div>
					</div>
					{editingConflict && (
						<p role="alert" className="boost-error">
							이 조합이 다른 창에서 변경되거나 삭제되었습니다. 작성 내용은 유지됩니다. 취소 후 최신
							조합을 확인해 주세요.
						</p>
					)}
					{message && (
						<p role="alert" className="boost-error">
							{message}
						</p>
					)}
				</section>
				<aside className="boost-library" aria-label="부품 보관함">
					{!picking && library}
				</aside>
			</div>
			{deletingPreset && selectedPreset && (
				<Modal
					title="조합 삭제"
					close={() => setDeletingPreset(false)}
					busy={busy}
					hasChanges={false}
				>
					<p>“{selectedPreset.name}” 조합을 삭제할까요?</p>
					<p>부품, 장착 이력, 라이딩별 부품 기록은 유지됩니다. 삭제한 조합은 복구할 수 없습니다.</p>
					<div className="boost-savebar">
						<button
							type="button"
							className="boost-secondary"
							disabled={busy}
							onClick={() => setDeletingPreset(false)}
						>
							취소
						</button>
						<button type="button" className="boost-primary" disabled={busy} onClick={deletePreset}>
							조합 삭제하기
						</button>
					</div>
				</Modal>
			)}
			{picking && (
				<Modal title={`${slots[slot].label} 선택`} close={() => setPicking(false)} sheet>
					{message && (
						<p role="alert" className="boost-error">
							{message}
						</p>
					)}
					{library}
				</Modal>
			)}
		</>
	);
}
