import { assertEquals, assertNotEquals, assertRejects } from "jsr:@std/assert@1";
import { decryptToken, encryptToken, importTokenKey } from "./crypto.ts";

function randomKeyB64(bytes = 32): string {
  return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(bytes))));
}

const USER = "00000000-0000-0000-0000-00000000000a";

Deno.test("round trip", async () => {
  const key = await importTokenKey(randomKeyB64());
  const { ciphertext, iv } = await encryptToken("refresh-abc", key, USER);
  assertEquals(await decryptToken(ciphertext, iv, key, USER), "refresh-abc");
});

Deno.test("fresh iv each call", async () => {
  const key = await importTokenKey(randomKeyB64());
  const first = await encryptToken("same-token", key, USER);
  const second = await encryptToken("same-token", key, USER);
  assertNotEquals(first.iv, second.iv);
  assertNotEquals(first.ciphertext, second.ciphertext);
});

Deno.test("wrong key fails", async () => {
  const { ciphertext, iv } = await encryptToken("refresh-abc", await importTokenKey(randomKeyB64()), USER);
  await assertRejects(async () => decryptToken(ciphertext, iv, await importTokenKey(randomKeyB64()), USER));
});

Deno.test("key must be 32 bytes", async () => {
  await assertRejects(() => importTokenKey(randomKeyB64(16)));
  await assertRejects(() => importTokenKey(randomKeyB64(24)));
  await assertRejects(() => importTokenKey(""));
});

Deno.test("ciphertext bound to user id", async () => {
  const key = await importTokenKey(randomKeyB64());
  const { ciphertext, iv } = await encryptToken("refresh-abc", key, USER);
  await assertRejects(() => decryptToken(ciphertext, iv, key, "00000000-0000-0000-0000-00000000000b"));
});
