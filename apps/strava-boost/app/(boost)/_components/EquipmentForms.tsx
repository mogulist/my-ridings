"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
	type Bike,
	type BikeType,
	bikeTypes,
	configurationAt,
	type EndingPartChoice,
	endBikeParts,
	eventTask,
	type Garage,
	includableSlots,
	kindAppliesIndoors,
	kindLabels,
	type PartKind,
	partIncludes,
	partPeriods,
	partUsage,
	type Slot,
	slots,
} from "@/lib/equipment";
import type { StravaActivity } from "@/types/strava";
import { localDateTime } from "../_lib/local-date-time";
import { DateInput } from "./DateInput";
import { Modal, ModalActions } from "./Modal";

type Save = (garage: Garage) => Promise<boolean>;
type BikeFormProps = {
	garage: Garage;
	save: Save;
	close: () => void;
	busy: boolean;
	bike?: Bike;
	onDirty?: (value: boolean) => void;
	/** Prefills the end date, such as the last ride of a bike nobody rides any more. */
	initialUsedUntil?: string;
};

const endingChoices: Record<EndingPartChoice, string> = {
	store: "보관함으로",
	retire: "같이 사용 종료",
	keep: "자전거와 함께 둠",
};

/** The end of the bike's last day, or now when that day is today. */
const endOfDay = (day: string) =>
	new Date(Math.min(Date.parse(`${day}T23:59`), Date.now())).toISOString();

