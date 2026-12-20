import { assertEquals } from "jsr:@std/assert@1";
import { SMS_MAX_BYTES, smsBytes } from "../_shared/solapi.ts";
import { mailSubject, mapPool, messageFor, notifyOne, smsText } from "./logic.ts";

const SITE = "https://eveday.space";

Deno.test("메시지: 멤버와 비멤버가 다르고, 문자는 SMS 90바이트 안이다", () => {
  assertEquals(smsText(true, SITE), "[Eveday] 크리스마스 선물이 열렸어요 https://eveday.space");
  assertEquals(smsText(false, SITE), "[Eveday] 트리에 불이 켜졌어요 https://eveday.space");
  assertEquals(smsBytes(smsText(true, SITE)), 56);
  assertEquals(smsBytes(smsText(false, SITE)), 50);
  assertEquals(smsBytes(smsText(true, SITE)) <= SMS_MAX_BYTES, true);
  assertEquals(mailSubject(false), `[Eveday] ${messageFor(false)}`);
});

Deno.test("mapPool: 동시에 limit개를 넘지 않고 순서대로 결과를 돌려준다", async () => {
  let running = 0, peak = 0;
  const out = await mapPool([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], 5, async (n) => {
    peak = Math.max(peak, ++running);
    await new Promise((r) => setTimeout(r, 5));
    running--;
    return n * 2;
  });
  assertEquals(out, [2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24]);
  assertEquals(peak, 5);
});

// 공급자 fetch를 막아 호출 내용을 기록한다
async function withFetch(handler: (url: string, init?: RequestInit) => Response, run: () => Promise<void>) {
  const original = globalThis.fetch;
  globalThis.fetch = ((input: string | URL | Request, init?: RequestInit) =>
    Promise.resolve(handler(String(input), init))) as typeof fetch;
  Deno.env.set("SOLAPI_API_KEY", "k");
  Deno.env.set("SOLAPI_API_SECRET", "s");
  Deno.env.set("SOLAPI_SENDER", "01000000000");
  Deno.env.set("RESEND_API_KEY", "r");
  Deno.env.set("MAIL_FROM", "Eveday <noreply@eveday.space>");
  try {
    await run();
  } finally {
    globalThis.fetch = original;
  }
}

Deno.test("notifyOne sms: 솔라피 messageId를 돌려주고 멤버 문구를 보낸다", async () => {
  let sent: { to: string; text: string; type: string } | null = null;
  await withFetch((url, init) => {
    if (!url.includes("api.solapi.com")) throw new Error(url);
    sent = JSON.parse(String(init!.body)).messages[0];
    return Response.json({ failedMessageList: [], messageList: [{ messageId: "M1", statusCode: "2000", statusMessage: "ok" }] });
  }, async () => {
    assertEquals(await notifyOne("sms", "01012345678", true, SITE), { ok: true, messageId: "M1" });
  });
  assertEquals(sent, { to: "01012345678", from: "01000000000", text: smsText(true, SITE), type: "SMS" } as unknown);
});

Deno.test("notifyOne sms: 접수 실패는 원문과 함께 failed로 돌려준다(던지지 않는다)", async () => {
  await withFetch(() =>
    Response.json({ failedMessageList: [{ statusCode: "1062", statusMessage: "발신번호 미등록" }], messageList: [] }), async () => {
    const r = await notifyOne("sms", "01012345678", false, SITE);
    assertEquals(r.ok, false);
    assertEquals(!r.ok && r.error.includes("1062"), true);
  });
  await withFetch(() => new Response("forbidden ip", { status: 403 }), async () => {
    const r = await notifyOne("sms", "01012345678", false, SITE);
    assertEquals(!r.ok && r.error.includes("403"), true);
  });
});

Deno.test("notifyOne email: Resend id를 돌려준다. 오류는 failed", async () => {
  let body: { to: string[]; subject: string } | null = null;
  await withFetch((url, init) => {
    if (!url.includes("api.resend.com")) throw new Error(url);
    body = JSON.parse(String(init!.body));
    return Response.json({ id: "E1" });
  }, async () => {
    assertEquals(await notifyOne("email", "a@b.co", true, SITE), { ok: true, messageId: "E1" });
  });
  assertEquals(body!.to, ["a@b.co"]);
  assertEquals(body!.subject, `[Eveday] ${messageFor(true)}`);
  await withFetch(() => Response.json({ message: "daily_quota_exceeded" }, { status: 429 }), async () => {
    const r = await notifyOne("email", "a@b.co", true, SITE);
    assertEquals(!r.ok && r.error.includes("daily_quota_exceeded"), true);
  });
});

Deno.test("notifyOne: 연락처가 없으면 failed", async () => {
  assertEquals(await notifyOne("sms", undefined, false, SITE), { ok: false, error: "no_contact" });
});
