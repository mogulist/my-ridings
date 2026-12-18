"use client";

export function Skeleton({ h, className = "" }: { h: number; className?: string }) {
  return (
    <div
      className={`animate-pulse rounded-md bg-muted ${className}`}
      style={{ height: h }}
      aria-busy="true"
      aria-label="불러오는 중"
    />
  );
}

/** 한 영역만 실패했을 때. '다시 시도'는 실제로 그 영역의 데이터를 다시 읽는다 */
export function AreaError({ what, onRetry, retrying }: { what: string; onRetry: () => void; retrying?: boolean }) {
  return (
    <div className="rounded-md border border-dashed p-4" role="alert">
      <p className="font-semibold">{what} 불러오기에 실패했어요</p>
      <p className="mt-1 text-sm text-muted-foreground">이 영역만 실패했고, 다른 정보는 그대로 볼 수 있어요.</p>
      <button
        type="button"
        onClick={onRetry}
        disabled={retrying}
        className="mt-3 h-11 rounded-md border px-4 text-sm font-semibold disabled:opacity-60"
      >
        {retrying ? "다시 불러오는 중…" : "다시 시도"}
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

export function FakeDataNotice({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
      <span className="kf-fake-tag">예시 데이터</span>
      {children}
    </p>
  );
}

/** 시안이라는 표시. 화면 맨 아래에 둔다(순위 카드 위에는 아무것도 두지 않는다) */
export function PreviewFooterNote() {
  return (
    <p className="flex flex-wrap items-center gap-2 border-t pt-4 text-xs text-muted-foreground">
      <span className="rounded border px-1.5 py-0.5 font-semibold">시안</span>
      UI 지침 2판 시안입니다. 실제 페이지와 별개이며 검색에 노출되지 않습니다.
    </p>
  );
}
