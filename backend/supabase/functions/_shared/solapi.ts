// 솔라피 문자 발송. 실패하면 응답 원문을 담아 Error를 던진다. 키·번호는 로그에 남기지 않는다.

const API = "https://api.solapi.com";
// 발송은 5건씩 묶어 기다리므로 한 건이 멈추면 뒤가 모두 멈춘다
const TIMEOUT_MS = 10_000;
export const SMS_MAX_BYTES = 90;

// 이통사 SMS 한도는 EUC-KR 바이트로 센다: ASCII 1바이트, 그 밖(한글 등) 2바이트
export function smsBytes(text: string): number {
  let n = 0;
  for (const ch of text) n += ch.codePointAt(0)! < 0x80 ? 1 : 2;
  return n;
}

async function authorization(apiKey: string, apiSecret: string): Promise<string> {
  const date = new Date().toISOString();
  const salt = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(apiSecret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(date + salt)));
  const signature = Array.from(sig, (b) => b.toString(16).padStart(2, "0")).join("");
  return `HMAC-SHA256 apiKey=${apiKey}, date=${date}, salt=${salt}, signature=${signature}`;
}

// 90바이트를 넘으면 LMS(45원)로 바뀌므로 보내지 않는다. 돌려주는 값은 솔라피 messageId.
export async function sendSms(to: string, text: string, timeoutMs = TIMEOUT_MS): Promise<string> {
  if (smsBytes(text) > SMS_MAX_BYTES) throw new Error("sms_too_long");
  const apiKey = Deno.env.get("SOLAPI_API_KEY") ?? "";
  const apiSecret = Deno.env.get("SOLAPI_API_SECRET") ?? "";
  const from = Deno.env.get("SOLAPI_SENDER") ?? "";
  if (!apiKey || !apiSecret || !from) throw new Error("solapi_not_configured");

  const res = await fetch(`${API}/messages/v4/send-many/fast`, {
    method: "POST",
    signal: AbortSignal.timeout(timeoutMs),
    headers: { Authorization: await authorization(apiKey, apiSecret), "Content-Type": "application/json" },
    body: JSON.stringify({ messages: [{ to, from, text, type: "SMS" }], showMessageList: true }),
  });
  const body = await res.text();
  if (!res.ok) throw new Error(`solapi send failed: ${res.status} ${body}`);
  const json = JSON.parse(body);
  const failed = json.failedMessageList?.[0];
  if (failed) throw new Error(`solapi send failed: ${failed.statusCode} ${failed.statusMessage}`);
  const message = json.messageList?.[0];
  if (!message?.messageId || message.statusCode !== "2000") {
    throw new Error(`solapi send failed: ${message?.statusCode ?? "?"} ${message?.statusMessage ?? body}`);
  }
  return message.messageId;
}
