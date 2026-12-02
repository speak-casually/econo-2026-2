const ID_RE = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com"]);

export function parseYoutubeId(url: string): string | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.protocol !== "https:") return null;

  // 공유 버튼이 붙이는 끝 슬래시 하나는 허용한다(/shorts/ID/, youtu.be/ID/)
  const path = u.pathname.replace(/(.)\/$/, "$1");
  let id: string | null = null;
  if (YOUTUBE_HOSTS.has(u.hostname)) {
    if (path === "/watch") id = u.searchParams.get("v");
    else if (path.startsWith("/shorts/")) id = path.slice("/shorts/".length);
    else if (path.startsWith("/live/")) id = path.slice("/live/".length);
  } else if (u.hostname === "youtu.be") {
    id = path.slice(1);
  }
  return id !== null && ID_RE.test(id) ? id : null;
}

export type YoutubeMeta = { video_id: string; title: string; author_name: string; thumbnail_url: string };
export type YoutubeResult = { ok: true; meta: YoutubeMeta } | { ok: false; error: "not_playable" | "upstream_failed" };

// YouTube가 응답하지 않으면 플랫폼 제한 시간까지 기다리지 않고 upstream_failed(502)로 끝낸다
export async function fetchYoutubeMeta(videoId: string, fetchFn: typeof fetch = fetch, timeoutMs = 5000): Promise<YoutubeResult> {
  const watch = encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`);
  try {
    const res = await fetchFn(`https://www.youtube.com/oembed?url=${watch}&format=json`, { signal: AbortSignal.timeout(timeoutMs) });
    // 없는 영상은 400, 비공개·퍼가기 금지는 401·403, 삭제는 404. 요청 주소는 우리가 만들므로 모두 영상을 쓸 수 없다는 뜻이다
    if (res.status !== 200) await res.body?.cancel();
    if ([400, 401, 403, 404].includes(res.status)) return { ok: false, error: "not_playable" };
    if (res.status !== 200) {
      console.error(`youtube oembed ${res.status}`);
      return { ok: false, error: "upstream_failed" };
    }
    const body = await res.json();
    if (typeof body?.title !== "string") {
      console.error("youtube oembed: no title");
      return { ok: false, error: "upstream_failed" };
    }
    return {
      ok: true,
      meta: {
        video_id: videoId,
        title: body.title,
        author_name: typeof body.author_name === "string" ? body.author_name : "",
        thumbnail_url: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      },
    };
  } catch (e) {
    console.error(e);
    return { ok: false, error: "upstream_failed" };
  }
}
