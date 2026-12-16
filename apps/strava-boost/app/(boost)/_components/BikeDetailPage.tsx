"use client";
import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useRef, useState } from "react";
import { bikeEndSuggestion, bikeStart, bikeTypes, guessBikeType } from "@/lib/equipment";
import { localDateTime } from "../_lib/local-date-time";
import { BikeInstalledParts } from "./BikeInstalledParts";
import { BikeUsageSummary } from "./BikeUsageSummary";
import { BikeForm } from "./EquipmentForms";
import { InstallationHistory } from "./InstallationHistory";
import { useWorkspace } from "./WorkspaceContext";

export function BikeDetailPage() {
	const { garage, activities, busy, save, base, setDirty } = useWorkspace();
	const { bikeId: id } = useParams<{ bikeId: string }>();
	const bike = garage.bikes.find((b) => b.id === id);
	const [editingId, setEditingId] = useState<string | null>(null);
	const [endDraft, setEndDraft] = useState<string>();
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
	const end = bikeEndSuggestion(garage, activities, bike.id);
	const guessedType = bike.type ? undefined : guessBikeType(garage, activities, bike.id);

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
						initialUsedUntil={endDraft}
						close={() => {
							setEditingId(null);
							setEndDraft(undefined);
						}}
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
								{end && (
									// A bike nobody has ridden for months was most likely sold or retired.
									<span className="boost-start-suggestion">
										<span>
											마지막 라이딩 {new Date(end).toLocaleDateString("ko-KR")} · 1년 넘게 타지 않음
										</span>
										<button
											type="button"
											className="boost-text"
											disabled={busy}
											onClick={() => {
												// Opens the form so the parts still on the bike are sorted out too.
												setEndDraft(localDateTime(new Date(end)).slice(0, 10));
												setEditingId(id);
											}}
										>
											이날을 종료일로 정리
										</button>
									</span>
								)}
							</dd>
						</div>
						<div>
							<dt>종류</dt>
							<dd>
								{bike.type ? (
									bikeTypes[bike.type]
								) : guessedType ? (
									// Strava gear has no type; the ride sports are the best hint.
									<span className="boost-start-suggestion">
										<span>{bikeTypes[guessedType]}로 보입니다 · 라이딩 종목 기준</span>
										<button
											type="button"
											className="boost-text"
											disabled={busy}
											onClick={() =>
												void save({
													...garage,
													bikes: garage.bikes.map((item) =>
														item.id === bike.id ? { ...item, type: guessedType } : item,
													),
												})
											}
										>
											이 종류로 저장
										</button>
									</span>
								) : (
									"미입력 · 정보 수정에서 고르기"
								)}
							</dd>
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
			<InstallationHistory garage={garage} bikeId={id} busy={busy} save={save} />
		</>
	);
}
