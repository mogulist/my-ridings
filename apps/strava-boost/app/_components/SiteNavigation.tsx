"use client";
import Link from "next/link";

const sections = [
	{ id: "statistics", href: "/", label: "라이딩 통계" },
	{ id: "equipment", href: "/equipment", label: "장비" },
	{ id: "maintenance", href: "/maintenance", label: "정비" },
] as const;

type SiteSection = (typeof sections)[number]["id"];

type SiteNavigationProps = {
	active: SiteSection;
	demo?: boolean;
	onNavigate?: (destination: SiteSection) => boolean;
};

export function SiteNavigation({ active, demo, onNavigate }: SiteNavigationProps) {
	return (
		<nav className="trace-primary-nav" aria-label="Trace 페이지 이동">
			{sections.map((item) =>
				demo && item.id !== "statistics" ? (
					<button
						key={item.id}
						type="button"
						aria-current={active === item.id ? "page" : undefined}
						onClick={() => onNavigate?.(item.id)}
					>
						{item.label}
					</button>
				) : (
					<Link
						key={item.id}
						href={item.href}
						aria-current={active === item.id ? "page" : undefined}
						onNavigate={(event) => {
							if (onNavigate && !onNavigate(item.id)) event.preventDefault();
						}}
					>
						{item.label}
					</Link>
				),
			)}
		</nav>
	);
}
