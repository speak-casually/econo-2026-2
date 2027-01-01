import { APP_NAME, PUSH_READY, PUSH_TEMPLATE } from './tossApp'

// True only in the Apps in Toss bundle (`vite build --mode toss`). A constant at build time, so neither build carries
// the other's code.
export const TOSS = import.meta.env.MODE === 'toss'

// Loaded on first use, and only ever by the Toss bundle.
const sdk = () => import('@apps-in-toss/web-framework')

// A one-time code the toss-login function exchanges for this user's key.
export async function tossAuthCode(): Promise<string> {
  const { User } = await sdk()
  return (await User.createAnonymousKeyAuthCode()).code
}

// Older Toss apps (before 5.255.0) have no consent sheet.
export async function tossPushSupported(): Promise<boolean> {
  if (!PUSH_READY) return false
  const { Notification } = await sdk()
  return Notification.requestAgreement.isSupported()
}

// Shows Toss's own consent sheet for the gift-open push. true once the user agrees, or had already.
export async function askTossPush(): Promise<boolean> {
  const { Notification } = await sdk()
  let cleanup: (() => void) | undefined
  return new Promise<boolean>((resolve, reject) => {
    cleanup = Notification.requestAgreement({
      options: { templateCode: PUSH_TEMPLATE },
      onEvent: ({ type }) => resolve(type !== 'agreementRejected'),
      onError: reject,
    })
  }).finally(() => cleanup?.())
}

// A mini app has no address of its own to share: Toss makes a link that opens the given path inside its app.
export const tossDeepLink = (path: string): string => `intoss://${APP_NAME}${path}`

// The link to share for one of the app's paths.
export async function shareUrl(path: string): Promise<string> {
  if (!TOSS) return location.origin + path
  const { Share } = await sdk()
  return Share.createLink({ path: tossDeepLink(path) })
}

export async function copyText(text: string): Promise<void> {
  if (!TOSS) return navigator.clipboard.writeText(text)
  const { Clipboard } = await sdk()
  return Clipboard.setText(text)
}

export async function tossShare(message: string): Promise<void> {
  const { Share } = await sdk()
  return Share.sendMessage({ message })
}
