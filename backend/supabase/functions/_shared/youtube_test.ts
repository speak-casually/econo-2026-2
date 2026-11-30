import { assertEquals } from "jsr:@std/assert@1";
import { fetchYoutubeMeta, parseYoutubeId } from "./youtube.ts";

const ID = "dQw4w9WgXcQ";

Deno.test("parseYoutubeId accepts the six link forms", () => {
  for (const url of [
    `https://www.youtube.com/watch?v=${ID}`,
    `https://m.youtube.com/watch?v=${ID}`,
    `https://music.youtube.com/watch?v=${ID}&list=x`,
    `https://youtu.be/${ID}`,
    `https://youtu.be/${ID}?si=abc`,
    `https://www.youtube.com/shorts/${ID}`,
  ]) assertEquals(parseYoutubeId(url), ID, url);
});

Deno.test("parseYoutubeId accepts youtube.com without www", () => {
  assertEquals(parseYoutubeId(`https://youtube.com/watch?v=${ID}`), ID);
});

Deno.test("parseYoutubeId rejects other sites, bad ids, bad schemes", () => {
  for (const url of [
    "https://vimeo.com/123",
    "https://www.youtube.com/watch?v=short",
    "javascript:alert(1)",
    "",
    `http://www.youtube.com/watch?v=${ID}`,
    `https://evil.com/watch?v=${ID}`,
    `https://www.youtube.com.evil.com/watch?v=${ID}`,
    `https://www.youtube.com/watch?v=${ID}x`,
  ]) assertEquals(parseYoutubeId(url), null, url);
});

const fakeFetch = (res: () => Response | Promise<Response>, seen: string[] = []) =>
  ((input: string | URL | Request) => {
    seen.push(String(input));
    return Promise.resolve().then(res);
  }) as typeof fetch;

Deno.test("fetchYoutubeMeta 200 returns meta with our own thumbnail", async () => {
  const seen: string[] = [];
  const r = await fetchYoutubeMeta(
    ID,
    fakeFetch(() => Response.json({ title: "T", author_name: "A", thumbnail_url: "https://evil/x.jpg" }), seen),
  );
  assertEquals(r, {
    ok: true,
    meta: { video_id: ID, title: "T", author_name: "A", thumbnail_url: `https://i.ytimg.com/vi/${ID}/hqdefault.jpg` },
  });
  assertEquals(
    seen,
    [`https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${ID}`)}&format=json`],
  );
});

// 실제 oEmbed는 없는 영상에 404가 아니라 400 Bad Request를 준다(2026-12-01 측정). 요청 주소는 우리가 만드므로 400은 영상 거부다.
Deno.test("fetchYoutubeMeta maps 400/401/403/404 to not_playable", async () => {
  for (const status of [400, 401, 403, 404]) {
    assertEquals(await fetchYoutubeMeta(ID, fakeFetch(() => new Response("", { status }))), { ok: false, error: "not_playable" }, String(status));
  }
});

Deno.test("fetchYoutubeMeta maps 500, throw, and title-less 200 to upstream_failed", async () => {
  const failed = { ok: false, error: "upstream_failed" } as const;
  assertEquals(await fetchYoutubeMeta(ID, fakeFetch(() => new Response("", { status: 500 }))), failed);
  assertEquals(await fetchYoutubeMeta(ID, fakeFetch(() => { throw new Error("net"); })), failed);
  assertEquals(await fetchYoutubeMeta(ID, fakeFetch(() => Response.json({ author_name: "A" }))), failed);
});
