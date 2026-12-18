"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";

/**
 * 좋아요·참가했어요. 기존 ReactionButtons와 같은 API(/api/reactions)와 같은 localStorage 키를 쓴다
 * (기존 대회 페이지에서 누른 것도 그대로 이어진다).
 * 대회 페이지는 이 훅을 한 번만 불러 위쪽 숫자와 아래 버튼이 같은 값을 쓴다(호출 1번).
 */
export type ReactionType = "like" | "attended";
type Counts = Record<ReactionType, number>;

const key = (eventId: string, type: ReactionType) => `reaction-${eventId}-${type}`;

export function useReactions(eventId: string) {
  const [counts, setCounts] = useState<Counts | null>(null);
  const [mine, setMine] = useState<Record<ReactionType, boolean>>({ like: false, attended: false });

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMine({
      like: localStorage.getItem(key(eventId, "like")) === "true",
      attended: localStorage.getItem(key(eventId, "attended")) === "true",
    });
    let alive = true;
    fetch(`/api/reactions?eventId=${encodeURIComponent(eventId)}`)
      .then((r) => r.json())
      .then((d: Partial<Counts>) => alive && setCounts({ like: d.like ?? 0, attended: d.attended ?? 0 }))
      .catch(() => alive && setCounts(null));
    return () => {
      alive = false;
    };
  }, [eventId]);

  const toggle = useCallback(
    async (type: ReactionType) => {
      const was = mine[type];
      const delta = was ? -1 : 1;
      const apply = (on: boolean, d: number) => {
        setMine((m) => ({ ...m, [type]: on }));
        setCounts((c) => (c ? { ...c, [type]: Math.max(0, c[type] + d) } : c));
        if (on) localStorage.setItem(key(eventId, type), "true");
        else localStorage.removeItem(key(eventId, type));
      };
      apply(!was, delta); // 먼저 바꿔 보이고, 실패하면 되돌린다
      try {
        const r = await fetch("/api/reactions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ eventId, type, action: was ? "remove" : "add" }),
        });
        if (!r.ok) throw new Error(String(r.status));
      } catch {
        apply(was, -delta);
      }
    },
    [eventId, mine],
  );

  return { counts, mine, toggle };
}

type State = ReturnType<typeof useReactions>;

/** 대회 페이지 위쪽 요약 줄: 숫자만. 누르면 아래 버튼으로 */
export function ReactionSummary({ counts }: { counts: State["counts"] }) {
  const t = useTranslations("reactions");
  if (!counts || (counts.attended === 0 && counts.like === 0)) return null;
  return (
    <a href="#s-react" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground kf-num">
      {counts.attended > 0 ? <span>🚴 {t("attended")} {counts.attended.toLocaleString()}</span> : null}
      {counts.attended > 0 && counts.like > 0 ? <span aria-hidden>·</span> : null}
      {counts.like > 0 ? <span>👍 {t("like")} {counts.like.toLocaleString()}</span> : null}
    </a>
  );
}

/** 대회 페이지 맨 아래: 두 버튼 */
export function ReactionBar({ state }: { state: State }) {
  const t = useTranslations("reactions");
  const items: [ReactionType, string, string][] = [
    ["attended", "🚴", t("attended")],
    ["like", "👍", t("like")],
  ];
  return (
    <div className="flex flex-wrap gap-2">
      {items.map(([type, emoji, label]) => {
        const on = state.mine[type];
        return (
          <button
            key={type}
            type="button"
            aria-pressed={on}
            onClick={() => state.toggle(type)}
            className={`flex h-10 items-center gap-1.5 rounded-md border px-4 text-sm ${
              on ? "border-foreground bg-foreground font-semibold text-background" : "hover:bg-muted"
            }`}
          >
            <span aria-hidden>{emoji}</span>
            {label}
            {state.counts ? (
              <span className={`text-xs kf-num ${on ? "opacity-80" : "text-muted-foreground"}`}>
                {state.counts[type].toLocaleString()}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

/** 결과 페이지: 기록을 찾아본 사람(대부분 참가자)에게 한 번 묻는다 */
export function AttendPrompt({ eventId, eventName }: { eventId: string; eventName: string }) {
  const t = useTranslations("reactions");
  const tu = useTranslations("eventUi.reactions");
  const state = useReactions(eventId);
  const on = state.mine.attended;
  return (
    <section aria-label={tu("attendAria")} className="flex items-center justify-between gap-3 rounded-lg border px-4 py-3">
      <p className="min-w-0 text-sm">
        <span className="font-semibold">{on ? tu("attendDone", { v0: eventName }) : tu("attendAsk", { v0: eventName })}</span>
        {state.counts && state.counts.attended > 0 ? (
          <span className="block text-xs text-muted-foreground kf-num">
            {tu("attendCount", { v0: state.counts.attended })}
          </span>
        ) : null}
      </p>
      <button
        type="button"
        aria-pressed={on}
        onClick={() => state.toggle("attended")}
        className={`flex h-10 shrink-0 items-center gap-1.5 rounded-md border px-4 text-sm ${
          on ? "text-muted-foreground" : "border-foreground bg-foreground font-semibold text-background"
        }`}
      >
        {on ? tu("undo") : `🚴 ${t("attended")}`}
      </button>
    </section>
  );
}
