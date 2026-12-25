import { createClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

// Supabase 클라이언트 생성 (환경변수가 없으면 null)
export const supabase =
  supabaseUrl && supabaseAnonKey
    ? createClient<Database>(supabaseUrl, supabaseAnonKey)
    : null;

/**
 * 조회한 페이지의 캐시에 태그를 붙이는 클라이언트. 같은 태그로 revalidateTag를 부르면 그 페이지가 지워진다.
 * 태그만 붙이고 조회 결과는 따로 캐시하지 않는다.
 */
export function createTaggedSupabase(tags: string[]) {
  if (!supabaseUrl || !supabaseAnonKey) return null;
  return createClient<Database>(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (input, init) => fetch(input, { ...init, next: { tags } }) },
  });
}

// Supabase 사용 가능 여부 체크
export const isSupabaseEnabled = (): boolean => {
  return supabase !== null;
};
