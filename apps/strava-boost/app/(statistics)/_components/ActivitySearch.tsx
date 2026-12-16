"use client";

import { ChevronDown, Search, SlidersHorizontal, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
	allRidesValue,
	fieldValues,
	formatActivityQuery,
	parseActivityQuery,
	type QueryKey,
	withFieldValues,
} from "@/app/(statistics)/_lib/activity-query";
import { getSportTypeDisplayName } from "@/lib/sport-types";
import type { StravaActivity } from "@/types/strava";

type MultiSelectOption = {
	value: string;
	label: string;
};

type MultiSelectProps = {
	options: MultiSelectOption[];
	selectedValues: string[];
	onChange: (values: string[]) => void;
	placeholder: string;
	disabled?: boolean;
};

function MultiSelect({
	options,
	selectedValues,
	onChange,
	placeholder,
	disabled = false,
}: MultiSelectProps) {
	const [isOpen, setIsOpen] = useState(false);
	const [hoveredOption, setHoveredOption] = useState<string | null>(null);
	const containerRef = useRef<HTMLDivElement>(null);

	useEffect(() => {
		const handleClickOutside = (event: MouseEvent) => {
			if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
				setIsOpen(false);
			}
		};

		if (isOpen) {
			document.addEventListener("mousedown", handleClickOutside);
		}

		return () => {
			document.removeEventListener("mousedown", handleClickOutside);
		};
	}, [isOpen]);

	// An empty selection means everything; it is shown with every box ticked, so a click must
	// untick that one option, as it looks, rather than keep only it.
	const allValues = options.map((option) => option.value);
	const toggleOption = (value: string) => {
		const current = selectedValues.length ? selectedValues : allValues;
		const next = current.includes(value) ? current.filter((v) => v !== value) : [...current, value];
		const everything = allValues.every((v) => next.includes(v));
		onChange(everything || next.length === 0 ? [] : next);
	};

	const selectOnly = (value: string) => {
		onChange([value]);
		setIsOpen(false);
	};

	const selectAll = () => {
		onChange([]);
		setIsOpen(false);
	};

	const displayText =
		selectedValues.length === 0
			? placeholder
			: selectedValues.length === 1
				? options.find((opt) => opt.value === selectedValues[0])?.label || selectedValues[0]
				: `${selectedValues.length}개 선택됨`;

	return (
		<div ref={containerRef} className="relative">
			<button
				type="button"
				onClick={() => !disabled && setIsOpen(!isOpen)}
				disabled={disabled}
				className="w-full px-4 py-3 sm:py-2 text-base sm:text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 touch-manipulation bg-white text-left flex items-center justify-between disabled:bg-gray-100 disabled:cursor-not-allowed"
			>
				<span className={selectedValues.length === 0 ? "text-gray-500" : ""}>{displayText}</span>
				<svg
					className={`w-5 h-5 transition-transform ${isOpen ? "transform rotate-180" : ""}`}
					fill="none"
					stroke="currentColor"
					viewBox="0 0 24 24"
				>
					<path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
				</svg>
			</button>

			{isOpen && !disabled && (
				<div className="absolute z-50 w-full mt-1 bg-white border border-gray-300 rounded-md shadow-lg max-h-60 overflow-auto">
					{options.length > 1 && (
						<button
							type="button"
							onClick={selectAll}
							className="w-full px-4 py-2 text-left text-sm text-blue-700 hover:bg-blue-50 border-b border-gray-100"
						>
							{selectedValues.length ? "모두 선택" : "모두 선택됨 · 항목을 누르면 빠집니다"}
						</button>
					)}
					{options.length === 0 ? (
						<div className="px-4 py-2 text-sm text-gray-500">옵션이 없습니다</div>
					) : (
						options.map((option) => {
							const isOnlyOneSelected = selectedValues.length === 1;
							const isThisOptionTheOnlySelected =
								isOnlyOneSelected && selectedValues[0] === option.value;
							const showAllButton = isThisOptionTheOnlySelected && hoveredOption === option.value;
							const showOnlyButton = !isThisOptionTheOnlySelected && hoveredOption === option.value;

							return (
								<div
									key={option.value}
									className="relative flex items-center px-4 py-2 hover:bg-gray-50 cursor-pointer group"
									onMouseEnter={() => setHoveredOption(option.value)}
									onMouseLeave={() => setHoveredOption(null)}
								>
									<label
										className="flex items-center flex-1 cursor-pointer"
										onClick={(e) => {
											e.preventDefault();
											toggleOption(option.value);
										}}
									>
										<input
											type="checkbox"
											checked={selectedValues.length === 0 || selectedValues.includes(option.value)}
											onChange={() => toggleOption(option.value)}
											className="w-4 h-4 text-blue-500 border-gray-300 rounded focus:ring-2 focus:ring-blue-500 mr-3"
											onClick={(e) => e.stopPropagation()}
										/>
										<span className="text-sm">{option.label}</span>
									</label>
									{showOnlyButton && (
										<button
											type="button"
											onClick={(e) => {
												e.stopPropagation();
												selectOnly(option.value);
											}}
											className="ml-2 px-2 py-1 text-xs text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded border border-blue-300 hover:border-blue-400 transition-colors"
										>
											이것만
										</button>
									)}
									{showAllButton && (
										<button
											type="button"
											onClick={(e) => {
												e.stopPropagation();
												selectAll();
											}}
											className="ml-2 px-2 py-1 text-xs text-green-600 hover:text-green-800 hover:bg-green-50 rounded border border-green-300 hover:border-green-400 transition-colors"
										>
											모두
										</button>
									)}
								</div>
							);
						})
					)}
				</div>
			)}
		</div>
	);
}

