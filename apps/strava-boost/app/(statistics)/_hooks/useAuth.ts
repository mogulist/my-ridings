"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { dbUtils } from "@/lib/indexeddb";
import { clearAuth, getAuthUrl, getStoredTokens } from "@/lib/strava-auth";

type AuthStatus = { isAuthenticated: boolean; athleteId: number | null };

const signedOut: AuthStatus = { isAuthenticated: false, athleteId: null };

async function checkAuth(): Promise<AuthStatus> {
	try {
		const tokens = await getStoredTokens();
		if (!tokens) return signedOut;
		if (tokens.expiresAt <= Math.floor(Date.now() / 1000)) {
			await clearAuth();
			return signedOut;
		}
		await dbUtils.prepareAccountCache();
		return { isAuthenticated: true, athleteId: tokens.athleteId };
	} catch (error) {
		console.error("인증 확인 오류:", error);
		return signedOut;
	}
}

export const authQueryKey = ["strava-auth"];

/** Cached for the session, so coming back from a ride's detail page does not show a spinner again. */
export const useAuth = () => {
	const queryClient = useQueryClient();
	const router = useRouter();
	const { data, isPending } = useQuery({ queryKey: authQueryKey, queryFn: checkAuth });

	const login = () => {
		window.location.href = getAuthUrl();
	};

	const logout = async () => {
		await clearAuth();
		queryClient.clear();
		queryClient.setQueryData(authQueryKey, signedOut);
		router.push("/");
		router.refresh();
	};

	return { ...(data ?? signedOut), isLoading: isPending, login, logout };
};