export function BikeForm({
	garage,
	save,
	close,
	busy,
	bike,
	onDirty,
	initialUsedUntil,
}: BikeFormProps) {
	const [original] = useState(bike);
	const [name, setName] = useState(bike?.name ?? "");
	const [gear, setGear] = useState(bike?.stravaGearId ?? "");
	const [type, setType] = useState<BikeType | "">(bike?.type ?? "");
	const [usedFrom, setUsedFrom] = useState(bike?.usedFrom ?? "");
	const [usedUntil, setUsedUntil] = useState(initialUsedUntil ?? bike?.usedUntil ?? "");
	const [ending, setEnding] = useState<Record<string, EndingPartChoice>>({});
	// Parts still on the bike when it is newly ended: ask where each goes instead of leaving them on.
	const endAt = usedUntil ? endOfDay(usedUntil) : "";
	const mountedAtEnd =
		bike && endAt && usedUntil !== (bike.usedUntil ?? "")
			? Object.values(configurationAt(garage, bike.id, endAt)).flatMap(
					(id) => garage.parts.find((part) => part.id === id) ?? [],
				)
			: [];
	const [note, setNote] = useState(bike?.note ?? "");
	const hasChanges =
		name !== (original?.name ?? "") ||
		gear !== (original?.stravaGearId ?? "") ||
		type !== (original?.type ?? "") ||
		usedFrom !== (original?.usedFrom ?? "") ||
		usedUntil !== (original?.usedUntil ?? "") ||
		note !== (original?.note ?? "") ||
		(!!initialUsedUntil && !original?.usedUntil);
	const changedElsewhere =
		original &&
		bike &&
		(original.name !== bike.name ||
			original.stravaGearId !== bike.stravaGearId ||
			original.type !== bike.type ||
			original.usedFrom !== bike.usedFrom ||
			original.usedUntil !== bike.usedUntil ||
			original.note !== bike.note);
	useEffect(() => {
		onDirty?.(hasChanges);
		return () => onDirty?.(false);
	}, [onDirty, hasChanges]);
	function cancel() {
		if (!hasChanges || window.confirm("작성 중인 자전거 정보를 버릴까요?")) close();
	}
	const form = (
		<form
			className="boost-form"
			onSubmit={async (e) => {
				e.preventDefault();
				if (busy || changedElsewhere || !name.trim()) return;
				const next: Bike = {
					...bike,
					id: bike?.id ?? crypto.randomUUID(),
					name: name.trim(),
					stravaGearId: gear.trim() || null,
					type: type || undefined,
					usedFrom: usedFrom || null,
					usedUntil: usedUntil || null,
					note: note.trim(),
				};
				const withParts =
					bike && mountedAtEnd.length
						? endBikeParts(
								garage,
								bike.id,
								endAt,
								Object.fromEntries(
									mountedAtEnd.map((part) => [part.id, ending[part.id] ?? "store"]),
								),
							)
						: garage;
				if (
					await save({
						...withParts,
						bikes: bike
							? withParts.bikes.map((b) => (b.id === bike.id ? next : b))
							: [...withParts.bikes, next],
					})
				)
					close();
			}}
		>
			<label className="boost-field">
				자전거 이름
				<input
					disabled={busy}
					required
					maxLength={100}
					value={name}
					onChange={(e) => setName(e.target.value)}
					placeholder="나의 로드 자전거"
				/>
			</label>
			<fieldset className="boost-field boost-bike-type">
				<legend>자전거 종류 · 선택</legend>
				<div className="boost-chips">
					{(Object.entries(bikeTypes) as [BikeType, string][]).map(([value, label]) => (
						<button
							type="button"
							key={value}
							className="boost-chip"
							aria-pressed={type === value}
							disabled={busy}
							onClick={() => setType(type === value ? "" : value)}
						>
							{label}
						</button>
					))}
				</div>
				<span className="boost-muted">
					종류에 맞는 부품 위치를 보여 줍니다. MTB·e-MTB는 포크·쇽·드로퍼, e-MTB는 배터리와 드라이브
					유닛이 더해집니다.
				</span>
			</fieldset>
			<label className="boost-field">
				Strava 자전거 ID · 선택
				<input
					disabled={busy}
					value={gear}
					onChange={(e) => setGear(e.target.value)}
					placeholder="b12345678"
					pattern="b[0-9]+"
				/>
			</label>
			<div className="boost-field">
				<span>사용 시작일 · 선택</span>
				<DateInput
					label="사용 시작일"
					disabled={busy}
					value={usedFrom}
					onChange={setUsedFrom}
					max={usedUntil || localDateTime(new Date()).slice(0, 10)}
				/>
			</div>
			<div className="boost-field">
				<span>사용 종료일 · 선택</span>
				<DateInput
					label="사용 종료일"
					disabled={busy}
					value={usedUntil}
					onChange={setUsedUntil}
					min={usedFrom || undefined}
					max={localDateTime(new Date()).slice(0, 10)}
				/>
			</div>
			{mountedAtEnd.length > 0 && (
				<fieldset className="boost-field boost-ending-parts">
					<legend>종료일에 달려 있던 부품</legend>
					{mountedAtEnd.map((part) => (
						<label key={part.id} className="boost-ending-part">
							<span>
								{part.name}
								<small>{kindLabels[part.kind]}</small>
							</span>
							<select
								disabled={busy}
								value={ending[part.id] ?? "store"}
								onChange={(e) =>
									setEnding({ ...ending, [part.id]: e.target.value as EndingPartChoice })
								}
							>
								{(Object.entries(endingChoices) as [EndingPartChoice, string][]).map(
									([value, label]) => (
										<option key={value} value={value}>
											{label}
										</option>
									),
								)}
							</select>
						</label>
					))}
					<span className="boost-muted">
						보관함으로 옮긴 부품은 나중에 다른 자전거에 장착할 수 있습니다. 자전거와 함께 판 부품은
						'같이 사용 종료'를 고르세요.
					</span>
				</fieldset>
			)}
			<label className="boost-field">
				구매·판매 메모 · 선택
				<textarea
					disabled={busy}
					rows={4}
					maxLength={4000}
					value={note}
					onChange={(e) => setNote(e.target.value)}
					placeholder="구매일, 구매처, 구매·판매 금액, 거래 경위 등을 자유롭게 기록하세요"
				/>
			</label>
			<p className="boost-muted">
				자전거를 판매하거나 더 이상 사용하지 않을 때만 종료일을 기록하세요. 휠셋·구동계 변경은
				조합과 장착 이력으로 관리하세요. 과거 라이딩과 부품 장착 이력은 유지됩니다. 이름과 사용
				기간은 Trace에만 저장됩니다. Strava 동기화는 라이딩에 연결된 자전거를 가져옵니다.
			</p>
			{changedElsewhere && (
				<p role="alert" className="boost-error">
					자전거 정보가 변경되었습니다. 취소한 뒤 최신 정보를 확인해 주세요.
				</p>
			)}
			<div className="boost-savebar">
				<button type="button" disabled={busy} className="boost-secondary" onClick={cancel}>
					취소
				</button>
				<button
					className="boost-primary"
					disabled={busy || changedElsewhere || !name.trim() || (!!bike && !hasChanges)}
				>
					{bike ? "자전거 정보 저장" : "자전거 등록"}
				</button>
			</div>
		</form>
	);
	return bike ? (
		form
	) : (
		<Modal title="자전거 등록" close={close} busy={busy} hasChanges={hasChanges}>
			{form}
		</Modal>
	);
}

