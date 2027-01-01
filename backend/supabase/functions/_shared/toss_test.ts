import { assertEquals, assertMatch, assertNotEquals } from "jsr:@std/assert@1";
import { exchangeAnonKey, ownsAnonKey, sendTossMessage, tossEmail } from "./toss.ts";

const answering = (status: number, body: unknown) => () => Promise.resolve(new Response(JSON.stringify(body), { status }));

Deno.test("a good code gives the anonKey", async () => {
  let sent: unknown;
  const post = (_: unknown, init?: RequestInit) => {
    sent = JSON.parse(String(init?.body));
    return answering(200, { resultType: "SUCCESS", success: { anonKey: "k1" } })();
  };
  assertEquals(await exchangeAnonKey("c1", post as typeof fetch), { ok: true, anonKey: "k1" });
  assertEquals(sent, { code: "c1" });
});

Deno.test("a refused code comes as HTTP 200 and is not a login", async () => {
  const refused = answering(200, { resultType: "FAIL", error: { errorCode: "INVALID" } });
  assertEquals(await exchangeAnonKey("used", refused), { ok: false, error: "invalid_code" });
  assertEquals(await exchangeAnonKey("c", answering(200, { resultType: "SUCCESS", success: { anonKey: "" } })), {
    ok: false,
    error: "invalid_code",
  });
});

Deno.test("Toss down or unreachable is told apart from a bad code", async () => {
  assertEquals(await exchangeAnonKey("c", answering(500, {})), { ok: false, error: "toss_unavailable" });
  assertEquals(await exchangeAnonKey("c", () => Promise.reject(new TypeError("no route"))), {
    ok: false,
    error: "toss_unavailable",
  });
});

Deno.test("one account address per anonKey, without the key in it", async () => {
  assertEquals(await tossEmail("k1"), await tossEmail("k1"));
  assertNotEquals(await tossEmail("k1"), await tossEmail("k2"));
  assertMatch(await tossEmail("k1"), /^[0-9a-f]{48}@toss\.invalid$/);
});

Deno.test("a key belongs only to the account made from it", async () => {
  assertEquals(await ownsAnonKey(await tossEmail("k1"), "k1"), true);
  assertEquals(await ownsAnonKey(await tossEmail("k1"), "k2"), false);
  assertEquals(await ownsAnonKey(undefined, "k1"), false);
});

Deno.test("a push names its user by x-anon-key and carries the template and its values", async () => {
  let headers: unknown, sent: unknown;
  const post = (_: unknown, init?: RequestInit) => {
    headers = init?.headers;
    sent = JSON.parse(String(init?.body));
    return answering(200, {
      resultType: "SUCCESS",
      success: { msgCount: 1, sentPushCount: 1, sentInboxCount: 0, detail: { sentPush: [{ contentId: "m1" }] }, fail: {} },
    })();
  };
  assertEquals(await sendTossMessage("k1", "t", { groupId: "g1" }, post as typeof fetch), { ok: true, messageId: "m1" });
  assertEquals(headers, { "Content-Type": "application/json", "x-anon-key": "k1" });
  assertEquals(sent, { templateSetCode: "t", context: { groupId: "g1" } });
});

Deno.test("a push Toss refuses, does not deliver or cannot take is a failure with its reason", async () => {
  const send = (post: typeof fetch) => sendTossMessage("k1", "t", {}, post);
  assertEquals(await send(answering(200, { resultType: "FAIL", error: { errorCode: "5004", reason: "승인 전" } })), {
    ok: false,
    error: "5004: 승인 전",
  });
  const undelivered = { sentPushCount: 0, sentInboxCount: 0, fail: { sentPush: [{ contentId: "m1", reachedFailReason: "OFF" }] } };
  assertEquals(await send(answering(200, { resultType: "SUCCESS", success: undelivered })), { ok: false, error: "not_delivered: OFF" });
  assertEquals(await send(answering(500, {})), { ok: false, error: "500 {}" });
  assertEquals(await send(() => Promise.reject(new TypeError("no route"))), { ok: false, error: "TypeError: no route" });
});
