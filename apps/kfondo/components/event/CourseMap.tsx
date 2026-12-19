"use client";

import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";
import { NaverMap, type MapMarker, type MapPath } from "@/components/NaverMap";

type Props = {
  lat: number[];
  lng: number[];
  highlight: [number, number] | null;
  /** 지점 목록에서 고른 위치. 바뀔 때마다 지도를 그쪽으로 옮긴다 */
  focus?: [number, number] | null;
  /** 고른 오르막·구간의 km 범위 */
  range?: { fromKm: number; toKm: number } | null;
  forceFail: boolean;
  rideWithGpsUrl?: string;
  stravaUrl?: string;
  /** 보급소·지점·출발·도착 표시 */
  markers?: MapMarker[];
  /** 지도 높이(Tailwind 높이 클래스). 위에 고정할 때 보기 모드에 따라 바꾼다 */
  heightClass?: string;
  /** 사용자가 정한 지도 높이(px). 있으면 heightClass 대신 쓴다 */
  height?: number;
  /** KOM 등 구간 색칠 */
  paths?: MapPath[];
};

/** 몇 초 안에 지도가 안 뜨면 오류 안내로 바꾼다 */
const MAP_TIMEOUT_MS = 6000;
/** 한 번 인증이 실패하면 이 페이지에서는 다시 불러도 신호가 오지 않으므로 기억해 둔다 */
let naverAuthFailed = false;

export function CourseMap({
  lat,
  lng,
  highlight,
  focus,
  range,
  forceFail,
  rideWithGpsUrl,
  stravaUrl,
  markers,
  paths,
  heightClass = "h-64",
  height,
}: Props) {
  const t = useTranslations("eventUi.map");
  const [attempt, setAttempt] = useState(0);
  const [loadStatus, setStatus] = useState<"loading" | "ready" | "failed">(() =>
    naverAuthFailed ? "failed" : "loading",
  );
  const status = forceFail ? "failed" : loadStatus;

  const polylines = useMemo(() => {
    const path: [number, number][] = [];
    for (let i = 0; i < lat.length; i += 3) path.push([lat[i], lng[i]]);
    return [path];
  }, [lat, lng]);

  // 프로필과 같은 100m 간격이므로 km → 배열 위치는 km / 0.1
  const rangePath = useMemo(() => {
    if (!range) return null;
    const a = Math.max(0, Math.round(range.fromKm / 0.1));
    const b = Math.min(lat.length - 1, Math.round(range.toKm / 0.1));
    const path: [number, number][] = [];
    for (let i = a; i <= b; i++) path.push([lat[i], lng[i]]);
    return path;
  }, [range, lat, lng]);

  useEffect(() => {
    if (forceFail) return;
    // 네이버 지도는 키 인증이 실패하면 이 전역 함수를 부른다. 스크립트는 떠도 지도는 안 보인다
    const w = window as unknown as { navermap_authFailure?: () => void };
    const prevHook = w.navermap_authFailure;
    let authFailed = false;
    w.navermap_authFailure = () => {
      authFailed = true;
      naverAuthFailed = true;
      setStatus("failed");
    };
    const started = Date.now();
    const timer = window.setInterval(() => {
      if (authFailed) {
        window.clearInterval(timer);
      } else if (window.naver?.maps && Date.now() - started > 1500) {
        // 인증 실패 신호를 잠깐 기다린 뒤 성공으로 본다
        setStatus("ready");
        window.clearInterval(timer);
      } else if (!window.naver?.maps && Date.now() - started > MAP_TIMEOUT_MS) {
        setStatus("failed");
        window.clearInterval(timer);
      }
    }, 300);
    return () => {
      window.clearInterval(timer);
      w.navermap_authFailure = prevHook;
    };
  }, [attempt, forceFail]);

  if (status === "failed") {
    return (
      <div className="flex min-h-48 flex-col justify-center gap-3 rounded-lg border border-dashed p-4" role="alert">
        <p className="font-semibold">{t("failTitle")}</p>
        <p className="text-sm text-muted-foreground">{t("failBody")}</p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setStatus("loading");
              setAttempt((a) => a + 1);
            }}
            className="h-11 rounded-md border px-4 text-sm font-semibold"
          >
            {t("retry")}
          </button>
          {rideWithGpsUrl ? (
            <a href={rideWithGpsUrl} className="inline-flex h-11 items-center rounded-md border px-4 text-sm">
              {t("rideWithGps")}
            </a>
          ) : null}
          {stravaUrl ? (
            <a href={stravaUrl} className="inline-flex h-11 items-center rounded-md border px-4 text-sm">
              {t("strava")}
            </a>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden rounded-lg border ${height ? "" : heightClass}`}
      style={height ? { height } : undefined}
      key={attempt}
    >
      <NaverMap
        polylines={polylines}
        highlightPosition={highlight}
        focusPosition={focus}
        highlightPath={rangePath}
        markers={markers}
        paths={paths}
      />
    </div>
  );
}
