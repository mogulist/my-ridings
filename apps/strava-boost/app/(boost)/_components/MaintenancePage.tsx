"use client";

import { Maintenance } from "./Maintenance";
import { useWorkspace } from "./WorkspaceContext";

export function MaintenancePage() {
	const { garage, activities, busy, save } = useWorkspace();

	return (
		<>
			<div className="boost-page-title">
				<h1>정비 현황</h1>
			</div>
			<Maintenance garage={garage} activities={activities} save={save} busy={busy} />
		</>
	);
}
