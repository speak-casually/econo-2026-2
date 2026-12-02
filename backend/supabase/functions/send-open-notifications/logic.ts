// send-open-notifications의 순수 로직. 서버·DB 없이 테스트한다.
import { decryptToken, encryptToken } from "../_shared/crypto.ts";
import { buildMemoTemplate, refreshKakaoToken, sendKakaoMemo } from "../_shared/kakao.ts";

export type Mode = "all" | "retry_failed";
export type LogRow = { user_id: string; status: "sent" | "failed"; attempts: number };

export function isMode(m: unknown): m is Mode | "purge" {
  return m === "all" || m === "retry_failed" || m === "purge";
}

// all: 아직 sent가 아닌 대상 전부, retry_failed: failed인 대상만. 이미 sent인 사람은 어느 모드에서도 빠진다.
export function selectTargets(targets: string[], logs: LogRow[], mode: Mode): string[] {
  const status = new Map(logs.map((l) => [l.user_id, l.status]));
  return targets.filter((id) => mode === "all" ? status.get(id) !== "sent" : status.get(id) === "failed");
}

export function messageFor(isMember: boolean): string {
  return isMember ? "🎁 크리스마스 선물이 열렸어요" : "🎄 트리에 불이 켜졌어요";
}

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

// 한 사람: 복호화 → 갱신 → (새 refresh token 저장) → 발송. 실패하면 에러 원문을 돌려준다.
export async function notifyOne(
  userId: string,
  row: { enc_refresh_token: string; iv: string } | undefined,
  key: CryptoKey,
  isMember: boolean,
  siteUrl: string,
  saveRefreshToken: (userId: string, ciphertext: string, iv: string) => Promise<void>,
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    if (!row) throw new Error("no_token");
    const refreshed = await refreshKakaoToken(await decryptToken(row.enc_refresh_token, row.iv, key, userId));
    // 저장에 실패하면 다음 갱신에 쓸 토큰을 잃으므로 보내지 않는다
    if (refreshed.refreshToken) {
      const { ciphertext, iv } = await encryptToken(refreshed.refreshToken, key, userId);
      await saveRefreshToken(userId, ciphertext, iv);
    }
    await sendKakaoMemo(refreshed.accessToken, buildMemoTemplate(messageFor(isMember), siteUrl));
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}
