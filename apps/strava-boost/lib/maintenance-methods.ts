import type { ChainServiceType, PartKind, ServiceTask } from "./equipment";

/**
 * Starting points offered when a user sets up maintenance. Each task's km and days are how
 * long that action lasts (유효 거리·기간); they are drafts users can change. Product-specific
 * lifetimes come later.
 */
export type ServiceMethod = {
	id: string;
	name: string;
	description: string;
	tasks: ServiceTask[];
	/** Offers a periodic deep clean, created as a separate rule beside this one. */
	allowsDeepClean?: boolean;
	/** Written to the rule so clients older than methods still accept it. */
	legacyType?: ChainServiceType;
};

/** Cleaning builds up regardless of how often the chain is lubricated, so it keeps its own count. */
export const deepCleanMethod: ServiceMethod = {
	id: "deep-clean",
	name: "완전 세척",
	description: "윤활과 따로, 체인을 탈지하고 깨끗이 닦는 주기입니다.",
	tasks: [{ id: "deep-clean", name: "완전 세척", km: 1000, days: null }],
};

export const serviceMethods: Partial<Record<PartKind, ServiceMethod[]>> = {
	chain: [
		{
			id: "hot-wax-drip",
			name: "핫 왁싱 + 드립 보충",
			description: "핫 왁싱과 드립 왁스 중 그때 상태에 맞는 쪽을 골라 기록합니다.",
			legacyType: "chain-waxing",
			tasks: [
				{ id: "hot-wax", name: "핫 왁싱", km: 400, days: null },
				{ id: "drip-wax", name: "드립 왁스 보충", km: 150, days: null },
			],
		},
		{
			id: "hot-wax",
			name: "핫 왁싱",
			description: "체인을 녹인 왁스에 담가 다시 코팅합니다.",
			legacyType: "chain-waxing",
			tasks: [{ id: "hot-wax", name: "핫 왁싱", km: 400, days: null }],
		},
		{
			id: "drip-wax",
			name: "드립 왁스(왁스 루브)",
			description: "병에 든 왁스 루브만 주기적으로 바릅니다.",
			legacyType: "chain-waxing",
			tasks: [{ id: "drip-wax", name: "드립 왁스 보충", km: 150, days: null }],
		},
		{
			id: "dry-oil",
			name: "건식 오일",
			description: "가볍고 먼지가 덜 붙지만 자주 발라야 합니다.",
			legacyType: "chain-oiling",
			allowsDeepClean: true,
			tasks: [{ id: "dry-oil", name: "건식 오일 보충", km: 150, days: null }],
		},
		{
			id: "wet-oil",
			name: "습식 오일",
			description: "비와 긴 거리에 강하지만 먼지가 쉽게 붙습니다.",
			legacyType: "chain-oiling",
			allowsDeepClean: true,
			tasks: [{ id: "wet-oil", name: "습식 오일 보충", km: 300, days: null }],
		},
	],
};

export function findServiceMethod(id: string | undefined) {
	if (!id) return undefined;
	if (id === deepCleanMethod.id) return deepCleanMethod;
	for (const methods of Object.values(serviceMethods)) {
		const method = methods?.find((item) => item.id === id);
		if (method) return method;
	}
}

/** Copy a method's tasks so later catalog changes never rewrite a user's rule. */
export function methodTasks(method: ServiceMethod) {
	return method.tasks.map((task) => ({ ...task }));
}
