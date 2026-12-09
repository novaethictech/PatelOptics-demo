export function numericEntryOptions(min?: number | string, step?: number | string, inputMode?: string) {
  return { signed: min === undefined || Number(min) < 0, decimal: step === 'any' || (step !== undefined && Number(step) % 1 !== 0) || inputMode === 'decimal' };
}
export function acceptsNumericText(text: string, signed: boolean, decimal: boolean) {
  return new RegExp(`^${signed ? '[+-]?' : ''}\\d*${decimal ? '(?:\\.\\d*)?' : ''}$`).test(text);
}
export function numericEntryError(text: string, min?: number | string, max?: number | string, step?: number | string) {
  if (!text) return '';
  const value = Number(text);
  if (!/[0-9]/.test(text) || !Number.isFinite(value)) return 'Enter a complete number.';
  if (min !== undefined && value < Number(min)) return `Enter ${min} or more.`;
  if (max !== undefined && value > Number(max)) return `Enter ${max} or less.`;
  if (step !== 'any' && Number(step || 1) > 0) {
    const units = (value - Number(min || 0)) / Number(step || 1);
    if (Math.abs(units - Math.round(units)) > 1e-6) return `Use increments of ${step || 1}.`;
  }
  return '';
}
