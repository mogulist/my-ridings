"use client";

import * as Popover from "@radix-ui/react-popover";
import { CalendarDays } from "lucide-react";
import dynamic from "next/dynamic";
import { useState } from "react";
import { ko } from "react-day-picker/locale/ko";
import calendarStyles from "react-day-picker/style.module.css";
import "./ride-date-range.css";

const DayPicker = dynamic(() => import("react-day-picker").then((module) => module.DayPicker));

/** Earliest month the year list offers when the field sets no minimum. */
const FIRST_MONTH = new Date(2000, 0, 1);

const yearFormat = (year: Date) => `${year.getFullYear()}년`;

export function todayAtMidnight() {
	const today = new Date();
	today.setHours(0, 0, 0, 0);
	return today;
}

const dateFormat = new Intl.DateTimeFormat("ko-KR", {
	year: "numeric",
	month: "long",
	day: "numeric",
	weekday: "short",
});

type DatePickerFieldProps = {
	value: Date | undefined;
	onChange: (day: Date | undefined) => void;
	required?: boolean;
	/** Days before this cannot be picked. */
	min?: Date;
	/** Days after this cannot be picked; defaults to today. */
	max?: Date;
	disabled?: boolean;
	/** Names the field for screen readers, such as "정비 날짜". */
	label: string;
	placeholder?: string;
};

/**
 * One date field that opens a calendar, so a date never takes three selects
 * and the calendar never sits open inside the form. Year and month lists jump
 * straight to a far-off month instead of paging one month at a time.
 */
export function DatePickerField({
	value,
	onChange,
	required,
	min,
	max,
	disabled,
	label,
	placeholder = "날짜 선택",
}: DatePickerFieldProps) {
	const today = todayAtMidnight();
	const last = max && max < today ? max : today;
	const [open, setOpen] = useState(false);
	const [month, setMonth] = useState(value ?? today);
	function pick(day: Date | undefined) {
		onChange(day);
		setOpen(false);
	}
	return (
		<span className="boost-date-field">
			<Popover.Root
				open={open}
				onOpenChange={(next) => {
					if (next) setMonth(value ?? today);
					setOpen(next);
				}}
			>
				<Popover.Trigger asChild>
					<button
						type="button"
						className="boost-date-trigger"
						disabled={disabled}
						aria-label={`${label}, ${value ? dateFormat.format(value) : "선택 안 함"}`}
						data-empty={!value}
					>
						<CalendarDays size={17} aria-hidden />
						{value ? dateFormat.format(value) : placeholder}
					</button>
				</Popover.Trigger>
				{/* Rendered in place, not portaled, so it stays above the modal dialog. */}
				<Popover.Content
					className="boost-date-popover"
					aria-label={label}
					align="start"
					sideOffset={6}
					collisionPadding={12}
				>
					<DayPicker
						mode="single"
						locale={ko}
						classNames={calendarStyles}
						className="boost-ride-calendar"
						captionLayout="dropdown"
						reverseYears
						navLayout="after"
						formatters={{ formatYearDropdown: yearFormat }}
						month={month}
						onMonthChange={setMonth}
						selected={value}
						disabled={min ? [{ before: min }, { after: last }] : { after: last }}
						startMonth={min ?? FIRST_MONTH}
						endMonth={last}
						autoFocus
						onSelect={(day) => {
							if (day || !required) pick(day);
						}}
					/>
					<div className="boost-date-popover-footer">
						{last.getTime() === today.getTime() && (!min || min <= today) && (
							<button type="button" onClick={() => pick(today)}>
								오늘
							</button>
						)}
						{!required && value && (
							<button type="button" onClick={() => pick(undefined)}>
								날짜 지우기
							</button>
						)}
					</div>
				</Popover.Content>
			</Popover.Root>
		</span>
	);
}
