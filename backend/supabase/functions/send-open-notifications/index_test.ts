import { assertEquals } from "jsr:@std/assert@1";

// index.ts는 불러올 때 Deno.serve를 부른다. 그 핸들러를 잡아 요청을 직접 넣는다.
Deno.env.set("SUPABASE_URL", "http://db.test");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "service-key");
let handler!: (req: Request) => Promise<Response>;
Deno.serve = ((h: typeof handler) => {
  handler = h;
}) as unknown as typeof Deno.serve;
await import("./index.ts");

const call = (token: string) =>
  handler(new Request("http://fn.test", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ mode: "all" }),
  }));

Deno.test("사용자 JWT로 부르면 401", async () => {
  const res = await call("eyJ.user.jwt");
  assertEquals(res.status, 401);
  assertEquals(await res.json(), { error: "unauthorized" });
});

Deno.test("개봉 시각 전에는 409, 아무것도 보내지 않는다", async () => {
  const realFetch = globalThis.fetch;
  const urls: string[] = [];
  globalThis.fetch = (input: string | URL | Request) => {
    const url = input instanceof Request ? input.url : String(input);
    urls.push(url);
    const openAt = new Date(Date.now() + 3600_000).toISOString();
    return Promise.resolve(new Response(JSON.stringify({ open_at: openAt }), {
      headers: { "Content-Type": "application/json" },
    }));
  };
  try {
    const res = await call("service-key");
    assertEquals(res.status, 409);
    assertEquals(await res.json(), { error: "not_open_yet" });
    assertEquals(urls.every((u) => u.includes("/rest/v1/app_config")), true);
  } finally {
    globalThis.fetch = realFetch;
  }
});

Deno.test("토큰 조회가 실패하면 아무도 sending으로 잡지 않는다", async () => {
  Deno.env.set("SITE_URL", "http://site.test");
  Deno.env.set("TOKEN_ENC_KEY", btoa("k".repeat(32)));
  const realFetch = globalThis.fetch;
  const urls: string[] = [];
  globalThis.fetch = (input: string | URL | Request) => {
    const url = input instanceof Request ? input.url : String(input);
    urls.push(url);
    if (url.includes("/rest/v1/app_config")) {
      return Promise.resolve(Response.json({ open_at: new Date(Date.now() - 3600_000).toISOString() }));
    }
    return Promise.resolve(Response.json({ message: "boom" }, { status: 500 }));
  };
  try {
    const res = await call("service-key");
    assertEquals(res.status, 500);
    assertEquals(urls.some((u) => u.includes("claim_notifications")), false);
  } finally {
    globalThis.fetch = realFetch;
  }
});
