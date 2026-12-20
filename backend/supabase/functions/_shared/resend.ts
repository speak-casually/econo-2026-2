// Resend 메일 발송. 실패하면 응답 원문을 담아 Error를 던진다. 접수 뒤의 반송은 여기서 알 수 없다.

const API = "https://api.resend.com";
const TIMEOUT_MS = 10_000;

// 돌려주는 값은 Resend 메일 id
export async function sendMail(to: string, subject: string, text: string, timeoutMs = TIMEOUT_MS): Promise<string> {
  const apiKey = Deno.env.get("RESEND_API_KEY") ?? "";
  const from = Deno.env.get("MAIL_FROM") ?? "";
  if (!apiKey || !from) throw new Error("resend_not_configured");

  const res = await fetch(`${API}/emails`, {
    method: "POST",
    signal: AbortSignal.timeout(timeoutMs),
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [to], subject, text }),
  });
  const body = await res.text();
  if (!res.ok) throw new Error(`resend send failed: ${res.status} ${body}`);
  const id = JSON.parse(body).id;
  if (typeof id !== "string") throw new Error(`resend send failed: no id ${body}`);
  return id;
}
