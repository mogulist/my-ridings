"use client";

import { X } from "lucide-react";
import { useLocale } from "next-intl";
import { useEffect, useState } from "react";
import { LANGUAGE_CHOICE_KEY, navigateToLocale } from "@/i18n/browser";

/** 한 번 보여 줬거나 닫았으면 남기는 표시. 다시 띄우지 않는다 */
export const LANGUAGE_SUGGESTION_KEY = "kfondo.language-suggestion";

function shouldSuggestEnglish() {
  if (/^ko(?:-|$)/i.test(navigator.language)) return false;
  try {
    return !window.localStorage.getItem(LANGUAGE_CHOICE_KEY) && !window.localStorage.getItem(LANGUAGE_SUGGESTION_KEY);
  } catch {
    return false;
  }
}

function remember(value: "shown" | "dismissed") {
  try {
    window.localStorage.setItem(LANGUAGE_SUGGESTION_KEY, value);
  } catch {
    // 저장소를 쓸 수 없으면 이번 화면에서만 보인다.
  }
}

/**
 * 영어 안내 한 줄. 홈과 대회 페이지 본문 맨 위에 둔다(결과·코스 페이지에는 두지 않는다).
 * 조건: 브라우저 언어가 한국어가 아님, 저장된 언어 선택 없음, 한국어 페이지, 전에 보여 준 적 없음.
 * 판단은 화면이 그려진 뒤 브라우저에서만 한다.
 */
export function LanguageSuggestion({ className = "" }: { className?: string }) {
  const locale = useLocale();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (locale !== "ko" || !shouldSuggestEnglish()) return;
    remember("shown");
    // 브라우저 저장소를 읽은 결과를 그리는 것이라 효과 안에서 상태를 바꾼다
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setVisible(true);
  }, [locale]);

  if (!visible) return null;

  return (
    <aside aria-label="Language suggestion" lang="en" className={`flex items-center gap-2 text-sm ${className}`}>
      <span aria-hidden>🌐</span>
      <p className="min-w-0 flex-1">
        <span className="text-muted-foreground">English version available · </span>
        <button
          type="button"
          onClick={() => navigateToLocale("en")}
          className="rounded-sm font-semibold underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:focus-visible:ring-emerald-400"
        >
          View in English
        </button>
      </p>
      <button
        type="button"
        aria-label="Close"
        onClick={() => {
          remember("dismissed");
          setVisible(false);
        }}
        className="-mr-2 flex size-11 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:focus-visible:ring-emerald-400"
      >
        <X className="size-4" aria-hidden />
      </button>
    </aside>
  );
}
