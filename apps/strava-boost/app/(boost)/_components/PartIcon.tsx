import {
	BatteryCharging,
	Circle,
	CircleDot,
	Cog,
	Disc3,
	Footprints,
	Gauge,
	Link2,
	Settings2,
	Sun,
	Waves,
	Zap,
} from "lucide-react";
import type { PartKind } from "@/lib/equipment";

const icons: Partial<Record<PartKind, typeof Circle>> = {
	wheelset: Circle,
	tire: CircleDot,
	chain: Link2,
	crankset: Cog,
	power_meter: Gauge,
	chainring: Sun,
	brake_pad: Disc3,
	rotor: Disc3,
	fork: Waves,
	shock: Waves,
	pedals: Footprints,
	battery: BatteryCharging,
	motor: Zap,
};

export function PartIcon({ kind, size = 20 }: { kind: PartKind; size?: number }) {
	const Icon = icons[kind] ?? Settings2;
	return <Icon size={size} aria-hidden="true" />;
}
