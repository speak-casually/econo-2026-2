// 카카오 refresh token을 DB에 넣기 전에 AES-GCM(256비트)으로 암호화한다.
// 키는 함수 secret TOKEN_ENC_KEY(base64 32바이트). IV는 매번 새로 만든다(같은 키로 IV를 재사용하면 GCM이 깨진다).
// user_id를 AAD로 넣어, 암호문을 다른 사용자 행에 옮겨 넣으면 복호화가 실패하게 한다.

function toBase64(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes));
}

function fromBase64(b64: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

// 16·24바이트 키도 import는 성공해 조용히 AES-128·192가 되므로 길이를 직접 본다.
export async function importTokenKey(keyB64: string): Promise<CryptoKey> {
  const raw = fromBase64(keyB64);
  if (raw.length !== 32) throw new Error(`TOKEN_ENC_KEY must be 32 bytes, got ${raw.length}`);
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}

function params(iv: Uint8Array<ArrayBuffer>, userId: string): AesGcmParams {
  return { name: "AES-GCM", iv, additionalData: new TextEncoder().encode(userId) };
}

export async function encryptToken(plain: string, key: CryptoKey, userId: string): Promise<{ ciphertext: string; iv: string }> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(params(iv, userId), key, new TextEncoder().encode(plain));
  return { ciphertext: toBase64(new Uint8Array(encrypted)), iv: toBase64(iv) };
}

// 키나 user_id가 틀리거나 암호문이 바뀌었으면 GCM 인증 태그 검사에서 실패해 reject된다.
export async function decryptToken(ciphertext: string, iv: string, key: CryptoKey, userId: string): Promise<string> {
  const decrypted = await crypto.subtle.decrypt(params(fromBase64(iv), userId), key, fromBase64(ciphertext));
  return new TextDecoder().decode(decrypted);
}
