// POST /functions/v1/send-open-push
// 막 열린 회차의 푸시를 보낸다. 1분마다 도는 Cron(toss-open-push)이 보낼 것이 있을 때 service_role 키로 부른다.
// 받을 사람과 한 번만 보내는 것은 claim_open_pushes가 지킨다.
import { createClient } from "npm:@supabase/supabase-js@2";
import { json } from "../_shared/http.ts";
import { sendTossMessage, tossFetch } from "../_shared/toss.ts";

// 앱인토스 콘솔에 등록한 기능성 메시지의 발송 코드. 프론트의 lib/tossApp.ts와 같아야 한다.
const TEMPLATE = "eveday-gift-open";
// 한 번에 잡아 동시에 보내는 수. 실행이 죽으면 그때 보내던 것만 sending으로 남는다.
const BATCH = 10;

Deno.serve(async (req) => {
  if (req.method !== "POST") return json(405, { error: "method_not_allowed" });

  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const bearer = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!serviceKey || bearer !== serviceKey) return json(401, { error: "unauthorized" });

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, serviceKey, { auth: { persistSession: false } });
  let sent = 0, failed = 0;
  try {
    // 인증서가 없으면 아무도 잡기 전에 끝낸다. 고치면 다음 실행이 보낸다.
    const post = tossFetch();
    for (;;) {
      const { data, error } = await admin.rpc("claim_open_pushes", { p_limit: BATCH });
      if (error) throw error;
      const picks = data as { round_id: string; group_id: string; user_id: string; anon_key: string }[];
      if (picks.length === 0) return json(200, { sent, failed });
      await Promise.all(picks.map(async (p) => {
        const r = await sendTossMessage(p.anon_key, TEMPLATE, { groupId: p.group_id }, post);
        if (r.ok) sent++;
        else failed++;
        // 기록에 실패한 것은 sending으로 남고 다시 보내지 않는다.
        const { error } = await admin.from("toss_push_logs").update({
          status: r.ok ? "sent" : "failed",
          error: r.ok ? null : r.error,
          message_id: r.ok ? r.messageId : null,
          updated_at: new Date().toISOString(),
        }).eq("round_id", p.round_id).eq("user_id", p.user_id);
        if (error) console.error("toss push log failed", error);
      }));
    }
  } catch (e) {
    console.error(e);
    return json(500, { error: "internal_error", sent, failed });
  }
});
