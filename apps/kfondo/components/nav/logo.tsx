/** K-Fondo 로고(태극 원 안의 자전거). 홈 헤더와 상세 페이지 헤더가 같이 쓴다 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} fill="none" aria-hidden>
      <circle cx="20" cy="20" r="14" stroke="#10b981" strokeWidth="2.5" fill="none" className="transition-colors group-hover:stroke-emerald-600" />
      <path d="M 20 6 A 14 14 0 0 1 20 34" fill="#10b981" fillOpacity="0.3" className="transition-colors group-hover:fill-emerald-600" />
      <circle cx="15" cy="24" r="4" stroke="#059669" strokeWidth="1.5" fill="none" className="transition-colors group-hover:stroke-emerald-700" />
      <circle cx="25" cy="24" r="4" stroke="#059669" strokeWidth="1.5" fill="none" className="transition-colors group-hover:stroke-emerald-700" />
      <path
        d="M15 24 L20 16 L25 24"
        stroke="#059669"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="transition-colors group-hover:stroke-emerald-700"
      />
    </svg>
  );
}
