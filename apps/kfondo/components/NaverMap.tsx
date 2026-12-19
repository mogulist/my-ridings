"use client";

import { useTranslations } from "next-intl";

import { useEffect, useRef, useState } from "react";
import { Expand, Locate } from "lucide-react";
import type { NaverMapInstance } from "@/types/naver-maps";
import { mountCallouts, type MapCallout } from "@/lib/event/map-callouts";

type NaverMapProps = {
  width?: string;
  height?: string;
  /** 각 polyline은 [lat, lng][] 배열. 그리기 후 fitBounds 적용 */
  polylines?: [number, number][][];
  /** 고도 그래프 등에서 하이라이트할 위치. [lat, lng] 또는 null */
  highlightPosition?: [number, number] | null;
  /** 지도를 옮겨 보여 줄 위치. 값이 바뀔 때마다 그쪽으로 이동한다 */
  focusPosition?: [number, number] | null;
  /** 코스 중 강조할 구간(오르막 등). [lat, lng][] 또는 null. fitBounds에는 넣지 않는다 */
  highlightPath?: [number, number][] | null;
  /** 코스 위 지점(보급소 등). 글자는 화면에서 만든 것만 넣는다 */
  markers?: MapMarker[];
  /** 코스 위에 색을 칠할 구간(KOM 등). fitBounds에는 넣지 않는다 */
  paths?: MapPath[];
};

export type MapMarker = MapCallout;
export type MapPath = { key: string; path: [number, number][]; color: string };

const DEFAULT_CENTER = { lat: 35.9, lng: 128.0 };
const DEFAULT_ZOOM = 8;
/** emerald 보색 계열, 부드러운 로즈 (Tailwind rose-400) */
const STROKE_COLOR = "#fb7185";
const STROKE_WEIGHT = 4;
/** fitBounds 시 픽셀 단위 여백 (FitBoundsOptions) */
const FIT_BOUNDS_PADDING = 24;
/**
 * 지도 오른쪽 위 단추 줄이 차지하는 폭(px). 휴대폰은 단추가 작고 둘뿐이라 좁다.
 * 코스와 알약이 이 폭을 비워 단추에 가려지지 않게 한다
 */
const controlsStrip = () =>
  typeof window !== "undefined" && window.matchMedia("(min-width: 768px)").matches ? 56 : 40;
const fitPadding = () => ({
  top: FIT_BOUNDS_PADDING,
  right: FIT_BOUNDS_PADDING + controlsStrip(),
  bottom: FIT_BOUNDS_PADDING,
  left: FIT_BOUNDS_PADDING,
});

/** 지점으로 이동할 때 최소한 이 정도로는 확대한다(코스 전체가 보이는 배율에서는 위치가 가늠되지 않는다) */
const FOCUS_MIN_ZOOM = 13;
const HIGHLIGHT_MARKER_SIZE = 16;
/** 사이트 컬러 emerald (Tailwind emerald-500) */
const HIGHLIGHT_MARKER_COLOR = "#10b981";

function highlightCircleMarkerHtml(size: number): string {
  return `<div style="width:${size}px;height:${size}px;border-radius:50%;background:${HIGHLIGHT_MARKER_COLOR};border:2px solid white;box-shadow:0 1px 3px rgba(0,0,0,0.3);"></div>`;
}

