const OTHER_IN_APP = ['Instagram', 'FBAN', 'FBAV', 'Line/', 'NAVER(inapp']

export function detectInAppBrowser(ua: string): 'kakaotalk' | 'other' | null {
  if (ua.includes('KAKAOTALK')) return 'kakaotalk'
  return OTHER_IN_APP.some((s) => ua.includes(s)) ? 'other' : null
}

export const kakaoExternalUrl = (url: string): string =>
  `kakaotalk://web/openExternal?url=${encodeURIComponent(url)}`
