"use client";
import { Bike as BikeIcon, LogOut, RefreshCw } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { RideTabs, SiteShell } from "@/app/_components/SiteHeader";
import { boostRequest, type CloudSession, cloudSession } from "@/app/(boost)/_lib/boost-client";
import { emptyGarage, type Garage, isRide, validateGarage } from "@/lib/equipment";
import { getGearInfos } from "@/lib/gear-cache";
import { dbUtils } from "@/lib/indexeddb";
import { clearAuth, getAuthUrl } from "@/lib/strava-auth";
import { ACTIVITY_CHANGED, getStoredActivities, syncActivities } from "@/lib/sync";
import type { StravaActivity } from "@/types/strava";
import { BikeForm, PartForm } from "./EquipmentForms";
import { SaveErrorContext } from "./Modal";

import "./boost.css";

import { WorkspaceContext } from "./WorkspaceContext";

export function BoostApp({
	demo = false,
	initialData,
	demoSession,
	children,
}: {
	demo?: boolean;
	children: ReactNode;
	initialData?: { garage: Garage; activities: StravaActivity[] };
	/** Which demo data is shown, and where demo changes are kept for the tab. */
	demoSession?: { label?: string; onChange: (garage: Garage) => void; onExit: () => void };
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
	const [loadError, setError] = useState("");
	// A refused save belongs to the screen it came from: it clears when that dialog or page closes.
	const [saveError, setSaveError] = useState("");
	const error = loadError || saveError;
	const clearSaveError = useCallback(() => setSaveError(""), []);
	// Runs on every page change: a refusal belongs to the page it came from.
	useEffect(() => {
		if (pathname) setSaveError("");
	}, [pathname]);
	const [message, setMessage] = useState("");
	const [loading, setLoading] = useState(!demo);
	const [busy, setBusy] = useState(false);
	const [syncing, setSyncing] = useState(false);
	const [modal, setModal] = useState<"bike" | "part" | null>(null);
	const [partId, setPartId] = useState<string | undefined>();
	const saving = useRef(false);
	const dirty = useRef(false);
	const setDirty = useCallback((value: boolean) => {
		dirty.current = value;
	}, []);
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

			return;
		}
		const [data, rides] = await Promise.all([
			boostRequest<{ garage: Garage; revision: number }>("garage"),
			getStoredActivities(),
		]);
		setGarage(data.garage);
		setRevision(data.revision);
		setActivities(rides);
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
			else setMessage("활동이 갱신되었습니다. 변경 사항을 저장한 뒤 최신 기록을 불러와 주세요.");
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
			setSaveError("");
			if (!demo) {
				const result = await boostRequest<{ revision: number }>("garage", {
					method: "PUT",
					body: JSON.stringify({ garage: next, revision }),
				});
				setRevision(result.revision);
			}
			setGarage(next);
			if (demo) demoSession?.onChange(next);
			setMessage(
				demo
					? "체험 화면에 반영했습니다. 실제 데이터는 변경하지 않습니다."
					: "변경 사항을 저장했습니다.",
			);

			return true;
		} catch (e) {
			setSaveError(e instanceof Error ? e.message : "저장하지 못했습니다.");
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
			!window.confirm("저장하지 않은 변경 사항이 있습니다. 동기화하며 다시 불러올까요?")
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
			// Say what changed in the order the user cares about: new bikes first, then rides.
			const parts = [
				missing.length
					? `새 자전거 ${missing.length}대를 가져왔습니다`
					: "새로 가져올 자전거가 없습니다",
				result.count ? `최근 활동 ${result.count}개를 갱신했습니다` : "",
			];
			setMessage(`${parts.filter(Boolean).join(" · ")}.`);
		} catch (e) {
			setError(e instanceof Error ? e.message : "동기화에 실패했습니다.");
		} finally {
			setSyncing(false);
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
		<SaveErrorContext.Provider value={{ error: saveError, clear: clearSaveError }}>
			<div className="boost-app">
				<SiteShell
					active={area}
					base={base}
					onNavigate={() => !dirty.current || window.confirm("저장하지 않은 변경 사항을 버릴까요?")}
					actions={
						demo ? (
							<Link href="/" className="trace-header-text" onClick={demoSession?.onExit}>
								체험 종료
							</Link>
						) : session?.athleteId ? (
							<>
								<button
									type="button"
									className="trace-header-icon"
									onClick={sync}
									disabled={syncing || busy}
									aria-label="Strava 동기화"
									title="Strava 동기화"
								>
									<RefreshCw size={18} className={syncing ? "boost-spinning" : ""} />
								</button>
								<button
									type="button"
									className="trace-header-icon"
									aria-label="로그아웃"
									title="로그아웃"
									onClick={() => void logout().catch((e) => setError(e.message))}
								>
									<LogOut size={18} />
								</button>
							</>
						) : null
					}
				>
					<main className="boost-main">
						{area === "statistics" && <RideTabs base={base} current="assignments" />}
						{demo && (
							<div className="boost-demo-label">
								{demoSession?.label ? `체험용 데이터(${demoSession.label})` : "체험용 데이터"} ·
								변경은 실제 기록에 반영되지 않고 이 탭에만 남습니다.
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
											setSaveError("");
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
									sync,
									editPart,
									openBikeRegistration: () => setModal("bike"),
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
												aria-current={
													relative.startsWith("/equipment/" + slug) ? "page" : undefined
												}
												onNavigate={(event) => {
													if (
														dirty.current &&
														!window.confirm("저장하지 않은 변경 사항을 버릴까요?")
													)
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
				</SiteShell>
				{message && !syncing && (
					<output className="boost-snackbar" aria-live="polite">
						{message}
						<button type="button" aria-label="알림 닫기" onClick={() => setMessage("")}>
							닫기
						</button>
					</output>
				)}
				{modal === "bike" && (
					<BikeForm garage={garage} save={save} close={() => setModal(null)} busy={busy} />
				)}
				{modal === "part" && (
					<PartForm
						base={base}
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
