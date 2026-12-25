/**
 * @jest-environment node
 */

test("대회 조회에는 기록이 없어도 대회 캐시 태그를 붙인다", async () => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://supabase.test";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test-anon-key";
  const fetchMock = jest.spyOn(global, "fetch").mockResolvedValue(
    new Response(JSON.stringify({ code: "PGRST116", message: "no rows" }), { status: 406 }),
  );
  jest.spyOn(console, "warn").mockImplementation(() => {});
  const { getEventById } = await import("./events");

  await expect(getEventById("yeojaman")).resolves.toBeUndefined();

  expect(fetchMock.mock.calls[0][1]).toMatchObject({ next: { tags: ["event-yeojaman"] } });
  jest.restoreAllMocks();
});
