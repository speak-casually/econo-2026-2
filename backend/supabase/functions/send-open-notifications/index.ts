// POST /functions/v1/send-open-notifications  { "mode": "all" | "retry_failed" | "purge" }
// 12/25 12:25 Cron(pg_net)이 service_role 키로 부른다. 사용자 JWT는 거부한다.
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { importTokenKey } from "../_shared/crypto.ts";
import { corsHeaders, json } from "../_shared/http.ts";
import { isMode, type LogRow, mapPool, notifyOne, selectTargets } from "./logic.ts";

const CONCURRENCY = 5;
const PAGE = 1000; // PostgREST 기본 응답 한도

// 한 번에 1000행까지만 오므로 끝날 때까지 페이지를 넘긴다
async function fetchAll<T>(admin: SupabaseClient, table: string, cols: string): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0;; from += PAGE) {
    const { data, error } = await admin.from(table).select(cols).order("user_id").range(from, from + PAGE - 1);
    if (error) throw error;
    rows.push(...(data as T[]));
    if (data.length < PAGE) return rows;
  }
}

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

    if (mode === "purge") {
      const { data, error } = await admin.from("kakao_tokens").delete().not("user_id", "is", null).select("user_id");
      if (error) throw error;
      return json(200, { deleted: data.length });
    }

    const siteUrl = Deno.env.get("SITE_URL");
    if (!siteUrl) throw new Error("SITE_URL is not set");
    const key = await importTokenKey(Deno.env.get("TOKEN_ENC_KEY") ?? "");

    const { data: targets, error: targetError } = await admin.rpc("notification_targets");
    if (targetError) throw targetError;
    const logs = await fetchAll<LogRow>(admin, "notification_logs", "user_id, status, attempts");
    const ids = selectTargets(targets as string[], logs, mode);
    const attempts = new Map(logs.map((l) => [l.user_id, l.attempts]));
    const tokens = new Map((await fetchAll<{ user_id: string; enc_refresh_token: string; iv: string }>(
      admin, "kakao_tokens", "user_id, enc_refresh_token, iv",
    )).map((t) => [t.user_id, t]));
    const members = new Set((await fetchAll<{ user_id: string }>(admin, "group_members", "user_id")).map((m) => m.user_id));

    const saveRefreshToken = async (userId: string, enc_refresh_token: string, iv: string) => {
      const { error } = await admin.from("kakao_tokens")
        .update({ enc_refresh_token, iv, updated_at: new Date().toISOString() }).eq("user_id", userId);
      if (error) throw error;
    };

    const results = await mapPool(ids, CONCURRENCY, async (id) => {
      const r = await notifyOne(id, tokens.get(id), key, members.has(id), siteUrl, saveRefreshToken);
      const { error } = await admin.from("notification_logs").upsert({
        user_id: id,
        status: r.ok ? "sent" : "failed",
        error: r.ok ? null : r.error,
        attempts: (attempts.get(id) ?? 0) + 1,
        updated_at: new Date().toISOString(),
      });
      if (error) console.error(error); // 기록 실패가 다른 사람 발송을 막지 않는다
      return r.ok;
    });
    const sent = results.filter(Boolean).length;
    return json(200, { sent, failed: results.length - sent, skipped: (targets as string[]).length - ids.length });
  } catch (e) {
    console.error(e);
    return json(500, { error: "internal_error" });
  }
});
