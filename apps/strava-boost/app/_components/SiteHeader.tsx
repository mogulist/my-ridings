"use client";

import {
	Bike,
	Cog,
	Layers,
	LayoutDashboard,
	ListChecks,
	type LucideIcon,
	Menu,
	PanelLeft,
	Wrench,
	X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useEffect, useState } from "react";

const sections = [
	{ id: "statistics", href: "/", label: "라이딩" },
	{ id: "equipment", href: "/equipment/combinations", label: "장비" },
	{ id: "maintenance", href: "/maintenance", label: "정비" },
] as const;

type Section = (typeof sections)[number]["id"];

type Page = "statistics" | "assignments" | "bikes" | "parts" | "combinations" | "maintenance";

type SidebarItem = {
	id: Page;
	href: string;
	label: string;
	icon: LucideIcon;
	/** Pages that only exist with a real Strava account, so the demo leaves them out. */
	signedInOnly?: boolean;
};

/** Every page the app has, grouped by area, so the desktop sidebar can show them all at once. */
const sidebarGroups: { id: Section; label: string; items: SidebarItem[] }[] = [
	{
		id: "statistics",
		label: "라이딩",
		items: [
			{ id: "statistics", href: "/", label: "통계", icon: LayoutDashboard, signedInOnly: true },
			{ id: "assignments", href: "/rides/assignments", label: "조합 일괄 배정", icon: ListChecks },
		],
	},
	{
		id: "equipment",
		label: "장비",
		items: [
			{ id: "bikes", href: "/equipment/bikes", label: "자전거", icon: Bike },
			{ id: "parts", href: "/equipment/parts", label: "부품", icon: Cog },
			{ id: "combinations", href: "/equipment/combinations", label: "조합", icon: Layers },
		],
	},
	{
		id: "maintenance",
		label: "정비",
		items: [{ id: "maintenance", href: "/maintenance", label: "정비", icon: Wrench }],
	},
];

/** Which page the address shows, for the sidebar's current item. */
function pageOf(pathname: string, base: string): Page | undefined {
	const relative = base && pathname.startsWith(base) ? pathname.slice(base.length) : pathname;
	if (relative.startsWith("/rides")) return "assignments";
	if (relative.startsWith("/equipment/bikes")) return "bikes";
	if (relative.startsWith("/equipment/parts")) return "parts";
	if (relative.startsWith("/equipment")) return "combinations";
	if (relative.startsWith("/maintenance") || relative.startsWith("/workflows"))
		return "maintenance";
	// The demo opens on maintenance; the signed-in app opens on ride statistics.
	if (relative === "" || relative === "/") return base ? "maintenance" : "statistics";
	return undefined;
}

function LogoMark() {
	return (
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
	);
}

const SIDEBAR_KEY = "trace-sidebar";

type SiteShellProps = {
	/** The area for the narrow-screen bar. Leave it out on pages outside the three areas. */
	active?: Section;
	base?: string;
	/** Icon buttons for the page, such as sync and log out. */
	actions?: ReactNode;
	/** Return false to stay on the page, for example when there are unsaved changes. */
	onNavigate?: () => boolean;
	/** Set false on pages that bring their own bar on narrow screens, such as an activity. */
	narrowBar?: boolean;
	children: ReactNode;
};

/**
 * One frame for every Trace page. From 1024px wide the pages sit in a left sidebar that
 * the toggle folds to icons; until the person picks, it shows icons only below 1280px so
 * two-pane screens keep their width. Below 1024px a sticky top bar shows the three areas,
 * and under 720px they move into a menu.
 */
export function SiteShell({
	active,
	base = "",
	actions,
	onNavigate,
	narrowBar = true,
	children,
}: SiteShellProps) {
	const [menuOpen, setMenuOpen] = useState(false);
	// null follows the window width; a press of the toggle keeps the person's choice.
	const [sidebar, setSidebar] = useState<"expanded" | "collapsed" | null>(null);
	const pathname = usePathname();

	useEffect(() => {
		const saved = window.localStorage.getItem(SIDEBAR_KEY);
		if (saved === "expanded" || saved === "collapsed") setSidebar(saved);
	}, []);

	const toggleSidebar = () => {
		const collapsed =
			sidebar === "collapsed" ||
			(sidebar === null && window.matchMedia("(max-width: 1279px)").matches);
		const next = collapsed ? "expanded" : "collapsed";
		setSidebar(next);
		window.localStorage.setItem(SIDEBAR_KEY, next);
	};
	const currentPage = pageOf(pathname, base);

	useEffect(() => {
		if (!menuOpen) return;
		const close = (event: KeyboardEvent) => {
			if (event.key === "Escape") setMenuOpen(false);
		};
		window.addEventListener("keydown", close);
		return () => window.removeEventListener("keydown", close);
	}, [menuOpen]);

	const homeHref = base || "/";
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
		<div className="trace-shell" data-sidebar={sidebar ?? undefined}>
			<aside className="trace-sidebar">
				<div className="trace-sidebar-top">
					<Link href={homeHref} className="trace-logo" aria-label="Trace 홈" onClick={guard}>
						<LogoMark />
						<span className="trace-sidebar-label">Trace</span>
					</Link>
					<button
						type="button"
						className="trace-header-icon trace-sidebar-toggle"
						onClick={toggleSidebar}
						aria-label="사이드바 접기 또는 펼치기"
						title="사이드바 접기 또는 펼치기"
					>
						<PanelLeft size={18} />
					</button>
				</div>
				<nav className="trace-sidebar-nav" aria-label="주 메뉴">
					{sidebarGroups.map((group) => {
						const items = group.items.filter((item) => !(base && item.signedInOnly));
						// A group whose one page has the group's own name needs no heading.
						const heading = items.length > 1 || items[0]?.label !== group.label;
						return (
							<div key={group.id} className="trace-sidebar-group">
								{heading && <p className="trace-sidebar-heading">{group.label}</p>}
								<ul>
									{items.map((item) => (
										<li key={item.id}>
											<Link
												href={base + item.href}
												title={item.label}
												aria-current={item.id === currentPage ? "page" : undefined}
												onNavigate={guard}
											>
												<item.icon size={18} aria-hidden />
												<span className="trace-sidebar-label">{item.label}</span>
											</Link>
										</li>
									))}
								</ul>
							</div>
						);
					})}
				</nav>
				{actions && <div className="trace-sidebar-actions">{actions}</div>}
			</aside>
			<div className="trace-shell-main">
				{narrowBar && (
					<header className="trace-header" data-menu-open={menuOpen || undefined}>
						<div className="trace-header-bar">
							<Link href={homeHref} className="trace-logo" aria-label="Trace 홈" onClick={guard}>
								<LogoMark />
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
				)}
				{children}
			</div>
		</div>
	);
}

type RideTabsProps = {
	base?: string;
	current: "statistics" | "assignments";
};

/** The two ride pages on narrow screens; the desktop sidebar lists them itself. */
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
