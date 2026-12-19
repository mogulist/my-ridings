import { Banana, type LucideProps, Merge, MapPin, Split, Timer, TriangleAlert } from "lucide-react";
import type { CoursePointKind } from "@/lib/types";
import { POINT_COLOR } from "@/lib/event/point-style";

/** lucide 0.454에는 화장실 아이콘이 없어 같은 선 굵기로 직접 그린다 */
function ToiletIcon(props: LucideProps) {
  return (
    <svg
      width={24}
      height={24}
      {...props}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M12 3v18" />
      <circle cx="6.5" cy="4.5" r="1.25" />
      <path d="M4 20v-6H3.5V10a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 9.5 10v4H9v6" />
      <circle cx="17.5" cy="4.5" r="1.25" />
      <path d="M17.5 8.5 14.5 15h6z" />
      <path d="M16 15v5M19 15v5" />
    </svg>
  );
}

const ICONS: Record<CoursePointKind, React.ComponentType<LucideProps>> = {
  start: MapPin,
  finish: MapPin,
  aid: Banana,
  cutoff: Timer,
  split: Split,
  merge: Merge,
  toilet: ToiletIcon,
  danger: TriangleAlert,
  other: MapPin,
};

/** 지점 종류 아이콘. 색은 지도·프로필의 종류 색을 따르고, 보급소는 노란 바나나 */
export function PointIcon({ kind, className = "size-4" }: { kind: CoursePointKind; className?: string }) {
  const Icon = ICONS[kind];
  // 보급소(바나나)는 노랗게 채워야 바나나로 보인다
  if (kind === "aid") {
    return (
      <span className="inline-flex shrink-0" style={{ color: "#a16207" }}>
        <Icon className={className} fill="#facc15" aria-hidden />
      </span>
    );
  }
  return (
    <span className="inline-flex shrink-0" style={{ color: POINT_COLOR[kind] }}>
      <Icon className={className} aria-hidden />
    </span>
  );
}

/** 고도 프로필(SVG) 안에 그리는 지점 아이콘. x, y는 왼쪽 위 */
export function PointGlyph({ kind, x, y, size = 16 }: { kind: CoursePointKind; x: number; y: number; size?: number }) {
  const Icon = ICONS[kind];
  const aid = kind === "aid";
  return (
    <Icon
      x={x}
      y={y}
      width={size}
      height={size}
      {...(aid ? { fill: "#facc15" } : {})}
      style={{ color: aid ? "#a16207" : POINT_COLOR[kind] }}
      pointerEvents="none"
    />
  );
}
