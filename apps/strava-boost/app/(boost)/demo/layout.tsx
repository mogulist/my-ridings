import { type ReactNode, Suspense } from "react";
import { DemoApp } from "./_lib/DemoApp";

// Demo data is built in the browser, so this layout stays static and cacheable.
export default function DemoLayout({ children }: { children: ReactNode }) {
	return (
		<DemoApp>
			<Suspense>{children}</Suspense>
		</DemoApp>
	);
}
