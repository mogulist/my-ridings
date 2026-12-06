"use client";
import { Bike as BikeIcon, LogOut, RefreshCw } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { SiteNavigation } from "@/app/_components/SiteNavigation";
import { boostRequest, type CloudSession, cloudSession } from "@/app/(boost)/_lib/boost-client";
import {
	bikeChoices,
	emptyGarage,
	type Garage,
	isRide,
	preferredBikeId,
	validateGarage,
} from "@/lib/equipment";
import { getGearInfos } from "@/lib/gear-cache";
import { dbUtils } from "@/lib/indexeddb";
import { clearAuth, getAuthUrl } from "@/lib/strava-auth";
import { ACTIVITY_CHANGED, getStoredActivities, syncActivities } from "@/lib/sync";
import type { StravaActivity } from "@/types/strava";
import { BikeForm, PartForm } from "./EquipmentForms";
import { SaveErrorContext } from "./Modal";

import "./boost.css";

import { WorkspaceContext } from "./WorkspaceContext";

function readFavoriteBikeId(owner: number | "demo") {
	try {
		return localStorage.getItem(favoriteBikeKey(owner));
	} catch {
		return null;
	}
}

function favoriteBikeKey(owner: number | "demo") {
	return `trace:equipment:${owner}:favorite-bike`;
}

