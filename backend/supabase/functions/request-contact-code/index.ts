// POST /functions/v1/request-contact-code  { "channel": "sms" | "email", "target": string }
// 로그인한 사용자에게 6자리 인증 코드를 문자나 메일로 보낸다. 코드 저장·상한은 issue_contact_otp가 지킨다.
import { createClient } from "npm:@supabase/supabase-js@2";
import { generateCode, isChannel, MAIL_CODE_SUBJECT, mailCodeText, normalizeEmail, normalizePhone, smsCodeText } from "../_shared/contact.ts";
import { corsHeaders, getCaller, json } from "../_shared/http.ts";
import { sendMail } from "../_shared/resend.ts";
import { sendSms } from "../_shared/solapi.ts";

// issue_contact_otp가 올리는 오류와 응답 상태
const ISSUE_ERRORS: Record<string, number> = {
  profile_required: 409,
  deadline_passed: 409,
  rate_limited_target: 429,
  rate_limited_user: 429,
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json(405, { error: "method_not_allowed" });

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
  const user = await getCaller(admin, req);
  if (user instanceof Response) return user;

  const body = await req.json().catch(() => ({}));
  const channel: unknown = body.channel;
  if (!isChannel(channel)) return json(400, { error: "invalid_channel" });
  const raw = typeof body.target === "string" ? body.target : "";
  const target = channel === "sms" ? normalizePhone(raw) : normalizeEmail(raw);
  if (!target) return json(400, { error: channel === "sms" ? "invalid_phone" : "invalid_email" });

  try {
    // 채널별 전역 하루 상한(인증 메시지에만). 값이 없으면 막지 않는다.
    const cap = Number(Deno.env.get(channel === "sms" ? "OTP_DAILY_CAP_SMS" : "OTP_DAILY_CAP_EMAIL") ?? "");
    if (cap > 0) {
      const { data: sent, error } = await admin.rpc("contact_otps_sent_today", { p_channel: channel });
      if (error) throw error;
      if ((sent as number) >= cap) return json(429, { error: "daily_cap_reached" });
    }

    const code = generateCode();
    const { data: issued, error: issueError } = await admin.rpc("issue_contact_otp", {
      p_user: user.id, p_channel: channel, p_target: target, p_code: code,
    }).single<{ otp_id: string; expires_at: string }>();
    if (issueError) {
      const status = ISSUE_ERRORS[issueError.message];
      if (status) return json(status, { error: issueError.message });
      throw issueError;
    }

    try {
      if (channel === "sms") await sendSms(target, smsCodeText(code));
      else await sendMail(target, MAIL_CODE_SUBJECT, mailCodeText(code));
    } catch (e) {
      console.error(e);
      // 받지 못한 코드는 쓰지 못하게 한다. 실패해도 응답은 provider_failed다.
      await admin.rpc("void_contact_otp", { p_otp: issued.otp_id }).then(({ error }) => error && console.error(error));
      return json(502, { error: "provider_failed" });
    }
    return json(200, { expires_at: issued.expires_at });
  } catch (e) {
    console.error(e);
    return json(500, { error: "internal_error" });
  }
});
