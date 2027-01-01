// POST /functions/v1/toss-push-subscribe  { code }
// 토스 동의창에서 알림에 동의한 사용자를 등록한다. 계정에는 식별키의 해시만 남아 있어, 발송에 쓸 식별키를 새 일회용 코드로 받는다.
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders, getCaller, json } from "../_shared/http.ts";
import { exchangeAnonKey, ownsAnonKey, tossFetch } from "../_shared/toss.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json(405, { error: "method_not_allowed" });

  let post: typeof fetch;
  try {
    post = tossFetch();
  } catch (e) {
    console.error(e);
    return json(500, { error: "server_misconfigured" });
  }

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
  const user = await getCaller(admin, req);
  if (user instanceof Response) return user;

  const body = await req.json().catch(() => null);
  const code: unknown = body?.code;
  if (typeof code !== "string" || code === "" || code.length > 2000) return json(400, { error: "missing_code" });

  const exchanged = await exchangeAnonKey(code, post);
  if (!exchanged.ok) return json(exchanged.error === "invalid_code" ? 400 : 502, { error: exchanged.error });
  if (!await ownsAnonKey(user.email, exchanged.anonKey)) return json(403, { error: "wrong_user" });

  // 이미 켠 사람이 다시 켜도 처음 동의한 시각은 그대로 둔다.
  const { error } = await admin.from("toss_push_subscriptions").upsert({ user_id: user.id, anon_key: exchanged.anonKey });
  if (error) {
    console.error("toss push subscribe failed", error);
    return json(500, { error: "internal_error" });
  }
  return json(200, { ok: true });
});
