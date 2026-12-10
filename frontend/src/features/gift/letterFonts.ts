import { LETTER_FONTS_URL } from './layout'

let requested = false

// The four letter fonts come from Google Fonts. They are asked for the first time a letter is drawn, so the pages
// without a letter never pay for them; until they arrive the letter shows in the fallback face.
export function loadLetterFonts(): void {
  if (requested || typeof document === 'undefined') return
  requested = true
  const link = document.createElement('link')
  link.rel = 'stylesheet'
  link.href = LETTER_FONTS_URL
  document.head.append(link)
}
