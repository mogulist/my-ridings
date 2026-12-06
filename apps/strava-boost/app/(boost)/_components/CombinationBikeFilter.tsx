"use client";
import * as Popover from "@radix-ui/react-popover";
import { Check, ChevronDown, Star } from "lucide-react";
import type { Bike } from "@/lib/equipment";

type CombinationBikeFilterProps = {
	bikes: Bike[];
	selectedIds: string[];
	onChange: (ids: string[]) => void;
};

export function CombinationBikeFilter({
	bikes,
	selectedIds,
	onChange,
}: CombinationBikeFilterProps) {
	const favorites = bikes.filter((b) => b.favorite && !b.usedUntil);
	const selected = bikes.filter((b) => selectedIds.includes(b.id));
	const label =
		selected.length === 0
			? "모든 자전거"
			: selected.length === 1
				? selected[0].name
				: `자전거 ${selected.length}대`;
	function toggle(id: string) {
		const next = selectedIds.includes(id)
			? selectedIds.filter((item) => item !== id)
			: [...selectedIds, id];
		onChange(next);
	}
	return (
		<div className="boost-combination-filter">
			{favorites.length > 0 && (
				<fieldset className="boost-quick-bikes" aria-label="즐겨찾기 자전거 필터">
					{favorites.map((bike) => (
						<button
							type="button"
							className="boost-bike-chip"
							key={bike.id}
							aria-pressed={selectedIds.includes(bike.id)}
							onClick={() => toggle(bike.id)}
						>
							{selectedIds.includes(bike.id) ? (
								<Check size={14} aria-hidden="true" />
							) : (
								<Star size={14} aria-hidden="true" />
							)}
							<span>{bike.name}</span>
						</button>
					))}
				</fieldset>
			)}
			<div className="boost-bike-filter-select">
				<Popover.Root>
					<Popover.Trigger asChild>
						<button type="button" className="boost-secondary" aria-label={"자전거 필터 · " + label}>
							<span>{label}</span>
							<ChevronDown size={15} />
						</button>
					</Popover.Trigger>
					<Popover.Content
						align="end"
						sideOffset={6}
						collisionPadding={12}
						className="boost-bike-filter-options"
						aria-label="자전거 필터"
					>
						<label>
							<input type="checkbox" checked={!selectedIds.length} onChange={() => onChange([])} />
							모든 자전거
						</label>
						{bikes.map((bike) => (
							<label key={bike.id}>
								<input
									type="checkbox"
									checked={selectedIds.includes(bike.id)}
									onChange={() => toggle(bike.id)}
								/>
								{bike.name}
								{bike.usedUntil && " · 사용 종료"}
							</label>
						))}
					</Popover.Content>
				</Popover.Root>
			</div>
		</div>
	);
}
