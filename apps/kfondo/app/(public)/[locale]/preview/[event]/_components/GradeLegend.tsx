"use client";

import { GRADE_BANDS } from "./ElevationProfile";

/** 경사 범례: 색과 글자를 함께. 프로필 바로 아래 */
export function GradeLegend() {
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground" aria-label="경사 범례">
      {GRADE_BANDS.map((b) => (
        <li key={b.label} className="flex items-center gap-1">
          <span className="inline-block h-2.5 w-3.5 rounded-sm border border-border" style={{ background: `var(${b.varName})` }} />
          {b.label}
        </li>
      ))}
    </ul>
  );
}
