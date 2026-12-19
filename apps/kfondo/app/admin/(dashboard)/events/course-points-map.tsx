"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Expand } from "lucide-react";
import type { PointKind, SegmentKind } from "@/lib/database.types";
import { POINT_KIND_LABELS } from "./course-points";
import type { PickerMarker, PickerSegment } from "./course-profile-picker";
import { latLngAt, nearestKm, pathBetween, type GpxSeries } from "./use-gpx-series";

// 네이버 지도 타입 정의(types/naver-maps.d.ts)는 공개 지도에 필요한 만큼만 있어 여기서는 느슨하게 쓴다
/* eslint-disable @typescript-eslint/no-explicit-any */
type NMaps = any;
type NObject = { setMap: (m: unknown) => void };

const MARKER_COLOR: Record<PointKind, string> = {
  start: "#059669",
  finish: "#059669",
  aid: "#18181b",
  cutoff: "#dc2626",
  split: "#7c3aed",
  merge: "#7c3aed",
  toilet: "#0284c7",
  danger: "#d97706",
  other: "#64748b",
};
const SEGMENT_COLOR: Record<SegmentKind, string> = {
  kom: "#f59e0b",
  timing: "#0ea5e9",
  other: "#64748b",
};
const ROUTE_COLOR = "#fb7185";
/** 출발점과 도착점이 이보다 가까우면 표시 하나로 합친다 */
const SAME_PLACE_KM = 0.2;
/** 지도를 눌렀을 때 경로에서 이보다 멀면 지점을 만들지 않는다 */
const PICK_LIMIT_KM = 0.5;

function pillHtml(text: string, color: string, selected: boolean) {
  const ring = selected ? "box-shadow:0 0 0 3px rgba(24,24,27,.35);" : "box-shadow:0 1px 3px rgba(0,0,0,.3);";
  return `<div style="transform:translate(-50%,-50%);display:inline-block;white-space:nowrap;padding:1px 7px;border-radius:999px;background:${color};color:#fff;font:600 11px/16px system-ui,sans-serif;border:2px solid #fff;${ring}cursor:pointer">${text}</div>`;
}

/** 가까운 두 점 사이 거리(km). 짧은 거리라 평면으로 본다 */
function distanceKm(a: [number, number], b: [number, number]) {
  const dy = a[0] - b[0];
  const dx = (a[1] - b[1]) * Math.cos((a[0] * Math.PI) / 180);
  return Math.sqrt(dx * dx + dy * dy) * 111.32;
}

function loadNaver(): Promise<NMaps> {
  const w = window as any;
  if (w.naver?.maps) return Promise.resolve(w.naver.maps);
  return new Promise((resolve, reject) => {
    const id = "naver-maps-sdk";
    let script = document.getElementById(id) as HTMLScriptElement | null;
    if (!script) {
      script = document.createElement("script");
      script.id = id;
      script.async = true;
      script.src = `https://oapi.map.naver.com/openapi/v3/maps.js?ncpKeyId=${process.env.NEXT_PUBLIC_NAVER_MAP_CLIENT_ID ?? ""}`;
      document.head.appendChild(script);
    }
    script.addEventListener("load", () => resolve(w.naver.maps));
    script.addEventListener("error", () => reject(new Error("네이버 지도 스크립트를 불러오지 못했습니다")));
  });
}

type Props = {
  series: GpxSeries | null;
  markers: PickerMarker[];
  segments: PickerSegment[];
  /** 직접 넣은 출발·도착 지점이 있으면 GPX 처음·끝 자동 표시를 하지 않는다 */
  hasManualStart: boolean;
  hasManualFinish: boolean;
  selectedKey: string | null;
  /** 프로필에 올린 km */
  hoverKm: number | null;
  pendingFromKm: number | null;
  onPick: (km: number) => void;
  onSelect: (key: string | null) => void;
  onFarClick: () => void;
};

