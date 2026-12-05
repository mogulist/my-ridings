"use client";
import {
	Bike as BikeIcon,
	Check,
	ChevronRight,
	LogOut,
	Plus,
	RefreshCw,
	Wrench,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { SiteNavigation } from "@/app/_components/SiteNavigation";
import { boostRequest, type CloudSession, cloudSession } from "@/app/(boost)/_lib/boost-client";
import {
	assignmentFor,
	bikeChoices,
	emptyGarage,
	type Garage,
	isRide,
	kindLabels,
	type PartKind,
	partDistance,
	preferredBikeId,
	validateGarage,
} from "@/lib/equipment";
import { getGearInfos } from "@/lib/gear-cache";
import { dbUtils } from "@/lib/indexeddb";
import { clearAuth, getAuthUrl } from "@/lib/strava-auth";
import { ACTIVITY_CHANGED, getStoredActivities, syncActivities } from "@/lib/sync";
import type { StravaActivity } from "@/types/strava";
import { BikeManagement } from "./BikeManagement";
import { BikeForm, PartForm } from "./EquipmentForms";
import { Maintenance } from "./Maintenance";
import { SaveErrorContext } from "./Modal";
import { PartIcon } from "./PartIcon";
import { RideAssignments } from "./RideAssignments";
import { Workbench } from "./Workbench";

import "./boost.css";

type View = "home" | "garage" | "rides";
export function BoostApp({
	demo = false,
	initialData,
}: {
	demo?: boolean;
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
	const [view, setView] = useState<View>("home");
	const [bikeId, setBikeId] = useState(() =>
		initialData ? preferredBikeId(initialData.garage, initialData.activities) : "",
	);
	const [activityId, setActivityId] = useState<number | null>(null);
	const [error, setError] = useState("");
	const [message, setMessage] = useState("");
	const [loading, setLoading] = useState(!demo);
	const [busy, setBusy] = useState(false);
	const [syncing, setSyncing] = useState(false);
	const [modal, setModal] = useState<"bike" | "part" | null>(null);
	const [partId, setPartId] = useState<string | undefined>();
	const [editingBike, setEditingBike] = useState<string | undefined>();
	const [assignmentPresetId, setAssignmentPresetId] = useState<string | null>(null);
	const [garageSection, setGarageSection] = useState<"bikes" | "combinations" | "parts">(
		"combinations",
	);
	const [partKind, setPartKind] = useState<PartKind | "">("");
	const saving = useRef(false);
	const dirty = useRef(false);
	const choices = bikeChoices(garage, activities);
	const favoriteBikes = choices.current.filter((bike) => bike.favorite);
	const quickBikes = favoriteBikes.length ? favoriteBikes : choices.current.slice(0, 3);
	const favoriteBikeStorageKey = session?.athleteId
		? `trace:equipment:${demo ? "demo" : session.athleteId}:favorite-bike`
		: null;

	useEffect(() => {
		if (!message || syncing || busy) return;
		const timeout = window.setTimeout(() => setMessage(""), 4000);
		return () => window.clearTimeout(timeout);
	}, [message, syncing, busy]);
	const rides = activities
		.filter(isRide)
		.sort((a, b) => Date.parse(b.start_date) - Date.parse(a.start_date));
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
		setBikeId((id) => preferredBikeId(data.garage, rides, id));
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
	function navigate(next: View) {
		if (
			dirty.current &&
			!window.confirm("아직 적용하지 않은 조합이 있습니다. 다른 화면으로 이동할까요?")
		)
			return;
		dirty.current = false;
		setActivityId(null);
		setAssignmentPresetId(null);
		if (next === "garage" && view !== "garage" && garageSection === "combinations")
			restoreFavoriteBike();
		setView(next);
	}

	function restoreFavoriteBike() {
		const firstFavorite = favoriteBikes[0];
		if (!firstFavorite) return;

		let rememberedBikeId: string | null = null;
		try {
			if (favoriteBikeStorageKey) rememberedBikeId = localStorage.getItem(favoriteBikeStorageKey);
		} catch {
			/* Use the first favorite when browser storage is unavailable. */
		}

		const rememberedFavorite = favoriteBikes.find((bike) => bike.id === rememberedBikeId);
		setBikeId(rememberedFavorite?.id ?? firstFavorite.id);
	}

	function selectCombinationBike(id: string) {
		if (id !== bikeId) {
			if (dirty.current && !window.confirm("적용하지 않은 조합을 버리고 자전거를 바꿀까요?"))
				return;

			dirty.current = false;
			setBikeId(id);
		}

		if (!favoriteBikeStorageKey || !favoriteBikes.some((bike) => bike.id === id)) return;
		try {
			localStorage.setItem(favoriteBikeStorageKey, id);
		} catch {
			/* Selecting a bike still works when browser storage is unavailable. */
		}
	}

	function openActivity(a: StravaActivity) {
		if (
			dirty.current &&
			!window.confirm("아직 적용하지 않은 조합이 있습니다. 다른 라이딩을 열까요?")
		)
			return;
		setAssignmentPresetId(null);
		setActivityId(a.id);
		dirty.current = false;
		setView("rides");
		window.requestAnimationFrame(() => window.scrollTo({ top: 0 }));
	}

	async function logout() {
		if (!demo) {
			await clearAuth();
			await dbUtils.clearTokens();
			await dbUtils.clearActivities();
		}
		window.location.href = "/";
	}
	function editPart(id: string) {
		setPartId(id);
		setModal("part");
	}
	function rideRow(a: StravaActivity) {
		return (
			<button className="boost-ride-row" type="button" key={a.id} onClick={() => openActivity(a)}>
				<span>
					<small>
						{new Date(a.start_date).toLocaleDateString("ko-KR")} ·{" "}
						{garage.bikes.find((b) => b.id === assignmentFor(garage, a)?.bikeId)?.name ??
							"자전거 확인 필요"}
					</small>
					<strong>{a.name}</strong>
					<small>
						{garage.assignments.some((x) => x.activityId === a.id)
							? "사용 부품 확인 완료"
							: "사용 부품 확인하기"}
					</small>
				</span>
				<b>
					{(a.distance / 1000).toFixed(1)}
					<small> km</small>
				</b>
				<ChevronRight size={18} />
			</button>
		);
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
					active="equipment"
					onNavigate={() =>
						!dirty.current || window.confirm("적용하지 않은 조합을 버리고 이동할까요?")
					}
				/>
				{session?.athleteId && (
					<nav className="boost-nav" aria-label="주 메뉴">
						{(
							[
								["home", "정비 현황"],
								["garage", "내 장비"],
								["rides", "라이딩"],
							] as const
						).map(([id, label]) => (
							<button
								type="button"
								key={id}
								aria-current={view === id ? "page" : undefined}
								disabled={loading}
								onClick={() => navigate(id)}
							>
								{label}
							</button>
						))}
					</nav>
				)}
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
						<>
							{view === "home" && (
								<>
									<div className="boost-page-title">
										<div>
											<p className="boost-eyebrow">내 라이딩과 장비의 오늘</p>
											<h1>타고, 살피고, 다시 타기.</h1>
										</div>
										<button
											type="button"
											className="boost-secondary"
											onClick={() => navigate("garage")}
										>
											<Wrench size={17} />
											장비 작업대
										</button>
									</div>
									<Maintenance garage={garage} activities={activities} save={save} busy={busy} />
									<section className="boost-recent">
										<div className="boost-section-head">
											<h2>최근 라이딩</h2>
											<button
												className="boost-text"
												type="button"
												onClick={() => navigate("rides")}
											>
												전체 보기 <ChevronRight size={15} />
											</button>
										</div>
										{rides.slice(0, 3).map(rideRow)}
										{!rides.length && (
											<div className="boost-empty">
												<p>Strava 활동을 가져와 첫 라이딩을 확인하세요.</p>
												<button
													type="button"
													className="boost-primary"
													disabled={syncing}
													onClick={sync}
												>
													{syncing ? "가져오는 중…" : "라이딩 가져오기"}
												</button>
											</div>
										)}
									</section>
								</>
							)}
							{view === "garage" && (
								<>
									<div className="boost-page-title">
										<div>
											<p className="boost-eyebrow">자전거는 단순하게, 조합은 자유롭게</p>
											<h1>내 장비</h1>
										</div>
										<div className="boost-toolbar">
											{garageSection === "bikes" ? (
												<>
													<button
														type="button"
														className="boost-secondary"
														disabled={busy || syncing}
														onClick={sync}
													>
														Strava 자전거 가져오기
													</button>
													<button
														type="button"
														className="boost-primary"
														disabled={busy || syncing}
														onClick={() => {
															setEditingBike(undefined);
															setModal("bike");
														}}
													>
														<Plus size={16} />
														자전거 등록
													</button>
												</>
											) : (
												<button
													type="button"
													className="boost-primary"
													onClick={() => {
														setPartId(undefined);
														setModal("part");
													}}
												>
													<Plus size={16} />
													부품 등록
												</button>
											)}
										</div>
									</div>
									<nav className="boost-garage-tabs" aria-label="장비 관리 구분">
										{(
											[
												["bikes", "자전거"],
												["combinations", "조합"],
												["parts", "부품"],
											] as const
										).map(([section, label]) => (
											<button
												type="button"
												key={section}
												className="boost-chip"
												aria-pressed={garageSection === section}
												disabled={busy || syncing}
												onClick={() => {
													if (section === garageSection) return;
													if (
														dirty.current &&
														!window.confirm("저장하지 않은 조합 변경을 버릴까요?")
													)
														return;
													dirty.current = false;
													if (section === "combinations") restoreFavoriteBike();
													setGarageSection(section);
												}}
											>
												{label}
											</button>
										))}
									</nav>
									{garageSection === "bikes" && (
										<BikeManagement
											currentBikes={choices.current}
											retiredBikes={choices.retired}
											busy={busy || syncing}
											editBike={(id) => {
												setEditingBike(id);
												setModal("bike");
											}}
											toggleFavorite={(id) => {
												void save({
													...garage,
													bikes: garage.bikes.map((bike) =>
														bike.id === id ? { ...bike, favorite: !bike.favorite } : bike,
													),
												});
											}}
										/>
									)}
									{garageSection === "combinations" &&
										(!garage.bikes.length ? (
											<div className="boost-empty">
												<BikeIcon size={42} />
												<h2>먼저 자전거를 등록하세요.</h2>
												<button
													type="button"
													className="boost-primary"
													onClick={() => setGarageSection("bikes")}
												>
													자전거 관리
												</button>
											</div>
										) : (
											<>
												{quickBikes.length > 0 && (
													<fieldset className="boost-quick-bikes" aria-label="자전거 빠른 선택">
														{quickBikes.map((b) => (
															<button
																type="button"
																key={b.id}
																className="boost-bike-chip"
																title={b.name}
																aria-pressed={bikeId === b.id}
																onClick={() => selectCombinationBike(b.id)}
															>
																{bikeId === b.id && <Check size={14} aria-hidden="true" />}
																<span>{b.name}</span>
															</button>
														))}
													</fieldset>
												)}
												<div className="boost-workbench-controls">
													<label className="boost-field">
														자전거
														<select
															value={bikeId}
															onChange={(event) => selectCombinationBike(event.target.value)}
														>
															{!bikeId && (
																<option value="" disabled>
																	자전거 선택
																</option>
															)}
															<optgroup label="현재 사용 중">
																{choices.current.map((b) => (
																	<option key={b.id} value={b.id}>
																		{b.favorite ? "★ " : ""}
																		{b.name}
																	</option>
																))}
															</optgroup>
															{choices.retired.length > 0 && (
																<optgroup label="사용 종료">
																	{choices.retired.map((b) => (
																		<option key={b.id} value={b.id}>
																			{b.name} · 사용 종료
																		</option>
																	))}
																</optgroup>
															)}
														</select>
													</label>
												</div>
												{bikeId && (
													<Workbench
														garage={garage}
														activities={activities}
														bikeId={bikeId}
														save={save}
														busy={busy || syncing}
														editPart={editPart}
														onAssign={(preset) => {
															setAssignmentPresetId(preset.id);
															setActivityId(null);
															dirty.current = false;
															setView("rides");
															window.scrollTo({ top: 0 });
														}}
														onDirty={(value) => {
															dirty.current = value;
														}}
													/>
												)}
											</>
										))}
									{garageSection === "parts" && (
										<section className="boost-inventory">
											<fieldset className="boost-categories" aria-label="부품 종류">
												<button
													type="button"
													className="boost-chip"
													aria-pressed={!partKind}
													onClick={() => setPartKind("")}
												>
													전체
												</button>
												{(Object.keys(kindLabels) as PartKind[]).map((kind) => (
													<button
														type="button"
														key={kind}
														className="boost-chip"
														aria-pressed={partKind === kind}
														onClick={() => setPartKind(kind)}
													>
														{kindLabels[kind]}
													</button>
												))}
											</fieldset>
											<div className="boost-section-head">
												<h2>
													{partKind ? kindLabels[partKind] : "모든 부품"}{" "}
													<span className="boost-count">
														{
															garage.parts.filter((part) => !partKind || part.kind === partKind)
																.length
														}
													</span>
												</h2>
											</div>
											{garage.parts
												.filter((part) => !partKind || part.kind === partKind)
												.map((p) => (
													<button
														type="button"
														className="boost-inventory-row"
														key={p.id}
														onClick={() => editPart(p.id)}
													>
														<PartIcon kind={p.kind} />
														<span>
															<strong>{p.name}</strong>
															<small>
																{kindLabels[p.kind]} ·{" "}
																{new Date(p.startedAt).toLocaleDateString("ko-KR")}
																부터{p.retiredAt ? " · 사용 종료" : ""}
															</small>
														</span>
														<b>
															{partDistance(garage, activities, p.id).toLocaleString("ko-KR", {
																maximumFractionDigits: 1,
															})}
															km
														</b>
														<ChevronRight size={16} />
													</button>
												))}
											{!garage.parts.some((part) => !partKind || part.kind === partKind) && (
												<p className="boost-empty-small">
													등록된 부품이 없습니다. 부품 등록으로 추가해 주세요.
												</p>
											)}
										</section>
									)}
								</>
							)}
							{view === "rides" && (
								<RideAssignments
									key={`${activityId ?? "list"}:${assignmentPresetId ?? "choose"}`}
									garage={garage}
									activities={activities}
									initialActivityId={activityId}
									initialPresetId={assignmentPresetId}
									save={save}
									busy={busy || syncing}
									demo={demo}
									sync={sync}
									manageBike={(id) => {
										setBikeId(id);
										setGarageSection("combinations");
										setView("garage");
									}}
								/>
							)}
						</>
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
