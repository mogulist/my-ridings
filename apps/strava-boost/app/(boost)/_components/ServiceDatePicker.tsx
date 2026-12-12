"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { ko } from "react-day-picker/locale/ko";
import calendarStyles from "react-day-picker/style.module.css";
import "./ride-date-range.css";

const DayPicker = dynamic(() => import("react-day-picker").then((module) => module.DayPicker));

export function todayAtMidnight() {
	const today = new Date();
	today.setHours(0, 0, 0, 0);
	return today;
}

type ServiceDatePickerProps = {
	value: Date | undefined;
	onChange: (day: Date | undefined) => void;
	required?: boolean;
};

export function ServiceDatePicker({ value, onChange, required }: ServiceDatePickerProps) {
	const today = todayAtMidnight();
	const [month, setMonth] = useState(value ?? today);
	return (
		<div>
			<button
				type="button"
				className="boost-text"
				onClick={() => {
					setMonth(today);
					onChange(today);
				}}
			>
				오늘
			</button>
			<DayPicker
				mode="single"
				locale={ko}
				classNames={calendarStyles}
				className="boost-ride-calendar"
				month={month}
				onMonthChange={setMonth}
				selected={value}
				disabled={{ after: today }}
				endMonth={today}
				onSelect={(day) => {
					if (day || !required) onChange(day);
				}}
			/>
		</div>
	);
}
