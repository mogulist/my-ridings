import * as Popover from "@radix-ui/react-popover";
import { CalendarDays } from "lucide-react";
import dynamic from "next/dynamic";
import { useId, useState } from "react";
import { ko } from "react-day-picker/locale/ko";
import calendarStyles from "react-day-picker/style.module.css";
import type { Preset } from "@/lib/equipment";
import { localDateTime } from "../_lib/local-date-time";
import "./ride-date-range.css";

export type Usage = Pick<Preset, "usedFrom" | "usedUntil" | "estimated" | "note">;

export function sameUsage(a: Usage, b: Usage) {
	return (
		(a.usedFrom ?? "") === (b.usedFrom ?? "") &&
		(a.usedUntil ?? "") === (b.usedUntil ?? "") &&
		(a.estimated ?? false) === (b.estimated ?? false) &&
		(a.note ?? "") === (b.note ?? "")
	);
}

const DayPicker = dynamic(() => import("react-day-picker").then((module) => module.DayPicker), {
	loading: () => <p className="boost-calendar-loading">달력을 불러오고 있습니다.</p>,
});

type UsageDateFieldProps = {
	label: string;
	value?: string | null;
	busy: boolean;
	onChange: (date: string | null) => void;
};

function UsageDateField({ label, value, busy, onChange }: UsageDateFieldProps) {
	const id = useId();
	const [open, setOpen] = useState(false);
	const date = value ? new Date(`${value}T00:00:00`) : undefined;
	const selected =
		date && Number.isFinite(date.getTime()) && localDateTime(date).slice(0, 10) === value
			? date
			: undefined;
	const year = new Date().getFullYear();
	const calendarLabel = `${label} 달력`;

	return (
		<div className="boost-field">
			<label htmlFor={id}>{label === "종료일" ? "종료일 · 비우면 현재" : label}</label>
			<div className="boost-usage-date-input">
				<input
					id={id}
					aria-label={`조합 사용 ${label}`}
					disabled={busy}
					placeholder="YYYY-MM-DD"
					value={value ?? ""}
					onChange={(event) => onChange(event.target.value || null)}
				/>
				<Popover.Root open={open} onOpenChange={setOpen}>
					<Popover.Trigger asChild>
						<button
							type="button"
							className="boost-icon"
							disabled={busy}
							aria-label={calendarLabel}
							title={calendarLabel}
						>
							<CalendarDays size={18} aria-hidden="true" />
						</button>
					</Popover.Trigger>
					<Popover.Portal>
						<Popover.Content
							className="boost-date-popover"
							aria-label={calendarLabel}
							align="end"
							sideOffset={8}
							collisionPadding={12}
						>
							<DayPicker
								mode="single"
								selected={selected}
								defaultMonth={selected}
								startMonth={new Date(Math.min(year - 100, selected?.getFullYear() ?? year), 0)}
								endMonth={new Date(Math.max(year + 10, selected?.getFullYear() ?? year), 11)}
								locale={ko}
								className="boost-ride-calendar"
								classNames={calendarStyles}
								captionLayout="dropdown"
								navLayout="after"
								autoFocus
								onSelect={(day) => {
									onChange(day ? localDateTime(day).slice(0, 10) : null);
									setOpen(false);
								}}
							/>
							<div className="boost-date-popover-footer">
								<button
									type="button"
									disabled={!value}
									onClick={() => {
										onChange(null);
										setOpen(false);
									}}
								>
									{label} 해제
								</button>
							</div>
						</Popover.Content>
					</Popover.Portal>
				</Popover.Root>
			</div>
		</div>
	);
}

type PresetUsageFieldsProps = {
	usage: Usage;
	busy: boolean;
	onChange: (usage: Usage) => void;
};

export function PresetUsageFields({ usage, busy, onChange }: PresetUsageFieldsProps) {
	return (
		<section className="boost-form boost-usage-form" aria-label="사용 기간">
			<h3>사용 기간</h3>
			<div className="boost-form-grid">
				<UsageDateField
					label="시작일"
					value={usage.usedFrom}
					busy={busy}
					onChange={(usedFrom) => onChange({ ...usage, usedFrom })}
				/>
				<UsageDateField
					label="종료일"
					value={usage.usedUntil}
					busy={busy}
					onChange={(usedUntil) => onChange({ ...usage, usedUntil })}
				/>
			</div>
			<label className="boost-favorite-field">
				<input
					type="checkbox"
					disabled={busy}
					checked={usage.estimated ?? false}
					onChange={(event) => onChange({ ...usage, estimated: event.target.checked })}
				/>
				일부 날짜 추정
			</label>
			<label className="boost-field">
				근거·메모
				<textarea
					disabled={busy}
					rows={4}
					maxLength={4000}
					value={usage.note ?? ""}
					onChange={(event) => onChange({ ...usage, note: event.target.value })}
					placeholder="날짜 근거, 다시 사용한 시점 등을 자유롭게 기록하세요"
				/>
			</label>
		</section>
	);
}
