"use client";

import { localDateTime } from "../_lib/local-date-time";
import { ServiceDatePicker } from "./ServiceDatePicker";

const toDay = (value?: string) => (value ? new Date(`${value.slice(0, 10)}T00:00`) : undefined);

/**
 * A date (and optional time) field for "YYYY-MM-DD" or "YYYY-MM-DDTHH:mm" strings.
 * The date opens a calendar instead of separate year, month and day selects.
 */
export function DateInput({
	value,
	onChange,
	min,
	max,
	required = false,
	withTime = false,
	disabled = false,
	label = "날짜",
}: {
	value: string;
	onChange: (value: string) => void;
	min?: string;
	max?: string;
	required?: boolean;
	withTime?: boolean;
	disabled?: boolean;
	/** Names the field for screen readers. */
	label?: string;
}) {
	const time = value.slice(11, 16) || "00:00";
	function change(day: Date | undefined, nextTime = time) {
		if (!day) return onChange("");
		let next = `${localDateTime(day).slice(0, 10)}${withTime ? `T${nextTime}` : ""}`;
		if (min && next < min) next = min;
		if (max && next > max) next = max;
		onChange(next);
	}
	return (
		<span className="boost-date-input">
			<ServiceDatePicker
				label={label}
				required={required}
				disabled={disabled}
				value={toDay(value)}
				min={toDay(min)}
				max={toDay(max)}
				onChange={(day) => change(day)}
			/>
			{withTime && (
				<input
					disabled={disabled || !value}
					aria-label={`${label} 시간`}
					type="time"
					required={required}
					value={value ? time : ""}
					onChange={(event) => {
						if (event.target.value) change(toDay(value), event.target.value);
					}}
				/>
			)}
		</span>
	);
}
