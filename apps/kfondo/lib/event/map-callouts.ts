/**
 * 지도 위 지점 표시: 실제 위치에는 작은 점을 찍고, 이름 알약은 조금 떨어진 곳에 두어 선으로 잇는다.
 * 알약 자리는 화면 좌표로 정해서 가까운 지점끼리도 서로 가리지 않는다. 어드민 지도와 공개 지도가 같이 쓴다.
 */

import { pillHtml } from "./point-style";

export type MapCallout = {
  key: string;
  position: [number, number];
  /** 알약 글자. 화면에서 만든 것만 넣는다 */
  text: string;
  color: string;
  title?: string;
  selected?: boolean;
  /** 작을수록 먼저 좋은 자리를 차지한다 */
  priority?: number;
  zIndex?: number;
  onClick?: () => void;
};

export type Rect = { x: number; y: number; w: number; h: number };

export type CalloutAnchor = { key: string; x: number; y: number; w: number; h: number };
export type CalloutOffset = { dx: number; dy: number };

/** 점 지름(px) */
const DOT = 8;
/** 알약과 다른 것 사이에 비워 둘 틈(px) */
const GAP = 3;
/** 알약을 놓아 볼 방향. 바깥쪽을 알 수 없으면 이 순서(위쪽 먼저)로 쓴다 */
const DIRECTIONS: [number, number][] = [
  [0, -1],
  [0.8, -0.6],
  [-0.8, -0.6],
  [1, 0],
  [-1, 0],
  [0.8, 0.6],
  [-0.8, 0.6],
  [0, 1],
];
/** 점에서 알약 가장자리까지 띄울 거리(px) */
const DISTANCES = [18, 34, 54, 78, 104];

/**
 * 자리 점수의 무게. 지도 밖으로 잘리는 것이 가장 나쁘고, 그다음이 알약끼리 겹침, 코스 선 가림,
 * 멀리 놓기와 안쪽으로 놓기 순이다. 코스 선은 몇 번 지나든 한 번만 센다(구불구불한 곳이 지나치게 무겁지 않게)
 */
const COST_OUTSIDE_PER_PX = 100;
const COST_OVERLAP_PER_PX = 10;
const COST_ROUTE_HIT = 3000;
const COST_PER_DISTANCE_STEP = 40;
const COST_PER_DIRECTION_RANK = 15;

function overlap(a: Rect, b: Rect) {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

/** 선분이 사각형을 지나는지(Liang–Barsky 잘라내기) */
function segmentHitsRect([x1, y1]: [number, number], [x2, y2]: [number, number], r: Rect) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  let t0 = 0;
  let t1 = 1;
  const edges: [number, number][] = [
    [-dx, x1 - r.x],
    [dx, r.x + r.w - x1],
    [-dy, y1 - r.y],
    [dy, r.y + r.h - y1],
  ];
  for (const [p, q] of edges) {
    if (p === 0) {
      if (q < 0) return false;
      continue;
    }
    const t = q / p;
    if (p < 0) t0 = Math.max(t0, t);
    else t1 = Math.min(t1, t);
    if (t0 > t1) return false;
  }
  return true;
}

/** 방향과 거리로 알약 가운데 위치를 정한다. 거리는 점에서 알약 가장자리까지 */
function offsetFor([ux, uy]: [number, number], dist: number, w: number, h: number): CalloutOffset {
  return { dx: ux * (dist + w / 2), dy: uy * (dist + h / 2) };
}

/** 코스 바깥쪽(코스 가운데에서 점으로 향하는 쪽)에 가까운 방향부터 늘어놓는다 */
function directionsFor(a: CalloutAnchor, center: [number, number] | null) {
  if (!center) return DIRECTIONS;
  const ox = a.x - center[0];
  const oy = a.y - center[1];
  const len = Math.hypot(ox, oy);
  if (len < 1) return DIRECTIONS;
  return DIRECTIONS.map((d, i) => ({ d, i, s: (d[0] * ox + d[1] * oy) / len }))
    .sort((p, q) => q.s - p.s || p.i - q.i)
    .map((x) => x.d);
}

export type LayoutOptions = {
  /** 코스 선(화면 좌표 px). 알약이 이 선을 가리지 않게 한다 */
  route?: [number, number][];
  /** 지금 보이는 지도 영역(화면 좌표 px). 알약이 밖으로 잘리지 않게 한다 */
  viewport?: Rect;
};

