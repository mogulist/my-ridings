"use client";

import { useState } from "react";

export type DevState = "normal" | "loading" | "empty" | "error";
export type DevTarget = "all" | "results" | "course" | "trend";

export type DevSettings = {
  state: DevState;
  target: DevTarget;
  mapFail: boolean;
  upcoming: boolean;
  reducedMotion: boolean;
};

export const DEFAULT_DEV: DevSettings = {
  state: "normal",
  target: "all",
  mapFail: false,
  upcoming: false,
  reducedMotion: false,
};

/** 시안 확인용. 실제 페이지에는 넣지 않는다 */
export function DevStateSwitch({ value, onChange }: { value: DevSettings; onChange: (v: DevSettings) => void }) {
  const [open, setOpen] = useState(false);
  const changed = JSON.stringify(value) !== JSON.stringify(DEFAULT_DEV);

  return (
    <div className="fixed right-3 bottom-3 z-50 text-sm">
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
              onChange={(e) => onChange({ ...value, target: e.target.value as DevTarget })}
            >
              <option value="all">전체</option>
              <option value="results">올해 결과만</option>
              <option value="course">코스 상세만</option>
              <option value="trend">연도별 비교만</option>
            </select>
          </label>
          {(
            [
              ["mapFail", "지도 로딩 실패 흉내"],
              ["upcoming", "예정 대회처럼 보기 (순서 바뀜)"],
              ["reducedMotion", "동작 줄이기 흉내"],
            ] as const
          ).map(([key, label]) => (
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
          <button type="button" className="h-10 w-full rounded border" onClick={() => onChange(DEFAULT_DEV)}>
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

export function stateFor(dev: DevSettings, area: Exclude<DevTarget, "all">): DevState {
  return dev.target === "all" || dev.target === area ? dev.state : "normal";
}
