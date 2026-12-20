// 연락처 검사와 인증 문구. BE-01 user_settings 제약과 같은 규칙이다.

export type ContactChannel = "sms" | "email";

export const isChannel = (c: unknown): c is ContactChannel => c === "sms" || c === "email";

// 하이픈·공백을 없앤 국내 휴대폰 번호, 틀리면 null
export function normalizePhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");
  return /^01[016789][0-9]{7,8}$/.test(digits) ? digits : null;
}

const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

// 앞뒤 공백을 없애고 소문자로 바꾼 주소, 틀리면 null. 대소문자만 다른 주소가 대상별 상한을 따로 세지 않게 한다.
export function normalizeEmail(raw: string): string | null {
  const email = raw.trim().toLowerCase();
  return [...email].length <= 254 && EMAIL_PATTERN.test(email) ? email : null;
}

// 0~999999를 고르게 뽑는다(나머지 연산의 쏠림을 피하려고 큰 값은 다시 뽑는다)
export function generateCode(): string {
  const limit = Math.floor(0x1_0000_0000 / 1_000_000) * 1_000_000;
  for (;;) {
    const n = crypto.getRandomValues(new Uint32Array(1))[0];
    if (n < limit) return String(n % 1_000_000).padStart(6, "0");
  }
}

export const smsCodeText = (code: string) => `[Eveday] 인증번호 ${code} (5분 안에 입력해 주세요)`;
export const MAIL_CODE_SUBJECT = "[Eveday] 이메일 인증번호";
export const mailCodeText = (code: string) =>
  `Eveday 이메일 인증번호는 ${code} 입니다.\n5분 안에 입력해 주세요.\n\n요청하지 않았다면 이 메일을 무시해 주세요.`;
