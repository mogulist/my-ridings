"use client";

import { Link2, Share2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import posthog from "posthog-js";
import { toast } from "sonner";
import type { Locale } from "@/i18n/routing";
import { localePath } from "@/i18n/urls";
import { resultPath } from "@/lib/event/routes";

type Props = {
  eventId: string;
  courseId: string;
  year: string;
  time: string;
  recordScope: "full" | "kom";
  title: string;
  description: string;
};

/**
 * 링크 복사와 기기 공유. 메뉴 안에 숨기지 않고 순위 카드 바로 아래 버튼으로 드러낸다.
 * 공유 주소는 find-by-record 결과 주소(블로그 링크·OG 이미지가 붙은 주소)이고,
 * PostHog 이벤트는 이전 공유 메뉴와 같은 이름을 쓴다.
 */
export function ShareActions({ eventId, courseId, year, time, recordScope, title, description }: Props) {
  const t = useTranslations("share");
  const tu = useTranslations("eventUi.share");
  const locale = useLocale() as Locale;
  const captureProps = {
    event_id: eventId,
    course_id: courseId,
    year,
    time,
    record_scope: recordScope,
    is_past_year: Number(year) !== new Date().getFullYear(),
  };
  const shareUrl = () => new URL(localePath(resultPath(eventId, courseId, year, time, recordScope), locale), window.location.origin).toString();

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl());
      posthog.capture("record_share_link_copied", captureProps);
      toast.success(t("copied"));
    } catch {
      toast.error(t("copyFailed"));
    }
  };

  const share = async () => {
    if (!navigator.share) return copy();
    try {
      await navigator.share({ title, text: description, url: shareUrl() });
      posthog.capture("record_share_native_shared", captureProps);
    } catch (err) {
      if ((err as Error).name !== "AbortError") toast.error(t("failed"));
    }
  };

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={copy} className="flex h-11 items-center justify-center gap-2 rounded-md border text-sm font-semibold hover:bg-muted/60">
          <Link2 className="size-4" aria-hidden />
          {t("copy")}
        </button>
        <button type="button" onClick={share} className="flex h-11 items-center justify-center gap-2 rounded-md border text-sm font-semibold hover:bg-muted/60">
          <Share2 className="size-4" aria-hidden />
          {t("native")}
        </button>
      </div>
      <p className="text-center text-xs text-muted-foreground">{tu("hint")}</p>
    </div>
  );
}
