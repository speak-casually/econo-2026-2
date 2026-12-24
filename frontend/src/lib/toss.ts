import { APP_NAME } from './tossApp'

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
