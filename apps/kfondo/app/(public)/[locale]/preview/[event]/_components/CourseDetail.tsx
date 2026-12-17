"use client";

import { useMemo, useState } from "react";
import type { CourseProfile } from "../_lib/course-profile";
import { SUPPLY_KIND_LABEL } from "../_lib/fake-pois";
import { formatGrade, formatKm, formatM } from "../_lib/format";
import { ElevationProfile } from "./ElevationProfile";
import { PreviewMap } from "./PreviewMap";

type Props = {
  profile: CourseProfile;
  announcedKm: number;
  forceMapFail: boolean;
};

type Stop = { km: number; name: string; eleM: number; kind: string; fake: boolean };

const CATEGORY_LABEL: Record<string, string> = {
  HC: "HC",
  "1": "1급",
  "2": "2급",
  "3": "3급",
  "4": "4급",
};

export function FakeDataNotice({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
      <span className="kf-fake-tag">예시 데이터</span>
      {children}
    </p>
  );
}

export function CourseDetail({ profile, announcedKm, forceMapFail }: Props) {
  const [scrub, setScrub] = useState<number | null>(null);

  const stops = useMemo<Stop[]>(() => {
    const eleAt = (km: number) => profile.ele[Math.min(profile.ele.length - 1, Math.round(km / 0.1))];
    const list: Stop[] = [
      { km: 0, name: "출발", eleM: profile.ele[0], kind: "", fake: false },
      ...profile.summits.map((s) => ({ km: s.km, name: s.name, eleM: s.eleM, kind: "고개 정상", fake: true })),
      ...profile.supplies.map((s) => ({
        km: s.km,
        name: s.name,
        eleM: eleAt(s.km),
        kind: `보급 (${SUPPLY_KIND_LABEL[s.kind]}${s.cutoff ? ` · 컷오프 ${s.cutoff}` : ""})`,
        fake: true,
      })),
      { km: profile.totalKm, name: "결승", eleM: profile.ele[profile.ele.length - 1], kind: "", fake: false },
    ];
    return list.sort((a, b) => a.km - b.km);
  }, [profile]);

  const gainBetween = (fromKm: number, toKm: number) => {
    const a = Math.round(fromKm / 0.1);
    const b = Math.min(profile.ele.length - 1, Math.round(toKm / 0.1));
    let gain = 0;
    for (let i = a + 1; i <= b; i++) {
      const d = profile.ele[i] - profile.ele[i - 1];
      if (d > 0) gain += d;
    }
    return gain;
  };

  const highlight: [number, number] | null =
    scrub != null ? [profile.lat[scrub], profile.lng[scrub]] : null;
  const distanceGap = Math.abs(profile.totalKm - announcedKm) >= 1;

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <FakeDataNotice>
          고개 이름과 보급소 위치·컷오프는 화면 확인용 가짜입니다. 정상은 GPX에서 찾은 오르막 꼭대기에 두었습니다.
        </FakeDataNotice>
        <p className="text-xs text-muted-foreground kf-num">
          {profile.gpxYear}년 코스 GPX 기준 · 보급소 {profile.gpxYear}년 기준
          {distanceGap ? ` · GPX 거리 ${formatKm(profile.totalKm)} (안내 ${formatKm(announcedKm)})` : ""}
          {profile.fixedRanges.length > 0
            ? ` · GPX 고도 오류 ${profile.fixedRanges.length}곳 보정 (${profile.fixedRanges
                .map((r) => `${r.fromKm}~${r.toKm}km`)
                .join(", ")}, 점선 상자)`
            : ""}
        </p>
      </div>

      <ElevationProfile profile={profile} scrubIndex={scrub} onScrub={setScrub} />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <div>
            <h3 className="mb-2 font-semibold">
              오르막 {profile.climbs.length}곳{" "}
              <span className="text-xs font-normal text-muted-foreground">
                GPX에서 계산 · 등급은 Strava 기준(길이 m × 평균 경사 %)
              </span>
            </h3>
            {profile.climbs.length === 0 ? (
              <p className="text-sm text-muted-foreground">4급 이상 오르막이 없습니다.</p>
            ) : (
              <ul className="divide-y text-sm kf-num">
                {profile.climbs.map((c) => (
                  <li
                    key={c.startKm}
                    className="grid grid-cols-[2.25rem_minmax(0,1fr)_auto_auto_auto] items-baseline gap-x-3 py-2"
                  >
                    <span className="font-semibold">{CATEGORY_LABEL[c.category]}</span>
                    <span className="truncate text-muted-foreground">
                      {c.startKm.toFixed(1)}~{c.endKm.toFixed(1)}km
                    </span>
                    <span className="text-right">{formatKm(c.lengthKm)}</span>
                    <span className="text-right">{formatGrade(c.avgGrade)}</span>
                    <span className="text-right">+{formatM(c.gainM)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <h3 className="mb-2 font-semibold">구간표</h3>
            <div className="-mx-1 overflow-x-auto px-1 pb-1">
              <table className="w-full min-w-[340px] text-sm kf-num">
                <thead className="text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="py-1 pr-2 font-normal">km</th>
                    <th className="py-1 pr-2 font-normal">지점</th>
                    <th className="py-1 pr-2 text-right font-normal">고도</th>
                    <th className="py-1 text-right font-normal">다음 지점까지</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {stops.map((s, i) => {
                    const next = stops[i + 1];
                    return (
                      <tr key={`${s.name}-${s.km}`}>
                        <td className="py-2 pr-2 align-top">{s.km.toFixed(1)}</td>
                        <td className="py-2 pr-2 align-top">
                          <span className="font-semibold">{s.name}</span>
                          {s.fake ? <span className="kf-fake-tag ml-1">예시</span> : null}
                          {s.kind ? <div className="text-xs text-muted-foreground">{s.kind}</div> : null}
                        </td>
                        <td className="py-2 pr-2 text-right align-top">{formatM(s.eleM)}</td>
                        <td className="py-2 text-right align-top text-muted-foreground">
                          {next ? `${formatKm(next.km - s.km)} · +${formatM(gainBetween(s.km, next.km))}` : "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <PreviewMap
          lat={profile.lat}
          lng={profile.lng}
          highlight={highlight}
          forceFail={forceMapFail}
          rideWithGpsUrl={profile.rideWithGpsUrl}
          stravaUrl={profile.stravaUrl}
        />
      </div>
    </div>
  );
}
