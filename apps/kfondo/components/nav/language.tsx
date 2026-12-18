"use client";

import { useLocale } from "next-intl";
import posthog from "posthog-js";
import { useSyncExternalStore } from "react";
import { navigateToLocale } from "@/i18n/browser";
import type { Locale } from "@/i18n/routing";

const subscribe = () => () => {};

/** 화면이 브라우저에서 살아난 뒤에만 true. 그 전에는 언어 버튼을 누를 수 없게 둔다 */
export function useHydrated() {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}

/** 언어 전환: 기존 navigateToLocale(선택 기억 포함)과 posthog language_changed를 그대로 쓴다 */
export function useChangeLocale() {
  const locale = useLocale() as Locale;
  return (next: Locale) => {
    if (next === locale) return;
    posthog.capture("language_changed", { from_locale: locale, locale: next });
    navigateToLocale(next);
  };
}

export const LOCALE_LABEL: Record<Locale, string> = { ko: "한국어", en: "English" };

/** 메뉴·지구본 안의 두 칸 토글. 지금 언어가 눌린 상태로 보인다 */
export function LanguageToggle({ label }: { label: string }) {
  const locale = useLocale() as Locale;
  const hydrated = useHydrated();
  const change = useChangeLocale();
  return (
    <div role="group" aria-label={label} className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
      {(["ko", "en"] as const).map((value) => (
        <button
          key={value}
          type="button"
          lang={value}
          disabled={!hydrated}
          aria-pressed={locale === value}
          onClick={() => change(value)}
          className={`flex h-11 items-center justify-center rounded-md text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:focus-visible:ring-emerald-400 ${
            locale === value
              ? "bg-background font-semibold text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          {LOCALE_LABEL[value]}
        </button>
      ))}
    </div>
  );
}
