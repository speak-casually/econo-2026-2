// Code points, to match Postgres char_length; string.length counts UTF-16 units.
export const countChars = (s: string): number => [...s].length
export const firstChar = (s: string): string | undefined => [...s.trim()][0]
