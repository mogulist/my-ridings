import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import "./event.css";

/** 대회·기록 결과·코스 페이지가 같은 글꼴과 색 토큰을 쓰게 감싼다 */
export function EventShell({ children }: { children: React.ReactNode }) {
  return <div className="kf-event">{children}</div>;
}
