"use client";

import { Maintenance } from "./Maintenance";

export function MaintenancePage() {
	return (
		<>
			{/* The header already says 정비; the heading stays for screen readers and the outline. */}
			<h1 className="boost-visually-hidden">정비</h1>
			<Maintenance />
		</>
	);
}
