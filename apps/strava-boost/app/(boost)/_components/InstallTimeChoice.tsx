"use client";

import { localDateTime } from "../_lib/local-date-time";
import { DateInput } from "./DateInput";

export type InstallTime =
	| { mode: "now" }
	| { mode: "start" }
	| { mode: "part" }
	| { mode: "date"; value: string };

export type BikeStart = { at: string; source: "saved" | "firstRide" | "firstInstall" };

/** The moment an installation choice stands for, as an ISO string. */
export function installTimeAt(choice: InstallTime, start: BikeStart | null, partStart?: string) {
	if (choice.mode === "start" && start) return start.at;
	if (choice.mode === "part" && partStart) return partStart;
	if (choice.mode === "date" && choice.value) return new Date(choice.value).toISOString();
	return new Date().toISOString();
}

/**
 * Changes on a bike that is no longer ridden happened by its last day, not today, so the choice
 * starts on that day's end instead of "now".
 */
export function defaultInstallTime(usedUntil: string | null | undefined): InstallTime {
	if (!usedUntil) return { mode: "now" };
	const end = Math.min(Date.parse(`${usedUntil}T23:59`), Date.now());
	return { mode: "date", value: localDateTime(new Date(end)) };
}

const sourceLabels = { saved: "사용 시작일", firstRide: "첫 라이딩", firstInstall: "첫 장착 기록" };

const dayLabel = (iso: string) =>
	new Date(iso).toLocaleDateString("ko-KR", { year: "numeric", month: "long", day: "numeric" });

type InstallTimeChoiceProps = {
	value: InstallTime;
	onChange: (value: InstallTime) => void;
	/** Offered as "since the bike's first day" when known; leave out where it does not apply. */
	start?: BikeStart | null;
	/** The chosen part's own start, offered when it is later than the bike's. */
	partStart?: string | null;
	disabled?: boolean;
};

/**
 * Most changes happen now, and parts that came with the bike have been there from its first day,
 * so a date is only typed for the remaining case.
 */
export function InstallTimeChoice({
	value,
	onChange,
	start,
	partStart,
	disabled,
}: InstallTimeChoiceProps) {
	return (
		<fieldset className="boost-service-date boost-install-time">
			<legend>언제부터</legend>
			<div className="boost-method-list" data-compact>
				{start && (
					<label className="boost-method-option">
						<input
							type="radio"
							name="install-time"
							disabled={disabled}
							checked={value.mode === "start"}
							onChange={() => onChange({ mode: "start" })}
						/>
						<span>
							<strong>자전거를 처음 탈 때부터</strong>
							<small>
								{dayLabel(start.at)} · {sourceLabels[start.source]}
							</small>
						</span>
					</label>
				)}
				{partStart && (
					<label className="boost-method-option">
						<input
							type="radio"
							name="install-time"
							disabled={disabled}
							checked={value.mode === "part"}
							onChange={() => onChange({ mode: "part" })}
						/>
						<span>
							<strong>부품 사용 시작일부터</strong>
							<small>{dayLabel(partStart)} · 부품에 입력한 날짜</small>
						</span>
					</label>
				)}
				<label className="boost-method-option">
					<input
						type="radio"
						name="install-time"
						disabled={disabled}
						checked={value.mode === "now"}
						onChange={() => onChange({ mode: "now" })}
					/>
					<strong>지금</strong>
				</label>
				<label className="boost-method-option">
					<input
						type="radio"
						name="install-time"
						disabled={disabled}
						checked={value.mode === "date"}
						onChange={() => onChange({ mode: "date", value: localDateTime(new Date()) })}
					/>
					<strong>날짜 지정</strong>
				</label>
			</div>
			{value.mode === "date" && (
				<DateInput
					label="장착 변경 일시"
					withTime
					required
					disabled={disabled}
					value={value.value}
					max={localDateTime(new Date())}
					onChange={(next) => onChange({ mode: "date", value: next })}
				/>
			)}
		</fieldset>
	);
}
