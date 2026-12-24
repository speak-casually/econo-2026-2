// POST /functions/v1/toss-login  { code }
// 앱인토스 미니앱의 로그인. 토스가 준 일회용 코드를 사용자 식별키로 바꾸고, 그 사용자의 Supabase 계정으로 들어갈
// 일회용 token_hash를 돌려준다. 프론트는 auth.verifyOtp로 세션을 받는다.
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders, json } from "../_shared/http.ts";
import { exchangeAnonKey, tossEmail } from "../_shared/toss.ts";

// 앱인토스 콘솔에서 받은 인증서와 키 파일을 base64로 넣는다 (PEM의 줄바꿈이 환경 변수에서 깨지지 않게).
function mtlsClient(): Deno.HttpClient {
  const pem = (name: string) => {
    const value = Deno.env.get(name);
    if (!value) throw new Error(`${name} is not set`);
    return atob(value);
  };
  return Deno.createHttpClient({ cert: pem("TOSS_MTLS_CERT_B64"), key: pem("TOSS_MTLS_KEY_B64") });
}

let client: Deno.HttpClient | undefined;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json(405, { error: "method_not_allowed" });

  try {
    client ??= mtlsClient();
  } catch (e) {
    console.error(e);
    return json(500, { error: "server_misconfigured" });
  }

  const body = await req.json().catch(() => null);
  const code: unknown = body?.code;
  if (typeof code !== "string" || code === "" || code.length > 2000) return json(400, { error: "missing_code" });

  const exchanged = await exchangeAnonKey(code, (url, init) => fetch(url, { ...init, client }));
  if (!exchanged.ok) return json(exchanged.error === "invalid_code" ? 401 : 502, { error: exchanged.error });

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
  const email = await tossEmail(exchanged.anonKey);
  const created = await admin.auth.admin.createUser({ email, email_confirm: true, app_metadata: { toss: true } });
  if (created.error && created.error.code !== "email_exists") {
    console.error("toss user create failed", created.error);
    return json(502, { error: "auth_unavailable" });
  }
  // 메일은 나가지 않는다. generateLink는 링크만 만든다.
  const { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email });
  if (error) {
    console.error("toss login link failed", error);
    return json(502, { error: "auth_unavailable" });
  }
  return json(200, { token_hash: data.properties.hashed_token });
});
