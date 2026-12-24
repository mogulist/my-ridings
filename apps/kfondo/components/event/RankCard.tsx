"use client";

import { useTranslations } from "next-intl";
import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { RiderPoint } from "@/lib/event/records";
import { DotHistogram } from "./DotHistogram";
import { useFmt } from "./use-fmt";

type Gender = "male" | "female";

export type RankCardProps = {
  year: string;
  eventName: string;
  eventDate: string;
  parsedTime: string;
  isKomScope: boolean;
  komOnly: boolean;
  courseInfo: { name: string; distance: number; elevation: number | null } | undefined;
  rank: number | null;
  percentile: number | null;
  percentileByParticipants: number | null;
  totalParticipants: number | null;
  finishers: number;
  rankMale: number | null;
  rankFemale: number | null;
  finishersMale: number;
  finishersFemale: number;
  /** 작은 점 차트. 아직 못 읽었으면 null(같은 높이의 회색 틀) */
  points: RiderPoint[] | null;
  myMs: number;
};

const fmtPct = (v: number | null) => (v != null ? `${v.toFixed(1)}%` : "-");

/**
 * 순위 카드. 기존 기록 찾기 결과 화면의 RecordResultHero를 다듬은 것.
 * 그대로 둔 것: 흰색→emerald-50 바탕, emerald-200 테두리, 장식 원, 코스 배지, 큰 에메랄드 기록, 통계 세 칸, 성별 순위 토글, kfondo.cc.
 * 바꾼 것: 375px 휴대폰 한 화면에 들어가게 여백을 줄였고, 순위에 "몇 명 중"을, 상위 %에 "누구 중"을 함께 적었고, 작은 점 차트를 넣었다.
 */
