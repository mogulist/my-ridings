import type { StravaActivity, ActivityStreams } from "@/types/strava";

const DB_NAME = "strava-stats";
const DB_VERSION = 3;
const STORE_NAMES = {
	TOKENS: "tokens",
	ACTIVITIES: "activities",
	SYNC_META: "sync_meta",
	GEAR: "gear",
	STREAMS: "streams",
} as const;

type TokenData = {
	accessToken: string;
	refreshToken: string;
	expiresAt: number;
	athleteId: number;
};

type SyncMeta = {
	lastSyncAt: number | null;
};

type GearData = {
	id: string;
	name: string;
};

let db: IDBDatabase | null = null;

const openDB = (): Promise<IDBDatabase> => {
	return new Promise((resolve, reject) => {
		if (db) {
			resolve(db);
			return;
		}

		const request = indexedDB.open(DB_NAME, DB_VERSION);

		request.onerror = () => reject(request.error);
		request.onsuccess = () => {
			db = request.result;
			resolve(db);
		};

		request.onupgradeneeded = (event) => {
			const database = (event.target as IDBOpenDBRequest).result;

			// Tokens store
			if (!database.objectStoreNames.contains(STORE_NAMES.TOKENS)) {
				const tokensStore = database.createObjectStore(STORE_NAMES.TOKENS, {
					keyPath: "id",
				});
				tokensStore.createIndex("athleteId", "athleteId", { unique: true });
			}

			// Activities store
			if (!database.objectStoreNames.contains(STORE_NAMES.ACTIVITIES)) {
				const activitiesStore = database.createObjectStore(STORE_NAMES.ACTIVITIES, {
					keyPath: "id",
				});
				activitiesStore.createIndex("startDate", "start_date_local", {
					unique: false,
				});
				activitiesStore.createIndex("type", "type", { unique: false });
			}

			// Sync metadata store
			if (!database.objectStoreNames.contains(STORE_NAMES.SYNC_META)) {
				database.createObjectStore(STORE_NAMES.SYNC_META, {
					keyPath: "id",
				});
			}

			// Gear store
			if (!database.objectStoreNames.contains(STORE_NAMES.GEAR)) {
				database.createObjectStore(STORE_NAMES.GEAR, {
					keyPath: "id",
				});
			}

			// Streams store (version 3+)
			if (event.oldVersion < 3 && !database.objectStoreNames.contains(STORE_NAMES.STREAMS)) {
				database.createObjectStore(STORE_NAMES.STREAMS, {
					keyPath: "activityId",
				});
			}
		};
	});
};

