import { assertEquals } from "jsr:@std/assert@1";
import { tossEmail } from "../_shared/toss.ts";

// 진입점을 서버 없이 부른다: Deno.serve에 넘긴 핸들러를 잡고, 토스와 Supabase로 가는 fetch를 막는다.
Deno.env.set("SUPABASE_URL", "http://supabase.test");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "service");
Deno.env.set("TOSS_MTLS_CERT_B64", btoa("cert"));
Deno.env.set("TOSS_MTLS_KEY_B64", btoa("key"));

let handler: (req: Request) => Promise<Response>;
const serve = Deno.serve;
Deno.serve = ((h: typeof handler) => void (handler = h)) as unknown as typeof Deno.serve;
Deno.createHttpClient = (() => ({})) as unknown as typeof Deno.createHttpClient;
await import("./index.ts");
Deno.serve = serve;

// accountKey의 계정으로 로그인한 사람이 codeKey를 주는 코드를 보낸다. 저장된 줄을 함께 돌려준다.
async function subscribe(accountKey: string, codeKey: string) {
  const email = await tossEmail(accountKey);
  const saved: unknown[] = [];
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input);
    if (url.includes("/anon-key/exchange")) return Response.json({ resultType: "SUCCESS", success: { anonKey: codeKey } });
    if (url.includes("/auth/v1/user")) return Response.json({ id: "u1", email });
    if (url.includes("/rest/v1/toss_push_subscriptions")) {
      saved.push(JSON.parse(String(init?.body)));
      return new Response(null, { status: 201 });
    }
    throw new Error(`unexpected ${url}`);
  }) as typeof fetch;
  try {
    const res = await handler(
      new Request("http://f.test", { method: "POST", headers: { Authorization: "Bearer jwt" }, body: JSON.stringify({ code: "c" }) }),
    );
    return { status: res.status, body: await res.json(), saved };
  } finally {
    globalThis.fetch = original;
  }
}

Deno.test("내 계정의 식별키를 저장한다", async () => {
  assertEquals(await subscribe("k1", "k1"), { status: 200, body: { ok: true }, saved: [{ user_id: "u1", anon_key: "k1" }] });
});

Deno.test("다른 사람의 코드는 403이고 저장하지 않는다", async () => {
  assertEquals(await subscribe("k1", "k2"), { status: 403, body: { error: "wrong_user" }, saved: [] });
});
