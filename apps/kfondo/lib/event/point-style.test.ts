import { autoEnds, distanceKm, pillHtml } from "./point-style";

describe("autoEnds", () => {
  const loop = { lat: [36.5, 36.6, 36.5005], lng: [128.7, 128.8, 128.7] };
  it("처음과 끝이 가까우면 하나로 합친다", () => {
    expect(autoEnds(loop.lat, loop.lng, false, false)).toEqual([
      { kind: "both", position: [36.5, 128.7] },
    ]);
  });
  it("직접 넣은 출발이 있으면 도착만 만든다", () => {
    expect(
      autoEnds(loop.lat, loop.lng, true, false).map((e) => e.kind),
    ).toEqual(["finish"]);
  });
  it("멀면 따로 만든다", () => {
    expect(
      autoEnds([36.5, 36.6], [128.7, 128.8], false, false).map((e) => e.kind),
    ).toEqual(["start", "finish"]);
  });
});

it("distanceKm는 위도 0.01도를 약 1.1km로 본다", () => {
  expect(distanceKm([36.5, 128.7], [36.51, 128.7])).toBeCloseTo(1.113, 2);
});

it("pillHtml은 글자를 이스케이프한다", () => {
  expect(pillHtml("<b>", "#000", { title: '"x"' })).toContain("&lt;b&gt;");
  expect(pillHtml("a", "#000", { title: '"x"' })).toContain(
    'title="&quot;x&quot;"',
  );
});
