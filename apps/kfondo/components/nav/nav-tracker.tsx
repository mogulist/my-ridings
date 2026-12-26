"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { cameFromSite, isRestoredLoad, markInternal, referredBySite, takeReplace } from "./nav-history";

/**
 * 사이트 안 이동을 기록한다. 레이아웃에 한 번 둔다.
 * - 처음 불러온 페이지: 새로고침·앞뒤 이동이면 표시를 그대로 두고, 아니면 같은 사이트에서 왔을 때만 표시한다.
 * - 이후 링크 이동: 새 페이지에 표시한다.
 * - 탭 전환(TabLink): 기록을 바꿔치기하므로 새 페이지가 직전 페이지의 표시를 이어받는다.
 * - 브라우저 뒤로·앞으로(popstate): 그 페이지가 원래 가진 표시를 바꾸지 않는다.
 */
export function NavTracker() {
  const pathname = usePathname();
  // 마지막으로 처리한 경로. 개발 모드에서 효과가 두 번 돌아도 같은 경로를 다시 표시하지 않는다
  const last = useRef<string | null>(null);
  const popping = useRef(false);

  useEffect(() => {
    const onPop = () => {
      popping.current = true;
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    if (last.current === pathname) return;
    const previous = last.current;
    last.current = pathname;
    const replaced = takeReplace() === pathname;
    if (previous === null) {
      if (!isRestoredLoad()) markInternal(pathname, referredBySite());
      return;
    }
    if (popping.current) {
      popping.current = false;
      return;
    }
    markInternal(pathname, replaced ? cameFromSite(previous) : true);
  }, [pathname]);

  return null;
}
