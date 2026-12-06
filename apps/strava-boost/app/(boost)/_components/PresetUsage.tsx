import * as Popover from "@radix-ui/react-popover";
import { CalendarDays, Pencil } from "lucide-react";
import dynamic from "next/dynamic";
import { useId, useState } from "react";
import { ko } from "react-day-picker/locale/ko";
import calendarStyles from "react-day-picker/style.module.css";
import { type Preset, validatePresetUsage } from "@/lib/equipment";
import { localDateTime } from "../_lib/local-date-time";
import "./ride-date-range.css";
import { Modal, ModalActions } from "./Modal";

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
				</Popover.Root>
			</div>
		</div>
	);
}

export function usagePeriodLabel(usage: Usage) {
	if (!usage.usedFrom && !usage.usedUntil) return "사용 기간 없음";
	return `${usage.usedFrom || "시작일 미상"} ~ ${usage.usedUntil || "현재"}${usage.estimated ? " (추정)" : ""}`;
}

type PresetUsageEditorProps = {
	usage: Usage;
	busy: boolean;
	onChange: (usage: Usage) => void;
};

export function PresetUsageEditor({ usage, busy, onChange }: PresetUsageEditorProps) {
	const [draft, setDraft] = useState<Usage | null>(null);
	const [error, setError] = useState("");

	return (
		<>
			<button
				type="button"
				className="boost-text boost-usage-summary"
				disabled={busy}
				aria-label={`사용 기간 편집, ${usagePeriodLabel(usage)}`}
				onClick={() => {
					setError("");
					setDraft(usage);
				}}
			>
				{usagePeriodLabel(usage)} <Pencil size={13} aria-hidden="true" />
			</button>
			{draft && (
				<Modal
					title="사용 기간"
					busy={busy}
					close={() => setDraft(null)}
					hasChanges={!sameUsage(usage, draft)}
				>
					<div className="boost-form boost-usage-form">
						<UsageFields usage={draft} busy={busy} onChange={setDraft} />
						{error && (
							<p role="alert" className="boost-error">
								{error}
							</p>
						)}
						<ModalActions busy={busy}>
							<button
								type="button"
								className="boost-primary"
								disabled={busy}
								onClick={() => {
									try {
										validatePresetUsage(draft);
									} catch (cause) {
										setError(cause instanceof Error ? cause.message : "사용 기간을 확인해 주세요.");
										return;
									}
									onChange(draft);
									setDraft(null);
								}}
							>
								적용
							</button>
						</ModalActions>
					</div>
				</Modal>
			)}
		</>
	);
}

function UsageFields({ usage, busy, onChange }: PresetUsageEditorProps) {
	return (
		<>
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
		</>
	);
}
