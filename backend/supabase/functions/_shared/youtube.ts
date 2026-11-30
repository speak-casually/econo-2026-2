// YouTube 링크에서 영상 ID를 뽑고, oEmbed로 재생 가능 여부와 미리보기 정보를 가져온다.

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

  let id: string | null = null;
  if (YOUTUBE_HOSTS.has(u.hostname)) {
    if (u.pathname === "/watch") id = u.searchParams.get("v");
    else if (u.pathname.startsWith("/shorts/")) id = u.pathname.slice("/shorts/".length);
  } else if (u.hostname === "youtu.be") {
    id = u.pathname.slice(1);
  }
  return id !== null && ID_RE.test(id) ? id : null;
}

export type YoutubeMeta = { video_id: string; title: string; author_name: string; thumbnail_url: string };
export type YoutubeResult = { ok: true; meta: YoutubeMeta } | { ok: false; error: "not_playable" | "upstream_failed" };

export async function fetchYoutubeMeta(videoId: string, fetchFn: typeof fetch = fetch): Promise<YoutubeResult> {
  const watch = encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`);
  try {
    const res = await fetchFn(`https://www.youtube.com/oembed?url=${watch}&format=json`);
    // 없는 영상은 400, 비공개·퍼가기 금지는 401·403, 삭제는 404. 요청 주소는 우리가 만들므로 모두 영상을 쓸 수 없다는 뜻이다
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
        // oEmbed가 주는 썸네일은 믿지 않고 고정 주소를 쓴다
        thumbnail_url: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      },
    };
  } catch (e) {
    console.error(e);
    return { ok: false, error: "upstream_failed" };
  }
}
