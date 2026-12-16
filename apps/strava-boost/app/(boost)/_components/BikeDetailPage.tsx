"use client";
import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useRef, useState } from "react";
import { bikeStart, bikeTypes, slots } from "@/lib/equipment";
import { localDateTime } from "../_lib/local-date-time";
import { BikeInstalledParts } from "./BikeInstalledParts";
import { BikeUsageSummary } from "./BikeUsageSummary";
import { ConfigurationSummary } from "./ConfigurationSummary";
import { BikeForm } from "./EquipmentForms";
import { useWorkspace } from "./WorkspaceContext";

export function BikeDetailPage() {
	const { garage, activities, busy, save, base, setDirty } = useWorkspace();
	const { bikeId: id } = useParams<{ bikeId: string }>();
	const bike = garage.bikes.find((b) => b.id === id);
	const [editingId, setEditingId] = useState<string | null>(null);
	const dirty = useRef(false);
	const updateDirty = useCallback(
		(value: boolean) => {
			dirty.current = value;
			setDirty(value);
		},
		[setDirty],
	);
	if (!bike)
		return (
			<>
				<h1>자전거를 찾을 수 없습니다.</h1>
				<Link href={base + "/equipment/bikes"}>자전거 목록</Link>
			</>
		);
	const start = bikeStart(garage, activities, bike.id);
	const records = garage.installations
		.filter((i) => i.bikeId === id)
		.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));

	return (
		<>
			<Link
				className="boost-back"
				href={`${base}/equipment/bikes`}
				onNavigate={(event) => {
					if (dirty.current && !window.confirm("작성 중인 자전거 정보를 버릴까요?"))
						event.preventDefault();
				}}
			>
				<ChevronLeft size={18} strokeWidth={2.25} aria-hidden />
				자전거 목록
			</Link>
			<div className="boost-page-title">
				<h1>{bike.name}</h1>
				<Link
					className="boost-text"
					href={base + "/equipment/combinations?bike=" + encodeURIComponent(id)}
					onNavigate={(event) => {
						if (dirty.current && !window.confirm("작성 중인 자전거 정보를 버릴까요?"))
							event.preventDefault();
					}}
				>
					저장한 조합 보기
				</Link>
			</div>
			<section aria-labelledby="bike-basic-info">
				<div className="boost-section-head">
					<h2 id="bike-basic-info">기본 정보</h2>
					{editingId !== id && (
						<button
							type="button"
							className="boost-secondary"
							disabled={busy}
							onClick={() => setEditingId(id)}
						>
							정보 수정
						</button>
					)}
				</div>
				{editingId === id ? (
					<BikeForm
						key={id}
						bike={bike}
						garage={garage}
						save={save}
						busy={busy}
						close={() => setEditingId(null)}
						onDirty={updateDirty}
					/>
				) : (
					<dl className="boost-configuration-summary">
						<div>
							<dt>사용 기간</dt>
							<dd>
								{bike.usedFrom ? (
									`${bike.usedFrom} ~ ${bike.usedUntil || "현재"}`
								) : start ? (
									// Strava has no purchase date, so the first ride is the best guess.
									<span className="boost-start-suggestion">
										<span>
											{start.source === "firstRide" ? "첫 라이딩" : "첫 장착 기록"}{" "}
											{new Date(start.at).toLocaleDateString("ko-KR")}부터
											{bike.usedUntil ? ` ~ ${bike.usedUntil}` : " · 시작일 미입력"}
										</span>
										<button
											type="button"
											className="boost-text"
											disabled={busy}
											onClick={() =>
												void save({
													...garage,
													bikes: garage.bikes.map((item) =>
														item.id === bike.id
															? {
																	...item,
																	usedFrom: localDateTime(new Date(start.at)).slice(0, 10),
																}
															: item,
													),
												})
											}
										>
											이날을 시작일로 저장
										</button>
									</span>
								) : bike.usedUntil ? (
									`시작일 미상 ~ ${bike.usedUntil}`
								) : (
									"미입력"
								)}
							</dd>
						</div>
						<div>
							<dt>종류</dt>
							<dd>{bike.type ? bikeTypes[bike.type] : "미입력 · 정보 수정에서 고르기"}</dd>
						</div>
						<div>
							<dt>Strava 자전거 ID</dt>
							<dd>{bike.stravaGearId || "연결 안 됨"}</dd>
						</div>
						<div>
							<dt>구매·판매 메모</dt>
							<dd className="whitespace-pre-wrap">{bike.note || "미입력"}</dd>
						</div>
					</dl>
				)}
			</section>
			<BikeUsageSummary garage={garage} activities={activities} bikeId={id} />
			<BikeInstalledParts
				key={id}
				garage={garage}
				activities={activities}
				bikeId={id}
				busy={busy}
				save={save}
			/>
			<section>
				<h2>장착 변경 이력</h2>
				{records.length ? (
					records.map((i) => (
						<details key={i.id}>
							<summary>
								{new Date(i.at).toLocaleString("ko-KR")} ·{" "}
								{i.changedSlots?.length === 1
									? slots[i.changedSlots[0]].label +
										(i.parts[i.changedSlots[0]] ? " 장착" : " 분리")
									: Object.keys(i.parts).length
										? "장착 구성"
										: "모든 부품 분리"}
							</summary>
							<ConfigurationSummary garage={garage} parts={i.parts} />
						</details>
					))
				) : (
					<p>아직 장착 변경 기록이 없습니다.</p>
				)}
			</section>
		</>
	);
}
