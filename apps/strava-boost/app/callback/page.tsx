"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { exchangeCodeForToken, saveTokens } from "@/lib/strava-auth";

function CallbackContent() {
	const router = useRouter();
	const searchParams = useSearchParams();
	const code = searchParams.get("code");
	const oauthError = searchParams.get("error");
	const loginAttempt = useRef<{ code: string; completion: Promise<void> } | null>(null);
	const [status, setStatus] = useState<"loading" | "success" | "error">("loading");
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		if (oauthError) {
			setError(`인증 오류: ${oauthError}`);
			setStatus("error");
			return;
		}

		if (!code) {
			setError("인증 코드가 없습니다.");
			setStatus("error");
			return;
		}

		// Strict Mode에서 effect가 다시 실행돼도 일회용 인증 코드는 한 번만 교환한다.
		if (loginAttempt.current?.code !== code) {
			loginAttempt.current = {
				code,
				completion: exchangeCodeForToken(code).then(saveTokens),
			};
		}

		let active = true;
		let redirectTimer: ReturnType<typeof setTimeout> | undefined;
		const { completion } = loginAttempt.current;
		setStatus("loading");

		const finishLogin = async () => {
			try {
				await completion;
				if (!active) return;

				setStatus("success");
				redirectTimer = setTimeout(() => {
					router.replace("/");
				}, 2000);
			} catch (err) {
				if (!active) return;

				console.error("인증 처리 오류:", err);
				setError(err instanceof Error ? err.message : "인증 처리 중 오류가 발생했습니다.");
				setStatus("error");
			}
		};

		void finishLogin();

		return () => {
			active = false;
			clearTimeout(redirectTimer);
		};
	}, [code, oauthError, router]);

	if (status === "loading") {
		return (
			<div className="flex items-center justify-center min-h-screen">
				<div className="text-center">
					<div className="animate-spin rounded-full h-12 w-12 border-b-2 border-gray-900 mx-auto mb-4"></div>
					<p className="text-gray-600">인증 처리 중...</p>
				</div>
			</div>
		);
	}

	if (status === "error") {
		return (
			<div className="flex items-center justify-center min-h-screen">
				<div className="text-center max-w-md">
					<div className="text-red-500 text-6xl mb-4">✕</div>
					<h1 className="text-2xl font-bold mb-2">인증 실패</h1>
					<p className="text-gray-600 mb-4">{error}</p>
					<button
						onClick={() => router.push("/")}
						className="px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600"
					>
						홈으로 돌아가기
					</button>
				</div>
			</div>
		);
	}

	return (
		<div className="flex items-center justify-center min-h-screen">
			<div className="text-center">
				<div className="text-green-500 text-6xl mb-4">✓</div>
				<h1 className="text-2xl font-bold mb-2">인증 완료!</h1>
				<p className="text-gray-600">잠시 후 메인 페이지로 이동합니다...</p>
			</div>
		</div>
	);
}

export default function Callback() {
	return (
		<Suspense
			fallback={
				<div className="flex items-center justify-center min-h-screen">
					<div className="text-center">
						<div className="animate-spin rounded-full h-12 w-12 border-b-2 border-gray-900 mx-auto mb-4"></div>
						<p className="text-gray-600">로딩 중...</p>
					</div>
				</div>
			}
		>
			<CallbackContent />
		</Suspense>
	);
}
