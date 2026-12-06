"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { boostRequest } from "@/app/(boost)/_lib/boost-client";
import { RideEquipmentSummary } from "@/app/(boost)/_components/RideEquipmentSummary";
import type { Garage } from "@/lib/equipment";
import type { StravaActivity } from "@/types/strava";

export function ActivityEquipment({ ride }: { ride: StravaActivity }) {
	const [garage, setGarage] = useState<Garage | null>(null);
	const [failed, setFailed] = useState(false);
	useEffect(() => {
		let active = true;
		boostRequest<{ garage: Garage }>("garage")
			.then((data) => {
				if (active) setGarage(data.garage);
			})
			.catch(() => {
				if (active) setFailed(true);
			});
		return () => {
			active = false;
		};
	}, []);
	const changeHref = "/rides/assignments?ride=" + ride.id;
	if (!garage)
		return (
			<p role="status" className="text-sm text-gray-600">
				{failed ? (
					<>
						장비 기록을 불러오지 못했습니다.{" "}
						<Link href={changeHref} className="underline">
							조합 배정 열기
						</Link>
					</>
				) : (
					"사용한 장비를 불러오는 중…"
				)}
			</p>
		);
	return <RideEquipmentSummary garage={garage} ride={ride} changeHref={changeHref} />;
}
