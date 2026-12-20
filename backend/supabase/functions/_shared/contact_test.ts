import { assertEquals } from "jsr:@std/assert@1";
import { generateCode, normalizeEmail, normalizePhone, smsCodeText } from "./contact.ts";
import { SMS_MAX_BYTES, smsBytes } from "./solapi.ts";

Deno.test("normalizePhone: 하이픈·공백을 없애고 국내 휴대폰만 받는다", () => {
  assertEquals(normalizePhone("010-1234-5678"), "01012345678");
  assertEquals(normalizePhone(" 011 123 4567 "), "0111234567");
  assertEquals(normalizePhone("02-123-4567"), null);
  assertEquals(normalizePhone("0101234"), null);
  assertEquals(normalizePhone("+82 10-1234-5678"), null);
});

Deno.test("normalizeEmail: 앞뒤 공백을 없애고 형식·254자를 본다", () => {
  assertEquals(normalizeEmail(" a@b.co "), "a@b.co");
  assertEquals(normalizeEmail("Ab@Gmail.COM"), "ab@gmail.com");
  assertEquals(normalizeEmail("a@b"), null);
  assertEquals(normalizeEmail("a b@c.d"), null);
  assertEquals(normalizeEmail(`${"a".repeat(250)}@b.co`), null);
});

Deno.test("generateCode: 6자리 숫자", () => {
  for (let i = 0; i < 200; i++) assertEquals(/^\d{6}$/.test(generateCode()), true);
});

Deno.test("인증 문자는 SMS 90바이트 안이다", () => {
  assertEquals(smsBytes(smsCodeText("123456")), 49);
  assertEquals(smsBytes(smsCodeText("123456")) <= SMS_MAX_BYTES, true);
});
