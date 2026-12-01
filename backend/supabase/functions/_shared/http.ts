// 함수들이 같이 쓰는 응답·인증 도우미. 브라우저에서 부르므로 CORS 헤더를 붙인다.
import type { SupabaseClient, User } from "npm:@supabase/supabase-js@2";

export const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

// 요청의 JWT로 사용자를 찾는다. 토큰 문제(4xx)는 401, 인증 서버에 닿지 못했거나 5xx면 502로 나눠 돌려준다.
// 잘못된 토큰은 401이 아니라 400·403으로 오므로(로컬 GoTrue 확인) 4xx 전체를 토큰 문제로 본다.
export async function getCaller(admin: SupabaseClient, req: Request): Promise<User | Response> {
  const jwt = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const { data: { user }, error } = await admin.auth.getUser(jwt);
  if (user) return user;
  const status = error?.status ?? 0;
  if (status >= 400 && status < 500) return json(401, { error: "unauthorized" });
  console.error(error);
  return json(502, { error: "auth_unavailable" });
}
