"use client";

import { useCallback, useEffect, useState } from "react";
import { FAKE_COURSE, FAKE_FROM_YEAR } from "@/lib/event/dev-fake";

export type DevState = "normal" | "loading" | "empty" | "error";

export type DevSettings = {
  state: DevState;
  /** "all" 또는 영역 id */
  target: string;
  mapFail: boolean;
  upcoming: boolean;
  reducedMotion: boolean;
  /** 점 차트 종목 수 흉내: 실제, 1개, 3개(가짜 종목 추가) */
  courseCount: "actual" | "1" | "3";
};

export const DEFAULT_DEV: DevSettings = {
  state: "normal",
  target: "all",
  mapFail: false,
  upcoming: false,
  reducedMotion: false,
  courseCount: "actual",
};

/** 개발 서버에서만 보인다. 운영 빌드에서는 NODE_ENV가 "production"으로 박혀 스위치가 그려지지 않는다 */
export const DEV_SWITCH_ENABLED = process.env.NODE_ENV === "development";

/**
 * 영역별 개발 상태. '다시 시도'를 누르면 그 영역만 강제 상태를 풀고(clear) 실제 데이터를 다시 읽는다.
 * 스위치를 다시 바꾸면 풀린 영역도 새 설정을 따른다.
 */
export function useDevState() {
  const [dev, setDevRaw] = useState<DevSettings>(DEFAULT_DEV);
  const [cleared, setCleared] = useState<string[]>([]);
  const setDev = useCallback((v: DevSettings) => {
    setDevRaw(v);
    setCleared([]);
  }, []);
  const stateFor = useCallback(
    (area: string): DevState =>
      cleared.includes(area) ? "normal" : dev.target === "all" || dev.target === area ? dev.state : "normal",
    [dev, cleared],
  );
  const clear = useCallback((area: string) => setCleared((c) => (c.includes(area) ? c : [...c, area])), []);
  return { dev, setDev, stateFor, clear };
}

const MANY_KEY = "kf-dev-many";

export function useDevMany(): [boolean, (v: boolean) => void] {
  const [on, setOn] = useState(false);
  useEffect(() => {
    // 개발 서버에서만. 저장값은 화면이 뜬 뒤에 읽는다
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (DEV_SWITCH_ENABLED) setOn(sessionStorage.getItem(MANY_KEY) === "1");
  }, []);
  const set = useCallback((v: boolean) => {
    sessionStorage.setItem(MANY_KEY, v ? "1" : "0");
    setOn(v);
  }, []);
  return [DEV_SWITCH_ENABLED && on, set];
}

type Props = {
  value: DevSettings;
  onChange: (v: DevSettings) => void;
  areas: [id: string, label: string][];
  options?: { mapFail?: boolean; upcoming?: boolean; courseCount?: boolean };
  /** 시험용 가짜 종목·연도 켜기 */
  many?: { value: boolean; onChange: (v: boolean) => void };
};

export function DevStateSwitch({ value, onChange, areas, options = {}, many }: Props) {
  const [open, setOpen] = useState(false);
  if (!DEV_SWITCH_ENABLED) return null;
  const changed = JSON.stringify(value) !== JSON.stringify(DEFAULT_DEV) || Boolean(many?.value);

  const checks = (
    [
      ["mapFail", "지도 로딩 실패 흉내", options.mapFail],
      ["upcoming", "예정 대회처럼 보기", options.upcoming],
      ["reducedMotion", "동작 줄이기 흉내", true],
    ] as const
  ).filter(([, , on]) => on);

  return (
    <div className="fixed right-3 bottom-3 z-50 text-sm" data-dev-switch>
      {open ? (
        <div className="w-72 space-y-3 rounded-lg border bg-background p-3 shadow-lg" role="dialog" aria-label="개발용 상태 스위치">
          <div className="flex items-center justify-between">
            <strong>개발용 상태 스위치</strong>
            <button type="button" className="h-9 px-2 text-muted-foreground" onClick={() => setOpen(false)}>
              닫기
            </button>
          </div>
          <label className="block space-y-1">
            <span className="text-xs text-muted-foreground">상태</span>
            <select
              className="h-10 w-full rounded border bg-background px-2"
              value={value.state}
              onChange={(e) => onChange({ ...value, state: e.target.value as DevState })}
            >
              <option value="normal">정상 (실제 데이터)</option>
              <option value="loading">로딩</option>
              <option value="empty">빈 값</option>
              <option value="error">오류</option>
            </select>
          </label>
          <label className="block space-y-1">
            <span className="text-xs text-muted-foreground">적용할 영역</span>
            <select
              className="h-10 w-full rounded border bg-background px-2"
              value={value.target}
              onChange={(e) => onChange({ ...value, target: e.target.value })}
            >
              <option value="all">전체</option>
              {areas.map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          {options.courseCount ? (
            <label className="block space-y-1">
              <span className="text-xs text-muted-foreground">점 차트 종목 수</span>
              <select
                className="h-10 w-full rounded border bg-background px-2"
                value={value.courseCount}
                onChange={(e) => onChange({ ...value, courseCount: e.target.value as DevSettings["courseCount"] })}
              >
                <option value="actual">실제</option>
                <option value="1">1개 (첫 종목만)</option>
                <option value="3">3개 (가짜 종목 추가)</option>
              </select>
            </label>
          ) : null}
          {checks.map(([key, label]) => (
            <label key={key} className="flex min-h-10 items-center gap-2">
              <input
                type="checkbox"
                className="size-4"
                checked={value[key]}
                onChange={(e) => onChange({ ...value, [key]: e.target.checked })}
              />
              {label}
            </label>
          ))}
          {many ? (
            <label className="flex min-h-10 items-center gap-2">
              <input
                type="checkbox"
                className="size-4"
                checked={many.value}
                onChange={(e) => many.onChange(e.target.checked)}
              />
              가짜 종목({FAKE_COURSE.name})·{FAKE_FROM_YEAR}년부터 연도
            </label>
          ) : null}
          <button
            type="button"
            className="h-10 w-full rounded border"
            onClick={() => {
              onChange(DEFAULT_DEV);
              many?.onChange(false);
            }}
          >
            처음 상태로
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="h-11 rounded-full border bg-background px-4 font-semibold shadow-md"
        >
          개발 스위치{changed ? " ●" : ""}
        </button>
      )}
    </div>
  );
}