/** 지도 테두리와 알약 사이에 둘 여백(px) */
const VIEWPORT_INSET = 4;

/**
 * 알약 자리를 정한다. anchors는 화면 좌표(px)의 점 위치와 알약 크기이고, 놓을 순서대로 준다.
 * 이미 놓은 알약, 모든 점, 코스 선, 지도 테두리 밖을 피하고, 그중 점에 가깝고 코스 바깥쪽인 자리를 고른다.
 */
export function layoutCallouts(anchors: CalloutAnchor[], opts: LayoutOptions = {}): Map<string, CalloutOffset> {
  const dots: Rect[] = anchors.map((a) => ({ x: a.x - DOT / 2, y: a.y - DOT / 2, w: DOT, h: DOT }));
  const route = opts.route ?? [];
  let center: [number, number] | null = null;
  if (route.length > 1) {
    const xs = route.map((p) => p[0]);
    const ys = route.map((p) => p[1]);
    center = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
  }
  const v = opts.viewport;
  const view = v
    ? { x: v.x + VIEWPORT_INSET, y: v.y + VIEWPORT_INSET, w: v.w - VIEWPORT_INSET * 2, h: v.h - VIEWPORT_INSET * 2 }
    : null;
  const placed: Rect[] = [];
  const out = new Map<string, CalloutOffset>();
  for (const a of anchors) {
    let best: { off: CalloutOffset; rect: Rect; cost: number } | null = null;
    const dirs = directionsFor(a, center);
    DISTANCES.forEach((dist, di) => {
      dirs.forEach((dir, ri) => {
        const off = offsetFor(dir, dist, a.w, a.h);
        const rect = { x: a.x + off.dx - a.w / 2, y: a.y + off.dy - a.h / 2, w: a.w, h: a.h };
        const padded = { x: rect.x - GAP, y: rect.y - GAP, w: rect.w + GAP * 2, h: rect.h + GAP * 2 };
        let cost = di * COST_PER_DISTANCE_STEP + ri * COST_PER_DIRECTION_RANK;
        for (const r of placed) cost += overlap(padded, r) * COST_OVERLAP_PER_PX;
        for (const d of dots) cost += overlap(padded, d) * COST_OVERLAP_PER_PX;
        if (view) cost += (rect.w * rect.h - overlap(rect, view)) * COST_OUTSIDE_PER_PX;
        for (let i = 1; i < route.length; i++) {
          if (segmentHitsRect(route[i - 1], route[i], padded)) {
            cost += COST_ROUTE_HIT;
            break;
          }
        }
        if (!best || cost < best.cost) best = { off, rect, cost };
      });
    });
    if (best) {
      const b = best as { off: CalloutOffset; rect: Rect };
      placed.push(b.rect);
      out.set(a.key, b.off);
    }
  }
  return out;
}

/** 알약 크기(px). 글꼴은 pillHtml과 같다 */
const PILL_H = 20;
let canvas: HTMLCanvasElement | null = null;
export function pillSize(text: string): { w: number; h: number } {
  if (typeof document !== "undefined") {
    canvas ??= document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.font = "600 11px system-ui, sans-serif";
      // 좌우 여백 7px씩과 흰 테두리 2px씩
      return { w: Math.ceil(ctx.measureText(text).width) + 18, h: PILL_H };
    }
  }
  return { w: text.length * 11 + 18, h: PILL_H };
}

/** 점, 잇는 선, 알약을 한 덩어리로 그린다. 덩어리의 (0,0)이 실제 위치다 */
export function calloutHtml(c: MapCallout, off: CalloutOffset) {
  const lineColor = "rgba(24,24,27,.7)";
  // 선은 알약 아래로 들어가 알약 가장자리에서 끝나 보인다
  const line = `<svg width="1" height="1" style="position:absolute;left:0;top:0;overflow:visible;pointer-events:none"><line x1="0" y1="0" x2="${off.dx}" y2="${off.dy}" stroke="${lineColor}" stroke-width="1.5"/></svg>`;
  const dot = `<div style="position:absolute;left:0;top:0;transform:translate(-50%,-50%);width:${DOT}px;height:${DOT}px;border-radius:50%;background:${c.color};border:2px solid #fff;box-shadow:0 0 0 1px rgba(0,0,0,.25);cursor:pointer"></div>`;
  const pill = `<div style="position:absolute;left:${off.dx}px;top:${off.dy}px">${pillHtml(c.text, c.color, {
    selected: c.selected,
    title: c.title,
  })}</div>`;
  return `<div style="position:relative;width:0;height:0">${line}${dot}${pill}</div>`;
}

