import { useEffect } from 'react'

// The letter paper's font (Eveday Pen, snow.css) is fetched only once a paper is drawn, and the letter is a later step of
// every editor: starting it when the editor opens has it ready before the first syllable is typed.
export const useLetterFont = (): void => useEffect(() => void document.fonts.load('23px "Eveday Pen"'), [])
