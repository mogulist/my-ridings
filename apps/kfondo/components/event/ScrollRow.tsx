"use client";

import { Children, useEffect, useRef, useState } from "react";

type Props = {
  children: React.ReactNode;
  /** 바뀌면 고른 칸(aria-current·aria-selected)이 보이도록 가로로 옮긴다 */
  selectedKey: string | number;
  className?: string;
  /** nav면 aria-label, tablist면 role과 함께 */
  as?: "nav" | "div";
  role?: string;
  "aria-label": string;
};

/**
 * 손가락으로 좌우로 미는 칩 줄(연도 등). 화살표 대신 끝을 흐리게 해서 더 있다는 걸 알린다.
 * 고른 칸이 화면 밖이면 처음 그릴 때와 고를 때 안으로 옮긴다(세로 스크롤은 건드리지 않음).
 */
export function ScrollRow({ children, selectedKey, className = "gap-1 pb-1", as = "div", role, ...rest }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });
  const count = Children.count(children);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () =>
      setEdges({ left: el.scrollLeft > 2, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 2 });
    update();
    el.addEventListener("scroll", update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => {
      el.removeEventListener("scroll", update);
      ro.disconnect();
    };
  }, []);

  useEffect(() => {
    const el = ref.current;
    const sel = el?.querySelector<HTMLElement>('[aria-current="page"], [aria-selected="true"]');
    if (!el || !sel) return;
    const left = sel.offsetLeft - el.offsetLeft;
    const right = left + sel.offsetWidth;
    // 흐림 폭(왼쪽 24px, 오른쪽 40px)보다 조금 더 띄워서 고른 칸이 가려지지 않게
    if (left < el.scrollLeft + 32) el.scrollTo({ left: Math.max(0, left - 32) });
    else if (right > el.scrollLeft + el.clientWidth - 48) el.scrollTo({ left: right - el.clientWidth + 48 });
    // 칸이 나중에 붙는 경우(늦게 읽는 데이터)에도 다시 맞춘다
  }, [selectedKey, count]);

  const Tag = as;
  return (
    <div className="relative min-w-0">
      <Tag
        ref={ref}
        role={role}
        aria-label={rest["aria-label"]}
        className={`-mx-1 flex overflow-x-auto px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${className}`}
      >
        {children}
      </Tag>
      <span
        aria-hidden
        className={`pointer-events-none absolute inset-y-0 -left-1 w-6 bg-gradient-to-r from-background transition-opacity ${
          edges.left ? "opacity-100" : "opacity-0"
        }`}
      />
      <span
        aria-hidden
        className={`pointer-events-none absolute inset-y-0 -right-1 w-10 bg-gradient-to-l from-background transition-opacity ${
          edges.right ? "opacity-100" : "opacity-0"
        }`}
      />
    </div>
  );
}
