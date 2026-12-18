import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod/v4";

/** 번역할 한 칸. kind는 번역 방식을 고르는 힌트 */
export type EnglishItem = {
  id: string;
  text: string;
  kind: "point_name" | "note" | "event_name" | "course_name";
};

export type EnglishSuggestion = { id: string; english: string };

const MAX_ITEMS = 60;
const MAX_TEXT = 300;

const SYSTEM = `You write English text for a Korean cycling event website (gran fondo and medio fondo races).
Translate each Korean item into short, natural English for international riders.

Rules:
- Place names: romanize the proper-name part with the Revised Romanization of Korean, and translate the generic part. Examples: 안동호 → Andong Lake, 길안천생태공원 → Gilancheon Ecological Park, 중평삼거리 → Jungpyeong junction, 보트 선착장 → boat dock, 공터 → open lot.
- Aid station numbering: "1보급소" → "Aid station 1". Keep the same separators as the source, such as a colon.
- Notes: translate plainly and briefly. Keep times like 10:30 and distances like 45.3km as written.
- Event and course names: 그란폰도 → Gran Fondo, 메디오폰도 → Medio Fondo.
- Do not add information that is not in the source. Return every id exactly once.`;

const OutputSchema = z.object({
  items: z.array(z.object({ id: z.string(), english: z.string() })),
});

/**
 * 한국어 이름·메모의 영어 추천. 어드민 전용 서버 액션에서만 부른다.
 * context는 대회명·코스명처럼 지명 판단에 도움이 되는 짧은 설명.
 */
export async function suggestEnglish(
  items: EnglishItem[],
  context?: string,
): Promise<EnglishSuggestion[]> {
  const clean = items
    .map((i) => ({ ...i, text: i.text.trim().slice(0, MAX_TEXT) }))
    .filter((i) => i.text.length > 0)
    .slice(0, MAX_ITEMS);
  if (clean.length === 0) return [];

  const client = new Anthropic();
  const response = await client.beta.messages.parse({
    model: "claude-opus-5-5",
    max_tokens: 16000,
    // 짧은 번역이라 깊게 생각할 필요가 없다
    output_config: { effort: "low", format: zodOutputFormat(OutputSchema) },
    // 안전 분류기가 거절하면 서버에서 권장 모델로 다시 시도한다
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: SYSTEM,
    messages: [
      {
        role: "user",
        content: JSON.stringify({ context: context ?? null, items: clean }),
      },
    ],
  });

  if (response.stop_reason === "refusal") {
    throw new Error("번역 요청이 거절되었습니다.");
  }
  const parsed = response.parsed_output;
  if (!parsed) throw new Error("번역 결과를 읽지 못했습니다.");

  const wanted = new Set(clean.map((i) => i.id));
  return parsed.items
    .filter((r) => wanted.has(r.id))
    .map((r) => ({ id: r.id, english: r.english.trim() }))
    .filter((r) => r.english.length > 0);
}
