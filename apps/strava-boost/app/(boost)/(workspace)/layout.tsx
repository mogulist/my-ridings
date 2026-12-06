import type { ReactNode } from "react";
import { BoostApp } from "../_components/BoostApp";

export default function WorkspaceLayout({ children }: { children: ReactNode }) {
	return (
		<>
			{/* Keep the loaded garage and rides in memory across equipment and maintenance navigation. */}
			<BoostApp />
			{children}
		</>
	);
}