export function NaverMap({
  width = "100%",
  height = "100%",
  polylines,
  highlightPosition = null,
  focusPosition = null,
  highlightPath = null,
  markers,
  paths,
}: NaverMapProps) {
  const t = useTranslations();

  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<NaverMapInstance | null>(null);
  const polylineInstancesRef = useRef<unknown[]>([]);
  const highlightMarkerRef = useRef<unknown>(null);
  const highlightPathRef = useRef<unknown>(null);
  const [isMapLoaded, setIsMapLoaded] = useState(false);

  // 구간 색칠과 지점 표시. 코스 선 위, 강조 표시 아래
  useEffect(() => {
    if (!isMapLoaded || !window.naver?.maps || !mapInstanceRef.current) return;
    const maps = window.naver.maps as unknown as {
      Polyline: new (o: unknown) => { setMap: (m: null) => void };
      LatLng: new (lat: number, lng: number) => unknown;
    };
    const map = mapInstanceRef.current as unknown;
    const objects: { setMap: (m: null) => void }[] = [];
    for (const p of paths ?? []) {
      if (p.path.length < 2) continue;
      objects.push(
        new maps.Polyline({
          map,
          path: p.path.map(([lat, lng]) => new maps.LatLng(lat, lng)),
          strokeColor: p.color,
          strokeWeight: STROKE_WEIGHT + 3,
          strokeOpacity: 0.9,
          zIndex: 50,
        }),
      );
    }
    // 지점: 점과 잇는 선, 겹치지 않게 놓은 알약. 어드민 지도와 같은 모양
    // 알약이 코스 선을 가리지 않게 코스 선도 넘긴다
    const removeCallouts = markers?.length ? mountCallouts(maps, map, markers, (polylines ?? []).flat(), controlsStrip) : () => {};
    return () => {
      objects.forEach((o) => o.setMap(null));
      removeCallouts();
    };
  }, [isMapLoaded, markers, paths, polylines]);

  useEffect(() => {
    if (!mapRef.current) return;

    const clientId = process.env.NEXT_PUBLIC_NAVER_MAP_CLIENT_ID ?? "YOUR_NAVER_CLIENT_ID";

    if (typeof window !== "undefined" && window.naver?.maps) {
      initMap();
      return;
    }

    const script = document.createElement("script");
    // Keys issued by NCP Maps authenticate as ncpKeyId on oapi.map.naver.com.
    script.src = `https://oapi.map.naver.com/openapi/v3/maps.js?ncpKeyId=${clientId}`;
    script.async = true;
    script.onload = () => initMap();
    script.onerror = () => {
      console.error("네이버맵 API 스크립트 로드 실패");
    };
    document.head.appendChild(script);

    return () => {
      if (document.head.contains(script)) {
        document.head.removeChild(script);
      }
    };
  }, []);

  function initMap() {
    if (!mapRef.current || !window.naver?.maps) return;
    // 개발 모드에서는 effect가 두 번 돌아 지도가 겹쳐 생기고, 뒤에 생긴 지도가 선과 표시를 가린다
    if (mapInstanceRef.current) return;
    try {
      const map = new window.naver.maps.Map(mapRef.current, {
        center: new window.naver.maps.LatLng(DEFAULT_CENTER.lat, DEFAULT_CENTER.lng),
        zoom: DEFAULT_ZOOM,
      } as Record<string, unknown>) as unknown as NaverMapInstance;
      mapInstanceRef.current = map;
      setIsMapLoaded(true);
    } catch (error) {
      console.error("네이버맵 초기화 실패:", error);
    }
  }

  useEffect(() => {
    if (!isMapLoaded || !window.naver?.maps || !mapInstanceRef.current) return;
    const map = mapInstanceRef.current;
    const maps = window.naver.maps;

    polylineInstancesRef.current.forEach((p) => {
      const poly = p as { setMap: (m: null) => void };
      if (poly?.setMap) poly.setMap(null);
    });
    polylineInstancesRef.current = [];

    if (polylines?.length) {
      polylines.forEach((path) => {
        if (path.length === 0) return;
        const latlngs = path.map(([lat, lng]) => new maps.LatLng(lat, lng) as unknown);
        const polyline = new maps.Polyline({
          path: latlngs,
          map: map as unknown,
          strokeColor: STROKE_COLOR,
          strokeWeight: STROKE_WEIGHT,
        });
        polylineInstancesRef.current.push(polyline);
      });
    }
  }, [isMapLoaded, polylines]);

  useEffect(() => {
    if (!isMapLoaded || !window.naver?.maps || !mapInstanceRef.current) return;
    if (!polylines?.length) return;
    const map = mapInstanceRef.current;
    const maps = window.naver.maps;
    let minLat = Infinity;
    let maxLat = -Infinity;
    let minLng = Infinity;
    let maxLng = -Infinity;
    polylines.forEach((path) => {
      path.forEach(([lat, lng]) => {
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
        if (lng < minLng) minLng = lng;
        if (lng > maxLng) maxLng = lng;
      });
    });
    if (minLat === Infinity) return;
    const bounds = new maps.LatLngBounds();
    bounds.extend(new maps.LatLng(minLat, minLng) as unknown);
    bounds.extend(new maps.LatLng(maxLat, maxLng) as unknown);
    const fitOptions = fitPadding();
    map.fitBounds(bounds, fitOptions);
  }, [isMapLoaded, polylines]);

  useEffect(() => {
    if (!isMapLoaded || !window.naver?.maps || !mapInstanceRef.current) return;
    const map = mapInstanceRef.current;
    const maps = window.naver.maps;
    const prev = highlightMarkerRef.current as {
      setMap: (m: null) => void;
    } | null;
    if (prev?.setMap) prev.setMap(null);
    highlightMarkerRef.current = null;
    if (highlightPosition) {
      const [lat, lng] = highlightPosition;
      const position = new maps.LatLng(lat, lng);
      const size = HIGHLIGHT_MARKER_SIZE;
      const anchor = size / 2;
      const Point = (maps as { Point?: new (x: number, y: number) => unknown }).Point;
      const markerOptions: {
        position: unknown;
        map: unknown;
        icon?: { content: string; anchor: unknown };
      } = {
        position,
        map: map as unknown,
      };
      if (Point) {
        markerOptions.icon = {
          content: highlightCircleMarkerHtml(size),
          anchor: new Point(anchor, anchor),
        };
      }
      const marker = new maps.Marker(markerOptions as { position: unknown; map: unknown });
      highlightMarkerRef.current = marker;
    }
  }, [isMapLoaded, highlightPosition]);

  // 지점 목록에서 고른 위치로 지도를 옮긴다. 선택을 풀면 코스 전체가 보이게 되돌린다
  const hadFocusRef = useRef(false);
  useEffect(() => {
    if (!isMapLoaded || !window.naver?.maps || !mapInstanceRef.current) return;
    const map = mapInstanceRef.current;
    if (!focusPosition) {
      if (hadFocusRef.current) {
        hadFocusRef.current = false;
        const bounds = computeBounds();
        if (bounds && map.fitBounds) {
          map.fitBounds(bounds, fitPadding());
        }
      }
      return;
    }
    hadFocusRef.current = true;
    const target = new window.naver.maps.LatLng(focusPosition[0], focusPosition[1]);
    const zoom = Math.max(map.getZoom?.() ?? FOCUS_MIN_ZOOM, FOCUS_MIN_ZOOM);
    if (map.morph) map.morph(target, zoom);
    else {
      map.setCenter(target);
      map.setZoom(zoom);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isMapLoaded, focusPosition]);

  useEffect(() => {
    if (!isMapLoaded || !window.naver?.maps || !mapInstanceRef.current || !focusPosition) return;
    const map = mapInstanceRef.current;
    const target = new window.naver.maps.LatLng(focusPosition[0], focusPosition[1]);
    const zoom = Math.max(map.getZoom?.() ?? FOCUS_MIN_ZOOM, FOCUS_MIN_ZOOM);
    if (map.morph) map.morph(target, zoom);
    else {
      map.setCenter(target);
      map.setZoom(zoom);
    }
  }, [isMapLoaded, focusPosition]);

  useEffect(() => {
    if (!isMapLoaded || !window.naver?.maps || !mapInstanceRef.current) return;
    const prev = highlightPathRef.current as {
      setMap: (m: null) => void;
    } | null;
    if (prev?.setMap) prev.setMap(null);
    highlightPathRef.current = null;
    if (!highlightPath || highlightPath.length < 2) return;
    const maps = window.naver.maps;
    highlightPathRef.current = new maps.Polyline({
      path: highlightPath.map(([lat, lng]) => new maps.LatLng(lat, lng) as unknown),
      map: mapInstanceRef.current as unknown,
      strokeColor: HIGHLIGHT_MARKER_COLOR,
      strokeWeight: STROKE_WEIGHT + 3,
    });
  }, [isMapLoaded, highlightPath]);

  useEffect(() => {
    if (!isMapLoaded || !mapRef.current || !mapInstanceRef.current) return;
    const map = mapInstanceRef.current;
    const observer = new ResizeObserver(() => {
      if (!map?.getZoom || !map?.setZoom || !map?.getCenter || !map?.setCenter) return;
      const zoom = map.getZoom();
      const center = map.getCenter();
      const autoResize = (map as { autoResize?: () => void }).autoResize;
      if (typeof autoResize === "function") autoResize.call(map);
      requestAnimationFrame(() => {
        map.setZoom(zoom);
        map.setCenter(center);
      });
    });
    observer.observe(mapRef.current);
    return () => observer.disconnect();
  }, [isMapLoaded]);

  const computeBounds = () => {
    if (!polylines?.length) return null;
    const maps = window.naver?.maps;
    if (!maps) return null;
    let minLat = Infinity;
    let maxLat = -Infinity;
    let minLng = Infinity;
    let maxLng = -Infinity;
    polylines.forEach((path) => {
      path.forEach(([lat, lng]) => {
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
        if (lng < minLng) minLng = lng;
        if (lng > maxLng) maxLng = lng;
      });
    });
    if (minLat === Infinity) return null;
    const bounds = new maps.LatLngBounds();
    bounds.extend(new maps.LatLng(minLat, minLng) as unknown);
    bounds.extend(new maps.LatLng(maxLat, maxLng) as unknown);
    return bounds;
  };

  const handleZoomIn = () => {
    const map = mapInstanceRef.current;
    if (!map?.getZoom || !map?.setZoom) return;
    map.setZoom(Math.min(21, map.getZoom() + 1));
  };

  const handleZoomOut = () => {
    const map = mapInstanceRef.current;
    if (!map?.getZoom || !map?.setZoom) return;
    map.setZoom(Math.max(1, map.getZoom() - 1));
  };

  const handleCenterOnMarker = () => {
    const map = mapInstanceRef.current;
    if (!map?.setCenter || !highlightPosition) return;
    const [lat, lng] = highlightPosition;
    const maps = window.naver?.maps;
    if (!maps) return;
    map.setCenter(new maps.LatLng(lat, lng));
  };

  const handleFitCourse = () => {
    const map = mapInstanceRef.current;
    const bounds = computeBounds();
    if (!map?.fitBounds || !bounds) return;
    map.fitBounds(bounds, fitPadding());
  };

  return (
    <div className="relative w-full h-full" style={{ width, height }}>
      <div ref={mapRef} className="w-full h-full min-h-0" />
      {isMapLoaded && (
        <div className="absolute top-1 right-1 md:top-4 md:right-4 flex flex-col gap-1 z-10">
          <button
            type="button"
            onClick={handleZoomIn}
            className="hidden md:flex w-9 h-9 items-center justify-center bg-white border border-gray-300 rounded shadow hover:bg-gray-50 text-gray-700"
            aria-label={t("map.zoomIn")}
          >
            <span className="text-lg font-medium leading-none">+</span>
          </button>
          <button
            type="button"
            onClick={handleZoomOut}
            className="hidden md:flex w-9 h-9 items-center justify-center bg-white border border-gray-300 rounded shadow hover:bg-gray-50 text-gray-700"
            aria-label={t("map.zoomOut")}
          >
            <span className="text-lg font-medium leading-none">−</span>
          </button>
          <button
            type="button"
            onClick={handleCenterOnMarker}
            disabled={!highlightPosition}
            className="w-8 h-8 md:w-9 md:h-9 flex items-center justify-center bg-white border border-gray-300 rounded shadow hover:bg-gray-50 text-gray-700 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-white"
            aria-label={t("map.goToMarker")}
          >
            <Locate className="size-4" />
          </button>
          <button
            type="button"
            onClick={handleFitCourse}
            disabled={!polylines?.length}
            className="w-8 h-8 md:w-9 md:h-9 flex items-center justify-center bg-white border border-gray-300 rounded shadow hover:bg-gray-50 text-gray-700 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-white"
            aria-label={t("map.fitCourse")}
          >
            <Expand className="size-4" />
          </button>
        </div>
      )}
      {!isMapLoaded && (
        <div className="absolute inset-0 flex items-center justify-center bg-gray-100">
          <span className="text-gray-600">{t("map.loading")}</span>
        </div>
      )}
    </div>
  );
}
