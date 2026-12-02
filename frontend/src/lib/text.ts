// Code points, to match Postgres char_length; string.length counts UTF-16 units.
export const countChars = (s: string): number => [...s].length
