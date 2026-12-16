"use client";

import { useQueryClient } from "@tanstack/react-query";
import { LogOut, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { RideTabs, SiteShell } from "@/app/_components/SiteHeader";
import { ActivityList } from "@/app/(statistics)/_components/ActivityList";
import { ActivitySearch } from "@/app/(statistics)/_components/ActivitySearch";
import { BikeYearTable } from "@/app/(statistics)/_components/BikeYearTable";
import { OverallStats } from "@/app/(statistics)/_components/OverallStats";
import { YearlyStats } from "@/app/(statistics)/_components/YearlyStats";
import { useAuth } from "@/app/(statistics)/_hooks/useAuth";
import {
	rideQueryKeys,
	useGarage,
	useGearNames,
	useLastSyncTime,
	useStoredActivities,
} from "@/app/(statistics)/_hooks/useRideData";
import { useRideSearchParams } from "@/app/(statistics)/_hooks/useRideSearchParams";
import {
	fieldValues,
	formatActivityQuery,
	matchesActivityQuery,
	parseActivityQuery,
	withFieldValues,
} from "@/app/(statistics)/_lib/activity-query";
import { calculateStats } from "@/app/(statistics)/_lib/stats";
import { getStravaLocalYear } from "@/lib/strava-date";
import type { SyncProgress } from "@/lib/sync";
import { ACTIVITY_CHANGED, syncActivities, syncActivity } from "@/lib/sync";

export default function Home() {
	const { isAuthenticated, isLoading, login, logout } = useAuth();
	const queryClient = useQueryClient();
	const [syncProgress, setSyncProgress] = useState<SyncProgress>({
		status: "idle",
		current: 0,
		total: null,
		message: "",
	});
	const [resyncingId, setResyncingId] = useState<number | null>(null);
	const isSyncBusy = syncProgress.status === "syncing" || resyncingId !== null;
	const activitiesQuery = useStoredActivities(isAuthenticated);
	const lastSyncQuery = useLastSyncTime(isAuthenticated);
	const allActivities = activitiesQuery.data ?? [];
	const lastSyncTime = lastSyncQuery.data ?? null;
	const activityCount = allActivities.length;
	const isSyncInfoLoaded = activitiesQuery.isSuccess && lastSyncQuery.isSuccess;
	const loadError = activitiesQuery.error ?? lastSyncQuery.error;
	const garageQuery = useGarage(isAuthenticated);
	const gearNames = useGearNames(allActivities, garageQuery.data);
	const {
		query,
		setQuery,
		years: selectedYears,
		toggleYear,
		clearYears,
		sort,
		setSort,
	} = useRideSearchParams();
	const [showSyncDialog, setShowSyncDialog] = useState(false);
	const [showStickyNav, setShowStickyNav] = useState(false);

	const loadSyncInfo = () =>
		Promise.all([
			queryClient.invalidateQueries({ queryKey: rideQueryKeys.activities }),
			queryClient.invalidateQueries({ queryKey: rideQueryKeys.lastSync }),
		]);

	useEffect(() => {
		if (!isAuthenticated) return;
		// Cached rides show at once; these refresh them in the background when something changed.
		const reload = () => {
			void queryClient.invalidateQueries({ queryKey: rideQueryKeys.activities });
			void queryClient.invalidateQueries({ queryKey: rideQueryKeys.lastSync });
		};
		window.addEventListener(ACTIVITY_CHANGED, reload);
		window.addEventListener("focus", reload);
		return () => {
			window.removeEventListener(ACTIVITY_CHANGED, reload);
			window.removeEventListener("focus", reload);
		};
	}, [isAuthenticated, queryClient]);

	// 동기화 제안 (최초 또는 24시간 경과)
	useEffect(() => {
		if (isAuthenticated && isSyncInfoLoaded) {
			if (!lastSyncTime) {
				// 최초 동기화 제안
				setShowSyncDialog(true);
			} else if (activityCount > 0) {
				// 24시간 경과 체크
				const hoursSinceLastSync = (Date.now() - lastSyncTime.getTime()) / (1000 * 60 * 60);
				if (hoursSinceLastSync >= 24) {
					setShowSyncDialog(true);
				}
			}
		}
	}, [isAuthenticated, isSyncInfoLoaded, lastSyncTime, activityCount]);

	// 스크롤 감지 - 모바일에서 sticky navigation 표시
	useEffect(() => {
		const handleScroll = () => {
			// 300px 이상 스크롤 시 sticky nav 표시
			setShowStickyNav(window.scrollY > 300);
		};

		window.addEventListener("scroll", handleScroll);
		return () => window.removeEventListener("scroll", handleScroll);
	}, []);

	const handleActivityResync = async (id: number) => {
		setResyncingId(id);
		try {
			await syncActivity(id, true);
		} finally {
			try {
				await loadSyncInfo();
			} finally {
				setResyncingId(null);
			}
		}
	};

	const handleSync = async (forceFullSync = false) => {
		try {
			setSyncProgress({
				status: "syncing",
				current: 0,
				total: null,
				message: forceFullSync ? "전체 동기화 시작..." : "동기화 시작...",
			});

			await syncActivities(
				{
					onProgress: (progress) => {
						setSyncProgress(progress);
					},
				},
				{ forceFullSync },
			);

			// 동기화 완료 후 정보 갱신
			await loadSyncInfo();
		} catch (error) {
			console.error("동기화 오류:", error);
			const message = error instanceof Error ? error.message : "동기화 중 오류가 발생했습니다.";
			setSyncProgress({ status: "error", current: 0, total: null, message, error: message });
		}
	};

	const formatDate = (date: Date | null): string => {
		if (!date) return "없음";
		return new Intl.DateTimeFormat("ko-KR", {
			year: "numeric",
			month: "long",
			day: "numeric",
			hour: "2-digit",
			minute: "2-digit",
		}).format(date);
	};

	// 섹션으로 스크롤
	const scrollToSection = (sectionId: string) => {
		const element = document.getElementById(sectionId);
		if (element) {
			// sticky nav의 높이만큼 offset을 추가하여 스크롤
			const yOffset = -120; // 헤더와 sticky nav 높이 + 여유 공간
			const y = element.getBoundingClientRect().top + window.pageYOffset + yOffset;
			window.scrollTo({ top: y, behavior: "smooth" });
		}
	};

	const parsedQuery = parseActivityQuery(query);
	const filteredActivities = allActivities.filter(
		(activity) =>
			matchesActivityQuery(activity, parsedQuery, { gearNames }) &&
			(selectedYears.length === 0 ||
				selectedYears.includes(getStravaLocalYear(activity.start_date_local))),
	);
	const stats = calculateStats(filteredActivities);
	// The per-bike table ignores the bike filter so every bike stays comparable.
	const selectedBikes = fieldValues(parsedQuery, "bike");
	const withoutBike = selectedBikes ? withFieldValues(parsedQuery, "bike", []) : parsedQuery;
	const bikeTableActivities = allActivities.filter(
		(activity) =>
			matchesActivityQuery(activity, withoutBike, { gearNames }) &&
			(selectedYears.length === 0 ||
				selectedYears.includes(getStravaLocalYear(activity.start_date_local))),
	);

	if (isLoading) {
		return (
			<div className="flex items-center justify-center min-h-screen">
				<div className="animate-spin rounded-full h-12 w-12 border-b-2 border-gray-900"></div>
			</div>
		);
	}

	if (!isAuthenticated) {
		return (
			<SiteShell active="statistics">
				<div className="flex items-center justify-center min-h-[calc(100svh-57px)] lg:min-h-svh p-4">
					<div className="text-center max-w-md w-full">
						<div className="flex flex-col items-center justify-center mb-6">
							<h1 className="text-3xl sm:text-4xl font-bold text-[#03B3FD]">Trace</h1>
							<span className="text-base text-gray-500 font-medium mt-1">스트라바 활동 통계</span>
						</div>
						<p className="text-gray-600 mb-8 text-sm sm:text-base">
							Strava 계정으로 로그인하여 라이딩 통계를 보고, 자전거별 부품 거리와 왁싱·정비 시기를
							관리하세요.
						</p>
						<button
							onClick={login}
							className="w-full sm:w-auto px-6 py-3 bg-orange-500 text-white rounded-lg hover:bg-orange-600 transition-colors font-semibold"
						>
							Strava로 로그인
						</button>
						{/* People arriving for parts and maintenance can try it before connecting Strava. */}
						<p className="mt-5 text-sm">
							<Link href="/demo" className="text-[#0377b8] underline underline-offset-4">
								로그인 없이 부품·정비 기록 둘러보기
							</Link>
						</p>
					</div>
				</div>
			</SiteShell>
		);
	}

	return (
		<SiteShell
			active="statistics"
			actions={
				<>
					<button
						type="button"
						onClick={() => handleSync(false)}
						disabled={isSyncBusy}
						className="trace-header-icon"
						title="최근 4주 동기화"
						aria-label="최근 4주 동기화"
					>
						<RefreshCw
							size={18}
							className={syncProgress.status === "syncing" ? "animate-spin" : ""}
						/>
					</button>
					<button
						type="button"
						onClick={logout}
						className="trace-header-icon"
						title="로그아웃"
						aria-label="로그아웃"
					>
						<LogOut size={18} />
					</button>
				</>
			}
		>
			<div className="container mx-auto p-4 sm:p-6 max-w-4xl lg:max-w-[1208px]">
				{/* Sticky Navigation Bar - 모바일 전용 */}
				{showStickyNav && (
					<div className="lg:hidden fixed top-14 left-0 right-0 z-30 bg-white border-b border-gray-200 shadow-md">
						<div className="flex items-center justify-around px-2 py-2 text-xs sm:text-sm">
							<button
								onClick={() => scrollToSection("filters")}
								className="flex flex-col items-center gap-0.5 px-2 py-1.5 hover:bg-gray-100 rounded-md touch-manipulation transition-colors"
							>
								<svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
									<path
										strokeLinecap="round"
										strokeLinejoin="round"
										strokeWidth={2}
										d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z"
									/>
								</svg>
								<span>필터</span>
							</button>
							<button
								onClick={() => scrollToSection("stats")}
								className="flex flex-col items-center gap-0.5 px-2 py-1.5 hover:bg-gray-100 rounded-md touch-manipulation transition-colors"
							>
								<svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
									<path
										strokeLinecap="round"
										strokeLinejoin="round"
										strokeWidth={2}
										d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
									/>
								</svg>
								<span>통계</span>
							</button>
							<button
								onClick={() => scrollToSection("yearly")}
								className="flex flex-col items-center gap-0.5 px-2 py-1.5 hover:bg-gray-100 rounded-md touch-manipulation transition-colors"
							>
								<svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
									<path
										strokeLinecap="round"
										strokeLinejoin="round"
										strokeWidth={2}
										d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
									/>
								</svg>
								<span>연도</span>
							</button>
							<button
								onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
								className="flex flex-col items-center gap-0.5 px-2 py-1.5 hover:bg-gray-100 rounded-md touch-manipulation transition-colors"
							>
								<svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
									<path
										strokeLinecap="round"
										strokeLinejoin="round"
										strokeWidth={2}
										d="M5 10l7-7m0 0l7 7m-7-7v18"
									/>
								</svg>
								<span>맨위</span>
							</button>
						</div>
					</div>
				)}

				<RideTabs current="statistics" />

				{/* 마지막 동기화 시점 */}
				<div className="text-xs text-gray-500 mb-4">
					<span>마지막 동기화: {formatDate(lastSyncTime)}</span>
					{!lastSyncTime && (
						<button
							onClick={() => handleSync(false)}
							disabled={isSyncBusy}
							className="ml-1 text-blue-600 hover:text-blue-800 hover:underline disabled:text-gray-400 disabled:no-underline"
						>
							(지금 동기화)
						</button>
					)}
					{activityCount > 0 && ` · ${activityCount}개 활동`}
					<div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
						<span>일반 동기화는 최근 4주(28일)의 활동을 갱신합니다.</span>
						<button
							type="button"
							onClick={() => handleSync(true)}
							disabled={isSyncBusy}
							className="text-blue-600 hover:text-blue-800 hover:underline disabled:text-gray-400 disabled:no-underline"
						>
							전체 다시 동기화
						</button>
					</div>
				</div>

				{/* 동기화 진행바 - 동기화 중일 때만 표시 */}
				{syncProgress.status === "syncing" && (
					<div className="bg-white rounded-lg shadow p-4 mb-4">
						<div className="flex items-center justify-between mb-2">
							<span className="text-sm text-gray-600">{syncProgress.message}</span>
							{syncProgress.total !== null && (
								<span className="text-sm text-gray-600">
									{syncProgress.current} / {syncProgress.total}
								</span>
							)}
						</div>
						{syncProgress.total !== null && (
							<div className="w-full bg-gray-200 rounded-full h-2">
								<div
									className="bg-blue-500 h-2 rounded-full transition-all duration-300"
									style={{
										width: `${(syncProgress.current / syncProgress.total) * 100}%`,
									}}
								></div>
							</div>
						)}
					</div>
				)}

				{/* 성공 메시지 */}
				{syncProgress.status === "success" && (
					<div className="bg-green-50 border border-green-200 rounded p-3 mb-4">
						<p className="text-sm text-green-800">{syncProgress.message}</p>
					</div>
				)}

				{/* 에러 메시지 */}
				{syncProgress.status === "error" && (
					<div className="bg-red-50 border border-red-200 rounded p-3 mb-4">
						<p className="text-sm text-red-800">{syncProgress.error}</p>
					</div>
				)}

				{/* 자동 동기화 제안 다이얼로그 */}
				{showSyncDialog && (
					<div
						role="dialog"
						aria-labelledby="sync-prompt-title"
						className="mb-4 bg-white rounded-lg shadow border border-blue-200 p-4 sm:flex sm:items-center sm:gap-4"
					>
						<div className="flex-1">
							<h3 id="sync-prompt-title" className="font-semibold">
								데이터 동기화
							</h3>
							<p className="text-sm text-gray-600 mt-1 sm:mt-0.5">
								{!lastSyncTime
									? "Strava 데이터를 동기화하여 통계를 확인하시겠습니까?"
									: "마지막 동기화 이후 24시간이 지났습니다. 새로운 활동을 가져오시겠습니까?"}
							</p>
						</div>
						<div className="flex gap-2 justify-end mt-3 sm:mt-0 shrink-0">
							<button
								onClick={() => setShowSyncDialog(false)}
								className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded transition-colors"
							>
								나중에
							</button>
							<button
								onClick={() => {
									setShowSyncDialog(false);
									handleSync(false);
								}}
								className="px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600 transition-colors"
							>
								동기화
							</button>
						</div>
					</div>
				)}

				{loadError && (
					<div role="alert" className="bg-red-50 border border-red-200 rounded p-3 mb-4">
						<p className="text-sm text-red-800">
							{loadError instanceof Error ? loadError.message : "활동을 불러오지 못했습니다."}
						</p>
					</div>
				)}

				{/* 검색 */}
				<div id="filters" className="mb-4 sm:mb-6">
					<ActivitySearch
						activities={allActivities}
						gearNames={gearNames}
						query={query}
						onQueryChange={setQuery}
					/>
				</div>

				{/* 전체 통계 - 전체 너비 */}
				<div id="stats" className="mb-4 sm:mb-6">
					<OverallStats stats={stats} />
				</div>

				<div id="bikes" className="mb-4 sm:mb-6">
					<BikeYearTable
						activities={bikeTableActivities}
						gearNames={gearNames}
						selectedBikes={selectedBikes}
						onSelectBike={(name) => {
							// Searches with OR cannot be edited as one list; leave them to the search box.
							if (!selectedBikes) return;
							setQuery(
								formatActivityQuery(withFieldValues(parsedQuery, "bike", name ? [name] : [])),
							);
						}}
					/>
				</div>

				{/* 연도별 통계 및 활동 목록 - 데스크탑에서 2컬럼 레이아웃 */}
				<div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
					{/* 연도별 통계 */}
					<div id="yearly" className="lg:col-span-1">
						<YearlyStats
							stats={stats}
							selectedYears={selectedYears}
							onYearSelect={toggleYear}
							onClearSelection={clearYears}
						/>
					</div>

					{/* 활동 목록 */}
					<div className="lg:col-span-2">
						<ActivityList
							activities={filteredActivities}
							loading={!isSyncInfoLoaded && !loadError}
							gearNames={gearNames}
							sortOrder={sort}
							onSortChange={setSort}
							onResync={handleActivityResync}
							syncDisabled={isSyncBusy}
						/>
					</div>
				</div>
			</div>
		</SiteShell>
	);
}