export function BoostApp({
	demo = false,
	initialData,
	children,
}: {
	demo?: boolean;
	children: ReactNode;
	initialData?: { garage: Garage; activities: StravaActivity[] };
}) {
	const [session, setSession] = useState<CloudSession | null>(
		demo ? { configured: true, athleteId: 1 } : null,
	);
	const [garage, setGarage] = useState<Garage>(() => initialData?.garage ?? emptyGarage());
	const [activities, setActivities] = useState<StravaActivity[]>(
		() => initialData?.activities ?? [],
	);
	const [revision, setRevision] = useState(0);
	const pathname = usePathname();
	const base = demo ? "/demo" : "";
	const relative = pathname.slice(base.length);
	const area = relative.startsWith("/rides")
		? "statistics"
		: relative.startsWith("/equipment")
			? "equipment"
			: "maintenance";
	const [bikeId, setBikeId] = useState(() =>
		initialData ? preferredBikeId(initialData.garage, initialData.activities) : "",
	);
	const [error, setError] = useState("");
	const [message, setMessage] = useState("");
	const [loading, setLoading] = useState(!demo);
	const [busy, setBusy] = useState(false);
	const [syncing, setSyncing] = useState(false);
	const [modal, setModal] = useState<"bike" | "part" | null>(null);
	const [partId, setPartId] = useState<string | undefined>();
	const [editingBike, setEditingBike] = useState<string | undefined>();
	const saving = useRef(false);
	const dirty = useRef(false);
	const setDirty = useCallback((value: boolean) => {
		dirty.current = value;
	}, []);
	const choices = bikeChoices(garage, activities);
	const favoriteBikes = choices.current.filter((bike) => bike.favorite);
	const favoriteBikeOwner = demo ? "demo" : session?.athleteId;

	useEffect(() => {
		if (area === "maintenance") dirty.current = false;
	}, [area]);

	useEffect(() => {
		if (!message || syncing || busy) return;
		const timeout = window.setTimeout(() => setMessage(""), 4000);
		return () => window.clearTimeout(timeout);
	}, [message, syncing, busy]);
	const load = useCallback(async () => {
		if (demo) return;
		const s = await cloudSession();
		setSession(s);
		if (!s.athleteId) {
			setGarage(emptyGarage());
			setActivities([]);
			setBikeId("");
			return;
		}
		const [data, rides] = await Promise.all([
			boostRequest<{ garage: Garage; revision: number }>("garage"),
			getStoredActivities(),
		]);
		setGarage(data.garage);
		setRevision(data.revision);
		setActivities(rides);
		const rememberedId = readFavoriteBikeId(s.athleteId);
		const rememberedFavorite = data.garage.bikes.find(
			(bike) => bike.id === rememberedId && bike.favorite && !bike.usedUntil,
		);
		setBikeId((id) => preferredBikeId(data.garage, rides, id || rememberedFavorite?.id));
	}, [demo]);
	useEffect(() => {
		if (new URL(window.location.href).searchParams.get("auth") === "failed")
			setError("Strava 연결에 실패했습니다. 활동 조회 권한을 허용한 뒤 다시 연결해 주세요.");
	}, []);
	useEffect(() => {
		let active = true;
		if (!demo)
			load()
				.catch((e) => {
					if (active) setError(e.message);
				})
				.finally(() => {
					if (active) setLoading(false);
				});
		return () => {
			active = false;
		};
	}, [demo, load]);
	useEffect(() => {
		const refresh = () => {
			if (
				document.visibilityState === "visible" &&
				!saving.current &&
				!dirty.current &&
				!syncing &&
				!document.querySelector("dialog[open]")
			)
				load().catch((e) => setError(e.message));
		};
		window.addEventListener("focus", refresh);
		document.addEventListener("visibilitychange", refresh);
		return () => {
			window.removeEventListener("focus", refresh);
			document.removeEventListener("visibilitychange", refresh);
		};
	}, [load, syncing]);
	useEffect(() => {
		const changed = () => {
			if (!dirty.current && !saving.current && !syncing && !document.querySelector("dialog[open]"))
				load().catch((e) => setError(e.message));
			else setMessage("활동이 갱신되었습니다. 조합을 저장한 뒤 최신 기록을 불러와 주세요.");
		};
		window.addEventListener(ACTIVITY_CHANGED, changed);
		return () => window.removeEventListener(ACTIVITY_CHANGED, changed);
	}, [load, syncing]);

	useEffect(() => {
		const warn = (event: BeforeUnloadEvent) => {
			if (dirty.current) {
				event.preventDefault();
				event.returnValue = "";
			}
		};
		window.addEventListener("beforeunload", warn);
		return () => window.removeEventListener("beforeunload", warn);
	}, []);
	async function save(next: Garage) {
		if (saving.current) return false;
		try {
			validateGarage(next);
			saving.current = true;
			setBusy(true);
			setError("");
			if (!demo) {
				const result = await boostRequest<{ revision: number }>("garage", {
					method: "PUT",
					body: JSON.stringify({ garage: next, revision }),
				});
				setRevision(result.revision);
			}
			setGarage(next);
			setMessage(
				demo
					? "체험 화면에 반영했습니다. 실제 데이터는 변경하지 않습니다."
					: "변경 사항을 저장했습니다.",
			);
			setBikeId((id) => preferredBikeId(next, activities, id));
			return true;
		} catch (e) {
			setError(e instanceof Error ? e.message : "저장하지 못했습니다.");
			return false;
		} finally {
			saving.current = false;
			setBusy(false);
		}
	}
	async function sync() {
		if (syncing || busy) return;
		if (
			dirty.current &&
			!window.confirm("적용하지 않은 조합이 있습니다. 동기화하며 다시 불러올까요?")
		)
			return;
		setSyncing(true);
		setError("");
		try {
			if (demo) {
				setMessage("체험 화면입니다. 실제 Strava 동기화는 로그인 후 사용할 수 있습니다.");
				return;
			}

			const result = await syncActivities({
				onProgress: (progress) => setMessage(progress.message),
			});
			const synced = await getStoredActivities();
			const existing = await boostRequest<{ garage: Garage; revision: number }>("garage");
			const gearIds = [
				...new Set(
					synced
						.filter(isRide)
						.map((a) => a.gear_id)
						.filter((id): id is string => Boolean(id)),
				),
			];
			const missing = gearIds.filter(
				(id) => !existing.garage.bikes.some((b) => b.stravaGearId === id),
			);
			if (missing.length) {
				const infos = await getGearInfos(missing);
				const next = {
					...existing.garage,
					bikes: [
						...existing.garage.bikes,
						...missing.map((id) => ({
							id: crypto.randomUUID(),
							name: infos.get(id)?.name ?? "이름을 지정할 자전거",
							stravaGearId: id,
						})),
					],
				};
				await boostRequest("garage", {
					method: "PUT",
					body: JSON.stringify({ garage: next, revision: existing.revision }),
				});
			}
			await load();
			setMessage(`${result.count}개 활동을 동기화했습니다.`);
		} catch (e) {
			setError(e instanceof Error ? e.message : "동기화에 실패했습니다.");
		} finally {
			setSyncing(false);
		}
	}
	function selectCombinationBike(id: string) {
		// Explicit bike links use their URL. Keep the default on the last current favorite.
		if (!favoriteBikes.length || favoriteBikes.some((bike) => bike.id === id)) setBikeId(id);

		if (!favoriteBikeOwner || !favoriteBikes.some((bike) => bike.id === id)) return;
		try {
			localStorage.setItem(favoriteBikeKey(favoriteBikeOwner), id);
		} catch {
			/* Selecting a bike still works when browser storage is unavailable. */
		}
	}

	async function logout() {
		if (!demo) {
			await clearAuth();
			await dbUtils.clearTokens();
			await dbUtils.clearActivities();
		}
		window.location.href = "/";
	}
	function editPart(id?: string) {
		setPartId(id);
		setModal("part");
	}
	return (
		<SaveErrorContext.Provider value={error}>
			<div className="boost-app">
				<header className="boost-header">
					<Link
						href="/"
						onClick={(event) => {
							if (
								dirty.current &&
								!window.confirm("적용하지 않은 조합을 버리고 홈으로 돌아갈까요?")
							)
								event.preventDefault();
						}}
						className="boost-logo"
						aria-label="Trace 홈"
					>
						Trace<span>스트라바 활동 통계</span>
					</Link>
					<div className="boost-header-actions">
						{demo ? (
							<Link href="/" className="boost-text">
								체험 종료
							</Link>
						) : session?.athleteId ? (
							<>
								<button
									type="button"
									className="boost-icon"
									onClick={sync}
									disabled={syncing || busy}
									aria-label="Strava 동기화"
								>
									<RefreshCw size={19} className={syncing ? "boost-spinning" : ""} />
								</button>
								<button
									type="button"
									className="boost-icon"
									aria-label="로그아웃"
									onClick={() => void logout().catch((e) => setError(e.message))}
								>
									<LogOut size={18} />
								</button>
							</>
						) : (
							<span className="boost-muted">라이딩과 장비의 기록</span>
						)}
					</div>
				</header>
				<SiteNavigation
					ridePage="assignments"
					active={area}
					base={base}
					onNavigate={() => !dirty.current || window.confirm("저장하지 않은 조합 변경을 버릴까요?")}
				/>
				<main className="boost-main">
					{demo && (
						<div className="boost-demo-label">
							체험용 데이터 · 변경은 실제 기록에 반영되지 않습니다.
						</div>
					)}
					{error && (
						<div role="alert" className="boost-error">
							{error}
							<button
								type="button"
								className="boost-text"
								onClick={() => {
									if (
										!dirty.current ||
										window.confirm("적용하지 않은 변경을 버리고 최신 기록을 불러올까요?")
									) {
										dirty.current = false;
										setLoading(true);
										load()
											.then(() => setError(""))
											.catch((e) => setError(e.message))
											.finally(() => setLoading(false));
									}
								}}
							>
								최신 기록 다시 불러오기
							</button>
						</div>
					)}
					{message && syncing && (
						<output aria-live="polite" className="boost-feedback">
							{message}
						</output>
					)}
					{loading ? (
						<div className="boost-empty">
							<RefreshCw className="boost-spinning" />
							<p>라이딩과 장비 기록을 불러오고 있습니다.</p>
						</div>
					) : !session?.athleteId ? (
						<section className="boost-welcome">
							<div className="boost-welcome-symbol">
								<BikeIcon size={60} strokeWidth={1.25} />
							</div>
							<p className="boost-eyebrow">라이딩 뒤에도 기록은 이어집니다</p>
							<h1>내 자전거의 모든 순간.</h1>
							<p>
								함께 달린 부품, 마지막 왁싱, 다음 정비까지.
								<br />
								여러 대의 자전거와 수많은 조합을 한곳에서 관리하세요.
							</p>
							<button
								type="button"
								onClick={() => {
									window.location.href = getAuthUrl();
								}}
								className="boost-primary"
							>
								Strava로 시작하기
							</button>
							<Link href="/demo" className="boost-secondary">
								장비 작업대 둘러보기
							</Link>
							{!session?.configured && (
								<p className="boost-setup">
									장비 기록을 사용하려면 서버에 Supabase 연결과 장비 스키마 설정이 필요합니다.
								</p>
							)}
							<Link href="/" className="boost-text">
								라이딩 통계로 돌아가기
							</Link>
						</section>
					) : (
						<WorkspaceContext.Provider
							value={{
								garage,
								activities,
								save,
								busy: busy || syncing,
								demo,
								base,
								preferredBike:
									favoriteBikes.length && !favoriteBikes.some((bike) => bike.id === bikeId)
										? favoriteBikes[0].id
										: bikeId,
								selectBike: selectCombinationBike,
								sync,
								editPart,
								editBike: (id) => {
									setEditingBike(id);
									setModal("bike");
								},
								setDirty,
							}}
						>
							{area === "equipment" && (
								<nav className="boost-garage-tabs" aria-label="장비 메뉴">
									{[
										["bikes", "자전거"],
										["parts", "부품"],
										["combinations", "조합"],
									].map(([slug, label]) => (
										<Link
											key={slug}
											className="boost-chip"
											aria-current={relative.startsWith("/equipment/" + slug) ? "page" : undefined}
											onNavigate={(event) => {
												if (dirty.current && !window.confirm("저장하지 않은 조합 변경을 버릴까요?"))
													event.preventDefault();
											}}
											href={base + "/equipment/" + slug}
										>
											{label}
										</Link>
									))}
								</nav>
							)}
							{children}
						</WorkspaceContext.Provider>
					)}
				</main>
				{message && !syncing && (
					<output className="boost-snackbar" aria-live="polite">
						{message}
						<button type="button" aria-label="알림 닫기" onClick={() => setMessage("")}>
							닫기
						</button>
					</output>
				)}
				{modal === "bike" && (
					<BikeForm
						key={editingBike ?? "new-bike"}
						bikeId={editingBike}
						garage={garage}
						save={save}
						close={() => setModal(null)}
						busy={busy}
					/>
				)}
				{modal === "part" && (
					<PartForm
						key={partId ?? "new"}
						garage={garage}
						activities={activities}
						save={save}
						close={() => setModal(null)}
						busy={busy}
						partId={partId}
					/>
				)}
			</div>
		</SaveErrorContext.Provider>
	);
}
