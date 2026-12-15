"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { SiteShell } from "@/app/_components/SiteHeader";
import { ArrowLeft, ArrowUp, Clock, MapPin, RefreshCw } from "lucide-react";
import { ACTIVITY_CHANGED, syncActivity } from "@/lib/sync";
import { storedActivity } from "@/lib/activity-storage";
import { dbUtils } from "@/lib/indexeddb";
import { stravaApi } from "@/lib/strava-api";
import { isIndoorRide, isRide } from "@/lib/equipment";
import { ActivityEquipment } from "./_components/ActivityEquipment";
import { RidingProfile } from "@/app/activity/[id]/_components/RidingProfile";
import { RouteMap } from "@/app/activity/[id]/_components/RouteMap";
import { formatStravaLocalDate } from "@/lib/strava-date";
import type { ActivityStreams, StravaActivity } from "@/types/strava";
import type { EventInfo, SummitPoi } from "@/app/activity/[id]/_lib/types";
import {
	fetchSummitsForTrack,
	findEventForActivity,
	streamsToTrackPoints,
} from "@/app/activity/[id]/_lib/poi-matching";

function StatChip({ children }: { children: React.ReactNode }) {
	return (
		<span className="inline-flex items-center gap-1 px-2.5 py-1 bg-gray-100 text-gray-700 rounded-full text-xs sm:text-sm font-medium">
			{children}
		</span>
	);
}

function formatTime(seconds: number): string {
	const h = Math.floor(seconds / 3600);
	const m = Math.floor((seconds % 3600) / 60);
	if (h === 0) return `${m}분`;
	if (m === 0) return `${h}시간`;
	return `${h}시간 ${m}분`;
}

