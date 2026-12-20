// POST /functions/v1/send-open-notifications  { "mode": "all" | "retry_failed" }
// 12/25 12:25 Cron(pg_net)이 service_role 키로 부른다. 사용자 JWT는 거부한다.
// 인증된 연락처마다 1통: 문자(솔라피), 메일(Resend).
import { createClient } from "npm:@supabase/supabase-js@2";
import type { ContactChannel } from "../_shared/contact.ts";
import { corsHeaders, json } from "../_shared/http.ts";
import { isMode, mapPool, notifyOne } from "./logic.ts";

const CONCURRENCY = 5;
const PAGE = 1000; // PostgREST 기본 응답 한도
// 한 번에 sending으로 잡는 (사람, 채널) 수. 동시 발송 수와 같게 둬서 잡힌 것은 모두 바로 보내는 중이 되게 한다.
// 더 크게 잡으면 실행이 죽었을 때 아직 보내지도 않은 것이 sending으로 남아 다시 잡히지 않는다.
const CLAIM_BATCH = CONCURRENCY;

// 한 번에 1000행까지만 오므로 끝날 때까지 페이지를 넘긴다
async function fetchAll<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0;; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if ((data ?? []).length < PAGE) return rows;
  }
}

const pairKey = (userId: string, channel: string) => `${userId}:${channel}`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json(405, { error: "method_not_allowed" });

  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const bearer = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!serviceKey || bearer !== serviceKey) return json(401, { error: "unauthorized" });

  const mode = (await req.json().catch(() => null))?.mode;
  if (!isMode(mode)) return json(400, { error: "invalid_mode" });

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, serviceKey, { auth: { persistSession: false } });

  try {
    const { data: cfg, error } = await admin.from("app_config").select("open_at").single();
    if (error) throw error;
    if (Date.now() < new Date(cfg.open_at).getTime()) return json(409, { error: "not_open_yet" });

    const siteUrl = Deno.env.get("SITE_URL");
    if (!siteUrl) throw new Error("SITE_URL is not set");

    // 대상과 멤버를 먼저 읽는다. 여기서 실패하면 아무도 sending으로 잡히지 않은 채 끝나 다시 부를 수 있다.
    const targets = new Map((await fetchAll<{ user_id: string; channel: string; target: string }>(
      (from, to) => admin.rpc("notification_targets").order("user_id").order("channel").range(from, to),
    )).map((t) => [pairKey(t.user_id, t.channel), t.target]));
    const members = new Set((await fetchAll<{ user_id: string }>(
      (from, to) => admin.from("group_members").select("user_id").order("user_id").range(from, to),
    )).map((m) => m.user_id));

    const startedAt = new Date().toISOString();
    let sent = 0, failed = 0;
    // 보내기 전에 CLAIM_BATCH건씩 sending으로 잡는다. 겹친 실행이나 기록 실패가 있어도 두 번 보내지 않는다.
    // 실행이 중간에 죽으면 그때 보내던 것(최대 CLAIM_BATCH건)만 sending으로 남고, 나머지는 다시 부르면 잡힌다.
    for (;;) {
      const { data: claimed, error: claimError } = await admin.rpc("claim_notifications", {
        p_mode: mode, p_limit: CLAIM_BATCH, p_before: startedAt,
      });
      if (claimError) throw claimError;
      const picks = claimed as { user_id: string; channel: ContactChannel }[];
      if (picks.length === 0) break;

      const results = await mapPool(picks, CONCURRENCY, async ({ user_id, channel }) => {
        const r = await notifyOne(channel, targets.get(pairKey(user_id, channel)), members.has(user_id), siteUrl);
        const { error } = await admin.from("notification_logs").update({
          status: r.ok ? "sent" : "failed",
          error: r.ok ? null : r.error,
          provider_message_id: r.ok ? r.messageId : null,
          updated_at: new Date().toISOString(),
        }).eq("user_id", user_id).eq("channel", channel);
        // 기록 실패가 다른 발송을 막지 않는다. 그 건은 sending으로 남아 다시 보내지지 않는다.
        if (error) console.error(error);
        return r.ok;
      });
      const ok = results.filter(Boolean).length;
      sent += ok;
      failed += results.length - ok;
    }
    return json(200, { sent, failed, skipped: Math.max(targets.size - sent - failed, 0) });
  } catch (e) {
    console.error(e);
    return json(500, { error: "internal_error" });
  }
});
