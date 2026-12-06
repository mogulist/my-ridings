import type { Preset } from "@/lib/equipment";

export type Usage = Pick<Preset, "usedFrom" | "usedUntil" | "estimated" | "note">;

export function sameUsage(a: Usage, b: Usage) {
	return (
		(a.usedFrom ?? "") === (b.usedFrom ?? "") &&
		(a.usedUntil ?? "") === (b.usedUntil ?? "") &&
		(a.estimated ?? false) === (b.estimated ?? false) &&
		(a.note ?? "") === (b.note ?? "")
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
				<label className="boost-field">
					시작일 · 연-월-일
					<input
						aria-label="조합 사용 시작일"
						disabled={busy}
						placeholder="YYYY-MM-DD"
						pattern="\d{4}-\d{2}-\d{2}"
						value={usage.usedFrom ?? ""}
						onChange={(event) => onChange({ ...usage, usedFrom: event.target.value || null })}
					/>
				</label>
				<label className="boost-field">
					종료일 · 비우면 현재
					<input
						aria-label="조합 사용 종료일"
						disabled={busy}
						placeholder="YYYY-MM-DD"
						pattern="\d{4}-\d{2}-\d{2}"
						value={usage.usedUntil ?? ""}
						onChange={(event) => onChange({ ...usage, usedUntil: event.target.value || null })}
					/>
				</label>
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
