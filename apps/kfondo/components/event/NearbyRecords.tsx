"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { formatDiff, formatDuration } from "@/lib/event/format";
import { useFmt } from "./use-fmt";

type Props = {
  /** 정렬된 완주 시간. 브라우저에서 기록을 읽기 전에는 null */
  lists: { all: number[]; male: number[]; female: number[] } | null;
  /** 서버가 계산한 앞뒤 10명(기존 결과 화면과 같은 목록). 기록을 읽기 전에 쓴다 */
  initialAround: { msec: number; isInput: boolean }[];
  initialRank: number | null;
  myMs: number;
  /** KOM 구간 기록이면 true */
  isKom: boolean;
};

type GenderFilter = "all" | "M" | "F";
const STEP = 10;

/** 순위: 내 앞 사람은 그대로, 내 뒤 사람은 내가 끼어 한 칸씩 밀린 순위 */
function aroundFrom(sorted: number[], myMs: number, before: number, after: number) {
  const cut = sorted.findIndex((v) => v > myMs);
  const idx = cut === -1 ? sorted.length : cut;
  const ahead = sorted.filter((v) => v < myMs).length;
  const faster = sorted.slice(Math.max(0, idx - before), idx).map((ms, i, arr) => ({
    ms,
    rank: idx - arr.length + i + 1,
    mine: false,
  }));
  const slower = sorted.slice(idx, idx + after).map((ms, i) => ({ ms, rank: idx + i + 2, mine: false }));
  return {
    rows: [...faster, { ms: myMs, rank: ahead + 1, mine: true }, ...slower],
    moreBefore: idx - before > 0,
    moreAfter: idx + after < sorted.length,
    total: sorted.length,
  };
}

/** 기존 결과 화면의 에메랄드 세로줄 모양을 이어받고, 줄마다 순위를 더했다 */
export function NearbyRecords({ lists, initialAround, initialRank, myMs, isKom }: Props) {
  const t = useTranslations("eventUi.nearby");
  const fmt = useFmt();
  const [gender, setGender] = useState<GenderFilter>("all");
  const [before, setBefore] = useState(STEP);
  const [after, setAfter] = useState(STEP);

  const view = lists
    ? aroundFrom(gender === "all" ? lists.all : gender === "M" ? lists.male : lists.female, myMs, before, after)
    : (() => {
        // 서버 목록: 앞뒤 10명이 정렬된 배열에서 연속으로 잘라 온 것이라 순위를 위치로 셀 수 있다
        const meIdx = initialAround.findIndex((r) => r.isInput);
        const rank = initialRank ?? 1;
        return {
          rows: initialAround.map((r, i) => ({
            ms: r.msec,
            rank: r.isInput ? rank : i < meIdx ? rank - (meIdx - i) : rank + (i - meIdx),
            mine: r.isInput,
          })),
          moreBefore: false,
          moreAfter: false,
          total: null as number | null,
        };
      })();

  const hasGender = Boolean(lists && (lists.male.length > 0 || lists.female.length > 0));

  return (
    <section aria-labelledby="s-nearby" className="space-y-3">
      <div className="flex items-center justify-center gap-3">
        <span className="h-px flex-1 bg-linear-to-l from-emerald-300/60 to-transparent dark:from-emerald-700/50" />
        <h2 id="s-nearby" className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">
          {isKom ? t("titleKom") : t("title")}
        </h2>
        <span className="h-px flex-1 bg-linear-to-r from-emerald-300/60 to-transparent dark:from-emerald-700/50" />
      </div>

      {hasGender ? (
        <div className="flex justify-center">
          <div className="inline-flex rounded-md border p-0.5" role="radiogroup" aria-label={t("genderAria")}>
            {(
              [
                ["all", t("all")],
                ["M", t("male")],
                ["F", t("female")],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={gender === value}
                onClick={() => setGender(value)}
                className={`h-9 min-w-14 rounded px-3 text-sm ${gender === value ? "bg-muted font-semibold" : "text-muted-foreground"}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <div className="mx-auto w-fit">
        {view.moreBefore ? (
          <button
            type="button"
            onClick={() => setBefore((b) => b + STEP)}
            className="mb-1 h-10 w-full rounded-md text-sm text-muted-foreground hover:bg-muted/60"
          >
            {t("moreBefore", { v0: STEP })}
          </button>
        ) : null}
        <ol className="relative flex flex-col kf-num" aria-label={isKom ? t("titleKom") : t("title")}>
          <span
            aria-hidden
            className="absolute top-2 bottom-2 left-[4.75rem] w-px -translate-x-1/2 bg-linear-to-b from-emerald-200 via-emerald-300/70 to-emerald-200 dark:from-emerald-900 dark:via-emerald-700/60 dark:to-emerald-900"
          />
          {view.rows.map((r, i) => (
            <li key={`${r.ms}-${i}`} className="flex items-center py-1.5" aria-current={r.mine ? "true" : undefined}>
              <span
                className={`w-16 shrink-0 pr-2 text-right text-sm ${r.mine ? "font-bold text-emerald-600 dark:text-emerald-400" : "text-muted-foreground"}`}
              >
                {fmt.rank(r.rank)}
              </span>
              <span className="relative z-10 flex w-5 shrink-0 justify-center">
                <span
                  aria-hidden
                  className={
                    r.mine
                      ? "h-2.5 w-2.5 rounded-full bg-emerald-500 ring-4 ring-emerald-500/20"
                      : "h-1.5 w-1.5 rounded-full bg-emerald-200 dark:bg-emerald-800"
                  }
                />
              </span>
              <span className="flex items-baseline gap-2 pl-1">
                <span
                  className={
                    r.mine
                      ? "rounded-full border border-emerald-500/60 bg-white px-4 py-1 text-base font-extrabold tabular-nums text-emerald-600 shadow-sm dark:bg-slate-900 dark:text-emerald-400"
                      : "px-1 py-0.5 text-sm tabular-nums text-foreground/80"
                  }
                >
                  {formatDuration(r.ms)}
                  {!r.mine ? (
                    <span className="text-[11px] text-muted-foreground">.{String(Math.floor((r.ms % 1000) / 10)).padStart(2, "0")}</span>
                  ) : null}
                </span>
                <span
                  className={
                    r.mine
                      ? "text-[11px] font-semibold text-emerald-600 dark:text-emerald-400"
                      : "w-14 text-[11px] font-medium tabular-nums text-muted-foreground"
                  }
                >
                  {r.mine ? t("me") : formatDiff(r.ms - myMs)}
                </span>
              </span>
            </li>
          ))}
        </ol>
        {view.moreAfter ? (
          <button
            type="button"
            onClick={() => setAfter((a) => a + STEP)}
            className="mt-1 h-10 w-full rounded-md text-sm text-muted-foreground hover:bg-muted/60"
          >
            {t("moreAfter", { v0: STEP })}
          </button>
        ) : null}
      </div>
      <p className="text-center text-xs text-muted-foreground">
        {gender === "all" ? t("note") : t("noteGender", { v0: gender === "M" ? t("maleLong") : t("femaleLong") })}
      </p>
    </section>
  );
}
