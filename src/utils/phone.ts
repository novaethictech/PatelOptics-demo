/** Normalize Indian national numbers without guessing foreign country codes. */
export function normalizePhone(input: string): string {
  const value = input.trim();
  if (!/^[+\d\s().-]*$/.test(value)) return value;
  const compact = value.replace(/[\s().-]/g, '');
  if (/^\+91\d{10}$/.test(compact)) return compact.slice(3);
  if (/^0091\d{10}$/.test(compact)) return compact.slice(4);
  if (/^\d{10}$/.test(compact)) return compact;
  return compact;
}
