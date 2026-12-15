"use client";

import { Check, ChevronRight, Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import {
	assignmentFor,
	bikeChoices,
	type Configuration,
	type Garage,
	isIndoorRide,
	isRide,
	preferredBikeId,
	type Slot,
	slots,
} from "@/lib/equipment";
import type { StravaActivity } from "@/types/strava";
import { localDateTime } from "../_lib/local-date-time";
import { partsForRideAssignment, assignPresetToRides } from "../_lib/ride-assignment";
import { type RideDateRange, rideCalendarDate, rideIsInDateRange } from "../_lib/ride-date-range";
import {
	matchesPresetSlots,
	orderedBikePresets,
	sameConfiguration,
} from "../_lib/workbench-preset";
import { ConfigurationSummary } from "./ConfigurationSummary";
import { RideEquipmentSummary } from "./RideEquipmentSummary";
import { RideDateRangeFilter } from "./RideDateRangeFilter";

/** Filter value for rides that belong to no bike in Strava or Trace. */
const NO_BIKE = "__none__";

type RideAssignmentsProps = {
	garage: Garage;
	activities: StravaActivity[];
	initialActivityId: number | null;
	initialPresetId: string | null;
	save: (garage: Garage) => Promise<boolean>;
	busy: boolean;
	demo: boolean;
	manageBike: (bikeId: string) => void;
	sync: () => void;
};

export function RideAssignments({
	garage,
	activities,
	initialActivityId,
	initialPresetId,
	save,
	busy,
	demo,
	manageBike,
	sync,
}: RideAssignmentsProps) {
	const initialPreset = garage.presets.find((preset) => preset.id === initialPresetId);
	const initialActivity = activities.find(
		(activity) => activity.id === initialActivityId && isRide(activity),
	);
	const initialAssignment = initialActivity ? assignmentFor(garage, initialActivity) : null;
	const [bikeId, setBikeId] = useState(
		() => initialPreset?.bikeId ?? initialAssignment?.bikeId ?? preferredBikeId(garage, activities),
	);
	const [presetId, setPresetId] = useState(
		() =>
			initialPreset?.id ??
			initialAssignment?.presetId ??
			garage.presets.find(
				(preset) =>
					preset.bikeId === (initialAssignment?.bikeId ?? preferredBikeId(garage, activities)) &&
					(!initialAssignment || matchesPresetSlots(initialAssignment.parts, preset)),
			)?.id ??
			"",
	);
	const [rideParts, setRideParts] = useState<Configuration | null>(() => {
		const savedPreset = garage.presets.find((p) => p.id === initialAssignment?.presetId);
		if (initialPreset || !initialAssignment || !savedPreset) return null;
		// A single ride's inherited parts must not become overrides for the whole batch.
		const overrides = { ...savedPreset.parts };
		for (const slot of Object.keys(overrides) as Slot[]) {
			if (initialAssignment.parts[slot]) overrides[slot] = initialAssignment.parts[slot];
		}
		return overrides;
	});
	const [editingParts, setEditingParts] = useState(false);
	const [selectedIds, setSelectedIds] = useState<number[]>(() =>
		initialActivityId ? [initialActivityId] : [],
	);
	const [query, setQuery] = useState("");
	const [bikeFilter, setBikeFilter] = useState("");
	const [unassignedOnly, setUnassignedOnly] = useState(false);
	const [needsEquipmentOnly, setNeedsEquipmentOnly] = useState(false);
	const [dateRange, setDateRange] = useState<RideDateRange | null>(null);
	const [visibleCount, setVisibleCount] = useState(50);
	const [error, setError] = useState("");
	const rides = activities
		.filter(isRide)
		.sort((a, b) => Date.parse(b.start_date) - Date.parse(a.start_date));
	const choices = bikeChoices(garage, activities);
	// Build indexes once per render rather than scanning all assignments for every row.
	const assignments = new Map(
		garage.assignments.map((assignment) => [assignment.activityId, assignment]),
	);
	const gearBikes = new Map(
		garage.bikes.filter((bike) => bike.stravaGearId).map((bike) => [bike.stravaGearId, bike.id]),
	);
	const rideBikeId = (ride: StravaActivity) =>
		assignments.get(ride.id)?.bikeId ?? gearBikes.get(ride.gear_id);
	const filtered = rides.filter(
		(ride) =>
			ride.name.toLocaleLowerCase().includes(query.toLocaleLowerCase()) &&
			(!bikeFilter ||
				(bikeFilter === NO_BIKE ? !rideBikeId(ride) : rideBikeId(ride) === bikeFilter)) &&
			(!needsEquipmentOnly || !Object.keys(assignmentFor(garage, ride)?.parts ?? {}).length) &&
			(!unassignedOnly || !assignments.has(ride.id)) &&
			rideIsInDateRange(ride, dateRange),
	);
	const filteredIds = new Set(filtered.map((ride) => ride.id));
	// Pending-only batches must never include already assigned or hidden rides.
	const selected = rides.filter(
		(ride) =>
			selectedIds.includes(ride.id) &&
			(!(unassignedOnly || needsEquipmentOnly) || filteredIds.has(ride.id)),
	);
	const presets = orderedBikePresets(
		garage.presets,
		bikeId,
		localDateTime(new Date()).slice(0, 10),
	);
	const preset = presets.find((item) => item.id === presetId) ?? presets[0];
	const parts = rideParts ?? preset?.parts ?? {};
	const needsAssignment =
		preset &&
		selected.some((ride) => {
			const current = assignments.get(ride.id);
			return (
				!current ||
				current.bikeId !== bikeId ||
				(current.presetId && current.presetId !== preset.id) ||
				!sameConfiguration(current.parts, partsForRideAssignment(garage, ride, bikeId, parts))
			);
		});
	const allFilteredSelected =
		filtered.length > 0 && filtered.every((ride) => selectedIds.includes(ride.id));

	async function assign() {
		if (!preset || busy) return;
		setError("");
		try {
			if (await save(assignPresetToRides(garage, selected, preset, parts))) {
				if (unassignedOnly || needsEquipmentOnly) {
					setSelectedIds([]);
					setRideParts(null);
					setEditingParts(false);
				}
			}
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : "조합을 배정하지 못했습니다.");
		}
	}

	if (initialActivityId && !initialActivity)
		return (
			<p>
				동기화한 라이딩을 찾을 수 없습니다.{" "}
				<Link href={(demo ? "/demo" : "") + "/rides/assignments"}>라이딩 목록</Link>
			</p>
		);
	return (
		<>
			<div className="boost-page-title">
				<h1>{initialActivity ? initialActivity.name + " · 조합 변경" : "조합 일괄 배정"}</h1>
			</div>
			<div className="boost-assignment-layout">
				{initialActivity ? (
					<div>
						<RideEquipmentSummary garage={garage} ride={initialActivity} />
						{!demo && (
							<Link className="boost-text" href={"/activity/" + initialActivity.id}>
								라이딩 상세 보기
							</Link>
						)}
					</div>
				) : (
					<section className="boost-assignment-list" aria-label="라이딩 목록">
						<div className="boost-assignment-filters">
							<label className="boost-field">
								<span>
									<Search size={14} /> 라이딩 검색
								</span>
								<input
									type="search"
									value={query}
									onChange={(event) => {
										setQuery(event.target.value);
										setVisibleCount(50);
									}}
									placeholder="라이딩 이름으로 검색"
								/>
							</label>
							<label className="boost-field">
								자전거별 라이딩
								<select
									value={bikeFilter}
									onChange={(event) => {
										setBikeFilter(event.target.value);
										setVisibleCount(50);
									}}
								>
									<option value="">모든 자전거</option>
									<option value={NO_BIKE}>자전거 미지정</option>
									{[...choices.current, ...choices.retired].map((bike) => (
										<option key={bike.id} value={bike.id}>
											{bike.name}
											{bike.usedUntil ? " · 사용 종료" : ""}
										</option>
									))}
								</select>
							</label>
							<RideDateRangeFilter
								value={dateRange}
								disabled={busy}
								earliestDate={rides.length ? rideCalendarDate(rides[rides.length - 1]) : undefined}
								latestDate={rides.length ? rideCalendarDate(rides[0]) : undefined}
								onChange={(value) => {
									setDateRange(value);
									setSelectedIds([]);
									setVisibleCount(50);
								}}
							/>
							<label className="boost-unassigned-filter">
								<input
									type="checkbox"
									checked={unassignedOnly}
									disabled={busy}
									onChange={(event) => {
										setUnassignedOnly(event.target.checked);
										setSelectedIds([]);
										setVisibleCount(50);
									}}
								/>
								조합 배정 전만
							</label>
							<label className="boost-unassigned-filter">
								<input
									type="checkbox"
									checked={needsEquipmentOnly}
									disabled={busy}
									onChange={(event) => {
										setNeedsEquipmentOnly(event.target.checked);
										setSelectedIds([]);
										setVisibleCount(50);
									}}
								/>
								장비 확인 필요만
							</label>
						</div>
						<div className="boost-ride-selection">
							<label>
								<input
									type="checkbox"
									disabled={busy || !filtered.length}
									checked={allFilteredSelected}
									onChange={(event) =>
										setSelectedIds((previous) =>
											event.target.checked
												? [...new Set([...previous, ...filtered.map((ride) => ride.id)])]
												: previous.filter((id) => !filtered.some((ride) => ride.id === id)),
										)
									}
								/>
								검색 결과 {filtered.length}개 전체 선택
							</label>
							<button
								type="button"
								className="boost-text"
								disabled={busy || !selected.length}
								onClick={() => setSelectedIds([])}
							>
								선택 해제
							</button>
						</div>
						{filtered.slice(0, visibleCount).map((ride) => {
							const assignment = assignments.get(ride.id);
							const matched =
								assignment &&
								garage.presets.find(
									(item) =>
										item.bikeId === assignment.bikeId &&
										(assignment.presetId
											? item.id === assignment.presetId
											: matchesPresetSlots(assignment.parts, item)),
								);
							const currentBike = garage.bikes.find((bike) => bike.id === rideBikeId(ride));
							return (
								<div
									className={`boost-assignment-ride ${selectedIds.includes(ride.id) ? "is-selected" : ""}`}
									key={ride.id}
								>
									<input
										type="checkbox"
										aria-label={`${ride.name} 선택`}
										disabled={busy}
										checked={selectedIds.includes(ride.id)}
										onChange={() =>
											setSelectedIds((previous) =>
												previous.includes(ride.id)
													? previous.filter((id) => id !== ride.id)
													: [...previous, ride.id],
											)
										}
									/>
									<button
										type="button"
										className="boost-assignment-ride-body"
										disabled={busy}
										onClick={() => setSelectedIds([ride.id])}
									>
										<small>
											{new Date(`${rideCalendarDate(ride)}T00:00:00`).toLocaleDateString("ko-KR")}
											<span>{(ride.distance / 1000).toFixed(1)} km</span>
										</small>
										<strong>{ride.name}</strong>
										<span className="boost-ride-equipment">
											<span>{currentBike?.name ?? "자전거 미지정"}</span>
											{isIndoorRide(ride) && (
												<>
													<span aria-hidden="true"> · </span>
													<span className="boost-indoor-label">실내</span>
												</>
											)}
											<span aria-hidden="true"> · </span>
											<span
												className={assignment ? "boost-assigned-label" : "boost-unassigned-label"}
											>
												{matched && assignment && !matchesPresetSlots(assignment.parts, matched)
													? `${matched.name} · 개별 구성`
													: (matched?.name ?? (assignment ? "개별 부품 구성" : "조합 배정 전"))}
											</span>
										</span>
									</button>
									{!demo && (
										<Link
											href={`/activity/${ride.id}`}
											aria-label={`${ride.name} 상세 보기`}
											className="boost-text"
										>
											<ChevronRight size={18} />
										</Link>
									)}
								</div>
							);
						})}
						{filtered.length > visibleCount && (
							<button
								type="button"
								className="boost-text boost-more-rides"
								onClick={() => setVisibleCount((count) => count + 50)}
							>
								라이딩 50개 더 보기
							</button>
						)}
						{!filtered.length && (
							<div className="boost-empty-small">
								{rides.length ? (
									"검색 조건에 맞는 라이딩이 없습니다."
								) : (
									<>
										<p>아직 동기화한 라이딩이 없습니다.</p>
										<button type="button" className="boost-text" disabled={busy} onClick={sync}>
											라이딩 가져오기
										</button>
									</>
								)}
							</div>
						)}
					</section>
				)}
				<section className="boost-assignment-target" aria-label="라이딩에 배정할 조합">
					<h2>배정할 조합</h2>
					<label className="boost-field">
						자전거
						<select
							value={bikeId}
							disabled={busy}
							onChange={(event) => {
								setBikeId(event.target.value);
								setPresetId("");
								setRideParts(null);
								setEditingParts(false);
								setError("");
							}}
						>
							<option value="" disabled>
								자전거 선택
							</option>
							{[...choices.current, ...choices.retired].map((bike) => (
								<option key={bike.id} value={bike.id}>
									{bike.name}
									{bike.usedUntil ? " · 사용 종료" : ""}
								</option>
							))}
						</select>
					</label>
					<fieldset className="boost-preset-list" aria-label="배정할 조합 선택">
						{presets.map((item) => (
							<button
								type="button"
								key={item.id}
								className="boost-preset-chip"
								aria-pressed={item.id === preset?.id}
								disabled={busy}
								onClick={() => {
									setPresetId(item.id);
									setRideParts(null);
									setEditingParts(false);
									setError("");
								}}
							>
								{item.id === preset?.id && <Check size={14} />} {item.name}
							</button>
						))}
					</fieldset>
					{preset ? (
						editingParts ? (
							<fieldset className="boost-field">
								<legend>이 배정에 사용할 부품</legend>
								{(Object.keys(slots) as Slot[])
									.filter((slot) => parts[slot])
									.map((slot) => (
										<label key={slot} className="boost-field">
											{slots[slot].label}
											<select
												value={parts[slot] ?? ""}
												disabled={busy}
												onChange={(event) => {
													setRideParts({ ...parts, [slot]: event.target.value });
													setError("");
												}}
											>
												{garage.parts
													.filter((part) => part.kind === slots[slot].kind)
													.map((part) => (
														<option key={part.id} value={part.id}>
															{part.name}
															{part.retiredAt ? " · 사용 종료" : ""}
														</option>
													))}
											</select>
										</label>
									))}
								<button
									type="button"
									className="boost-text"
									disabled={busy}
									onClick={() => {
										setRideParts(null);
										setEditingParts(false);
										setError("");
									}}
								>
									기본 조합으로 되돌리기
								</button>
							</fieldset>
						) : (
							<>
								<ConfigurationSummary
									garage={garage}
									parts={
										selected.length === 1
											? partsForRideAssignment(garage, selected[0], bikeId, parts)
											: parts
									}
								/>
								<p className="boost-muted">
									조합에 없는 위치는 각 라이딩 당시의 장착 부품을 사용합니다.
								</p>
								{Object.keys(parts).length > 0 || rideParts ? (
									<button
										type="button"
										className="boost-text"
										disabled={busy}
										onClick={() => setEditingParts(true)}
									>
										이번 배정의 부품 변경
									</button>
								) : null}
							</>
						)
					) : (
						<p className="boost-empty-small">저장된 조합이 없습니다.</p>
					)}
					<button
						type="button"
						className="boost-text"
						disabled={busy}
						onClick={() => manageBike(bikeId)}
					>
						{bikeId ? "내 장비에서 조합 관리" : "첫 자전거 등록"} <ChevronRight size={15} />
					</button>
					<div className="boost-assignment-footer">
						<p className="boost-muted" aria-live="polite">
							{selected.length
								? `${selected.length}개 라이딩 선택${!preset || needsAssignment ? "" : " · 이미 같은 조합이 배정되어 있습니다."}`
								: "왼쪽에서 배정할 라이딩을 선택하세요."}
						</p>
						{error && (
							<p role="alert" className="boost-error">
								{error}
							</p>
						)}
						<button
							type="button"
							className="boost-primary"
							disabled={busy || !needsAssignment}
							onClick={assign}
						>
							{busy
								? "저장 중…"
								: selected.length
									? `${selected.length}개 라이딩에 배정`
									: "라이딩 선택 후 배정"}
						</button>
					</div>
				</section>
			</div>
		</>
	);
}
