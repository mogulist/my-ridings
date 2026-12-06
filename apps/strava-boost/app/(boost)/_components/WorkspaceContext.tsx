"use client";
import { createContext, useContext } from "react";
import type { Garage } from "@/lib/equipment";
import type { StravaActivity } from "@/types/strava";

type Workspace = {
	garage: Garage;
	activities: StravaActivity[];
	busy: boolean;
	demo: boolean;
	base: string;
	save: (next: Garage) => Promise<boolean>;
	sync: () => void;
	editBike: (id?: string) => void;
	editPart: (id?: string) => void;
	preferredBike: string;
	selectBike: (id: string) => void;
	setDirty: (value: boolean) => void;
};
export const WorkspaceContext = createContext<Workspace | null>(null);
export function useWorkspace() {
	const workspace = useContext(WorkspaceContext);
	if (!workspace) throw new Error("장비 작업 공간을 찾을 수 없습니다.");
	return workspace;
}
