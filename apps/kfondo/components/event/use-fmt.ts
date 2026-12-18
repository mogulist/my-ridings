"use client";

import { useLocale } from "next-intl";
import { useMemo } from "react";
import { formatDateKo, parseEventDate } from "@/lib/event/format";

/**
 * 언어마다 다른 숫자 표기. 순위 "55위" / "#55", 인원 "2,439명" / "2,439", 날짜.
 * 시간·거리·고도·경사·비율은 두 언어가 같아 lib/event/format.ts를 그대로 쓴다.
 */
export function useFmt() {
  const locale = useLocale();
  return useMemo(() => {
    const en = locale === "en";
    const num = (n: number) => n.toLocaleString(en ? "en-US" : "ko-KR");
    return {
      locale,
      num,
      rank: (r: number) => (en ? `#${num(r)}` : `${num(r)}위`),
      count: (n: number) => (en ? num(n) : `${num(n)}명`),
      // 한국어 "2026. 6. 20 (토)", 영어 "Sat, 20 Jun 2026"
      date: (value: string) => {
        if (!en) return formatDateKo(value);
        const d = parseEventDate(value);
        return d
          ? new Intl.DateTimeFormat("en-GB", {
              weekday: "short",
              day: "numeric",
              month: "short",
              year: "numeric",
              timeZone: "UTC",
            }).format(d)
          : value;
      },
    };
  }, [locale]);
}
