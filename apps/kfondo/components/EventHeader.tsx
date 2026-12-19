"use client";

import { ChevronLeft, Menu } from "lucide-react";
import { useTranslations } from "next-intl";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Link } from "@/i18n/navigation";
import { eventPath } from "@/lib/event/routes";
import { LogoMark } from "@/components/nav/logo";
import { cameFromSite } from "@/components/nav/nav-history";
import { GlobeMenu, MenuDropdown, MenuSheet, ShareMenu, focusRing } from "@/components/nav/site-menu";

type DetailPage = "event" | "result" | "course";

type EventHeaderProps = {
  eventTitle: string;
  eventId: string;
  page: DetailPage;
  /** 본문과 같은 최대 폭. 데스크톱 헤더 안쪽 왼쪽 선을 본문에 맞춘다 */
  width: "max-w-2xl" | "max-w-3xl" | "max-w-6xl";
};

/** 버튼 줄 높이(안전 영역 제외): 위 8 + 버튼 40 + 아래 8 */
const BAR = 56;

/** 페이지 h1(id="page-title")이 버튼 줄 위로 올라가 화면에서 사라졌는지 */
function useTitleHidden() {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const title = document.getElementById("page-title");
    if (!title) return;
    const io = new IntersectionObserver(
      ([entry]) => setHidden(!entry.isIntersecting && entry.boundingClientRect.top < BAR),
      { rootMargin: `-${BAR}px 0px 0px 0px`, threshold: 0 },
    );
    io.observe(title);
    return () => io.disconnect();
  }, []);
  return hidden;
}

/**
 * 뒤로: 사이트 안에서 왔으면 router.back()(스크롤 위치 유지),
 * 바로 들어왔으면 부모(코스·결과 → 대회, 대회 → 홈). 링크라서 스크립트 전에도 부모로 간다.
 */
function BackButton({ page, eventId }: { page: DetailPage; eventId: string }) {
  const t = useTranslations("nav");
  const router = useRouter();
  const pathname = usePathname();
  const [internal, setInternal] = useState(false);
  const parent = page === "event" ? "/" : eventPath(eventId);

  useEffect(() => {
    // 레이아웃의 NavTracker가 표시를 남긴 뒤에 읽는다(자식 효과가 먼저 돈다)
    const id = window.setTimeout(() => setInternal(cameFromSite(window.location.pathname)), 0);
    return () => window.clearTimeout(id);
  }, [pathname]);

  return (
    <Link
      href={parent}
      aria-label={internal ? t("back") : page === "event" ? t("toHome") : t("toEvent")}
      onClick={(e) => {
        if (!cameFromSite(window.location.pathname)) return;
        e.preventDefault();
        router.back();
      }}
      className={`pointer-events-auto flex size-11 shrink-0 items-center justify-center rounded-full ${focusRing}`}
    >
      <span className="kf-glass flex size-10 items-center justify-center rounded-full">
        <ChevronLeft className="size-5" aria-hidden />
      </span>
    </Link>
  );
}

const iconButton = `flex size-10 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground ${focusRing}`;

/**
 * 대회·기록 결과·코스 페이지 헤더.
 * - 모바일(md 미만): 헤더 띠 없이 왼쪽 뒤로, 오른쪽 메뉴 유리 버튼만 띄운다. h1이 사라지면 가운데에 대회명 캡슐.
 * - 데스크톱: 48px 얇은 헤더. 작은 로고와 대회명, 지구본·공유·메뉴. 안쪽 폭은 본문과 같다.
 */
export function EventHeader({ eventTitle, eventId, page, width }: EventHeaderProps) {
  const t = useTranslations("nav");
  const titleHidden = useTitleHidden();

  return (
    <>
      {/* 모바일: 본문이 버튼 밑까지 올라오되 첫 화면에서 h1과 겹치지 않게 버튼 줄만큼 비운다 */}
      <div aria-hidden className="h-[var(--kf-header-h)] md:hidden" />
      <div
        className="pointer-events-none fixed inset-x-0 top-0 z-50 flex items-center gap-1 px-[10px] md:hidden"
        style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 6px)" }}
      >
        <BackButton page={page} eventId={eventId} />
        <div className="flex min-w-0 flex-1 justify-center px-1">
          <p
            aria-hidden
            className={`kf-glass flex h-10 max-w-full items-center rounded-full px-4 text-sm font-semibold transition-opacity duration-200 motion-reduce:transition-none ${
              titleHidden ? "opacity-100" : "invisible opacity-0"
            }`}
          >
            <span className="truncate">{eventTitle}</span>
          </p>
        </div>
        <MenuSheet
          pageType={page}
          trigger={
            <button
              type="button"
              aria-label={t("menu")}
              className={`pointer-events-auto flex size-11 shrink-0 items-center justify-center rounded-full ${focusRing}`}
            >
              <span className="kf-glass flex size-10 items-center justify-center rounded-full">
                <Menu className="size-5" aria-hidden />
              </span>
            </button>
          }
        />
      </div>

      {/* 데스크톱: 48px */}
      <header className="sticky top-0 z-50 hidden h-12 border-b border-border bg-background md:block">
        <div className={`mx-auto flex h-full w-full ${width} items-center gap-2 px-4`}>
          <Link href="/" aria-label={t("home")} className={`group -ml-1 flex size-10 shrink-0 items-center justify-center rounded-md ${focusRing}`}>
            <LogoMark className="size-7" />
          </Link>
          {/* 페이지 제목이 보이는 동안은 대회명을 숨겨 같은 이름이 두 번 보이지 않게 한다(휴대폰 캡슐과 같은 규칙) */}
          {page === "event" ? (
            <p className={`min-w-0 truncate text-sm font-semibold transition-opacity duration-200 motion-reduce:transition-none ${titleHidden ? "opacity-100" : "invisible opacity-0"}`}>
              {eventTitle}
            </p>
          ) : (
            <Link
              href={eventPath(eventId)}
              className={`min-w-0 truncate rounded-sm text-sm font-semibold transition-opacity duration-200 hover:text-emerald-600 motion-reduce:transition-none dark:hover:text-emerald-400 ${focusRing} ${
                titleHidden ? "opacity-100" : "invisible opacity-0"
              }`}
            >
              {eventTitle}
            </Link>
          )}
          <div className="ml-auto flex shrink-0 items-center gap-0.5 -mr-2">
            <GlobeMenu className={iconButton} />
            <ShareMenu pageType={page} className={iconButton} />
            <MenuDropdown
              pageType={page}
              trigger={
                <button type="button" aria-label={t("menu")} className={iconButton}>
                  <Menu className="size-[18px]" aria-hidden />
                </button>
              }
            />
          </div>
        </div>
      </header>
    </>
  );
}
