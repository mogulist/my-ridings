"use client";

import { useCallback, useEffect, useState } from "react";
import { loadSorted, type SortedJson } from "./records";

export type SortedState =
  | { kind: "idle" }
  | { kind: "loading"; url: string }
  | { kind: "error"; url: string }
  | { kind: "ready"; url: string; json: SortedJson };

/**
 * 연도별 sorted-msec JSON을 읽는다. retry()는 캐시를 버리고 새로 받는다.
 * 연도를 바꾸는 동안에는 이전 자료를 남겨 두어(stale) 점이 새 자리로 옮겨 가게 한다.
 */
export function useSortedRecords(url: string | undefined) {
  const [state, setState] = useState<SortedState>(url ? { kind: "loading", url } : { kind: "idle" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!url) return;
    let alive = true;
    loadSorted(url, { fresh: attempt > 0 })
      .then((json) => alive && setState({ kind: "ready", url, json }))
      .catch(() => alive && setState({ kind: "error", url }));
    return () => {
      alive = false;
    };
  }, [url, attempt]);

  const retry = useCallback(() => {
    if (!url) return;
    setState({ kind: "loading", url });
    setAttempt((a) => a + 1);
  }, [url]);

  const current = state.kind !== "idle" && state.url === url;
  const stale = state.kind === "ready" && !current;
  return { state, current, stale, retry };
}
