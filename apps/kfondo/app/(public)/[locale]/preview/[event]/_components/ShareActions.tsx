"use client";

import { Link2, Share2 } from "lucide-react";
import { toast } from "sonner";
import { localePath } from "@/i18n/urls";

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
 * 기존 결과 화면의 공유 메뉴(ShareRecordMenu)와 같은 두 동작: 링크 복사, 기기 공유.
 * 공유하는 주소는 기존 find-by-record 결과 주소다(이미 걸린 블로그 링크·OG 이미지와 같은 주소).
 * 메뉴 안에 숨기지 않고 카드 바로 아래에 버튼으로 드러냈다. 시안이라 PostHog 이벤트는 보내지 않는다.
 */
export function ShareActions({ eventId, courseId, year, time, recordScope, title, description }: Props) {
  const shareUrl = () => {
    const url = new URL(localePath(`/find-by-record/${eventId}/${courseId}/${year}/${time}`, "ko"), window.location.origin);
    if (recordScope === "kom") url.searchParams.set("scope", "kom");
    return url.toString();
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl());
      toast.success("링크를 복사했어요");
    } catch {
      toast.error("링크를 복사하지 못했어요");
    }
  };

  const share = async () => {
    if (!navigator.share) return copy();
    try {
      await navigator.share({ title, text: description, url: shareUrl() });
    } catch (err) {
      if ((err as Error).name !== "AbortError") toast.error("공유하지 못했어요");
    }
  };

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={copy} className="flex h-11 items-center justify-center gap-2 rounded-md border text-sm font-semibold hover:bg-muted/60">
          <Link2 className="size-4" aria-hidden />
          링크 복사
        </button>
        <button type="button" onClick={share} className="flex h-11 items-center justify-center gap-2 rounded-md border text-sm font-semibold hover:bg-muted/60">
          <Share2 className="size-4" aria-hidden />
          공유하기
        </button>
      </div>
      <p className="text-center text-xs text-muted-foreground">위 카드를 캡처해 올려도 좋아요. 링크에는 같은 카드 미리보기가 붙어요.</p>
    </div>
  );
}