const examples = [
	{ text: "sport:rides", label: "라이딩만" },
	{ text: "sport:GravelRide", label: "세부 종목" },
	{ text: "bike:Aeroad", label: "자전거 이름" },
	{ text: "location:outdoor", label: "실외만" },
	{ text: "-location:indoor", label: "실내 제외" },
	{ text: "distance:>100", label: "100km 넘게" },
	{ text: "year:2024..2025", label: "기간" },
	{ text: "bike:none", label: "자전거 미지정" },
	{ text: "sport:Ride,VirtualRide", label: "쉼표는 또는" },
	{ text: "OR", label: "조건 묶음 사이" },
];

const unique = (values: (string | null | undefined)[]) =>
	[...new Set(values.filter((value): value is string => Boolean(value)))].sort();

type ActivitySearchProps = {
	activities: StravaActivity[];
	gearNames: Map<string, string>;
	query: string;
	onQueryChange: (query: string) => void;
};

/**
 * One search line in the style of GitHub's issue filter, plus a panel of plain controls
 * for people who would rather pick than type. Both edit the same query text.
 */
export function ActivitySearch({
	activities,
	gearNames,
	query,
	onQueryChange,
}: ActivitySearchProps) {
	const [panelOpen, setPanelOpen] = useState(false);
	const input = useRef<HTMLInputElement>(null);
	const parsed = parseActivityQuery(query);
	const fieldCount = parsed.flat().filter((term) => term.kind === "field").length;

	const bikeNames = unique(
		activities.map((activity) => activity.gear_id && gearNames.get(activity.gear_id)),
	);
	const controls: { key: QueryKey; label: string; options: { value: string; label: string }[] }[] =
		[
			{
				key: "sport",
				label: "종목",
				options: [
					{ value: allRidesValue, label: "모든 라이딩" },
					...unique(activities.map((activity) => activity.sport_type || activity.type)).map(
						(sport) => ({ value: sport, label: getSportTypeDisplayName(sport) }),
					),
				],
			},
			{
				key: "bike",
				label: "자전거",
				options: bikeNames.map((name) => ({ value: name, label: name })),
			},
			{
				key: "location",
				label: "위치",
				options: [
					{ value: "outdoor", label: "실외" },
					{ value: "indoor", label: "실내" },
				],
			},
			{
				key: "trainer",
				label: "트레이너·기기",
				options: unique(activities.map((activity) => activity.device_name)).map((name) => ({
					value: name,
					label: name,
				})),
			},
		];

	const sportValues = fieldValues(parsed, "sport");
	const ridesOnly = Boolean(sportValues?.includes(allRidesValue));

	function insert(text: string) {
		const base = query.trim();
		onQueryChange(base ? `${base} ${text}` : text);
		input.current?.focus();
	}

	return (
		<div className="bg-white rounded-lg shadow">
			<search>
				<form
					className="flex items-center gap-2 p-3 sm:p-4"
					onSubmit={(event) => {
						event.preventDefault();
						onQueryChange(formatActivityQuery(parsed));
					}}
				>
					<label className="relative flex-1 min-w-0">
						<span className="sr-only">라이딩 검색</span>
						<Search
							className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-gray-400"
							aria-hidden
						/>
						<input
							ref={input}
							type="search"
							value={query}
							onChange={(event) => onQueryChange(event.target.value)}
							placeholder="이름, 또는 sport:rides bike:Aeroad distance:>100"
							autoComplete="off"
							spellCheck={false}
							className="w-full h-11 sm:h-10 pl-9 pr-9 text-base sm:text-sm font-mono border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 [&::-webkit-search-cancel-button]:hidden"
						/>
						{query && (
							<button
								type="button"
								onClick={() => onQueryChange("")}
								className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1.5 rounded text-gray-400 hover:text-gray-700 hover:bg-gray-100"
								aria-label="검색어 지우기"
							>
								<X className="size-4" />
							</button>
						)}
					</label>
					<button
						type="button"
						aria-pressed={ridesOnly}
						disabled={!sportValues}
						title="러닝 등 다른 운동을 빼고 자전거 라이딩만 봅니다"
						onClick={() =>
							onQueryChange(
								formatActivityQuery(
									withFieldValues(parsed, "sport", ridesOnly ? [] : [allRidesValue]),
								),
							)
						}
						className="h-11 sm:h-10 px-3 text-sm font-medium border rounded-md shrink-0 border-gray-300 text-gray-700 hover:bg-gray-50 aria-pressed:bg-blue-600 aria-pressed:border-blue-600 aria-pressed:text-white disabled:opacity-50"
					>
						라이딩만
					</button>
					<button
						type="button"
						onClick={() => setPanelOpen((open) => !open)}
						aria-expanded={panelOpen}
						aria-controls="activity-filter-panel"
						className="inline-flex items-center gap-1.5 h-11 sm:h-10 px-3 text-sm font-medium text-gray-700 border border-gray-300 rounded-md hover:bg-gray-50 shrink-0"
					>
						<SlidersHorizontal className="size-4" aria-hidden />
						<span className="hidden sm:inline">필터</span>
						{fieldCount > 0 && (
							<span className="min-w-5 px-1.5 rounded-full bg-blue-600 text-white text-xs leading-5 text-center">
								{fieldCount}
							</span>
						)}
						<ChevronDown
							className={`size-4 transition-transform ${panelOpen ? "rotate-180" : ""}`}
							aria-hidden
						/>
					</button>
				</form>
			</search>
			{panelOpen && (
				<div id="activity-filter-panel" className="border-t border-gray-200 p-3 sm:p-4 space-y-4">
					<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
						{controls.map(({ key, label, options }) => {
							const values = fieldValues(parsed, key);
							return (
								<div key={key}>
									<p className="block text-sm font-medium text-gray-700 mb-1.5">{label}</p>
									<MultiSelect
										options={options}
										selectedValues={values ?? []}
										onChange={(next) =>
											onQueryChange(formatActivityQuery(withFieldValues(parsed, key, next)))
										}
										placeholder={
											values ? (options.length ? "전체" : "정보 없음") : "검색어에서 편집"
										}
										disabled={!values || options.length === 0}
									/>
								</div>
							);
						})}
					</div>
					{parsed.length > 1 && (
						<p className="text-xs text-gray-500">
							OR가 들어간 검색은 위 입력란에서 직접 고쳐 주세요.
						</p>
					)}
					<div>
						<p className="text-xs font-medium text-gray-500 mb-1.5">
							검색어로 쓰기 · 누르면 입력란에 붙습니다
						</p>
						<div className="flex flex-wrap gap-1.5">
							{examples.map((example) => (
								<button
									key={example.text}
									type="button"
									onClick={() => insert(example.text)}
									className="inline-flex items-baseline gap-1.5 px-2 py-1 rounded-md border border-gray-200 bg-gray-50 hover:bg-blue-50 hover:border-blue-200 text-xs"
								>
									<code className="font-mono text-gray-900">{example.text}</code>
									<span className="text-gray-500">{example.label}</span>
								</button>
							))}
						</div>
						<p className="mt-2 text-xs text-gray-500">
							띄어 쓴 조건은 모두 만족해야 하고(AND), 쉼표나 OR는 둘 중 하나(OR), 앞의 -는
							제외입니다.
						</p>
					</div>
				</div>
			)}
		</div>
	);
}
