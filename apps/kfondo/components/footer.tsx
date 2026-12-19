"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { FeedbackDialog } from "@/components/feedback-dialog";
import { LOCALE_LABEL, useChangeLocale, useHydrated } from "@/components/nav/language";
import type { Locale } from "@/i18n/routing";

const focusRing =
  "rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 focus-visible:ring-offset-background dark:focus-visible:ring-emerald-400";

export function Footer() {
  const t = useTranslations();
  const locale = useLocale() as Locale;
  const hydrated = useHydrated();
  const change = useChangeLocale();
  const [open, setOpen] = useState(false);

  return (
    <footer className="border-t mt-12">
      <div className="max-w-screen-xl mx-auto px-4 py-8 flex flex-col items-center gap-3">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={`text-sm text-muted-foreground hover:text-foreground transition-colors ${focusRing}`}
        >
          {t("feedback.title")}
        </button>
        <FeedbackDialog open={open} onOpenChange={setOpen} />

        {/* 언어: 한 줄. 지금 언어는 굵게 */}
        <nav aria-label={t("nav.language")} className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <span aria-hidden>🌐</span>
          {(["ko", "en"] as const).map((value, i) => (
            <span key={value} className="flex items-center gap-1.5">
              {i > 0 ? <span aria-hidden>·</span> : null}
              <button
                type="button"
                lang={value}
                disabled={!hydrated}
                aria-pressed={locale === value}
                onClick={() => change(value)}
                className={`inline-flex min-h-11 items-center px-1 text-sm ${focusRing} ${
                  locale === value ? "font-semibold text-foreground" : "hover:text-foreground"
                }`}
              >
                {LOCALE_LABEL[value]}
              </button>
            </span>
          ))}
        </nav>

        <p className="text-center text-sm text-muted-foreground">
          © 2025-{new Date().getFullYear()} K-Fondo. All rights reserved.
        </p>
      </div>
    </footer>
  );
}
