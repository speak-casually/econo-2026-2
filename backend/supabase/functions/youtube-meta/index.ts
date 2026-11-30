// POST /functions/v1/youtube-meta
// 선물상자에 붙인 YouTube 링크가 재생 가능한지 확인하고 제목·채널·썸네일을 돌려준다.
import { createClient } from "npm:@supabase/supabase-js@2";
import { fetchYoutubeMeta, parseYoutubeId } from "../_shared/youtube.ts";
import { corsHeaders, json } from "../_shared/http.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json(405, { error: "method_not_allowed" });

  const jwt = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
  const { data: { user } } = await admin.auth.getUser(jwt);
  if (!user) return json(401, { error: "unauthorized" });

  const body = await req.json().catch(() => ({}));
  const videoId = typeof body?.url === "string" ? parseYoutubeId(body.url) : null;
  if (!videoId) return json(400, { error: "invalid_url" });

  const result = await fetchYoutubeMeta(videoId);
  if (result.ok) return json(200, result.meta);
  return json(result.error === "not_playable" ? 422 : 502, { error: result.error });
});