export const dbUtils = {
	async prepareAccountCache(): Promise<void> {
		const tokens = await this.getTokens();
		if (!tokens) return;
		const database = await openDB();
		await new Promise<void>((resolve, reject) => {
			const tx = database.transaction(
				[STORE_NAMES.SYNC_META, STORE_NAMES.ACTIVITIES, STORE_NAMES.STREAMS, STORE_NAMES.GEAR],
				"readwrite",
			);
			const meta = tx.objectStore(STORE_NAMES.SYNC_META);
			const request = meta.get("cache-owner");
			request.onsuccess = () => {
				if (request.result?.athleteId === tokens.athleteId) return;
				// Old unpartitioned caches cannot safely be attributed to the current account.
				for (const name of [STORE_NAMES.ACTIVITIES, STORE_NAMES.STREAMS, STORE_NAMES.GEAR])
					tx.objectStore(name).clear();
				meta.delete("meta");
				meta.put({ id: "cache-owner", athleteId: tokens.athleteId });
			};
			tx.oncomplete = () => resolve();
			tx.onerror = () => reject(tx.error);
			tx.onabort = () => reject(tx.error);
		});
	},
	async getTokens(): Promise<TokenData | null> {
		const database = await openDB();
		return new Promise((resolve, reject) => {
			const transaction = database.transaction([STORE_NAMES.TOKENS], "readonly");
			const store = transaction.objectStore(STORE_NAMES.TOKENS);
			const request = store.get("tokens");

			request.onsuccess = () => {
				resolve(request.result?.athleteId ? request.result : null);
			};
			request.onerror = () => reject(request.error);
		});
	},

	async saveTokens(tokenData: TokenData): Promise<void> {
		const database = await openDB();
		return new Promise((resolve, reject) => {
			const transaction = database.transaction([STORE_NAMES.TOKENS], "readwrite");
			const store = transaction.objectStore(STORE_NAMES.TOKENS);
			const request = store.put({ id: "tokens", ...tokenData });

			request.onsuccess = () => resolve();
			request.onerror = () => reject(request.error);
		});
	},

	async updateTokensAfterRefresh(previous: TokenData, refreshed: TokenData): Promise<boolean> {
		const database = await openDB();
		return new Promise((resolve, reject) => {
			const tx = database.transaction(STORE_NAMES.TOKENS, "readwrite");
			const store = tx.objectStore(STORE_NAMES.TOKENS);
			const request = store.get("tokens");
			let updated = false;

			request.onsuccess = () => {
				const current = request.result as TokenData | undefined;
				// 갱신을 기다리는 동안 로그아웃하거나 다른 세션으로 바뀔 수 있다.
				if (current?.athleteId !== previous.athleteId ||
					current.refreshToken !== previous.refreshToken ||
					current.accessToken !== previous.accessToken) return;

				store.put({ id: "tokens", ...refreshed });
				updated = true;
			};
			tx.oncomplete = () => resolve(updated);
			tx.onabort = () => reject(tx.error);
		});
	},

	async clearTokens(): Promise<void> {
		const database = await openDB();
		return new Promise((resolve, reject) => {
			const transaction = database.transaction([STORE_NAMES.TOKENS], "readwrite");
			const store = transaction.objectStore(STORE_NAMES.TOKENS);
			const request = store.delete("tokens");

			request.onsuccess = () => resolve();
			request.onerror = () => reject(request.error);
		});
	},

	async getLastSyncAt(): Promise<number | null> {
		const database = await openDB();
		return new Promise((resolve, reject) => {
			const transaction = database.transaction([STORE_NAMES.SYNC_META], "readonly");
			const store = transaction.objectStore(STORE_NAMES.SYNC_META);
			const request = store.get("meta");

			request.onsuccess = () => {
				const meta = request.result as SyncMeta | undefined;
				resolve(meta?.lastSyncAt || null);
			};
			request.onerror = () => reject(request.error);
		});
	},

	async saveLastSyncAt(timestamp: number): Promise<void> {
		const database = await openDB();
		return new Promise((resolve, reject) => {
			const transaction = database.transaction([STORE_NAMES.SYNC_META], "readwrite");
			const store = transaction.objectStore(STORE_NAMES.SYNC_META);
			const request = store.put({ id: "meta", lastSyncAt: timestamp });

			request.onsuccess = () => resolve();
			request.onerror = () => reject(request.error);
		});
	},

	async saveActivities(activities: StravaActivity[]): Promise<void> {
		if (activities.length === 0) return;

		const database = await openDB();
		return new Promise((resolve, reject) => {
			const transaction = database.transaction([STORE_NAMES.ACTIVITIES], "readwrite");
			const store = transaction.objectStore(STORE_NAMES.ACTIVITIES);

			transaction.oncomplete = () => resolve();
			transaction.onerror = () => reject(transaction.error);
			transaction.onabort = () => reject(transaction.error);
			for (const activity of activities) store.put(activity);
		});
	},

	async getAllActivities(): Promise<StravaActivity[]> {
		const database = await openDB();
		return new Promise((resolve, reject) => {
			const transaction = database.transaction([STORE_NAMES.ACTIVITIES], "readonly");
			const store = transaction.objectStore(STORE_NAMES.ACTIVITIES);
			const request = store.getAll();

			request.onsuccess = () => {
				resolve(request.result || []);
			};
			request.onerror = () => reject(request.error);
		});
	},

	async getActivitiesByType(type: string): Promise<StravaActivity[]> {
		const database = await openDB();
		return new Promise((resolve, reject) => {
			const transaction = database.transaction([STORE_NAMES.ACTIVITIES], "readonly");
			const store = transaction.objectStore(STORE_NAMES.ACTIVITIES);
			const index = store.index("type");
			const request = index.getAll(type);

			request.onsuccess = () => {
				resolve(request.result || []);
			};
			request.onerror = () => reject(request.error);
		});
	},

	async getActivitiesByDateRange(startDate: string, endDate: string): Promise<StravaActivity[]> {
		const database = await openDB();
		return new Promise((resolve, reject) => {
			const transaction = database.transaction([STORE_NAMES.ACTIVITIES], "readonly");
			const store = transaction.objectStore(STORE_NAMES.ACTIVITIES);
			const index = store.index("startDate");
			const range = IDBKeyRange.bound(startDate, endDate);
			const request = index.getAll(range);

			request.onsuccess = () => {
				resolve(request.result || []);
			};
			request.onerror = () => reject(request.error);
		});
	},

	async clearActivities(): Promise<void> {
		const database = await openDB();
		return new Promise((resolve, reject) => {
			const transaction = database.transaction([STORE_NAMES.ACTIVITIES], "readwrite");
			const store = transaction.objectStore(STORE_NAMES.ACTIVITIES);
			const request = store.clear();

			request.onsuccess = () => resolve();
			request.onerror = () => reject(request.error);
		});
	},

	async getGear(id: string): Promise<GearData | null> {
		const database = await openDB();
		return new Promise((resolve, reject) => {
			const transaction = database.transaction([STORE_NAMES.GEAR], "readonly");
			const store = transaction.objectStore(STORE_NAMES.GEAR);
			const request = store.get(id);

			request.onsuccess = () => {
				resolve(request.result || null);
			};
			request.onerror = () => reject(request.error);
		});
	},

	async saveGear(gear: GearData): Promise<void> {
		const database = await openDB();
		return new Promise((resolve, reject) => {
			const transaction = database.transaction([STORE_NAMES.GEAR], "readwrite");
			const store = transaction.objectStore(STORE_NAMES.GEAR);
			const request = store.put(gear);

			request.onsuccess = () => resolve();
			request.onerror = () => reject(request.error);
		});
	},

	async getActivityById(id: number): Promise<StravaActivity | null> {
		const database = await openDB();
		return new Promise((resolve, reject) => {
			const transaction = database.transaction([STORE_NAMES.ACTIVITIES], "readonly");
			const store = transaction.objectStore(STORE_NAMES.ACTIVITIES);
			const request = store.get(id);

			request.onsuccess = () => resolve(request.result || null);
			request.onerror = () => reject(request.error);
		});
	},

	async invalidateStreams(activityId: number): Promise<void> {
		const database = await openDB();
		return new Promise((resolve, reject) => {
			const tx = database.transaction([STORE_NAMES.STREAMS], "readwrite");
			tx.objectStore(STORE_NAMES.STREAMS).delete(activityId);
			tx.oncomplete = () => resolve();
			tx.onabort = () => reject(tx.error);
			tx.onerror = () => reject(tx.error);
		});
	},

	async deleteActivity(activityId: number): Promise<void> {
		const database = await openDB();
		return new Promise((resolve, reject) => {
			const tx = database.transaction([STORE_NAMES.ACTIVITIES, STORE_NAMES.STREAMS], "readwrite");
			tx.objectStore(STORE_NAMES.ACTIVITIES).delete(activityId);
			tx.objectStore(STORE_NAMES.STREAMS).delete(activityId);
			tx.oncomplete = () => resolve();
			tx.onabort = () => reject(tx.error);
			tx.onerror = () => reject(tx.error);
		});
	},

	async getStreams(activityId: number): Promise<ActivityStreams | null> {
		const database = await openDB();
		return new Promise((resolve, reject) => {
			const transaction = database.transaction([STORE_NAMES.STREAMS], "readonly");
			const store = transaction.objectStore(STORE_NAMES.STREAMS);
			const request = store.get(activityId);

			request.onsuccess = () => resolve(request.result || null);
			request.onerror = () => reject(request.error);
		});
	},

	async saveStreams(streams: ActivityStreams): Promise<void> {
		const database = await openDB();
		return new Promise((resolve, reject) => {
			const transaction = database.transaction([STORE_NAMES.STREAMS], "readwrite");
			const store = transaction.objectStore(STORE_NAMES.STREAMS);
			const request = store.put(streams);

			request.onsuccess = () => resolve();
			request.onerror = () => reject(request.error);
		});
	},
};