// 네이버 지도 타입 정의는 공개 지도에 필요한 만큼만 있어 여기서는 느슨하게 쓴다
/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * 표시들을 지도에 올리고, 확대 단계가 바뀔 때마다 알약 자리를 다시 정한다. route는 가리지 말아야 할 코스 선이다.
 * 돌려준 함수를 부르면 모두 지운다.
 */
export function mountCallouts(
  maps: any,
  map: any,
  items: MapCallout[],
  route: [number, number][] = [],
  /** 지도 오른쪽 끝에서 알약을 비워 둘 폭(px). 지도 위 단추 줄이 가리지 않게 한다 */
  reserveRight: () => number = () => 0,
): () => void {
  const order = items
    .map((c, i) => ({ c, i }))
    .sort((a, b) => (a.c.selected === b.c.selected ? 0 : a.c.selected ? -1 : 1) || (a.c.priority ?? 0) - (b.c.priority ?? 0) || a.i - b.i)
    .map((x) => x.c);
  const sizes = new Map(order.map((c) => [c.key, pillSize(c.text)]));
  const markers = order.map((c) => {
    const marker = new maps.Marker({
      map,
      position: new maps.LatLng(c.position[0], c.position[1]),
      icon: { content: calloutHtml(c, { dx: 0, dy: -20 }), anchor: new maps.Point(0, 0) },
      zIndex: c.selected ? 40 : (c.zIndex ?? 20),
    });
    const listener = c.onClick ? maps.Event.addListener(marker, "click", c.onClick) : null;
    return { c, marker, listener };
  });

  const relayout = () => {
    const proj = map.getProjection?.();
    if (!proj) return;
    const anchors = order.map((c) => {
      const p = proj.fromCoordToOffset(new maps.LatLng(c.position[0], c.position[1]));
      const s = sizes.get(c.key)!;
      return { key: c.key, x: p.x, y: p.y, w: s.w, h: s.h };
    });
    // 코스 선도 화면 좌표로 바꾼다. 4px보다 가까운 점은 건너뛰어 계산을 줄인다
    const routePx: [number, number][] = [];
    for (const [lat, lng] of route) {
      const p = proj.fromCoordToOffset(new maps.LatLng(lat, lng));
      const last = routePx[routePx.length - 1];
      if (!last || Math.abs(p.x - last[0]) + Math.abs(p.y - last[1]) >= 4) routePx.push([p.x, p.y]);
    }
    // 보이는 영역: 좌표는 지도 칸 기준이므로 가운데에서 칸 크기의 반씩
    let viewport: Rect | undefined;
    const size = map.getSize?.();
    const center = map.getCenter?.();
    if (size && center) {
      const c = proj.fromCoordToOffset(center);
      viewport = {
        x: c.x - size.width / 2,
        y: c.y - size.height / 2,
        w: Math.max(40, size.width - reserveRight()),
        h: size.height,
      };
    }
    const offsets = layoutCallouts(anchors, { route: routePx, viewport });
    for (const { c, marker } of markers) {
      const off = offsets.get(c.key) ?? { dx: 0, dy: -20 };
      marker.setIcon({ content: calloutHtml(c, off), anchor: new maps.Point(0, 0) });
    }
  };
  relayout();
  // 확대·이동 뒤 잠시 멈추면 다시 놓는다(보이는 영역이 바뀌면 테두리 쪽 알약 자리도 바뀐다).
  // 네이버 지도는 코드로 옮길 때 idle을 보내지 않아 bounds_changed를 쓰고, 끌기 중에는 기다린다
  let timer: ReturnType<typeof setTimeout> | undefined;
  const boundsListener = maps.Event.addListener(map, "bounds_changed", () => {
    clearTimeout(timer);
    timer = setTimeout(relayout, 120);
  });

  return () => {
    clearTimeout(timer);
    maps.Event.removeListener(boundsListener);
    for (const { marker, listener } of markers) {
      if (listener) maps.Event.removeListener(listener);
      marker.setMap(null);
    }
  };
}
