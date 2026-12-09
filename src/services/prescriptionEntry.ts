/** Format lens powers when leaving a field; preserve incomplete/invalid text for validation. */
export function formatLensPower(text: string): string {
  const clean = text.trim();
  if (!clean || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(clean)) return text;
  const number = Number(clean);
  if (!Number.isFinite(number)) return text;
  return `${clean.startsWith('-') ? '-' : '+'}${Math.abs(number).toFixed(2)}`;
}
