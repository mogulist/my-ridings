import { revalidatePath, revalidateTag } from "next/cache";

export function invalidatePublicHome() {
  // 리라이트의 목적지인 실제 언어 경로를 무효화한다.
  revalidatePath("/ko");
  revalidatePath("/en");
  revalidatePath("/sitemap.xml");
}

export function invalidatePublicEvent(slug: string) {
  if (!/^[a-z0-9][a-z0-9-]*$/i.test(slug)) throw new Error("Invalid event slug");
  // 대회·코스·기록 페이지는 getEventById가 붙인 태그로 지운다.
  // 실제 주소에 "layout"을 붙인 revalidatePath는 어느 페이지와도 맞지 않는다.
  revalidateTag(`event-${slug}`, { expire: 0 });
  invalidatePublicHome();
}
