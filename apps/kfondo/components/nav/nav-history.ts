/**
 * 뒤로 버튼이 쓸 "사이트 안에서 왔는지" 표시.
 * 페이지(경로)마다 sessionStorage에 표시를 남긴다. 표시가 있으면 router.back(),
 * 없으면(공유 링크·검색으로 바로 들어옴) 부모 페이지로 보낸다.
 */
export const NAV_KEY = "kfondo.nav-internal";

function read(): Record<string, 1> {
  try {
    return JSON.parse(window.sessionStorage.getItem(NAV_KEY) || "{}");
  } catch {
    return {};
  }
}

function write(map: Record<string, 1>) {
  try {
    window.sessionStorage.setItem(NAV_KEY, JSON.stringify(map));
  } catch {
    // 저장소를 쓸 수 없으면 늘 부모 페이지로 보낸다.
  }
}

export function markInternal(path: string, internal: boolean) {
  const map = read();
  if (internal) map[path] = 1;
  else delete map[path];
  write(map);
}

export function cameFromSite(path: string) {
  return read()[path] === 1;
}

/**
 * 탭 전환(방문 기록 바꿔치기)의 목적지. 바꿔치기한 주소는 원래 있던 자리의 표시를 이어받아야 한다.
 * 그러지 않으면 공유 링크로 들어와 탭을 바꾼 뒤 뒤로를 눌렀을 때 사이트를 벗어난다.
 */
let replaceTarget: string | null = null;

export function noteReplace(path: string) {
  replaceTarget = path;
}

export function takeReplace() {
  const path = replaceTarget;
  replaceTarget = null;
  return path;
}

/** 새로 연 탭에서 다시 그린 것(새로고침·앞뒤 이동)인지. 이때는 남겨 둔 표시를 그대로 쓴다 */
export function isRestoredLoad() {
  const entry = performance.getEntriesByType?.("navigation")[0] as PerformanceNavigationTiming | undefined;
  return entry?.type === "reload" || entry?.type === "back_forward";
}

/** 전체 새로 불러온 페이지가 같은 사이트에서 왔는지(언어 전환, 새 탭이 아닌 링크) */
export function referredBySite() {
  try {
    return document.referrer !== "" && new URL(document.referrer).origin === window.location.origin && window.history.length > 1;
  } catch {
    return false;
  }
}
