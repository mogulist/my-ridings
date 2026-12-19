"use client";

import { useEffect, useState } from "react";
import { buildProfileSeries } from "@/lib/event/course-profile";

/** 100m 간격으로 고른 코스 점. km[i]의 고도·위치가 ele[i]·lat[i]·lng[i] */
export type GpxSeries = {
  km: number[];
  ele: number[];
  lat: number[];
  lng: number[];
  totalKm: number;
};

export type GpxSeriesState =
  | { status: "none" }
  | { status: "loading" }
  | { status: "failed" }
  | { status: "ready"; series: GpxSeries };

/**
 * GPX를 한 번 받아 프로필과 지도에 같이 쓴다. 브라우저가 Blob 저장소에서 바로 받으므로
 * 서버 함수를 거치지 않는다(컴퓨팅 비용 없음).
 */
export function useGpxSeries(url: string | null | undefined): GpxSeriesState {
  const [state, setState] = useState<{ url: string; value: GpxSeriesState } | null>(null);

  useEffect(() => {
    if (!url) return;
    let cancelled = false;
    fetch(url)
      .then((res) => (res.ok ? res.text() : Promise.reject(new Error(String(res.status)))))
      .then((text) => {
        const built = buildProfileSeries(text);
        if (!built) throw new Error("GPX 점이 부족합니다");
        const { km, lat, lng, totalKm } = built.sampled;
        if (!cancelled) {
          setState({ url, value: { status: "ready", series: { km, ele: built.smoothEle, lat, lng, totalKm } } });
        }
      })
      .catch((err) => {
        console.error(err);
        if (!cancelled) setState({ url, value: { status: "failed" } });
      });
    return () => {
      cancelled = true;
    };
  }, [url]);

  if (!url) return { status: "none" };
  // 주소가 바뀐 직후에는 이전 결과 대신 불러오는 중으로 본다
  if (!state || state.url !== url) return { status: "loading" };
  return state.value;
}

/** 지도에서 누른 위치에 가장 가까운 코스 점. 거리(km)와 함께 */
export function nearestKm(series: GpxSeries, lat: number, lng: number) {
  const cos = Math.cos((lat * Math.PI) / 180);
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < series.lat.length; i++) {
    const dy = series.lat[i] - lat;
    const dx = (series.lng[i] - lng) * cos;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return { km: Math.round(series.km[best] * 10) / 10, distanceKm: Math.sqrt(bestD) * 111.32 };
}

/** km 위치의 좌표 */
export function latLngAt(series: GpxSeries, km: number): [number, number] {
  const i = Math.min(series.lat.length - 1, Math.max(0, Math.round(km / 0.1)));
  return [series.lat[i], series.lng[i]];
}

/** km 범위의 좌표 목록 */
export function pathBetween(series: GpxSeries, fromKm: number, toKm: number): [number, number][] {
  const a = Math.max(0, Math.round(fromKm / 0.1));
  const b = Math.min(series.lat.length - 1, Math.round(toKm / 0.1));
  const out: [number, number][] = [];
  for (let i = a; i <= b; i++) out.push([series.lat[i], series.lng[i]]);
  return out;
}
