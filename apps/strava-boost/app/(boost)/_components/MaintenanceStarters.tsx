"use client";

import { Cable, Disc3, Droplets, Link2, type LucideIcon, Plus, Waves } from "lucide-react";
import type { PartKind } from "@/lib/equipment";

export type Starter = {
	id: string;
	title: string;
	action: string;
	example: string;
	Icon: LucideIcon;
	tone: "chain" | "pad" | "sealant" | "cable" | "suspension" | "custom";
	/** Parts this maintenance applies to; empty means any part. */
	kinds: PartKind[];
	/** Opens the setup on this method when the part has several. */
	methodId?: string;
};

export const starters: Starter[] = [
	{
		id: "chain",
		title: "체인",
		action: "왁싱 · 오일링",
		example: "예: 300km마다",
		Icon: Link2,
		tone: "chain",
		kinds: ["chain"],
	},
	{
		id: "brake-pad",
		title: "브레이크 패드",
		action: "마모 확인 · 교체",
		example: "예: 3,000km마다",
		Icon: Disc3,
		tone: "pad",
		kinds: ["brake_pad"],
	},
	{
		id: "sealant",
		title: "타이어 실란트",
		action: "튜블레스 보충",
		example: "예: 3개월마다",
		Icon: Droplets,
		tone: "sealant",
		kinds: ["tire"],
		methodId: "sealant",
	},
	{
		id: "suspension",
		title: "서스펜션·드로퍼",
		action: "기본 정비 · 오버홀",
		example: "예: 50시간마다",
		Icon: Waves,
		tone: "suspension",
		kinds: ["fork", "shock", "dropper"],
	},
	{
		id: "cable",
		title: "브레이크·변속 케이블",
		action: "블리딩 · 케이블 교체",
		example: "예: 1년마다",
		Icon: Cable,
		tone: "cable",
		kinds: ["brake", "derailleur"],
	},
	{
		id: "custom",
		title: "직접 만들기",
		action: "BB, 헤드셋 베어링, 허브 그리스처럼 이름을 붙여 추가",
		example: "무엇이든 가능",
		Icon: Plus,
		tone: "custom",
		kinds: [],
		methodId: "custom",
	},
];

type MaintenanceEmptyStateProps = {
	busy: boolean;
	onStart: (starter: Starter) => void;
};

export function MaintenanceEmptyState({ busy, onStart }: MaintenanceEmptyStateProps) {
	return (
		<section className="boost-maint-start" aria-labelledby="maintenance-empty-title">
			<div className="boost-maint-start-intro">
				<h2 id="maintenance-empty-title">어떤 정비를 챙겨볼까요?</h2>
				<p>
					부품의 사용 거리와 기간은 장비에서 따로 쌓입니다. 여기서는 그 부품에 하는 정비를 골라
					시작하세요. 마지막 정비 이후 얼마나 지났는지 알려드려요.
				</p>
			</div>
			<ul className="boost-starter-grid">
				{starters.map((starter) => {
					const { id, title, action, example, Icon, tone } = starter;
					return (
						<li key={id}>
							<button
								type="button"
								className="boost-starter"
								data-tone={tone}
								disabled={busy}
								onClick={() => onStart(starter)}
							>
								<span className="boost-starter-icon" aria-hidden>
									<Icon size={26} strokeWidth={1.8} />
								</span>
								<span className="boost-starter-text">
									<strong>{title}</strong>
									<span>{action}</span>
								</span>
								<span className="boost-starter-chip">{example}</span>
							</button>
						</li>
					);
				})}
			</ul>
		</section>
	);
}

type UnmanagedChainsProps = {
	busy: boolean;
	chains: { id: string; name: string }[];
	onSetup: (targetId: string) => void;
};

/** Chains the user owns but has not set up yet, set apart so they read as a to-do, not a menu. */
export function UnmanagedChains({ busy, chains, onSetup }: UnmanagedChainsProps) {
	return (
		<section className="boost-maint-unmanaged" aria-labelledby="maintenance-unmanaged-title">
			<span className="boost-starter-icon" aria-hidden>
				<Link2 size={18} strokeWidth={1.9} />
			</span>
			<div>
				<h2 id="maintenance-unmanaged-title">
					아직 정비를 설정하지 않은 체인이 {chains.length}개 있어요
				</h2>
				<p>함께 챙기면 체인마다 다음 정비 시점을 알려드려요.</p>
				<div className="boost-maint-unmanaged-actions">
					{chains.map((chain) => (
						<button
							key={chain.id}
							type="button"
							className="boost-secondary"
							disabled={busy}
							onClick={() => onSetup(chain.id)}
						>
							<Plus size={15} aria-hidden /> {chain.name}
						</button>
					))}
				</div>
			</div>
		</section>
	);
}

type MaintenanceAddStripProps = {
	busy: boolean;
	onStart: (starter: Starter) => void;
	onRegister: () => void;
};

/** Stays below the list so another kind of maintenance can be added at any time. */
export function MaintenanceAddStrip({ busy, onStart, onRegister }: MaintenanceAddStripProps) {
	return (
		<section className="boost-maint-add" aria-labelledby="maintenance-add-title">
			<div className="boost-maint-add-head">
				<div>
					<h2 id="maintenance-add-title">또 어떤 정비를 챙겨볼까요?</h2>
					<p className="boost-muted">부품을 고르면 정비 방식과 주기를 정할 수 있어요.</p>
				</div>
				<button type="button" className="boost-text" disabled={busy} onClick={onRegister}>
					<Plus size={15} aria-hidden /> 새 부품 등록
				</button>
			</div>
			<ul className="boost-add-list">
				{starters.map((starter) => {
					const { id, title, action, Icon, tone } = starter;
					return (
						<li key={id}>
							<button
								type="button"
								className="boost-add-item"
								data-tone={tone}
								disabled={busy}
								onClick={() => onStart(starter)}
							>
								<span className="boost-starter-icon" aria-hidden>
									<Icon size={18} strokeWidth={1.9} />
								</span>
								<span className="boost-add-text">
									<strong>{title}</strong>
									<span>{action}</span>
								</span>
							</button>
						</li>
					);
				})}
			</ul>
		</section>
	);
}
