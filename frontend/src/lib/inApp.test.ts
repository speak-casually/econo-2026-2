import { expect, test } from 'vitest'
import { detectInAppBrowser, kakaoExternalUrl } from './inApp'

test('kakaotalk', () => expect(detectInAppBrowser('Mozilla/5.0 ... KAKAOTALK 10.4.5')).toBe('kakaotalk'))
test('instagram', () => expect(detectInAppBrowser('Mozilla/5.0 ... Instagram 300.0')).toBe('other'))
test('safari', () =>
  expect(
    detectInAppBrowser('Mozilla/5.0 (iPhone ...) Version/17.0 Mobile/15E148 Safari/604.1'),
  ).toBeNull())
test('external url', () =>
  expect(kakaoExternalUrl('https://a.vercel.app/g/ab12?x=1')).toBe(
    'kakaotalk://web/openExternal?url=https%3A%2F%2Fa.vercel.app%2Fg%2Fab12%3Fx%3D1',
  ))
