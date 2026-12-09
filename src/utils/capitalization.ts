/** Capitalize word initials without changing the user's remaining letters or spacing. */
export const capitalizeWords = (value: string) => value.replace(/(^|\s)(\p{L})/gu, (_, space: string, letter: string) => space + letter.toLocaleUpperCase());