export default function ActivityDetailPage() {
	const params = useParams();
	const router = useRouter();
	const id = Number(params.id);

	const [revision, setRevision] = useState(0);
	const [syncing, setSyncing] = useState(false);
	const [syncMessage, setSyncMessage] = useState<string | null>(null);
	const [activity, setActivity] = useState<StravaActivity | null>(null);
	const [streams, setStreams] = useState<ActivityStreams | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [streamsLoading, setStreamsLoading] = useState(true);
	const [highlightPosition, setHighlightPosition] = useState<[number, number] | null>(null);
	const [summits, setSummits] = useState<SummitPoi[]>([]);
	const [eventInfo, setEventInfo] = useState<EventInfo | null>(null);
	const [selectionBounds, setSelectionBounds] = useState<{ minLat: number; maxLat: number; minLng: number; maxLng: number; polyline: [number, number][] } | null>(null);

	useEffect(() => {
		const reload = (event: Event) => {
			if ((event as CustomEvent<number>).detail === id) setRevision((value) => value + 1);
		};
		window.addEventListener(ACTIVITY_CHANGED, reload);
		return () => window.removeEventListener(ACTIVITY_CHANGED, reload);
	}, [id]);

	async function handleResync() {
		setSyncing(true);
		setSyncMessage(null);
		try {
			await syncActivity(id, true);
			setSyncMessage("활동 정보를 업데이트했습니다.");
		} catch {
			setSyncMessage("재동기화에 실패했습니다. 로그인 상태와 Strava 연결을 확인하고 다시 시도해주세요.");
		} finally { setSyncing(false); }
	}

	useEffect(() => {
		setError(null);
		setStreams(null);
		setStreamsLoading(true);
		setSummits([]);
		setEventInfo(null);
		setSelectionBounds(null);
		setHighlightPosition(null);
		if (!id || isNaN(id)) {
			setError("잘못된 활동 ID입니다.");
			return;
		}

		let cancelled = false;

		async function loadPois(act: StravaActivity, s: ActivityStreams) {
			if (cancelled) return;
			const trackPoints = streamsToTrackPoints(s);
			const [summitData, eventData] = await Promise.all([
				fetchSummitsForTrack(trackPoints),
				findEventForActivity(act.name, act.start_date_local, trackPoints),
			]);
			if (cancelled) return;
			setSummits(summitData);
			setEventInfo(eventData);
		}

		async function load() {
			let activityLoaded = false;
			try {
				const act = await storedActivity(id);
				if (cancelled) return;
				if (!act) {
					setError("활동을 찾을 수 없습니다.");
					return;
				}
				setActivity(act);
				activityLoaded = true;

				// 캐시 확인: latlng가 있는 경우만 캐시 사용 (소프트 체크)
				const cached = await dbUtils.getStreams(id);
				if (cancelled) return;
				if (cached && cached.latlng && cached.latlng.length > 0) {
					setStreams(cached);
					setStreamsLoading(false);
					loadPois(act, cached);
					return;
				}

				const fetched = await stravaApi.getActivityStreams(id);
				if (cancelled) return;
				await dbUtils.saveStreams(fetched);
				setStreams(fetched);
				loadPois(act, fetched);
			} catch (err) {
				if (!cancelled) {
					console.error("활동 로드 실패:", err);
					if (activityLoaded) {
						setSyncMessage("경로·고도 데이터를 불러오지 못했습니다. 다시 동기화를 눌러 재시도해주세요.");
					} else {
						setError("활동 데이터를 불러오지 못했습니다. 페이지를 다시 열어주세요.");
					}
				}
			} finally {
				if (!cancelled) setStreamsLoading(false);
			}
		}

		load();
		return () => {
			cancelled = true;
		};
	}, [id, revision]);

	const polyline = streams?.latlng && streams.latlng.length > 0
		? streams.latlng
		: undefined;

	if (error) {
		return (
			<div className="min-h-screen bg-gray-50 flex items-center justify-center">
				<div className="text-center space-y-3">
					<p className="text-gray-600">{error}</p>
					<button
						type="button"
						onClick={() => router.back()}
						className="text-blue-600 hover:underline text-sm"
					>
						돌아가기
					</button>
				</div>
			</div>
		);
	}

	return (
		<SiteShell narrowBar={false}>
			<div className="min-h-screen bg-gray-50">
				{/* 헤더 */}
				<div className="bg-white shadow-sm sticky top-0 z-10">
					<div className="px-4 py-3 flex items-center gap-3">
						<button
							type="button"
							onClick={() => router.back()}
							className="p-1.5 rounded-md text-gray-600 hover:bg-gray-100 transition-colors"
							aria-label="뒤로가기"
						>
							<ArrowLeft className="size-5" />
						</button>
						<div className="flex-1 min-w-0">
							{activity ? (
								<>
									<h1 className="font-semibold text-gray-900 truncate">{activity.name}</h1>
									<p className="text-xs text-gray-500">
										{formatStravaLocalDate(activity.start_date_local)}
										{isIndoorRide(activity) && (
											<span className="ml-2 px-1.5 py-0.5 rounded bg-violet-100 text-violet-800 font-medium">
												실내
											</span>
										)}
									</p>
								</>
							) : (
								<div className="h-5 w-48 bg-gray-200 rounded animate-pulse" />
							)}
						</div>
						<button type="button" onClick={handleResync} disabled={!activity || syncing || streamsLoading}
							className="inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-sm text-blue-600 hover:bg-blue-50 disabled:opacity-50">
							<RefreshCw className={`size-4 ${syncing ? "animate-spin" : ""}`} />
							{syncing ? "업데이트 중..." : "다시 동기화"}
						</button>
					</div>
				</div>

				<div className="px-4 py-4 space-y-4">
					{syncMessage && <p role="status" className="text-sm text-gray-600">{syncMessage}</p>}
					{/* 요약 chips */}
					{activity && (
						<div className="flex flex-wrap gap-2">
							<StatChip>
								<MapPin className="size-3.5" />
								{(activity.distance / 1000).toFixed(1)} km
							</StatChip>
							{activity.total_elevation_gain != null && activity.total_elevation_gain > 0 && (
								<StatChip>
									<ArrowUp className="size-3.5 text-green-600" />
									{Math.round(activity.total_elevation_gain)} m
								</StatChip>
							)}
							<StatChip>
								<Clock className="size-3.5" />
								{formatTime(activity.moving_time)}
							</StatChip>
						</div>
					)}

					{activity && isRide(activity) && <ActivityEquipment key={activity.id} ride={activity} />}

					{/* 지도 */}
					<div className="rounded-lg overflow-hidden shadow" style={{ height: "40vh", minHeight: "220px" }}>
						<RouteMap
							width="100%"
							height="100%"
							polyline={polyline}
							highlightPosition={highlightPosition}
							summits={summits}
							eventInfo={eventInfo}
							selectionBounds={selectionBounds}
						/>
					</div>

					{/* 라이딩 프로필 */}
					{streamsLoading ? (
						<div className="bg-white rounded-lg shadow p-6 flex items-center justify-center h-64">
							<div className="text-center space-y-2">
								<div className="size-8 border-2 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
								<p className="text-sm text-gray-500">스트림 데이터 로딩 중...</p>
							</div>
						</div>
					) : activity && streams && streams.altitude.length > 0 ? (
						<RidingProfile
							activity={activity}
							streams={streams}
							onHoverPoint={setHighlightPosition}
							summits={summits}
							eventInfo={eventInfo}
							onSelectionChange={setSelectionBounds}
						/>
					) : activity && streams && streams.altitude.length === 0 ? (
						<div className="bg-white rounded-lg shadow p-6 text-center text-gray-500 text-sm">
							이 활동에는 고도 데이터가 없습니다.
						</div>
					) : null}
				</div>
			</div>
		</SiteShell>
	);
}
