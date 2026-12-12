// Google splits each Korean handwritten font into ~90 files by glyph range and fetches a file only when one of its
// glyphs is first drawn, so a new screen's title showed the fallback font for a moment. Asking for every glyph the
// app's own text uses, once at start, has those files cached before any screen needs them (about 19 small files
// per font). Text users type (nicknames, group names) still loads on first sight.
export const HAND_FONTS = ['700 1em Gaegu', '400 1em "Nanum Pen Script"'] as const

export function preloadHandFonts(fonts: Pick<FontFaceSet, 'load'> | undefined = document.fonts, glyphs = __APP_GLYPHS__) {
  for (const font of HAND_FONTS) void fonts?.load(font, glyphs).catch(() => {})
}