/**
 * A part taken off a bike later on the day it is retired is retired once it came off, so
 * picking only the day never clashes with the detach time.
 */
function retireTime(value: string, periods: { end: number; current: boolean }[]) {
	const retired = new Date(value);
	const sameDay = periods
		.filter((period) => !period.current && period.end > retired.getTime())
		.map((period) => period.end)
		.filter((end) => new Date(end).toDateString() === retired.toDateString());
	return new Date(Math.max(retired.getTime(), ...sameDay)).toISOString();
}

export function PartForm({
	garage,
	activities,
	save,
	close,
	busy,
	partId,
	base = "",
	initialKind = "tire",
	initialDate,
	onCreated,
	lockKind = false,
}: {
	garage: Garage;
	activities: StravaActivity[];
	save: Save;
	close: () => void;
	busy: boolean;
	partId?: string;
	base?: string;
	initialKind?: PartKind;
	initialDate?: string;
	onCreated?: (id: string) => void;
	/** Keep the kind fixed, as when a maintenance starter already chose it. */
	lockKind?: boolean;
}) {
	const part = garage.parts.find((p) => p.id === partId);
	const [copying, setCopying] = useState(false);
	const editing = Boolean(part) && !copying;
	const periods = part ? partPeriods(garage, part.id) : [];
	const [name, setName] = useState(part?.name ?? "");
	const [kind, setKind] = useState<PartKind>(part?.kind ?? initialKind);
	const [started, setStarted] = useState(
		initialDate ?? localDateTime(part ? new Date(part.startedAt) : new Date()).slice(0, 10),
	);
	const [initial, setInitial] = useState(String(part?.initialKm ?? 0));
	const [initialHours, setInitialHours] = useState(
		part?.initialHours ? String(part.initialHours) : "",
	);
	const usage = part ? partUsage(garage, activities, part.id) : null;
	const [includes, setIncludes] = useState<Slot[]>(part?.includes ?? []);
	const includable = includableSlots[kind] ?? [];
	const keptIncludes = includes.filter((slot) => includable.includes(slot));
	const [note, setNote] = useState(part?.note ?? "");
	const [retired, setRetired] = useState(
		part?.retiredAt ? localDateTime(new Date(part.retiredAt)) : "",
	);
	const used =
		part &&
		[...garage.installations, ...garage.assignments, ...garage.presets].some((i) =>
			Object.values(i.parts).includes(part.id),
		);
	const mounted = periods.find((period) => period.current);
	const services = part
		? garage.services
				.flatMap((event) => {
					const rule = garage.rules.find((item) => item.id === event.ruleId);
					return rule?.targetId === part.id
						? [{ event, name: rule.tasks ? eventTask(rule, event).name : rule.name }]
						: [];
				})
				.sort((a, b) => Date.parse(b.event.at) - Date.parse(a.event.at))
		: [];
	const changed =
		copying ||
		name !== (part?.name ?? "") ||
		kind !== (part?.kind ?? initialKind) ||
		note !== (part?.note ?? "") ||
		initial !== String(part?.initialKm ?? 0) ||
		initialHours !== (part?.initialHours ? String(part.initialHours) : "") ||
		keptIncludes.join() !== partIncludes(part).join() ||
		retired !== (part?.retiredAt ? localDateTime(new Date(part.retiredAt)) : "") ||
		started !==
			(initialDate ?? localDateTime(part ? new Date(part.startedAt) : new Date()).slice(0, 10));
	return (
		<Modal
			title={copying ? "부품 복제" : part ? "부품 상세" : "부품 등록"}
			close={close}
			busy={busy}
			hasChanges={changed}
		>
			<form
				className="boost-form"
				onSubmit={async (e) => {
					e.preventDefault();
					const next = {
						...part,
						id: editing && part ? part.id : crypto.randomUUID(),
						name: name.trim(),
						kind,
						startedAt:
							part && started === localDateTime(new Date(part.startedAt)).slice(0, 10)
								? part.startedAt
								: new Date(`${started}T00:00:00`).toISOString(),
						initialKm: Number(initial),
						initialHours: initialHours ? Number(initialHours) : undefined,
						includes: keptIncludes.length ? keptIncludes : undefined,
						retiredAt: editing && retired ? retireTime(retired, periods) : null,
						note: note.trim(),
					};
					if (
						await save({
							...garage,
							parts:
								editing && part
									? garage.parts.map((p) => (p.id === part.id ? next : p))
									: [...garage.parts, next],
						})
					) {
						if (!editing) onCreated?.(next.id);
						close();
					}
				}}
			>
				{copying && (
					<p className="boost-muted">
						입력 내용을 복사했습니다. 이름과 식별 번호를 바꾼 뒤 새 부품으로 등록하세요. 장착·정비
						이력은 복사하지 않습니다.
					</p>
				)}
				{editing && part && usage && (
					<div className="boost-part-summary">
						<strong>
							{usage.km.toLocaleString("ko-KR", { maximumFractionDigits: 1 })}km ·{" "}
							{usage.hours.toLocaleString("ko-KR", { maximumFractionDigits: 1 })}시간
						</strong>
						<span>
							기존 사용량 + 라이딩 {usage.rides.toLocaleString("ko-KR")}회 (탄 시간은 Strava 이동
							시간)
						</span>
						<span>
							{kindAppliesIndoors(part.kind)
								? "실내 트레이너·가상 라이딩도 포함합니다."
								: usage.skippedIndoorRides
									? `실내 라이딩 ${usage.skippedIndoorRides}회 · ${usage.skippedIndoorKm.toLocaleString("ko-KR", { maximumFractionDigits: 1 })}km는 이 부품이 닳지 않아 제외했습니다.`
									: "실내 트레이너·가상 라이딩은 이 부품 사용량에서 제외합니다."}
						</span>
						{mounted ? (
							<Link
								className="boost-text"
								href={base + "/equipment/bikes/" + encodeURIComponent(mounted.bikeId)}
								onNavigate={(event) => {
									if (changed && !window.confirm("작성 중인 부품 정보를 버릴까요?")) {
										event.preventDefault();
										return;
									}
									close();
								}}
							>
								{garage.bikes.find((b) => b.id === mounted.bikeId)?.name}에 장착 중 · 자전거 보기
							</Link>
						) : (
							<span>현재 장착된 자전거 없음</span>
						)}
						<span>
							장착 이력 기준{" "}
							{Math.floor(periods.reduce((sum, p) => sum + p.end - p.start, 0) / 86400000)}일 · 추적
							시작 전 기간 제외
						</span>
					</div>
				)}
				{editing && periods.length > 0 && (
					<details className="boost-part-history">
						<summary>자전거별 장착 이력{services.length ? " · 정비 기록" : ""}</summary>
						{periods.map((period) => {
							// Distance ridden in this period only, so a move between bikes reads as one story.
							const ridden = partUsage(
								garage,
								activities,
								part!.id,
								new Date(period.start).toISOString(),
								period.current ? undefined : period.end,
							);
							return (
								<p key={`${period.bikeId}:${period.start}`}>
									{garage.bikes.find((b) => b.id === period.bikeId)?.name}:{" "}
									{new Date(period.start).toLocaleDateString("ko-KR")} ~{" "}
									{period.current ? "현재" : new Date(period.end).toLocaleDateString("ko-KR")} ·{" "}
									{ridden.km.toLocaleString("ko-KR", { maximumFractionDigits: 0 })}km
								</p>
							);
						})}
						{services.map(({ event, name }) => (
							<p key={event.id} className="boost-muted">
								{new Date(event.at).toLocaleDateString("ko-KR")} · {name}
								{event.product ? ` · ${event.product}` : ""}
							</p>
						))}
					</details>
				)}
				<label className="boost-field">
					이름과 식별 번호
					<input
						required
						maxLength={100}
						value={name}
						onChange={(e) => setName(e.target.value)}
						placeholder="GP5000 28C · 01"
					/>
				</label>
				<label className="boost-field">
					부품 종류
					<select
						value={kind}
						onChange={(e) => setKind(e.target.value as PartKind)}
						disabled={editing || lockKind}
					>
						{Object.entries(kindLabels).map(([id, label]) => (
							<option key={id} value={id}>
								{label}
							</option>
						))}
					</select>
				</label>
				{includable.length > 0 && (
					<fieldset className="boost-field boost-part-includes">
						<legend>이 부품에 포함된 것 · 선택</legend>
						<div className="boost-chips">
							{includable.map((slot) => (
								<label key={slot} className="boost-check">
									<input
										type="checkbox"
										checked={keptIncludes.includes(slot)}
										onChange={(event) =>
											setIncludes((current) =>
												event.target.checked
													? [...current.filter((item) => item !== slot), slot]
													: current.filter((item) => item !== slot),
											)
										}
									/>
									{slots[slot].label}
								</label>
							))}
						</div>
						<span className="boost-muted">
							{kind === "crankset"
								? "크랭크 암만이면 비워 두세요. 파워미터·체인링까지 한 세트인 크랭크셋이면 함께 체크하면, 그 위치에는 따로 부품을 달지 않습니다."
								: "체인링 일체형 파워미터라면 체크하세요. 체인링을 따로 바꿔 끼우는 스파이더형이면 비워 두고 체인링을 따로 등록합니다."}
						</span>
					</fieldset>
				)}
				<div className="boost-field">
					추적 시작일
					<DateInput
						label="추적 시작일"
						value={started}
						onChange={setStarted}
						max={localDateTime(new Date()).slice(0, 10)}
						required
					/>
				</div>
				<label className="boost-field">
					추적 시작 전 사용 거리 · km
					<input
						type="number"
						min="0"
						step="0.1"
						required
						value={initial}
						onChange={(e) => setInitial(e.target.value)}
					/>
				</label>
				<label className="boost-field">
					추적 시작 전 탄 시간 · 선택
					<input
						type="number"
						min="0"
						step="0.5"
						value={initialHours}
						placeholder="서스펜션처럼 시간으로 정비하는 부품"
						onChange={(e) => setInitialHours(e.target.value)}
					/>
				</label>
				<p className="boost-muted">
					추적 시작 이후 라이딩은 별도로 더해집니다. 이미 사용 중인 부품이라면 이전 거리와 시간만
					입력하세요.
				</p>
				<label className="boost-field">
					구매·부품 메모 · 선택
					<textarea
						rows={3}
						maxLength={4000}
						value={note}
						onChange={(e) => setNote(e.target.value)}
						placeholder="구매일, 구매처, 금액, 보관 위치 등을 자유롭게 기록하세요"
					/>
				</label>
				{editing && (
					<div className="boost-field">
						사용 종료 일시 · 선택
						<DateInput
							label="사용 종료 일시"
							withTime
							value={retired}
							min={`${started}T00:00`}
							max={localDateTime(new Date())}
							onChange={setRetired}
						/>
						<span className="boost-muted">
							{used
								? "장착된 부품은 자전거 상세에서 먼저 분리하고 종료해 주세요."
								: "보관 중인 부품은 종료하지 않아도 됩니다."}
						</span>
					</div>
				)}

				{editing && (
					<button
						type="button"
						className="boost-secondary"
						disabled={busy}
						onClick={(e) => {
							e.currentTarget.closest("form")?.querySelector("input")?.focus();
							setCopying(true);
							setRetired("");
						}}
					>
						이 부품 복제
					</button>
				)}
				<ModalActions busy={busy}>
					<button className="boost-primary" disabled={busy}>
						{editing ? "부품 정보 저장" : "부품 등록"}
					</button>
				</ModalActions>
			</form>
		</Modal>
	);
}
