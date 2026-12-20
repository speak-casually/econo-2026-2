// POST /functions/v1/connect-kakao-message (BE-16)
// "권한 허용"으로 메시지 전송 동의를 받고 돌아온 인가 코드를 토큰으로 바꿔, 로그인 때와 같은 방식으로 저장한다.
import { createClient } from "npm:@supabase/supabase-js@2";
import { importTokenKey } from "../_shared/crypto.ts";
import { exchangeKakaoCode, fetchKakaoUserId, hasTalkMessageScope } from "../_shared/kakao.ts";
import { storeKakaoToken } from "../_shared/kakao-tokens.ts";
import { corsHeaders, getCaller, json } from "../_shared/http.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json(405, { error: "method_not_allowed" });

  // 0. 키가 없거나 깨졌으면 코드를 쓰기 전에 멈춘다 (인가 코드는 한 번만 쓸 수 있다)
  let key: CryptoKey;
  try {
    key = await importTokenKey(Deno.env.get("TOKEN_ENC_KEY") ?? "");
  } catch (e) {
    console.error(e);
    return json(500, { error: "server_misconfigured" });
  }

  // 1. 로그인한 사용자인가
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
  const user = await getCaller(admin, req);
  if (user instanceof Response) return user;

  const body = await req.json().catch(() => ({}));
  const code: unknown = body.code;
  const redirectUri: unknown = body.redirect_uri;
  if (typeof code !== "string" || code === "" || typeof redirectUri !== "string") {
    return json(400, { error: "missing_code" });
  }

  // 2. 이 사용자가 카카오로 로그인했는가 (identity id = 카카오 회원번호)
  const kakaoIdentity = user.identities?.find((i) => i.provider === "kakao");
  if (!kakaoIdentity) return json(403, { error: "kakao_user_mismatch" });

  // 3. 코드를 토큰으로 바꾸고, 동의한 카카오 계정이 로그인한 계정과 같은지 본다
  let tokens: Awaited<ReturnType<typeof exchangeKakaoCode>>;
  let kakaoUserId: string;
  try {
    tokens = await exchangeKakaoCode(code, redirectUri);
    kakaoUserId = await fetchKakaoUserId(tokens.accessToken);
  } catch (e) {
    console.error(e);
    return json(502, { error: "kakao_exchange_failed" });
  }
  if (kakaoUserId !== kakaoIdentity.id) return json(403, { error: "kakao_user_mismatch" });

  // 동의 조회가 실패하면 false로 본다. 프론트는 false를 보고 재동의를 안내한다.
  const talkMessage = await hasTalkMessageScope(tokens.accessToken).catch((e) => {
    console.error(e);
    return false;
  });

  // 4. save-kakao-token과 같은 저장 (사용자당 1행)
  try {
    await storeKakaoToken(admin, key, user.id, kakaoUserId, tokens.refreshToken);
  } catch (e) {
    console.error(e);
    return json(500, { error: "save_failed" });
  }

  return json(200, { talk_message: talkMessage });
});
