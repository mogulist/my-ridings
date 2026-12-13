"use client";

import { Cable, Disc3, Droplets, Link2, type LucideIcon, Plus } from "lucide-react";

type Starter = {
	id: string;
	title: string;
	action: string;
	example: string;
	Icon: LucideIcon;
	tone: "chain" | "pad" | "sealant" | "cable" | "custom";
	ready: boolean;
};

const starters: Starter[] = [
	{
		id: "chain",
		title: "체인",
		action: "왁싱 · 오일링",
		example: "예: 300km마다",
		Icon: Link2,
		tone: "chain",
		ready: true,
	},
	{
		id: "brake-pad",
		title: "브레이크 패드",
		action: "마모 확인 · 교체",
		example: "예: 3,000km마다",
		Icon: Disc3,
		tone: "pad",
		ready: false,
	},
	{
		id: "sealant",
		title: "타이어 실란트",
		action: "튜블레스 보충",
		example: "예: 3개월마다",
		Icon: Droplets,
		tone: "sealant",
		ready: false,
	},
	{
		id: "cable",
		title: "브레이크·변속 케이블",
		action: "케이블 교체",
		example: "예: 1년마다",
		Icon: Cable,
		tone: "cable",
		ready: false,
	},
	{
		id: "custom",
		title: "직접 만들기",
		action: "BB, 헤드셋 베어링, 허브 그리스처럼 이름을 붙여 추가",
		example: "무엇이든 가능",
		Icon: Plus,
		tone: "custom",
		ready: false,
	},
];

type MaintenanceEmptyStateProps = {
	busy: boolean;
	onChain: () => void;
};

export function MaintenanceEmptyState({ busy, onChain }: MaintenanceEmptyStateProps) {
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
				{starters.map(({ id, title, action, example, Icon, tone, ready }) => (
					<li key={id}>
						<button
							type="button"
							className="boost-starter"
							data-tone={tone}
							disabled={busy || !ready}
							onClick={id === "chain" ? onChain : undefined}
						>
							<span className="boost-starter-icon" aria-hidden>
								<Icon size={26} strokeWidth={1.8} />
							</span>
							<span className="boost-starter-text">
								<strong>{title}</strong>
								<span>{action}</span>
							</span>
							<span className="boost-starter-chip">{ready ? example : "준비 중"}</span>
						</button>
					</li>
				))}
			</ul>
		</section>
	);
}

type MaintenanceAddStripProps = {
	busy: boolean;
	onChain: () => void;
	/** Chains without any maintenance yet, offered as one-click setups. */
	unmanagedChains: { id: string; name: string }[];
	onSetup: (targetId: string) => void;
	onRegister: () => void;
};

/** Stays below the list so another kind of maintenance can be added at any time. */
export function MaintenanceAddStrip({
	busy,
	onChain,
	unmanagedChains,
	onSetup,
	onRegister,
}: MaintenanceAddStripProps) {
	return (
		<section className="boost-maint-add" aria-labelledby="maintenance-add-title">
			<div className="boost-maint-add-head">
				<h2 id="maintenance-add-title">정비 추가</h2>
				<button type="button" className="boost-text" disabled={busy} onClick={onRegister}>
					<Plus size={15} aria-hidden /> 새 체인 등록
				</button>
			</div>
			{unmanagedChains.length > 0 && (
				<div className="boost-maint-unmanaged">
					<span>정비를 설정하지 않은 체인</span>
					{unmanagedChains.map((chain) => (
						<button
							key={chain.id}
							type="button"
							className="boost-secondary"
							disabled={busy}
							onClick={() => onSetup(chain.id)}
						>
							<Link2 size={15} aria-hidden /> {chain.name}
						</button>
					))}
				</div>
			)}
			<ul className="boost-add-list">
				{starters.map(({ id, title, action, Icon, tone, ready }) => (
					<li key={id}>
						<button
							type="button"
							className="boost-add-item"
							data-tone={tone}
							disabled={busy || !ready}
							onClick={id === "chain" ? onChain : undefined}
						>
							<span className="boost-starter-icon" aria-hidden>
								<Icon size={18} strokeWidth={1.9} />
							</span>
							<span className="boost-add-text">
								<strong>{title}</strong>
								<span>{ready ? action : "준비 중"}</span>
							</span>
						</button>
					</li>
				))}
			</ul>
		</section>
	);
}
