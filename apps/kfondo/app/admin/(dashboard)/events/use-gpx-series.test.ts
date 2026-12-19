import { latLngAt, nearestKm, pathBetween, type GpxSeries } from "./use-gpx-series";

// 북쪽으로 0.1km씩 가는 1km 직선
const series: GpxSeries = {
  km: Array.from({ length: 11 }, (_, i) => i / 10),
  ele: Array(11).fill(0),
  lat: Array.from({ length: 11 }, (_, i) => 36 + (i * 0.1) / 111.32),
  lng: Array(11).fill(128),
  totalKm: 1,
};

describe("GPX 점 찾기", () => {
  it("가장 가까운 km와 떨어진 거리", () => {
    const r = nearestKm(series, 36 + 0.52 / 111.32, 128);
    expect(r.km).toBe(0.5);
    expect(r.distanceKm).toBeCloseTo(0.02, 2);
  });

  it("km 위치와 범위", () => {
    expect(latLngAt(series, 0.3)).toEqual([series.lat[3], 128]);
    expect(latLngAt(series, 5)).toEqual([series.lat[10], 128]);
    expect(pathBetween(series, 0.2, 0.4)).toHaveLength(3);
  });
});
