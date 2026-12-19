import { layoutCallouts, type CalloutAnchor } from "./map-callouts";

const rectOf = (a: CalloutAnchor, off: { dx: number; dy: number }) => ({
  x: a.x + off.dx - a.w / 2,
  y: a.y + off.dy - a.h / 2,
  w: a.w,
  h: a.h,
});
const overlaps = (p: ReturnType<typeof rectOf>, q: ReturnType<typeof rectOf>) =>
  p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h;

function expectNoOverlap(anchors: CalloutAnchor[]) {
  const offs = layoutCallouts(anchors);
  const rects = anchors.map((a) => rectOf(a, offs.get(a.key)!));
  for (let i = 0; i < rects.length; i++)
    for (let j = i + 1; j < rects.length; j++) expect(overlaps(rects[i], rects[j])).toBe(false);
  // 알약은 어느 점도 덮지 않는다
  for (const r of rects)
    for (const a of anchors) expect(a.x > r.x && a.x < r.x + r.w && a.y > r.y && a.y < r.y + r.h).toBe(false);
}

it("같은 자리의 두 지점은 알약이 겹치지 않는다", () => {
  expectNoOverlap([
    { key: "aid", x: 100, y: 100, w: 44, h: 20 },
    { key: "split", x: 100, y: 100, w: 56, h: 20 },
  ]);
});

it("몇 px 떨어진 지점들도 알약이 겹치지 않는다", () => {
  expectNoOverlap([
    { key: "a", x: 100, y: 100, w: 44, h: 20 },
    { key: "b", x: 106, y: 103, w: 56, h: 20 },
    { key: "c", x: 112, y: 98, w: 56, h: 20 },
    { key: "d", x: 96, y: 110, w: 40, h: 20 },
  ]);
});

it("혼자 있는 지점은 위쪽 가까이에 놓는다", () => {
  const off = layoutCallouts([{ key: "a", x: 0, y: 0, w: 40, h: 20 }]).get("a")!;
  expect(off.dx).toBe(0);
  expect(off.dy).toBeLessThan(0);
  expect(off.dy).toBeGreaterThan(-30);
});

// 가로 200 × 세로 200 네모 루프. 코스 선은 이 네 변을 지난다
const loop: [number, number][] = [
  [0, 0],
  [200, 0],
  [200, 200],
  [0, 200],
  [0, 0],
];

it("알약은 코스 선을 가리지 않는다", () => {
  const anchors = [
    { key: "top", x: 100, y: 0, w: 44, h: 20 },
    { key: "right", x: 200, y: 100, w: 56, h: 20 },
    { key: "bottom", x: 100, y: 200, w: 56, h: 20 },
  ];
  const offs = layoutCallouts(anchors, { route: loop });
  for (const a of anchors) {
    const r = rectOf(a, offs.get(a.key)!);
    const crossesX = (y: number) => r.y < y && y < r.y + r.h && r.x < 200 && r.x + r.w > 0;
    const crossesY = (x: number) => r.x < x && x < r.x + r.w && r.y < 200 && r.y + r.h > 0;
    expect(crossesX(0) || crossesX(200) || crossesY(0) || crossesY(200)).toBe(false);
  }
});

it("코스 아래쪽 지점은 알약을 아래에, 오른쪽 지점은 오른쪽에 놓는다", () => {
  const offs = layoutCallouts(
    [
      { key: "bottom", x: 100, y: 200, w: 56, h: 20 },
      { key: "right", x: 200, y: 100, w: 56, h: 20 },
    ],
    { route: loop },
  );
  expect(offs.get("bottom")!.dy).toBeGreaterThan(0);
  expect(offs.get("right")!.dx).toBeGreaterThan(0);
});

it("지도 테두리 가까운 지점은 알약을 안쪽에 놓는다", () => {
  const viewport = { x: 0, y: 0, w: 300, h: 200 };
  const a = { key: "edge", x: 150, y: 195, w: 56, h: 20 };
  const off = layoutCallouts([a], { viewport }).get("edge")!;
  const r = rectOf(a, off);
  expect(r.y + r.h).toBeLessThanOrEqual(200);
  expect(r.y).toBeGreaterThanOrEqual(0);
});
