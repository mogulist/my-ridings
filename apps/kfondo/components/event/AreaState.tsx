"use client";

import { useTranslations } from "next-intl";

export function Skeleton({ h, className = "" }: { h: number; className?: string }) {
  const t = useTranslations("eventUi.area");
  return (
    <div
      className={`animate-pulse rounded-md bg-muted ${className}`}
      style={{ height: h }}
      aria-busy="true"
      aria-label={t("loading")}
    />
  );
}

/** 한 영역만 실패했을 때. '다시 시도'는 실제로 그 영역의 데이터를 다시 읽는다 */
export function AreaError({ what, onRetry, retrying }: { what: string; onRetry: () => void; retrying?: boolean }) {
  const t = useTranslations("eventUi.area");
  return (
    <div className="rounded-md border border-dashed p-4" role="alert">
      <p className="font-semibold">{t("errorTitle", { v0: what })}</p>
      <p className="mt-1 text-sm text-muted-foreground">{t("errorBody")}</p>
      <button
        type="button"
        onClick={onRetry}
        disabled={retrying}
        className="mt-3 h-11 rounded-md border px-4 text-sm font-semibold disabled:opacity-60"
      >
        {retrying ? t("retrying") : t("retry")}
      </button>
    </div>
  );
}

export function AreaEmpty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-md border border-dashed p-4">
      <p className="font-semibold">{title}</p>
      {children ? <p className="mt-1 text-sm text-muted-foreground">{children}</p> : null}
    </div>
  );
}

/** 화면 확인용 예시 데이터 표시(KFONDO_FAKE_POIS=1, 개발용 가짜 종목) */
export function FakeDataNotice({ children }: { children: React.ReactNode }) {
  const t = useTranslations("eventUi.area");
  return (
    <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
      <span className="kf-fake-tag">{t("fakeTag")}</span>
      {children}
    </p>
  );
}
