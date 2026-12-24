// 앱인토스 사용자 식별키(anonKey). 토스 로그인과 달리 사업자 등록 없이 쓸 수 있고, 미니앱마다 사용자별로 값이 다르다.
// 문서: https://developers-apps-in-toss.toss.im
const EXCHANGE_URL = "https://apps-in-toss-api.toss.im/api-partner/v1/apps-in-toss/users/anon-key/exchange";

export type Exchange = { ok: true; anonKey: string } | { ok: false; error: "invalid_code" | "toss_unavailable" };

// 프론트가 받은 일회용 코드를 anonKey로 바꾼다. post는 mTLS 인증서를 단 fetch.
// 토스는 업무 오류(만료·재사용된 코드 등)도 HTTP 200으로 주므로 resultType을 본다.
export async function exchangeAnonKey(code: string, post: typeof fetch): Promise<Exchange> {
  try {
    const res = await post(EXCHANGE_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) {
      console.error("toss exchange", res.status, await res.text());
      return { ok: false, error: "toss_unavailable" };
    }
    const body = await res.json();
    const anonKey = body?.success?.anonKey;
    if (body?.resultType === "SUCCESS" && typeof anonKey === "string" && anonKey !== "") return { ok: true, anonKey };
    console.error("toss exchange refused", body?.resultType, body?.error);
    return { ok: false, error: "invalid_code" };
  } catch (e) {
    console.error("toss exchange failed", e);
    return { ok: false, error: "toss_unavailable" };
  }
}

// anonKey마다 하나인 Supabase 계정의 주소. .invalid는 메일이 갈 수 없는 도메인이라 메일로는 이 계정에 들어올 수 없다.
export async function tossEmail(anonKey: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(anonKey));
  const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 48)}@toss.invalid`;
}
