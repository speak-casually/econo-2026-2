// kakao_tokens 저장. save-kakao-token(로그인)과 connect-kakao-message(메시지 동의)가 같이 쓴다.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { encryptToken } from "./crypto.ts";

// refresh token을 암호화해 사용자당 1행으로 덮어쓴다. 실패하면 던진다.
export async function storeKakaoToken(
  admin: SupabaseClient,
  key: CryptoKey,
  userId: string,
  kakaoUserId: string,
  refreshToken: string,
): Promise<void> {
  const { ciphertext, iv } = await encryptToken(refreshToken, key, userId);
  const { error } = await admin.from("kakao_tokens").upsert(
    { user_id: userId, kakao_user_id: kakaoUserId, enc_refresh_token: ciphertext, iv, updated_at: new Date().toISOString() },
    { onConflict: "user_id" },
  );
  if (error) throw error;
}
