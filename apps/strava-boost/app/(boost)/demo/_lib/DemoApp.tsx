"use client";
import { type ReactNode, useEffect, useState } from "react";
import { BoostApp } from "@/app/(boost)/_components/BoostApp";
import { type Garage, validateGarage } from "@/lib/equipment";
import type { StravaActivity } from "@/types/strava";
import { demoData } from "./demo-data";
import { findPersona } from "./personas";
import { personaData } from "./personas/generate";

const KEY = "trace-demo";

type Stored = { persona: string | null; garage?: Garage };
type Loaded = {
	persona: string | null;
	label?: string;
	data: { garage: Garage; activities: StravaActivity[] };
};

function readStored(): Stored {
	try {
		const value = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as Stored | null;
		if (!value) return { persona: null };
		if (value.garage) validateGarage(value.garage);
		return value;
	} catch {
		return { persona: null };
	}
}

/**
 * The demo runs in the browser only. `?persona=07` starts that persona fresh; without it the tab
 * keeps the demo it was on, edits included, across reloads and links.
 */
export function DemoApp({ children }: { children: ReactNode }) {
	const [loaded, setLoaded] = useState<Loaded | null>(null);
	useEffect(() => {
		const url = new URL(window.location.href);
		const asked = url.searchParams.get("persona");
		let stored = readStored();
		if (asked !== null) {
			stored = { persona: findPersona(asked)?.id ?? null };
			sessionStorage.setItem(KEY, JSON.stringify(stored));
			// Drop the parameter so a reload keeps the edits instead of starting over.
			url.searchParams.delete("persona");
			window.history.replaceState(window.history.state, "", url);
		}
		const persona = findPersona(stored.persona);
		const base = persona ? personaData(persona) : demoData();
		setLoaded({
			persona: persona?.id ?? null,
			label: persona?.label,
			data: { garage: stored.garage ?? base.garage, activities: base.activities },
		});
	}, []);
	if (!loaded) return null;
	return (
		<BoostApp
			key={loaded.persona ?? "default"}
			demo
			initialData={loaded.data}
			demoSession={{
				label: loaded.label,
				onChange: (garage) =>
					sessionStorage.setItem(KEY, JSON.stringify({ persona: loaded.persona, garage })),
				onExit: () => sessionStorage.removeItem(KEY),
			}}
		>
			{children}
		</BoostApp>
	);
}
