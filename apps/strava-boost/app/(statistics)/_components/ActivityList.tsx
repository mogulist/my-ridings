"use client";

import { ArrowUp, Bike, ChevronRight, Clock, Gauge, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { type ActivitySortOrder, sortActivities } from "@/app/(statistics)/_lib/sort";
import { isIndoorRide } from "@/lib/equipment";
import { getSportTypeDisplayName } from "@/lib/sport-types";
import { formatStravaLocalDate } from "@/lib/strava-date";
import type { StravaActivity } from "@/types/strava";

const SORT_OPTIONS: { value: ActivitySortOrder; label: string }[] = [
	{ value: "date-desc", label: "최신 순" },
	{ value: "date-asc", label: "오래된 순" },
	{ value: "distance-desc", label: "거리 긴 순" },
	{ value: "duration-desc", label: "시간 긴 순" },
];

const formatTime = (seconds: number) => {
	const hours = Math.floor(seconds / 3600);
	const minutes = Math.floor((seconds % 3600) / 60);
	if (hours === 0) return `${minutes}분`;
	if (minutes === 0) return `${hours}시간`;
	return `${hours}시간 ${minutes}분`;
};

type ActivityListProps = {
	activities: StravaActivity[];
	/** True until the rides stored in this browser have been read once. */
	loading: boolean;
	gearNames: Map<string, string>;
	sortOrder: ActivitySortOrder;
	onSortChange: (order: ActivitySortOrder) => void;
	onResync: (id: number) => Promise<void>;
	syncDisabled?: boolean;
};

export function ActivityList({
	activities,
	loading,
	gearNames,
	sortOrder,
	onSortChange,
	onResync,
	syncDisabled = false,
}: ActivityListProps) {
	const [syncingId, setSyncingId] = useState<number | null>(null);
	const syncingRef = useRef(false);
	const [feedback, setFeedback] = useState<{ error: boolean; message: string } | null>(null);
	const sortedActivities = sortActivities(activities, sortOrder);

	async function handleResync(activity: StravaActivity) {
		if (syncingRef.current || syncDisabled) return;
		syncingRef.current = true;
		setSyncingId(activity.id);
		setFeedback(null);
		try {
			await onResync(activity.id);
			setFeedback({ error: false, message: `“${activity.name}” 활동을 업데이트했습니다.` });
		} catch {
			setFeedback({
				error: true,
				message: `“${activity.name}” 재동기화에 실패했습니다. 연결 상태를 확인하고 다시 시도해주세요.`,
			});
		} finally {
			syncingRef.current = false;
			setSyncingId(null);
		}
	}

	return (
		<div className="bg-white rounded-lg shadow p-4 sm:p-6">
			<div className="flex items-center justify-between gap-3 mb-4">
				<h2 className="text-lg sm:text-xl font-semibold">
					활동 목록{!loading && ` (${activities.length.toLocaleString("ko-KR")}개)`}
				</h2>
				<select
					value={sortOrder}
					onChange={(event) => onSortChange(event.target.value as ActivitySortOrder)}
					className="px-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white shrink-0"
					aria-label="활동 정렬"
				>
					{SORT_OPTIONS.map((option) => (
						<option key={option.value} value={option.value}>
							{option.label}
						</option>
					))}
				</select>
			</div>
			{feedback && (
				<p
					role={feedback.error ? "alert" : "status"}
					className={`mb-3 text-sm ${feedback.error ? "text-red-700" : "text-green-700"}`}
				>
					{feedback.message}
				</p>
			)}
			{loading ? (
				<div className="space-y-2" role="status" aria-busy="true">
					{[0, 1, 2, 3].map((item) => (
						<div key={item} className="border border-gray-200 rounded-lg p-4 animate-pulse">
							<div className="h-5 w-2/3 bg-gray-200 rounded mb-3" />
							<div className="h-3.5 w-1/2 bg-gray-100 rounded" />
						</div>
					))}
					<p className="pt-1 text-center text-sm text-gray-500">활동을 불러오고 있습니다.</p>
				</div>
			) : activities.length === 0 ? (
				<p className="text-gray-500 text-center py-8 text-sm sm:text-base">
					조건에 맞는 활동이 없습니다.
				</p>
			) : (
				<ul className="space-y-2 lg:max-h-[calc(100vh-28rem)] lg:overflow-y-auto">
					{sortedActivities.map((activity) => {
						const bike = activity.gear_id ? (gearNames.get(activity.gear_id) ?? "자전거") : null;
						const speed = (activity.average_speed * 3.6).toFixed(1);
						const elevation = activity.total_elevation_gain ?? 0;
						return (
							<li
								key={activity.id}
								className="group relative border border-gray-200 rounded-lg p-3 sm:p-4 hover:border-blue-200 hover:bg-blue-50/30 transition-colors"
							>
								<div className="flex items-start gap-2">
									<div className="flex-1 min-w-0">
										<h3 className="font-semibold text-base sm:text-lg break-words">
											{/* The link covers the whole card; the resync button sits above it. */}
											<Link
												href={`/activity/${activity.id}`}
												className="after:absolute after:inset-0 after:rounded-lg focus:outline-none focus-visible:after:ring-2 focus-visible:after:ring-blue-500"
											>
												{activity.name}
											</Link>
										</h3>
										<p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:text-sm text-gray-600">
											<span>{formatStravaLocalDate(activity.start_date_local)}</span>
											<span className="px-2 py-0.5 bg-blue-100 text-blue-800 rounded text-xs whitespace-nowrap">
												{getSportTypeDisplayName(activity.sport_type || activity.type)}
											</span>
											{isIndoorRide(activity) && (
												<span
													className="px-2 py-0.5 rounded bg-violet-100 text-violet-800 text-xs whitespace-nowrap"
													title="트레이너 또는 가상 라이딩"
												>
													실내
												</span>
											)}
											{bike && (
												<span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-gray-100 text-gray-700 text-xs">
													<Bike className="size-3.5 shrink-0" aria-hidden />
													{bike}
												</span>
											)}
										</p>
									</div>
									<button
										type="button"
										onClick={() => void handleResync(activity)}
										disabled={syncDisabled || syncingId !== null}
										aria-label={`${activity.name} 다시 동기화`}
										aria-busy={syncingId === activity.id}
										title="이 활동 다시 동기화"
										className="relative z-10 -mr-1 -mt-1 p-2 rounded-md text-gray-400 hover:text-blue-600 hover:bg-blue-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
									>
										<RefreshCw
											className={`size-4 ${syncingId === activity.id ? "animate-spin" : ""}`}
											aria-hidden
										/>
									</button>
								</div>
								<div className="mt-2.5 flex items-center gap-x-4 gap-y-1 flex-wrap text-sm tabular-nums text-gray-700">
									<strong className="text-base text-gray-900">
										{(activity.distance / 1000).toFixed(1)}
										<span className="ml-0.5 text-xs font-medium text-gray-500">km</span>
									</strong>
									{elevation > 0 && (
										<span className="inline-flex items-center gap-0.5 text-green-700">
											<ArrowUp className="size-3.5" aria-hidden />
											{Math.round(elevation).toLocaleString("ko-KR")}m
										</span>
									)}
									<span className="inline-flex items-center gap-1">
										<Clock className="size-3.5 text-gray-400" aria-hidden />
										{formatTime(activity.moving_time)}
									</span>
									<span className="inline-flex items-center gap-1">
										<Gauge className="size-3.5 text-gray-400" aria-hidden />
										{speed} km/h
									</span>
									<ChevronRight
										className="ml-auto size-4 text-gray-300 group-hover:text-blue-500"
										aria-hidden
									/>
								</div>
							</li>
						);
					})}
				</ul>
			)}
		</div>
	);
}
