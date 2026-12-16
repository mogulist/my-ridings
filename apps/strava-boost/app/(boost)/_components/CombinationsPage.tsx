"use client";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import Link from "next/link";
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useRef } from "react";
import { bikeChoices } from "@/lib/equipment";
import { bikeMonograms } from "../_lib/bike-monogram";
import { localDateTime } from "../_lib/local-date-time";
import { orderedBikePresets } from "../_lib/workbench-preset";
import { CombinationBikeFilter } from "./CombinationBikeFilter";
import { CombinationEditor } from "./CombinationEditor";
import { ConfigurationSummary } from "./ConfigurationSummary";
import { usagePeriodLabel } from "./PresetUsage";
import { useWorkspace } from "./WorkspaceContext";

export function CombinationsPage() {
	const { garage, activities, busy, save, editPart, base, setDirty } = useWorkspace();
	const router = useRouter();
	// The editor reports unsaved changes here too, so the back button above the title can ask first.
	const editorDirty = useRef(false);
	const reportDirty = useCallback(
		(value: boolean) => {
			editorDirty.current = value;
			setDirty(value);
		},
		[setDirty],
	);
	const search = useSearchParams();
	const path = usePathname();
	const list = base + "/equipment/combinations";
	const { presetId } = useParams<{ presetId?: string }>();
	const creating = path === list + "/new";
	const editing = path.endsWith("/edit");
	const selected = garage.presets.find((p) => p.id === presetId);
	const source = creating ? garage.presets.find((p) => p.id === search.get("copy")) : undefined;
	const choices = bikeChoices(garage, activities);
	const bikes = [...choices.current, ...choices.retired];
	const bikeNames = new Map(bikes.map((bike) => [bike.id, bike.name]));
	const selectedIds = [...new Set(search.getAll("bike"))].filter((id) => bikeNames.has(id));
	const filterParams = new URLSearchParams(selectedIds.map((id) => ["bike", id]));
	const filterQuery = filterParams.size ? "?" + filterParams.toString() : "";
	const listHref = list + filterQuery;
	const bikeId =
		selected?.bikeId ??
		source?.bikeId ??
		search.get("target") ??
		(selectedIds.length === 1 ? selectedIds[0] : undefined);
	if (presetId && !selected)
		return (
			<>
				<h1>조합을 찾을 수 없습니다.</h1>
				<Link href={list}>조합 목록</Link>
			</>
		);

	const bike = garage.bikes.find((b) => b.id === bikeId);
	const newHref = list + "/new" + filterQuery;

	if (bike && (creating || editing))
		return (
			<>
				<button
					type="button"
					className="boost-back"
					disabled={busy}
					onClick={() => {
						if (editorDirty.current && !window.confirm("저장하지 않은 조합 변경을 버릴까요?"))
							return;
						const origin = editing ? selected : source;
						router.replace(
							origin ? `${list}/${encodeURIComponent(origin.id)}${filterQuery}` : listHref,
						);
					}}
				>
					<ChevronLeft size={18} strokeWidth={2.25} aria-hidden />
					{editing || source ? "조합 상세" : "조합 목록"}
				</button>
				<div className="boost-page-title">
					<h1>{editing ? selected?.name + " 조합 수정" : "새 조합"}</h1>
					<button className="boost-secondary" disabled={busy} onClick={() => editPart()}>
						부품 등록
					</button>
				</div>
				<p className="boost-muted">{bike.name}</p>
				<CombinationEditor
					key={path + "?" + search.toString() + ":" + bikeId}
					list={list}
					filterQuery={filterQuery}
					garage={garage}
					activities={activities}
					busy={busy}
					save={save}
					bikeId={bike.id}
					preset={selected}
					copy={source}
					editPart={editPart}
					onDirty={reportDirty}
				/>
			</>
		);

	if (selected && bike) {
		const detail = list + "/" + encodeURIComponent(selected.id);
		return (
			<>
				<Link className="boost-back" href={listHref}>
					<ChevronLeft size={18} strokeWidth={2.25} aria-hidden />
					조합 목록
				</Link>
				<div className="boost-page-title">
					<h1>{selected.name}</h1>
					<div className="boost-toolbar">
						<Link className="boost-primary" href={detail + "/edit" + filterQuery}>
							수정
						</Link>
						<Link
							className="boost-secondary"
							href={newHref + (filterQuery ? "&" : "?") + "copy=" + encodeURIComponent(selected.id)}
						>
							복제
						</Link>
					</div>
				</div>
				<p className="boost-muted">
					{bike.name}
					{(selected.usedFrom || selected.usedUntil) && " · " + usagePeriodLabel(selected)}
				</p>
				<section className="boost-combination-overview">
					<h2>구성 부품</h2>
					<ConfigurationSummary garage={garage} parts={selected.parts} />
					{selected.note && <p className="whitespace-pre-wrap">{selected.note}</p>}
					<div className="boost-combination-use">
						<Link
							className="boost-primary"
							href={base + "/rides/assignments?preset=" + encodeURIComponent(selected.id)}
						>
							라이딩에 배정
						</Link>
					</div>
				</section>
				<Link
					className="boost-text"
					href={base + "/equipment/bikes/" + encodeURIComponent(bike.id)}
				>
					자전거 장착 상태·이력
				</Link>
			</>
		);
	}

	if (!garage.bikes.length)
		return (
			<div className="boost-empty">
				<h1>먼저 자전거를 등록하세요.</h1>
				<Link className="boost-primary" href={base + "/equipment/bikes"}>
					자전거 관리
				</Link>
			</div>
		);

	if (creating) {
		return (
			<>
				<Link className="boost-back" href={listHref}>
					<ChevronLeft size={18} strokeWidth={2.25} aria-hidden />
					조합 목록
				</Link>
				<div className="boost-page-title">
					<h1>새 조합</h1>
				</div>
				<label className="boost-field">
					조합을 만들 자전거
					<select
						value=""
						onChange={(e) => {
							const params = new URLSearchParams(filterParams);
							params.set("target", e.target.value);
							router.replace(list + "/new?" + params.toString());
						}}
					>
						<option value="" disabled>
							자전거 선택
						</option>
						{bikes
							.filter((bike) => !selectedIds.length || selectedIds.includes(bike.id))
							.map((bike) => (
								<option key={bike.id} value={bike.id}>
									{bike.name}
									{bike.usedUntil && " · 사용 종료"}
								</option>
							))}
					</select>
				</label>
			</>
		);
	}
	const monograms = bikeMonograms(garage.bikes);
	const presets = orderedBikePresets(
		garage.presets,
		selectedIds,
		localDateTime(new Date()).slice(0, 10),
	);
	return (
		<>
			<CombinationBikeFilter
				bikes={bikes}
				selectedIds={selectedIds}
				onChange={(ids) => {
					const params = new URLSearchParams(ids.map((id) => ["bike", id]));
					window.history.replaceState(
						null,
						"",
						params.size ? list + "?" + params.toString() : list,
					);
				}}
			/>
			<div className="boost-combination-results">
				<h1 aria-live="polite">조합 {presets.length}개</h1>
				<Link
					className="boost-primary boost-add-combination"
					href={newHref}
					aria-label="새 조합"
					title="새 조합"
				>
					<Plus size={20} aria-hidden="true" />
				</Link>
			</div>
			<div className="boost-equipment-groups">
				{bikes.map((bike) => {
					const combinations = presets.filter((preset) => preset.bikeId === bike.id);
					if (!combinations.length) return null;
					const monogram = monograms.get(bike.id)!;
					return (
						<section
							data-bike-tone={monogram.tone}
							key={bike.id}
							aria-labelledby={"combination-bike-" + bike.id}
						>
							<h2 className="boost-equipment-group-title" id={"combination-bike-" + bike.id}>
								{bike.name}
							</h2>
							{combinations.map((preset) => (
								<Link
									key={preset.id}
									className="boost-inventory-row"
									href={list + "/" + encodeURIComponent(preset.id) + filterQuery}
								>
									<span className="boost-bike-monogram" aria-hidden="true">
										{monogram.initial}
									</span>
									<span>
										<strong>{preset.name}</strong>
										{(preset.usedFrom || preset.usedUntil) && (
											<small>{usagePeriodLabel(preset)}</small>
										)}
									</span>
									<ChevronRight size={16} aria-hidden="true" />
								</Link>
							))}
						</section>
					);
				})}
			</div>
			{!presets.length && (
				<p className="boost-empty-small">
					{selectedIds.length
						? "선택한 자전거에 저장한 조합이 없습니다."
						: "아직 저장한 조합이 없습니다."}
				</p>
			)}
		</>
	);
}
