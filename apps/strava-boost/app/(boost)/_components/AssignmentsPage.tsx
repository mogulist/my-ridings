"use client";
import { useWorkspace } from "./WorkspaceContext";
import { useRouter, useSearchParams } from "next/navigation";
import { RideAssignments } from "./RideAssignments";

export function AssignmentsPage() {
	const { garage, activities, busy, save, base, demo, sync } = useWorkspace();
	const search = useSearchParams();
	const router = useRouter();

	return (
		<>
			<RideAssignments
				key={search.toString()}
				garage={garage}
				activities={activities}
				busy={busy}
				save={save}
				demo={demo}
				sync={sync}
				initialActivityId={Number(search.get("ride")) || null}
				initialPresetId={search.get("preset")}
				manageBike={(id) =>
					router.push(
						id
							? base + "/equipment/combinations?bike=" + encodeURIComponent(id)
							: base + "/equipment/bikes",
					)
				}
			/>
		</>
	);
}
