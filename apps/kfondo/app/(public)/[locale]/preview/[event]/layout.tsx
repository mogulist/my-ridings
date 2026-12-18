import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import "./preview.css";

/** 시안 세 페이지(대회·기록 결과·코스)가 같은 글꼴과 색 토큰을 쓰게 감싼다 */
export default function PreviewLayout({ children }: { children: React.ReactNode }) {
  return <div className="kf-preview">{children}</div>;
}
