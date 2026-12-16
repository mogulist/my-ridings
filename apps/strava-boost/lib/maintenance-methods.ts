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

const padMethods: ServiceMethod[] = [
	{
		id: "pad-check",
		name: "마모 확인",
		description: "패드 두께를 보고 남은 수명을 확인합니다. 교체는 부품 교체로 기록하세요.",
		tasks: [{ id: "pad-check", name: "패드 마모 확인", km: 1000, days: 90 }],
	},
	{
		id: "pad-replace",
		name: "교체 주기",
		description: "같은 위치의 패드를 바꿀 때까지의 거리를 셉니다.",
		tasks: [{ id: "pad-replace", name: "패드 교체", km: 3000, days: null }],
	},
];

const suspensionMethods = (part: string): ServiceMethod[] => [
	{
		id: "lower-service",
		name: "기본 정비(로어·에어캔)",
		description: `${part}의 씰과 오일을 닦고 보충합니다. 탄 시간 기준이 일반적입니다.`,
		tasks: [
			{
				id: "lower-service",
				name: "기본 정비",
				km: null,
				days: 365,
				hours: 50,
				calendarDays: true,
			},
		],
	},
	{
		id: "full-service",
		name: "오버홀",
		description: `${part}를 분해해 댐퍼까지 정비합니다.`,
		tasks: [
			{ id: "full-service", name: "오버홀", km: null, days: 730, hours: 125, calendarDays: true },
		],
	},
];

function chainringWear(): ServiceMethod {
	return {
		id: "chainring-wear",
		name: "체인링 마모 확인",
		description: "체인을 몇 번 바꾸는 동안 체인링 톱니가 닳았는지 봅니다.",
		tasks: [{ id: "chainring-wear", name: "체인링 마모 확인", km: 10000, days: 365 }],
	};
}

/** Free-form maintenance for any part: the user names it and sets the intervals. */
export const customMethod: ServiceMethod = {
	id: "custom",
	name: "직접 만들기",
	description: "BB, 헤드셋 베어링, 허브 그리스처럼 이름과 주기를 직접 정합니다.",
	tasks: [{ id: "custom", name: "정비", km: null, days: 180 }],
};

const powerMeterBattery: ServiceMethod = {
	id: "pm-battery",
	name: "파워미터 배터리",
	description: "코인 배터리나 충전 주기를 놓쳐 기록이 끊기지 않게 챙깁니다.",
	tasks: [{ id: "pm-battery", name: "배터리 교체·충전", km: null, days: 180, calendarDays: true }],
};

Object.assign(serviceMethods, {
	// A crankset or power meter may carry the chainring, so its wear check is offered there too.
	chainring: [chainringWear()],
	crankset: [chainringWear(), powerMeterBattery],
	power_meter: [powerMeterBattery, chainringWear()],
	brake_pad: padMethods,
	brake: [
		{
			id: "brake-bleed",
			name: "블리딩·케이블 교체",
			description: "유압 브레이크는 블리딩, 기계식은 케이블을 바꿉니다.",
			tasks: [
				{ id: "brake-bleed", name: "블리딩·케이블 교체", km: null, days: 365, calendarDays: true },
			],
		},
	],
	derailleur: [
		{
			id: "shift-cable",
			name: "변속 케이블 교체",
			description: "변속이 무거워지기 전에 케이블과 하우징을 바꿉니다.",
			tasks: [{ id: "shift-cable", name: "변속 케이블 교체", km: 5000, days: 365 }],
		},
	],
	tire: [
		{
			id: "sealant",
			name: "튜블레스 실란트 보충",
			description: "실란트는 타지 않아도 마르므로 날짜로 셉니다.",
			tasks: [{ id: "sealant", name: "실란트 보충", km: null, days: 90, calendarDays: true }],
		},
	],
	fork: suspensionMethods("포크"),
	shock: suspensionMethods("쇽"),
	dropper: [
		{
			id: "dropper-service",
			name: "드로퍼 정비",
			description: "씰을 닦고 윤활합니다.",
			tasks: [{ id: "dropper-service", name: "드로퍼 정비", km: null, days: 365, hours: 100 }],
		},
	],
	battery: [
		{
			id: "battery-check",
			name: "배터리·단자 점검",
			description: "단자 청소와 충전 상태를 확인합니다.",
			tasks: [
				{ id: "battery-check", name: "배터리 점검", km: null, days: 180, calendarDays: true },
			],
		},
	],
	motor: [
		{
			id: "motor-service",
			name: "드라이브 유닛 점검",
			description: "제조사 서비스 센터 점검 주기를 셉니다.",
			tasks: [{ id: "motor-service", name: "드라이브 유닛 점검", km: 5000, days: 365, hours: 200 }],
		},
	],
});

/** Catalog methods for a part kind, always followed by the free-form option. */
export function methodsFor(kind: PartKind | undefined): ServiceMethod[] {
	return [...((kind && serviceMethods[kind]) ?? []), customMethod];
}

export function findServiceMethod(id: string | undefined) {
	if (!id) return undefined;
	if (id === deepCleanMethod.id) return deepCleanMethod;
	if (id === customMethod.id) return customMethod;
	for (const methods of Object.values(serviceMethods)) {
		const method = methods?.find((item) => item.id === id);
		if (method) return method;
	}
}

/** Copy a method's tasks so later catalog changes never rewrite a user's rule. */
/**
 * Whether a task counts every calendar day, for rules saved before the catalog marked aging work
 * such as suspension oil and brake fluid. A task's own setting wins.
 */
export function countsCalendarDays(methodId: string | undefined, task: ServiceTask) {
	if (task.calendarDays !== undefined) return task.calendarDays;
	return Boolean(
		findServiceMethod(methodId)?.tasks.find((item) => item.id === task.id)?.calendarDays,
	);
}

export function methodTasks(method: ServiceMethod) {
	return method.tasks.map((task) => ({ ...task }));
}
