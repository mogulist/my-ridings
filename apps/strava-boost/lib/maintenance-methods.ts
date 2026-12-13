import type { ChainServiceType, PartKind, ServiceTask } from "./equipment";

/**
 * Starting points offered when a user sets up maintenance. Intervals are drafts that users
 * can change; product-specific intervals come later.
 */
export type ServiceMethod = {
	id: string;
	name: string;
	description: string;
	tasks: ServiceTask[];
	/** Lets an optional periodic deep clean sit above the lubrication task. */
	allowsDeepClean?: boolean;
	/** Written to the rule so clients older than methods still accept it. */
	legacyType?: ChainServiceType;
};

const deepClean: ServiceTask = {
	id: "deep-clean",
	name: "완전 세척 후 윤활",
	level: 2,
	km: 1000,
	days: null,
};

export const serviceMethods: Partial<Record<PartKind, ServiceMethod[]>> = {
	chain: [
		{
			id: "hot-wax-drip",
			name: "핫 왁싱 + 드립 보충",
			description: "핫 왁싱 사이에 드립 왁스로 보충해 다음 핫 왁싱을 늦춥니다.",
			legacyType: "chain-waxing",
			tasks: [
				{ id: "hot-wax", name: "핫 왁싱", level: 2, km: 800, days: null },
				{ id: "drip-wax", name: "드립 왁스 보충", level: 1, km: 150, days: null },
			],
		},
		{
			id: "hot-wax",
			name: "핫 왁싱",
			description: "체인을 녹인 왁스에 담가 다시 코팅합니다.",
			legacyType: "chain-waxing",
			tasks: [{ id: "hot-wax", name: "핫 왁싱", level: 2, km: 400, days: null }],
		},
		{
			id: "drip-wax",
			name: "드립 왁스(왁스 루브)",
			description: "병에 든 왁스 루브만 주기적으로 바릅니다.",
			legacyType: "chain-waxing",
			tasks: [{ id: "drip-wax", name: "드립 왁스 보충", level: 1, km: 150, days: null }],
		},
		{
			id: "dry-oil",
			name: "건식 오일",
			description: "가볍고 먼지가 덜 붙지만 자주 발라야 합니다.",
			legacyType: "chain-oiling",
			allowsDeepClean: true,
			tasks: [{ id: "dry-oil", name: "건식 오일 보충", level: 1, km: 150, days: null }],
		},
		{
			id: "wet-oil",
			name: "습식 오일",
			description: "비와 긴 거리에 강하지만 먼지가 쉽게 붙습니다.",
			legacyType: "chain-oiling",
			allowsDeepClean: true,
			tasks: [{ id: "wet-oil", name: "습식 오일 보충", level: 1, km: 300, days: null }],
		},
	],
};

export function findServiceMethod(id: string | undefined) {
	if (!id) return undefined;
	for (const methods of Object.values(serviceMethods)) {
		const method = methods?.find((item) => item.id === id);
		if (method) return method;
	}
}

/** Copy a method's tasks so later catalog changes never rewrite a user's rule. */
export function methodTasks(method: ServiceMethod, options: { deepClean?: boolean } = {}) {
	const tasks = method.tasks.map((task) => ({ ...task }));
	return method.allowsDeepClean && options.deepClean ? [{ ...deepClean }, ...tasks] : tasks;
}
