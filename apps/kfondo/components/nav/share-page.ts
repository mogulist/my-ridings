"use client";

import { useTranslations } from "next-intl";
import posthog from "posthog-js";
import { toast } from "sonner";

export type PageType = "home" | "event" | "result" | "course";

/**
 * 메뉴의 공유하기·링크 복사. 지금 보고 있는 주소(언어 접두사·query 포함)를 공유한다.
 * 결과 페이지 카드 아래 공유 버튼(ShareActions)은 그대로 두고 따로 센다.
 */
export function useSharePage(pageType: PageType) {
  const t = useTranslations("share");

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      posthog.capture("page_share_link_copied", { page_type: pageType });
      toast.success(t("copied"));
    } catch {
      toast.error(t("copyFailed"));
    }
  };

  const share = async () => {
    if (!navigator.share) return copy();
    try {
      await navigator.share({ title: document.title, url: window.location.href });
      posthog.capture("page_share_native_shared", { page_type: pageType });
    } catch (err) {
      if ((err as Error).name !== "AbortError") toast.error(t("failed"));
    }
  };

  return { share, copy };
}
