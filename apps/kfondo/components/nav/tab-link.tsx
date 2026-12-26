"use client";

import type { ComponentProps } from "react";
import { Link } from "@/i18n/navigation";
import { noteReplace } from "./nav-history";

/**
 * 종목·연도처럼 같은 화면 안에서 바꾸는 탭 링크.
 * 방문 기록을 쌓지 않아서, 몇 번을 눌러도 뒤로 가기 한 번이면 이 화면을 벗어난다.
 */
export function TabLink({ onClick, ...props }: Omit<ComponentProps<typeof Link>, "key" | "ref">) {
  return (
    <Link
      {...props}
      replace
      onClick={(e) => {
        onClick?.(e);
        // 새 탭으로 여는 클릭은 이 화면의 기록을 건드리지 않는다
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        const target = e.currentTarget.pathname;
        if (target !== window.location.pathname) noteReplace(target);
      }}
    />
  );
}
