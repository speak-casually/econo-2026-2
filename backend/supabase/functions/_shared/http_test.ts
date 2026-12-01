import { assertEquals } from "jsr:@std/assert@1";
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { getCaller } from "./http.ts";

function adminReturning(user: unknown, error: unknown): SupabaseClient {
  return { auth: { getUser: () => Promise.resolve({ data: { user }, error }) } } as unknown as SupabaseClient;
}

const req = new Request("http://x", { headers: { Authorization: "Bearer t" } });

Deno.test("caller found", async () => {
  assertEquals(await getCaller(adminReturning({ id: "u" }, null), req), { id: "u" } as never);
});

Deno.test("bad token is 401", async () => {
  for (const status of [400, 401, 403]) {
    const res = await getCaller(adminReturning(null, { status }), req) as Response;
    assertEquals([res.status, (await res.json()).error], [401, "unauthorized"]);
  }
});

Deno.test("auth server down is 502", async () => {
  for (const status of [0, 500, 503, undefined]) {
    const res = await getCaller(adminReturning(null, { status }), req) as Response;
    assertEquals([res.status, (await res.json()).error], [502, "auth_unavailable"]);
    assertEquals(res.headers.get("Access-Control-Allow-Origin"), "*");
  }
});
