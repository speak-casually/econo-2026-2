// 앱인토스 사용자 식별키(anonKey). 토스 로그인과 달리 사업자 등록 없이 쓸 수 있고, 미니앱마다 사용자별로 값이 다르다.
// 문서: https://developers-apps-in-toss.toss.im
const EXCHANGE_URL = "https://apps-in-toss-api.toss.im/api-partner/v1/apps-in-toss/users/anon-key/exchange";

const SEND_URL = "https://apps-in-toss-api.toss.im/api-partner/v1/apps-in-toss/messenger/send-message";

// 토스 서버 API는 mTLS 인증서를 단 요청만 받는다. 앱인토스 콘솔에서 받은 인증서와 키 파일을 base64로 넣는다
// (PEM의 줄바꿈이 환경 변수에서 깨지지 않게). 시크릿이 없으면 던진다.
let client: Deno.HttpClient | undefined;
export function tossFetch(): typeof fetch {
  const pem = (name: string) => {
    const value = Deno.env.get(name);
    if (!value) throw new Error(`${name} is not set`);
    return atob(value);
  };
  client ??= Deno.createHttpClient({ cert: pem("TOSS_MTLS_CERT_B64"), key: pem("TOSS_MTLS_KEY_B64") });
  return (url, init) => fetch(url, { ...init, client });
}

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

// 로그인한 계정이 이 식별키의 계정인지. 다른 사람의 코드로 받은 키를 내 계정에 붙이지 못하게 한다.
export async function ownsAnonKey(email: string | undefined, anonKey: string): Promise<boolean> {
  return email === await tossEmail(anonKey);
}

export type Sent = { ok: true; messageId: string | null } | { ok: false; error: string };

// 한 사람에게 푸시 1통. 토스는 업무 오류(승인 전 문구 등)도 HTTP 200으로 주고, 성공이어도 도달하지 못했을 수 있다.
export async function sendTossMessage(
  anonKey: string,
  templateSetCode: string,
  context: Record<string, string>,
  post: typeof fetch,
): Promise<Sent> {
  try {
    const res = await post(SEND_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-anon-key": anonKey },
      body: JSON.stringify({ templateSetCode, context }),
      signal: AbortSignal.timeout(8_000),
    });
    const text = await res.text();
    if (!res.ok) return { ok: false, error: `${res.status} ${text}`.slice(0, 500) };
    const body = JSON.parse(text);
    if (body?.resultType !== "SUCCESS") {
      return { ok: false, error: `${body?.error?.errorCode ?? body?.resultType}: ${body?.error?.reason ?? ""}`.slice(0, 500) };
    }
    const { detail, fail, sentPushCount = 0, sentInboxCount = 0 } = body.success ?? {};
    if (sentPushCount + sentInboxCount > 0) {
      return { ok: true, messageId: detail?.sentPush?.[0]?.contentId ?? detail?.sentInbox?.[0]?.contentId ?? null };
    }
    const reason = [...(fail?.sentPush ?? []), ...(fail?.sentInbox ?? [])][0]?.reachedFailReason;
    return { ok: false, error: `not_delivered: ${reason ?? ""}`.slice(0, 500) };
  } catch (e) {
    return { ok: false, error: String(e).slice(0, 500) };
  }
}
