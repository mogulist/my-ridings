"use server";

import Anthropic from "@anthropic-ai/sdk";
import { requireAdmin } from "@/lib/require-admin";
import {
  suggestEnglish,
  type EnglishItem,
  type EnglishSuggestion,
} from "@/lib/translate/suggest-english";

export type SuggestEnglishResult =
  | { ok: true; items: EnglishSuggestion[] }
  | { ok: false; message: string };

/** 어드민 화면의 영어 칸 채우기. 대회·코스·지점 어디서나 같은 액션을 쓴다 */
export async function suggestEnglishAction(
  items: EnglishItem[],
  context?: string,
): Promise<SuggestEnglishResult> {
  await requireAdmin();
  try {
    return { ok: true, items: await suggestEnglish(items, context) };
  } catch (error) {
    console.error("suggestEnglish failed", error);
    if (error instanceof Anthropic.AuthenticationError) {
      return { ok: false, message: "Claude API 인증이 설정되지 않았습니다." };
    }
    if (error instanceof Anthropic.RateLimitError) {
      return { ok: false, message: "요청이 많습니다. 잠시 뒤 다시 시도하세요." };
    }
    if (error instanceof Anthropic.APIError) {
      return { ok: false, message: `번역 서버 오류(${error.status ?? "연결"})` };
    }
    // 요청 전에 난 SDK 오류: 대개 인증 정보(ANTHROPIC_API_KEY)가 없는 경우
    if (error instanceof Anthropic.AnthropicError) {
      return { ok: false, message: "Claude API 인증 정보가 없습니다(ANTHROPIC_API_KEY)." };
    }
    return {
      ok: false,
      message: error instanceof Error ? error.message : "번역에 실패했습니다.",
    };
  }
}
