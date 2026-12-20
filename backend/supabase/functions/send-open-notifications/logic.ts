// send-open-notifications의 순수 로직. 서버·DB 없이 테스트한다.
import type { ContactChannel } from "../_shared/contact.ts";
import { sendMail } from "../_shared/resend.ts";
import { sendSms } from "../_shared/solapi.ts";

export type Mode = "all" | "retry_failed";

export function isMode(m: unknown): m is Mode {
  return m === "all" || m === "retry_failed";
}

// 정보성 문구만 넣는다. 문자는 90바이트(SMS) 안이어야 한다.
export function messageFor(isMember: boolean): string {
  return isMember ? "크리스마스 선물이 열렸어요" : "트리에 불이 켜졌어요";
}

export const smsText = (isMember: boolean, siteUrl: string) => `[Eveday] ${messageFor(isMember)} ${siteUrl}`;
export const mailSubject = (isMember: boolean) => `[Eveday] ${messageFor(isMember)}`;
export const mailText = (isMember: boolean, siteUrl: string) =>
  `${messageFor(isMember)}\n\n지금 확인해 보세요: ${siteUrl}`;

// 동시에 limit개씩 처리한다. fn은 던지지 않는다고 가정한다(각 항목 실패가 다른 항목을 막지 않게 호출한 쪽이 잡는다).
export async function mapPool<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  }));
  return out;
}

export type SendResult = { ok: true; messageId: string } | { ok: false; error: string };

// (사람, 채널) 하나: 그 채널의 공급자로 1통. 실패하면 에러 원문을 돌려준다.
export async function notifyOne(
  channel: ContactChannel,
  target: string | undefined,
  isMember: boolean,
  siteUrl: string,
): Promise<SendResult> {
  try {
    if (!target) throw new Error("no_contact");
    const messageId = channel === "sms"
      ? await sendSms(target, smsText(isMember, siteUrl))
      : await sendMail(target, mailSubject(isMember), mailText(isMember, siteUrl));
    return { ok: true, messageId };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}
