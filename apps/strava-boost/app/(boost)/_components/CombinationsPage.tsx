"use client";
import { useWorkspace } from "./WorkspaceContext";
import Link from "next/link";
import { useRouter, usePathname, useSearchParams, useParams } from "next/navigation";
import { Check } from "lucide-react";
import { bikeChoices } from "@/lib/equipment";
import { Workbench } from "./Workbench";

export function CombinationsPage() {
	const { garage, activities, busy, save, editPart, selectBike, preferredBike, base, setDirty } =
		useWorkspace();
	const router = useRouter();
	const search = useSearchParams();
	const path = usePathname();
	const list = base + "/equipment/combinations";
	const { presetId } = useParams<{ presetId?: string }>();
	const creating = path === list + "/new";
	const editing = path.endsWith("/edit");
	const selected = garage.presets.find((p) => p.id === presetId);
	const source = creating ? garage.presets.find((p) => p.id === search.get("copy")) : undefined;
	const bikeId = selected?.bikeId ?? source?.bikeId ?? search.get("bike") ?? preferredBike;
	const choices = bikeChoices(garage, activities);
	const favorites = choices.current.filter((bike) => bike.favorite);
	const quickBikes = favorites.length ? favorites : choices.current.slice(0, 3);
	function selectCombinationBike(id: string) {
		selectBike(id);
		router.push(list + "?bike=" + encodeURIComponent(id));
	}
	if ((presetId && !selected) || (bikeId && !garage.bikes.some((b) => b.id === bikeId)))
		return (
			<>
				<h1>조합을 찾을 수 없습니다.</h1>
				<Link href={list}>조합 목록</Link>
			</>
		);

	return (
		<>
			<div className="boost-page-title">
				<h1>{creating ? "새 조합" : editing ? "조합 수정" : "조합"}</h1>
				{(creating || editing) && (
					<button className="boost-secondary" disabled={busy} onClick={() => editPart()}>
						부품 등록
					</button>
				)}
			</div>
			{!garage.bikes.length ? (
				<div className="boost-empty">
					<h2>먼저 자전거를 등록하세요.</h2>
					<Link href={base + "/equipment/bikes"}>자전거 관리</Link>
				</div>
			) : (
				<>
					{((!creating && !editing) || !bikeId) && (
						<>
							{quickBikes.length > 0 && (
								<fieldset className="boost-quick-bikes" aria-label="자전거 빠른 선택">
									{quickBikes.map((b) => (
										<button
											type="button"
											key={b.id}
											className="boost-bike-chip"
											title={b.name}
											aria-pressed={bikeId === b.id}
											onClick={() => selectCombinationBike(b.id)}
										>
											{bikeId === b.id && <Check size={14} aria-hidden="true" />}
											<span>{b.name}</span>
										</button>
									))}
								</fieldset>
							)}
							<div className="boost-workbench-controls">
								<label className="boost-field">
									자전거
									<select
										value={bikeId}
										onChange={(event) => selectCombinationBike(event.target.value)}
									>
										{!bikeId && (
											<option value="" disabled>
												자전거 선택
											</option>
										)}
										<optgroup label="현재 사용 중">
											{choices.current.map((b) => (
												<option key={b.id} value={b.id}>
													{b.favorite ? "★ " : ""}
													{b.name}
												</option>
											))}
										</optgroup>
										{choices.retired.length > 0 && (
											<optgroup label="사용 종료">
												{choices.retired.map((b) => (
													<option key={b.id} value={b.id}>
														{b.name} · 사용 종료
													</option>
												))}
											</optgroup>
										)}
									</select>
								</label>
							</div>
						</>
					)}
					{bikeId && (
						<Workbench
							key={path + "?" + search.toString() + ":" + bikeId}
							garage={garage}
							activities={activities}
							bikeId={bikeId}
							busy={busy}
							save={save}
							editPart={editPart}
							onDirty={setDirty}
							list={list}
							preset={selected}
							copy={source}
							creating={creating}
							editing={editing}
							onAssign={(preset) =>
								router.push(base + "/rides/assignments?preset=" + encodeURIComponent(preset.id))
							}
						/>
					)}
				</>
			)}
		</>
	);
}
