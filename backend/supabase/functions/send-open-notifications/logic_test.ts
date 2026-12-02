import { assertEquals } from "jsr:@std/assert@1";
import { encryptToken, importTokenKey } from "../_shared/crypto.ts";
import { messageFor, type LogRow, mapPool, notifyOne, selectTargets } from "./logic.ts";

const logs: LogRow[] = [
  { user_id: "sent", status: "sent", attempts: 1 },
  { user_id: "failed", status: "failed", attempts: 1 },
];

Deno.test("all: 이미 sent인 사람은 빠진다", () => {
  assertEquals(selectTargets(["sent", "failed", "new"], logs, "all"), ["failed", "new"]);
});

Deno.test("retry_failed: failed인 사람만", () => {
  assertEquals(selectTargets(["sent", "failed", "new"], logs, "retry_failed"), ["failed"]);
});

Deno.test("메시지: 멤버와 비멤버가 다르다", () => {
  assertEquals(messageFor(true), "🎁 크리스마스 선물이 열렸어요");
  assertEquals(messageFor(false), "🎄 트리에 불이 켜졌어요");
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

// 카카오 fetch를 막아 호출 내용을 기록한다
async function withKakao(handler: (url: string, init?: RequestInit) => Response, run: () => Promise<void>) {
  const original = globalThis.fetch;
  globalThis.fetch = ((input: string | URL | Request, init?: RequestInit) =>
    Promise.resolve(handler(String(input), init))) as typeof fetch;
  try {
    await run();
  } finally {
    globalThis.fetch = original;
  }
}

const key = await importTokenKey(btoa(String.fromCharCode(...new Uint8Array(32).fill(7))));
const uid = "00000000-0000-0000-0000-00000000000a";
const enc = await encryptToken("old-refresh", key, uid);
const row = { enc_refresh_token: enc.ciphertext, iv: enc.iv };

Deno.test("notifyOne: 새 refresh token을 저장하고 멤버 문구를 보낸다", async () => {
  const saved: string[] = [];
  let sentText = "";
  await withKakao((url, init) => {
    if (url.includes("/oauth/token")) return Response.json({ access_token: "acc", refresh_token: "new-refresh" });
    sentText = JSON.parse(new URLSearchParams(init!.body as URLSearchParams).get("template_object")!).text;
    return Response.json({ result_code: 0 });
  }, async () => {
    const r = await notifyOne(uid, row, key, true, "https://site", (_u, c) => { saved.push(c); return Promise.resolve(); });
    assertEquals(r, { ok: true });
  });
  assertEquals(saved.length, 1);
  assertEquals(sentText, "🎁 크리스마스 선물이 열렸어요");
});

Deno.test("notifyOne: 갱신 실패는 에러 원문과 함께 failed로 돌려준다(던지지 않는다)", async () => {
  await withKakao(() => new Response("invalid_grant", { status: 400 }), async () => {
    const r = await notifyOne(uid, row, key, false, "https://site", () => Promise.resolve());
    assertEquals(r.ok, false);
    assertEquals(!r.ok && r.error.includes("invalid_grant"), true);
  });
});

Deno.test("notifyOne: 깨진 토큰은 failed, 토큰 행이 없어도 failed", async () => {
  const broken = await notifyOne(uid, { ...row, iv: row.iv.replace(/.$/, "A=") }, key, false, "https://site", () => Promise.resolve());
  assertEquals(broken.ok, false);
  assertEquals(await notifyOne(uid, undefined, key, false, "https://site", () => Promise.resolve()), { ok: false, error: "no_token" });
});
