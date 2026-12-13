"use client";

import { Menu, X } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useEffect, useState } from "react";

const sections = [
	{ id: "statistics", href: "/", label: "라이딩" },
	{ id: "equipment", href: "/equipment/combinations", label: "장비" },
	{ id: "maintenance", href: "/maintenance", label: "정비" },
] as const;

type Section = (typeof sections)[number]["id"];

type SiteHeaderProps = {
	active: Section;
	base?: string;
	/** Icon buttons shown at the right end, such as sync and log out. */
	actions?: ReactNode;
	/** Return false to stay on the page, for example when there are unsaved changes. */
	onNavigate?: () => boolean;
};

/**
 * One header for every Trace page: logo, the three areas and page actions in a sticky bar.
 * On narrow screens the areas move into a menu so the bar stays one short line.
 */
export function SiteHeader({ active, base = "", actions, onNavigate }: SiteHeaderProps) {
	const [menuOpen, setMenuOpen] = useState(false);

	useEffect(() => {
		if (!menuOpen) return;
		const close = (event: KeyboardEvent) => {
			if (event.key === "Escape") setMenuOpen(false);
		};
		window.addEventListener("keydown", close);
		return () => window.removeEventListener("keydown", close);
	}, [menuOpen]);

	const hrefOf = (section: (typeof sections)[number]) =>
		base && section.id === "statistics" ? `${base}/rides/assignments` : base + section.href;
	const guard = (event: { preventDefault: () => void }) => {
		if (onNavigate && !onNavigate()) event.preventDefault();
		else setMenuOpen(false);
	};
	const links = sections.map((section) => (
		<Link
			key={section.id}
			href={hrefOf(section)}
			aria-current={section.id === active ? "location" : undefined}
			onNavigate={guard}
		>
			{section.label}
		</Link>
	));

	return (
		<header className="trace-header" data-menu-open={menuOpen || undefined}>
			<div className="trace-header-bar">
				<Link href="/" className="trace-logo" aria-label="Trace 홈" onClick={guard}>
					<span aria-hidden className="trace-logo-mark">
						<svg
							width="14"
							height="14"
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							strokeWidth="3"
							strokeLinecap="round"
							strokeLinejoin="round"
						>
							<path d="M3 17l5-6 4 4 4-7 5 6" />
						</svg>
					</span>
					Trace
				</Link>
				<nav className="trace-header-nav" aria-label="주 메뉴">
					{links}
				</nav>
				<div className="trace-header-actions">
					{actions}
					<button
						type="button"
						className="trace-header-icon trace-menu-button"
						aria-label={menuOpen ? "메뉴 닫기" : "메뉴 열기"}
						aria-expanded={menuOpen}
						aria-controls="trace-mobile-menu"
						onClick={() => setMenuOpen((open) => !open)}
					>
						{menuOpen ? <X size={20} /> : <Menu size={20} />}
					</button>
				</div>
			</div>
			{menuOpen && (
				<>
					<nav id="trace-mobile-menu" className="trace-mobile-menu" aria-label="주 메뉴">
						{links}
					</nav>
					<button
						type="button"
						className="trace-menu-backdrop"
						aria-label="메뉴 닫기"
						onClick={() => setMenuOpen(false)}
					/>
				</>
			)}
		</header>
	);
}

type RideTabsProps = {
	base?: string;
	current: "statistics" | "assignments";
};

/** The two ride pages: statistics and bulk combination assignment. */
export function RideTabs({ base = "", current }: RideTabsProps) {
	return (
		<nav className="trace-subnav" aria-label="라이딩 메뉴">
			<Link href="/" aria-current={current === "statistics" ? "page" : undefined}>
				통계
			</Link>
			<Link
				href={`${base}/rides/assignments`}
				aria-current={current === "assignments" ? "page" : undefined}
			>
				조합 일괄 배정
			</Link>
		</nav>
	);
}
