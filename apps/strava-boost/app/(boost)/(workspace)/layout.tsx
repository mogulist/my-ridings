import { Suspense, type ReactNode } from "react";
import { BoostApp } from "../_components/BoostApp";
export default function WorkspaceLayout({ children }: { children: ReactNode }) {
	return (
		<BoostApp>
			<Suspense>{children}</Suspense>
		</BoostApp>
	);
}
