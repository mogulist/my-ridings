/** @jest-environment node */
import sitemap from "./sitemap";

jest.mock("@/lib/db/events", () => ({
  getAllEvents: async () => [
    {
      id: "seorak",
      yearDetails: {
        2025: { courses: [{ id: "granfondo" }, { id: "mediofondo" }] },
        2026: { courses: [{ id: "granfondo" }] },
      },
    },
  ],
}));

test("사이트맵은 대회와 최신 코스를 www 주소로 싣고 수정일은 비운다", async () => {
  const entries = await sitemap();
  const urls = entries.map((e) => e.url);
  expect(urls).toEqual([
    "https://www.kfondo.cc/",
    "https://www.kfondo.cc/en",
    "https://www.kfondo.cc/seorak",
    "https://www.kfondo.cc/en/seorak",
    "https://www.kfondo.cc/seorak/course/granfondo",
    "https://www.kfondo.cc/en/seorak/course/granfondo",
    "https://www.kfondo.cc/seorak/course/mediofondo",
    "https://www.kfondo.cc/en/seorak/course/mediofondo",
  ]);
  expect(entries.every((e) => e.lastModified === undefined)).toBe(true);
});
