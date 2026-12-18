"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Globe, Link2, List, MessageSquare, Share2, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { FeedbackDialog } from "@/components/feedback-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { LOCALE_LABEL, LanguageToggle, useChangeLocale, useHydrated } from "./language";
import { useSharePage, type PageType } from "./share-page";

export const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 focus-visible:ring-offset-background dark:focus-visible:ring-emerald-400";

const rowClass = `flex h-12 w-full items-center gap-3 rounded-md px-3 text-left text-base hover:bg-muted ${focusRing}`;

type MenuProps = {
  pageType: PageType;
  /** 홈에서는 대회 목록 줄을 빼도 된다 */
  showEventList?: boolean;
  /** 버튼 모양. 누르면 메뉴가 열린다 */
  trigger: ReactNode;
};

/**
 * 모바일 메뉴: 아래에서 올라오는 시트.
 * 순서: 공유하기·링크 복사, 대회 목록, 언어(두 칸 토글), 피드백 보내기.
 */
export function MenuSheet({ pageType, showEventList = true, trigger }: MenuProps) {
  const t = useTranslations();
  const { share, copy } = useSharePage(pageType);
  const [open, setOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);

  // 시트를 닫은 뒤 동작한다(공유 창·대화상자가 시트 위에 겹치지 않게)
  const after = (fn: () => void) => () => {
    setOpen(false);
    window.setTimeout(fn, 0);
  };

  return (
    <>
      <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
        <DialogPrimitive.Trigger asChild>{trigger}</DialogPrimitive.Trigger>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-[60] bg-black/50 motion-safe:data-[state=open]:animate-in motion-safe:data-[state=closed]:animate-out motion-safe:data-[state=closed]:fade-out-0 motion-safe:data-[state=open]:fade-in-0" />
          <DialogPrimitive.Content
            aria-describedby={undefined}
            className="fixed inset-x-0 bottom-0 z-[60] rounded-t-2xl border-t bg-background px-3 pt-2 shadow-lg pb-[calc(env(safe-area-inset-bottom,0px)+12px)] motion-safe:data-[state=open]:animate-in motion-safe:data-[state=closed]:animate-out motion-safe:data-[state=open]:slide-in-from-bottom motion-safe:data-[state=closed]:slide-out-to-bottom motion-safe:data-[state=open]:duration-300 motion-safe:data-[state=closed]:duration-200"
          >
            <div className="flex h-12 items-center justify-between pl-3">
              <DialogPrimitive.Title className="text-base font-semibold">{t("nav.menu")}</DialogPrimitive.Title>
              <DialogPrimitive.Close
                aria-label={t("nav.close")}
                className={`flex size-11 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground ${focusRing}`}
              >
                <X className="size-5" aria-hidden />
              </DialogPrimitive.Close>
            </div>
            <ul className="space-y-0.5">
              <li>
                <button type="button" className={rowClass} onClick={after(share)}>
                  <Share2 className="size-5 text-muted-foreground" aria-hidden />
                  {t("nav.share")}
                </button>
              </li>
              <li>
                <button type="button" className={rowClass} onClick={after(copy)}>
                  <Link2 className="size-5 text-muted-foreground" aria-hidden />
                  {t("nav.copyLink")}
                </button>
              </li>
              {showEventList ? (
                <li>
                  <Link href="/" className={rowClass} onClick={() => setOpen(false)}>
                    <List className="size-5 text-muted-foreground" aria-hidden />
                    {t("nav.eventList")}
                  </Link>
                </li>
              ) : null}
              <li className="px-3 py-2">
                <p className="mb-2 flex items-center gap-3 text-sm text-muted-foreground">
                  <Globe className="size-5" aria-hidden />
                  {t("nav.language")}
                </p>
                <LanguageToggle label={t("nav.language")} />
              </li>
              <li>
                <button type="button" className={rowClass} onClick={after(() => setFeedbackOpen(true))}>
                  <MessageSquare className="size-5 text-muted-foreground" aria-hidden />
                  {t("feedback.title")}
                </button>
              </li>
            </ul>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
      <FeedbackDialog open={feedbackOpen} onOpenChange={setFeedbackOpen} />
    </>
  );
}

/** 데스크톱 메뉴: 같은 항목을 드롭다운으로 */
export function MenuDropdown({ pageType, showEventList = true, trigger }: MenuProps) {
  const t = useTranslations();
  const locale = useLocale() as Locale;
  const change = useChangeLocale();
  const hydrated = useHydrated();
  const { share, copy } = useSharePage(pageType);
  const [feedbackOpen, setFeedbackOpen] = useState(false);

  return (
    <>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuItem className="h-10" onSelect={share}>
            <Share2 aria-hidden />
            {t("nav.share")}
          </DropdownMenuItem>
          <DropdownMenuItem className="h-10" onSelect={copy}>
            <Link2 aria-hidden />
            {t("nav.copyLink")}
          </DropdownMenuItem>
          {showEventList ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="h-10" asChild>
                <Link href="/">
                  <List aria-hidden />
                  {t("nav.eventList")}
                </Link>
              </DropdownMenuItem>
            </>
          ) : null}
          <DropdownMenuSeparator />
          <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">{t("nav.language")}</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={locale} onValueChange={(v) => change(v as Locale)}>
            {(["ko", "en"] as const).map((value) => (
              <DropdownMenuRadioItem key={value} value={value} lang={value} disabled={!hydrated} className="h-10">
                {LOCALE_LABEL[value]}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem className="h-10" onSelect={() => setFeedbackOpen(true)}>
            <MessageSquare aria-hidden />
            {t("feedback.title")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <FeedbackDialog open={feedbackOpen} onOpenChange={setFeedbackOpen} />
    </>
  );
}

/** 지구본 버튼: 언어만 고르는 드롭다운 */
export function GlobeMenu({ className }: { className: string }) {
  const t = useTranslations("nav");
  const locale = useLocale() as Locale;
  const change = useChangeLocale();
  const hydrated = useHydrated();
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <button type="button" aria-label={`${t("changeLanguage")} (${LOCALE_LABEL[locale]})`} className={className}>
          <Globe className="size-[18px]" aria-hidden />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-40">
        <DropdownMenuRadioGroup value={locale} onValueChange={(v) => change(v as Locale)}>
          {(["ko", "en"] as const).map((value) => (
            <DropdownMenuRadioItem key={value} value={value} lang={value} disabled={!hydrated} className="h-10">
              {LOCALE_LABEL[value]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** 공유 버튼: 공유하기·링크 복사 드롭다운 */
export function ShareMenu({ pageType, className }: { pageType: PageType; className: string }) {
  const t = useTranslations("nav");
  const { share, copy } = useSharePage(pageType);
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <button type="button" aria-label={t("shareGroup")} className={className}>
          <Share2 className="size-[18px]" aria-hidden />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuItem className="h-10" onSelect={share}>
          <Share2 aria-hidden />
          {t("share")}
        </DropdownMenuItem>
        <DropdownMenuItem className="h-10" onSelect={copy}>
          <Link2 aria-hidden />
          {t("copyLink")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
