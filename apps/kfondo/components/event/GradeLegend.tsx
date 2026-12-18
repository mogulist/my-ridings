"use client";

import { useTranslations } from "next-intl";
import { GRADE_BANDS } from "./ElevationProfile";

/** 경사 범례: 색과 글자를 함께. 프로필 바로 아래 한 줄(12px) */
export function GradeLegend() {
  const t = useTranslations("eventUi.profile");
  return (
    <ul className="flex flex-nowrap gap-x-3 overflow-hidden whitespace-nowrap text-[10px] leading-3 text-muted-foreground" aria-label={t("gradeLegend")}>
      {GRADE_BANDS.map((b) => (
        <li key={b.key} className="flex items-center gap-1">
          <span className="inline-block h-2 w-3 shrink-0 rounded-sm border border-border" style={{ background: `var(${b.varName})` }} />
          {t(`grade.${b.key}`)}
        </li>
      ))}
    </ul>
  );
}
