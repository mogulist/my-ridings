"use client";
import Link from "next/link";
const sections = [
	{ id: "statistics", href: "/", label: "라이딩" },
	{ id: "equipment", href: "/equipment/combinations", label: "장비" },
	{ id: "maintenance", href: "/maintenance", label: "정비" },
] as const;
type SiteNavigationProps = {
	active: (typeof sections)[number]["id"];
	base?: string;
	ridePage?: "statistics" | "assignments" | "activity";
	onNavigate?: () => boolean;
};
export function SiteNavigation({
	active,
	base = "",
	ridePage = "statistics",
	onNavigate,
}: SiteNavigationProps) {
	return (
		<>
			<nav className="trace-primary-nav" aria-label="주 메뉴">
				{sections.map((item) => (
					<Link
						key={item.id}
						href={base && item.id === "statistics" ? base + "/rides/assignments" : base + item.href}
						aria-current={item.id === active ? "location" : undefined}
						onNavigate={(e) => {
							if (onNavigate && !onNavigate()) e.preventDefault();
						}}
					>
						{item.label}
					</Link>
				))}
			</nav>
			{active === "statistics" && (
				<nav className="trace-primary-nav" aria-label="라이딩 메뉴">
					<Link href="/" aria-current={ridePage === "statistics" ? "page" : undefined}>
						통계
					</Link>
					<Link
						href={base + "/rides/assignments"}
						aria-current={ridePage === "assignments" ? "page" : undefined}
					>
						조합 일괄 배정
					</Link>
				</nav>
			)}
		</>
	);
}