/**
 * 어드민 지점 편집용 네이버 지도. 공개 페이지에서 보일 모습과 같게 코스, 지점, 구간을 그리고,
 * 경로 가까이를 누르면 그 km를 프로필 클릭과 똑같이 쓴다.
 */
export function CoursePointsMap({
  series,
  markers,
  segments,
  hasManualStart,
  hasManualFinish,
  selectedKey,
  hoverKm,
  pendingFromKm,
  onPick,
  onSelect,
  onFarClick,
}: Props) {
  const divRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const mapsRef = useRef<NMaps>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  // 지도 이벤트 처리기는 한 번만 붙이므로 최신 값은 ref로 읽는다
  const latest = useRef({ series, onPick, onFarClick });
  useEffect(() => {
    latest.current = { series, onPick, onFarClick };
  });

  useEffect(() => {
    let cancelled = false;
    const w = window as any;
    const prev = w.navermap_authFailure;
    w.navermap_authFailure = () => setFailed(true);
    loadNaver()
      .then((maps) => {
        if (cancelled || !divRef.current) return;
        mapsRef.current = maps;
        const map = new maps.Map(divRef.current, {
          center: new maps.LatLng(36, 128),
          zoom: 8,
          zoomControl: true,
          zoomControlOptions: { position: maps.Position.TOP_LEFT },
        });
        mapRef.current = map;
        maps.Event.addListener(map, "click", (e: any) => {
          const s = latest.current.series;
          if (!s) return;
          const hit = nearestKm(s, e.coord.lat(), e.coord.lng());
          if (hit.distanceKm > PICK_LIMIT_KM) latest.current.onFarClick();
          else latest.current.onPick(hit.km);
        });
        setReady(true);
      })
      .catch((err) => {
        console.error(err);
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
      w.navermap_authFailure = prev;
    };
  }, []);

  const routePath = useMemo(() => {
    if (!series) return null;
    const path: [number, number][] = [];
    for (let i = 0; i < series.lat.length; i += 2) path.push([series.lat[i], series.lng[i]]);
    path.push([series.lat[series.lat.length - 1], series.lng[series.lng.length - 1]]);
    return path;
  }, [series]);

  function fit() {
    const maps = mapsRef.current;
    if (!maps || !mapRef.current || !routePath) return;
    const bounds = new maps.LatLngBounds();
    for (const [lat, lng] of routePath) bounds.extend(new maps.LatLng(lat, lng));
    mapRef.current.fitBounds(bounds, { top: 30, right: 30, bottom: 30, left: 30 });
  }

  // 코스 선. 코스가 바뀌면 화면에 맞춘다
  useEffect(() => {
    const maps = mapsRef.current;
    if (!ready || !routePath) return;
    const line: NObject = new maps.Polyline({
      map: mapRef.current,
      path: routePath.map(([lat, lng]) => new maps.LatLng(lat, lng)),
      strokeColor: ROUTE_COLOR,
      strokeWeight: 4,
      clickable: false,
    });
    fit();
    return () => line.setMap(null);
    // fit은 routePath만 읽는다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, routePath]);

  // 구간: 코스 위에 굵게
  useEffect(() => {
    const maps = mapsRef.current;
    if (!ready || !series) return;
    const lines: NObject[] = segments.map(
      (s) =>
        new maps.Polyline({
          map: mapRef.current,
          path: pathBetween(series, s.fromKm, s.toKm).map(([lat, lng]) => new maps.LatLng(lat, lng)),
          strokeColor: SEGMENT_COLOR[s.kind],
          strokeWeight: s.key === selectedKey ? 9 : 7,
          strokeOpacity: 0.85,
          clickable: false,
        }),
    );
    return () => lines.forEach((l) => l.setMap(null));
  }, [ready, series, segments, selectedKey]);

  // 지점 표시와 GPX 처음·끝의 출발·도착 자동 표시
  useEffect(() => {
    const maps = mapsRef.current;
    if (!ready || !series) return;
    const objects: NObject[] = [];
    const place = (pos: [number, number], html: string, zIndex: number, onClick?: () => void) => {
      const marker = new maps.Marker({
        map: mapRef.current,
        position: new maps.LatLng(pos[0], pos[1]),
        icon: { content: html, anchor: new maps.Point(0, 0) },
        zIndex,
      });
      if (onClick) maps.Event.addListener(marker, "click", onClick);
      objects.push(marker);
    };

    const first: [number, number] = [series.lat[0], series.lng[0]];
    const last: [number, number] = [series.lat[series.lat.length - 1], series.lng[series.lng.length - 1]];
    const gapKm = distanceKm(first, last);
    const auto = "#059669";
    if (!hasManualStart && !hasManualFinish && gapKm < SAME_PLACE_KM) {
      place(first, pillHtml("출발·도착", auto, false), 10);
    } else {
      if (!hasManualStart) place(first, pillHtml("출발", auto, false), 10);
      if (!hasManualFinish) place(last, pillHtml("도착", auto, false), 10);
    }

    for (const m of markers) {
      const selected = m.key === selectedKey;
      const text = m.kind === "aid" ? `${m.short}보급` : POINT_KIND_LABELS[m.kind];
      place(latLngAt(series, m.km), pillHtml(text, MARKER_COLOR[m.kind], selected), selected ? 30 : 20, () =>
        onSelect(selected ? null : m.key),
      );
    }
    return () => objects.forEach((o) => o.setMap(null));
  }, [ready, series, markers, selectedKey, hasManualStart, hasManualFinish, onSelect]);

  // 프로필에 올린 위치와 구간 시작점
  useEffect(() => {
    const maps = mapsRef.current;
    if (!ready || !series) return;
    const objects: NObject[] = [];
    for (const [km, color] of [
      [hoverKm, "#10b981"],
      [pendingFromKm, "#d97706"],
    ] as const) {
      if (km == null) continue;
      const [lat, lng] = latLngAt(series, km);
      objects.push(
        new maps.Marker({
          map: mapRef.current,
          position: new maps.LatLng(lat, lng),
          icon: {
            content: `<div style="transform:translate(-50%,-50%);width:14px;height:14px;border-radius:50%;background:${color};border:2px solid #fff;box-shadow:0 1px 3px rgba(0,0,0,.3)"></div>`,
            anchor: new maps.Point(0, 0),
          },
          clickable: false,
          zIndex: 40,
        }),
      );
    }
    return () => objects.forEach((o) => o.setMap(null));
  }, [ready, series, hoverKm, pendingFromKm]);

  // 고른 지점으로 지도를 옮긴다
  useEffect(() => {
    const maps = mapsRef.current;
    if (!ready || !series || !selectedKey) return;
    const m = markers.find((x) => x.key === selectedKey);
    if (!m) return;
    const [lat, lng] = latLngAt(series, m.km);
    mapRef.current.panTo(new maps.LatLng(lat, lng));
    // 고를 때만 옮긴다(옮긴 뒤 km가 바뀌어도 따라가지 않음)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, series, selectedKey]);

  if (failed) {
    return (
      <div className="flex h-full min-h-64 items-center justify-center rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
        네이버 지도를 불러오지 못했습니다. 이 주소가 지도 키의 허용 주소에 있는지 확인하세요.
      </div>
    );
  }

  return (
    <div className="relative h-full min-h-64 overflow-hidden rounded-lg border">
      <div ref={divRef} className="h-full w-full" />
      {!series ? (
        <div className="absolute inset-0 flex items-center justify-center bg-muted/60 text-sm text-muted-foreground">
          GPX가 있어야 지도에 코스를 그립니다
        </div>
      ) : null}
      {ready && series ? (
        <button
          type="button"
          onClick={fit}
          className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded border bg-white text-gray-700 shadow hover:bg-gray-50"
          aria-label="코스 전체 보기"
        >
          <Expand className="h-4 w-4" />
        </button>
      ) : null}
    </div>
  );
}
