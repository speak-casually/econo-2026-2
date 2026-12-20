import { assertEquals } from "jsr:@std/assert@1";
import {
  buildMemoTemplate,
  exchangeKakaoCode,
  fetchKakaoUserId,
  hasTalkMessageScope,
  refreshKakaoToken,
  sendKakaoMemo,
} from "./kakao.ts";

Deno.test("memo template", () => {
  const t = JSON.parse(buildMemoTemplate("선물이 열렸어요", "https://example.com"));
  assertEquals(t.object_type, "text");
  assertEquals(t.text, "선물이 열렸어요");
  assertEquals(t.link.web_url, "https://example.com");
  assertEquals(t.link.mobile_web_url, "https://example.com");
});

Deno.test("memo text cut to 200 chars", () => {
  const t = JSON.parse(buildMemoTemplate("가".repeat(250), "https://x"));
  assertEquals([...t.text].length, 200);
});

Deno.test("memo text cut counts emoji as one char", () => {
  const t = JSON.parse(buildMemoTemplate("🎄".repeat(250), "https://x"));
  assertEquals([...t.text].length, 200);
});

// 응답하지 않는 카카오 서버. 진짜 fetch처럼 signal이 끊기면 그 이유로 거부한다.
async function withHangingKakao(run: () => Promise<void>) {
  const original = globalThis.fetch;
  globalThis.fetch = ((_input: string | URL | Request, init?: RequestInit) =>
    new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(init.signal!.reason));
    })) as typeof fetch;
  try {
    await run();
  } finally {
    globalThis.fetch = original;
  }
}

const settledWithin = (p: Promise<unknown>, ms: number) =>
  Promise.race([
    p.then(() => "resolved", () => "rejected"),
    new Promise<string>((r) => setTimeout(() => r("still pending"), ms)),
  ]);

Deno.test({
  name: "카카오가 응답하지 않으면 제한 시간 뒤 실패로 끝난다",
  // 고치기 전에는 fetch가 끝나지 않아 타이머가 남는다
  sanitizeOps: false,
  sanitizeResources: false,
  fn: () =>
    withHangingKakao(async () => {
      assertEquals(await settledWithin(refreshKakaoToken("rt", 20), 500), "rejected");
      assertEquals(await settledWithin(exchangeKakaoCode("code", "https://x/auth/kakao-consent", 20), 500), "rejected");
      assertEquals(await settledWithin(sendKakaoMemo("at", "{}", 20), 500), "rejected");
      assertEquals(await settledWithin(fetchKakaoUserId("at", 20), 500), "rejected");
      assertEquals(await settledWithin(hasTalkMessageScope("at", 20), 500), "rejected");
    }),
});
