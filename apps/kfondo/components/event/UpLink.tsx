import { ChevronLeft } from "lucide-react";
import { Link } from "@/i18n/navigation";

/**
 * 제목 위의 "‹ 상위 페이지" 줄. 데스크톱에서만 보인다(휴대폰은 위쪽 둥근 뒤로 버튼).
 * 대회 페이지는 대회 목록, 코스·결과 페이지는 대회 페이지로 간다.
 */
export function UpLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="-ml-1 hidden h-9 items-center gap-0.5 text-sm text-muted-foreground hover:text-foreground md:inline-flex"
    >
      <ChevronLeft className="size-4" aria-hidden />
      {children}
    </Link>
  );
}
