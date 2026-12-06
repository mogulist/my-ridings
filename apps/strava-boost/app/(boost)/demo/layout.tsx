import { Suspense, type ReactNode } from "react";
import { BoostApp } from "../_components/BoostApp";
import { demoData } from "./_lib/demo-data";
export const dynamic = "force-dynamic";
export default function DemoLayout({ children }: { children: ReactNode }) {
	return (
		<BoostApp demo initialData={demoData()}>
			<Suspense>{children}</Suspense>
		</BoostApp>
	);
}