export function RankCard(props: RankCardProps) {
  const {
    year,
    eventName,
    eventDate,
    parsedTime,
    isKomScope,
    komOnly,
    courseInfo,
    rank,
    percentile,
    percentileByParticipants,
    totalParticipants,
    finishers,
    rankMale,
    rankFemale,
    finishersMale,
    finishersFemale,
    points,
    myMs,
  } = props;
  const t = useTranslations("eventUi.card");
  const fmt = useFmt();
  const n = fmt.num;
  const [gender, setGender] = React.useState<Gender | null>(null);

  const hasStats = rank != null;
  const hasGender = rankMale != null || rankFemale != null;
  const genderRank = gender === "male" ? rankMale : rankFemale;
  const genderFinishers = gender === "male" ? finishersMale : finishersFemale;
  const k = isKomScope ? "Kom" : "";

  const toggleItemClass =
    "h-7 min-h-7 rounded-sm border border-transparent bg-transparent px-2.5 py-0 text-sm font-medium leading-none shadow-none ring-offset-0 hover:bg-transparent hover:text-foreground data-[state=on]:border-input data-[state=on]:bg-background data-[state=on]:text-foreground data-[state=on]:shadow-none focus-visible:z-10";

  return (
    <article
      id="rank-card"
      aria-label={t("aria")}
      className="relative overflow-hidden rounded-3xl border border-emerald-200/70 bg-gradient-to-br from-white to-emerald-50/60 px-4 py-4 shadow-sm dark:border-emerald-900/50 dark:from-slate-900 dark:to-emerald-950/30 sm:px-8 sm:py-7"
    >
      <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-emerald-400/10" />
      <div aria-hidden className="pointer-events-none absolute -bottom-16 -left-16 h-48 w-48 rounded-full bg-emerald-400/10" />

      <div className="relative z-10 flex flex-col">
        {eventDate ? <span className="text-xs font-medium text-muted-foreground kf-num">{fmt.date(eventDate)}</span> : null}
        <h1 id="page-title" className="mt-0.5 text-xl font-extrabold leading-tight text-foreground sm:text-2xl">
          {year} {eventName}
        </h1>
        {courseInfo ? (
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Badge className="bg-blue-600 text-white">{courseInfo.name}</Badge>
            <Badge
              className={
                isKomScope
                  ? "border border-violet-500 bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-200"
                  : "bg-emerald-600 text-white"
              }
            >
              {isKomScope ? "KOM" : t("finishBadge")}
            </Badge>
            <Badge className="bg-green-600 text-white">{courseInfo.distance}km</Badge>
            {courseInfo.elevation ? <Badge className="bg-orange-500 text-white">↑{n(courseInfo.elevation)}m</Badge> : null}
          </div>
        ) : null}

        <div className="mt-4 flex flex-col items-center">
          <span className="text-xs font-semibold tracking-wide text-muted-foreground">
            {t(`myTime${k}`)}
          </span>
          <span className="text-5xl font-black tracking-tight text-emerald-600 tabular-nums dark:text-emerald-400 sm:text-6xl">
            {parsedTime}
          </span>
        </div>

        {hasStats ? (
          <div className={`mt-4 grid ${komOnly || totalParticipants == null ? "grid-cols-2" : "grid-cols-3"} gap-2 sm:gap-3`}>
            <Stat
              testId="rank"
              value={fmt.rank(rank)}
              label={t(`rank${k}`)}
              sub={t(`ofFinishers${k}`, { v0: finishers })}
            />
            {!komOnly && totalParticipants != null ? (
              <Stat
                testId="participant"
                value={fmtPct(percentileByParticipants)}
                label={t("topOfStarters")}
                sub={t(`people${k}`, { v0: totalParticipants })}
              />
            ) : null}
            <Stat
              testId="finisher"
              value={fmtPct(percentile)}
              valueClassName="text-emerald-600 dark:text-emerald-400"
              label={t(`topOfFinishers${k}`)}
              sub={t(`people${k}`, { v0: finishers })}
            />
          </div>
        ) : null}

        {hasStats && hasGender ? (
          <div className="mt-3 flex min-h-7 flex-wrap items-center justify-center gap-x-3 gap-y-1">
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">{t("genderRank")}</span>
              <ToggleGroup
                type="single"
                value={gender ?? ""}
                onValueChange={(value) => setGender(value ? (value as Gender) : null)}
                size="sm"
                className="w-fit justify-start gap-0 rounded-md bg-muted/60 p-0.5 text-muted-foreground"
                aria-label={t("genderRankAria")}
              >
                {rankMale != null ? (
                  <ToggleGroupItem value="male" className={toggleItemClass}>
                    {t("male")}
                  </ToggleGroupItem>
                ) : null}
                {rankFemale != null ? (
                  <ToggleGroupItem value="female" className={toggleItemClass}>
                    {t("female")}
                  </ToggleGroupItem>
                ) : null}
              </ToggleGroup>
            </div>
            {gender && genderRank != null ? (
              <span className="text-sm font-semibold text-foreground kf-num">
                {t(gender === "male" ? "maleRank" : "femaleRank", { v0: fmt.rank(genderRank) })}
                <span className="ml-1 font-normal text-muted-foreground">· {t(`ofPeople${k}`, { v0: genderFinishers })}</span>
              </span>
            ) : null}
          </div>
        ) : null}

        {/* 작은 점 차트: 내 종목 한 줄, 움직임 없이 */}
        {hasStats ? (
          <div className="mt-3" aria-hidden="true">
            {points ? (
              <DotHistogram
                rows={[{ id: "card", title: t(`distTitle${k}`), pts: points, plotHeight: 40 }]}
                me={{ rowId: "card", ms: myMs, rank }}
                dataKey="card"
                still
                compact
              />
            ) : (
              <div className="h-[74px] animate-pulse rounded-md bg-muted/60" />
            )}
          </div>
        ) : null}

        <div className="mt-2 flex justify-center opacity-70">
          <span className="text-xs font-bold tracking-tight text-emerald-600 dark:text-emerald-400">kfondo.cc</span>
        </div>
      </div>
    </article>
  );
}

type StatProps = { value: string; label: string; sub?: string; valueClassName?: string; testId?: string };

const Stat = ({ value, label, sub, testId, valueClassName = "text-foreground" }: StatProps) => (
  <div className="flex flex-col items-center rounded-xl border border-border/60 bg-card/60 px-1 py-2.5 text-center">
    <div className={`text-2xl font-extrabold tabular-nums sm:text-3xl ${valueClassName}`}>
      <span data-testid={testId ? `${testId}-main` : undefined}>{value}</span>
    </div>
    <div data-testid={testId ? `${testId}-label` : undefined} className="mt-0.5 text-xs text-muted-foreground">
      {label}
    </div>
    {sub ? (
      <div
        data-testid={testId ? `${testId}-subLabel` : undefined}
        className="mt-0.5 text-[10px] leading-tight text-muted-foreground/80 kf-num"
      >
        {sub}
      </div>
    ) : null}
  </div>
);
