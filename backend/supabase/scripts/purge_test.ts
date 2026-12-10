import { assertEquals } from "jsr:@std/assert@1";
import { run } from "./purge.ts";

// 가짜 Storage·Auth. 버킷 둘(card-images, gift-faces)은 없다. 호출 기록을 남긴다.
function fake(userCount: number) {
  const calls: string[] = [];
  const tree: Record<string, Record<string, { name: string; id: string | null }[]>> = {
    avatars: { "": [{ name: "u1", id: null }], u1: [{ name: "a.png", id: "x" }] },
    "gift-photos": {
      "": [{ name: "u1", id: null }, { name: "u2", id: null }],
      u1: [{ name: "p.png", id: "x" }],
      u2: Array.from({ length: 130 }, (_, i) => ({ name: `${i}.png`, id: "x" })), // 페이지 2장
    },
  };
  const f = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    calls.push(`${method} ${url.replace("http://t", "")}`);
    const bucket = url.match(/storage\/v1\/bucket\/([^/]+)$/);
    if (bucket) {
      // 실제 Storage처럼 없는 버킷은 400 NoSuchBucket, 목록 API는 없는 버킷에도 200 []
      return tree[bucket[1]]
        ? Response.json({ id: bucket[1] })
        : new Response(JSON.stringify({ error: "Bucket not found", code: "NoSuchBucket" }), { status: 400 });
    }
    const list = url.match(/object\/list\/([^/]+)$/);
    if (list) {
      const b = tree[list[1]];
      if (!b) return Response.json([]);
      const { prefix, limit, offset } = JSON.parse(init!.body as string);
      return Response.json((b[prefix] ?? []).slice(offset, offset + limit));
    }
    if (url.includes("/auth/v1/admin/users?")) {
      const page = Number(new URL(url).searchParams.get("page"));
      const all = Array.from({ length: userCount }, (_, i) => ({ id: `id${i}` }));
      return Response.json({ users: all.slice((page - 1) * 100, page * 100) });
    }
    return new Response("{}", { status: 200 });
  }) as typeof fetch;
  return { f, calls };
}
const env = { url: "http://t", key: "k" };
const writes = (calls: string[]) => calls.filter((c) => c.startsWith("DELETE"));

Deno.test("--yes 없이는 아무것도 지우지 않고 개수만 센다", async () => {
  const { f, calls } = fake(150);
  const logs: string[] = [];
  const plan = await run([], env, f, (s) => logs.push(s));
  assertEquals(writes(calls), []);
  assertEquals(plan.files.length, 1 + 1 + 130);
  assertEquals(plan.userIds.length, 150); // 두 페이지
  assertEquals(plan.missingBuckets, ["card-images", "gift-faces"]);
  assertEquals(logs.includes("users: 150"), true);
  assertEquals(logs.includes("card-images: bucket missing (skipped)"), true);
  assertEquals(logs.includes("gift-faces: bucket missing (skipped)"), true);
});

Deno.test("--yes면 파일 배치와 사용자를 지운다 (파일 먼저)", async () => {
  const { f, calls } = fake(3);
  await run(["--yes"], env, f, () => {});
  const dels = writes(calls);
  // avatars 1배치, gift-photos 131개 → 2배치, 사용자 3명. 없는 버킷은 지우기 호출 없음.
  assertEquals(dels, [
    "DELETE /storage/v1/object/avatars",
    "DELETE /storage/v1/object/gift-photos",
    "DELETE /storage/v1/object/gift-photos",
    "DELETE /auth/v1/admin/users/id0",
    "DELETE /auth/v1/admin/users/id1",
    "DELETE /auth/v1/admin/users/id2",
  ]);
});
