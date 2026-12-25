import type { MetadataRoute } from "next";
import { getAllEvents } from "@/lib/db/events";
import { routing } from "@/i18n/routing";
import { pageAlternates } from "@/i18n/urls";
import { coursePath } from "@/lib/event/routes";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const events = await getAllEvents();
  // 코스는 최신 연도 주소만 싣는다. 지난 연도는 코스 페이지의 링크로 이어진다.
  const coursePaths = events.flatMap((e) =>
    [...new Set(Object.values(e.yearDetails).flatMap((y) => y.courses.map((c) => c.id)))].map((id) => coursePath(e.id, id)),
  );
  return ["/", ...events.map((e) => `/${e.id}`), ...coursePaths].flatMap((path) =>
    routing.locales.map((locale) => {
      const { canonical, languages } = pageAlternates(path, locale);
      return {
        url: canonical,
        changeFrequency: path === "/" ? ("daily" as const) : ("weekly" as const),
        priority: path === "/" ? 1 : path.includes("/course/") ? 0.6 : 0.8,
        alternates: { languages },
      };
    }),
  );
}
