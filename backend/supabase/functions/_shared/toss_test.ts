import { assertEquals, assertMatch, assertNotEquals } from "jsr:@std/assert@1";
import { exchangeAnonKey, tossEmail } from "./toss.ts";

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
