"use client";

import { Menu } from "lucide-react";
import { useTranslations } from "next-intl";

import { Link } from "@/i18n/navigation";
import { LogoMark } from "@/components/nav/logo";
import { GlobeMenu, MenuSheet, focusRing } from "@/components/nav/site-menu";

const iconButton = `flex size-11 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground ${focusRing}`;

/**
 * 홈 헤더. 모바일 56px(로고와 K-Fondo, 오른쪽 메뉴), 데스크톱 64px(태그라인, 지구본).
 * 높이는 html의 --kf-header-h와 같다.
 */
const Header = () => {
  const t = useTranslations();

  return (
    <header className="sticky top-0 z-50 bg-background border-b border-border">
      <div className="container mx-auto px-4">
        <div className="flex h-14 items-center md:h-16">
          <Link href="/" className={`group -ml-1 flex items-center gap-2 rounded-md pr-1 ${focusRing}`}>
            <LogoMark className="size-8 md:size-10" />
            <div className="flex flex-col">
              <span className="text-lg md:text-xl font-sans font-bold tracking-tight text-gray-900 dark:text-gray-100 group-hover:text-emerald-600 transition-colors">
                K-Fondo
              </span>
              <span className="hidden md:block text-xs text-gray-500 dark:text-gray-400 -mt-1">{t("common.tagline")}</span>
            </div>
          </Link>

          <div className="ml-auto -mr-2 flex items-center">
            <div className="md:hidden">
              <MenuSheet
                pageType="home"
                showEventList={false}
                trigger={
                  <button type="button" aria-label={t("nav.menu")} className={iconButton}>
                    <Menu className="size-5" aria-hidden />
                  </button>
                }
              />
            </div>
            <div className="hidden md:block">
              <GlobeMenu className={iconButton} />
            </div>
          </div>
        </div>
      </div>
    </header>
  );
};

export default Header;
