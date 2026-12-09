import type { Product } from '../types';

export type LabelTemplate = 'standard' | 'tag' | 'patel-optics-v1';
export interface LabelSettings {
  template: LabelTemplate; tailSide: 'left' | 'right'; count: number; width: number; height: number; printable: number;
  offsetX: number; offsetY: number; gap: number; feedMode: 'driver' | 'page'; qrSize: number; guides: boolean;
}
export const tagDefaults = { tailSide: 'left' as const, width: 97, height: 14, printable: 50, offsetX: 0, offsetY: -1.5, gap: 3, feedMode: 'driver' as const, qrSize: 9, guides: false };
export const patelOpticsLabelName = 'PatelOptics_v1.0.0';
// 56 mm printable body + 25 mm blank tail; choose either tail side.
export const patelOpticsLabelDefaults = { tailSide: 'right' as const, width: 81, height: 12, printable: 56, offsetX: 0, offsetY: 0, gap: 3, feedMode: 'driver' as const, qrSize: 10, guides: false };
export const isTagTemplate = (template: LabelTemplate) => template !== 'standard';
export const minLabelQrSize = (template: LabelTemplate) => template === 'patel-optics-v1' ? 10 : 8;
export const maxLabelQrSize = (template: LabelTemplate, height: number) => Math.min(12, height - (template === 'patel-optics-v1' ? 2 : 4));
type TagPreset = Omit<LabelSettings, 'template' | 'count' | 'guides'>;
const presetKey = 'patel-optics-demo:tag-printer-preset:v2';
const printerPresetKey = (template: LabelTemplate) => template === 'patel-optics-v1' ? 'patel-optics-demo:tag-printer-preset:patel-v1' : presetKey;
export function readTagPreset(template: LabelTemplate = 'tag'): TagPreset | undefined {
  try {
    const stored = JSON.parse(localStorage.getItem(printerPresetKey(template)) || 'null');
    // Upgrade the initial 8 mm QR without losing this device's alignment.
    if (stored && template === 'patel-optics-v1' && typeof stored.qrSize === 'number' && stored.qrSize < 10) stored.qrSize = 10;
    if (stored && stored.tailSide === undefined) stored.tailSide = template === 'patel-optics-v1' ? 'right' : 'left';
    if (!stored || stored.version !== 2 || !validLabelSize({ ...stored, template, count: 1, guides: false })) return;
    const { width, height, printable, offsetX, offsetY, gap, feedMode, qrSize, tailSide } = stored;
    return { width, height, printable, offsetX, offsetY, gap, feedMode, qrSize, tailSide };
  } catch { return; }
}
export function saveTagPreset(settings: LabelSettings) {
  if (!isTagTemplate(settings.template) || !validLabelSize(settings)) return false;
  try {
    const { width, height, printable, offsetX, offsetY, gap, feedMode, qrSize, tailSide } = settings;
    localStorage.setItem(printerPresetKey(settings.template), JSON.stringify({ version: 2, width, height, printable, offsetX, offsetY, gap, feedMode, qrSize, tailSide }));
    return true;
  } catch { return false; }
}
export function readBuilderLabelSettings(params: URLSearchParams): LabelSettings {
  const merged = new URLSearchParams(params);
  // The builder offers QR tags. Keep legacy Code 128 print links readable.
  if (!['tag', 'patel-optics-v1'].includes(params.get('template') || '')) {
    merged.set('template', 'patel-optics-v1');
    for (const key of Object.keys(patelOpticsLabelDefaults)) merged.delete(key);
  }
  const template = readLabelSettings(merged).template;
  if (isTagTemplate(template)) {
    const saved = readTagPreset(template);
    if (saved) for (const [key, value] of Object.entries(saved)) if (!merged.has(key)) merged.set(key, String(value));
  }
  return readLabelSettings(merged);
}
export function readLabelSettings(params: URLSearchParams): LabelSettings {
  const template: LabelTemplate = params.get('template') === 'patel-optics-v1' ? 'patel-optics-v1' : params.get('template') === 'tag' ? 'tag' : 'standard';
  const tag = isTagTemplate(template);
  const defaults = template === 'patel-optics-v1' ? patelOpticsLabelDefaults : tagDefaults;
  const number = (name: string, fallback: number, min: number, max: number) => { const raw = params.get(name); const value = raw === null || raw.trim() === '' ? NaN : Number(raw); return Number.isFinite(value) && value >= min && value <= max ? value : fallback; };
  const width = number('width', tag ? defaults.width : 50, tag ? 60 : 30, 108);
  const height = number('height', tag ? defaults.height : 25, template === 'patel-optics-v1' ? 12 : tag ? 13 : 20, tag ? 30 : 150);
  return { template, tailSide: params.get('tailSide') === 'left' ? 'left' : params.get('tailSide') === 'right' ? 'right' : defaults.tailSide, width, height, count: Math.floor(number('count', 1, 1, 100)), printable: number('printable', Math.min(defaults.printable, width - 8), 40, width - 8), offsetX: number('offsetX', 0, -5, 5), offsetY: number('offsetY', tag ? defaults.offsetY : 0, -5, 5), gap: number('gap', tag ? 3 : 0, 0, 10), feedMode: params.get('feedMode') === 'page' ? 'page' : 'driver', qrSize: number('qrSize', Math.min(defaults.qrSize, maxLabelQrSize(template, height)), minLabelQrSize(template), maxLabelQrSize(template, height)), guides: params.get('guides') === 'true' };
}
export function labelParams(settings: LabelSettings) { return new URLSearchParams(Object.entries(settings).map(([key, value]) => [key, String(value)])); }
export function validLabelSize({ template, width, height, printable, offsetX, offsetY, gap, feedMode, qrSize, tailSide }: LabelSettings) {
  const tag = isTagTemplate(template);
  return Number.isFinite(width) && width >= (tag ? 60 : 30) && width <= 108 && Number.isFinite(height) && height >= (template === 'patel-optics-v1' ? 12 : tag ? 13 : 20) && height <= (tag ? 30 : 150) && Number.isFinite(gap) && gap >= 0 && gap <= 10 && (feedMode === 'driver' || feedMode === 'page') && (!tag || ((tailSide === 'left' || tailSide === 'right') && Number.isFinite(printable) && printable >= 40 && printable <= width - 8 && Number.isFinite(qrSize) && qrSize >= minLabelQrSize(template) && qrSize <= maxLabelQrSize(template, height) && [offsetX, offsetY].every(value => Number.isFinite(value) && Math.abs(value) <= 5)));
}
export function labelPageHeight(settings: LabelSettings) { return settings.height + (settings.feedMode === 'page' ? settings.gap : 0); }
/** Courier is monospaced: fit the full stored SKU on one line without truncation. */
export function skuFontSize(sku: string, availableMm: number, maximumPt = 5.5) { return Math.min(maximumPt, Math.max(.5, availableMm / (Math.max(1, Array.from(sku).length) * .6 * .352778) * .94)); }
export function supportsLabel(product: Product | undefined, template: LabelTemplate) { return !!product && (isTagTemplate(template) ? product.sku.length > 0 && new TextEncoder().encode(product.sku).length <= 40 : /^[\x20-\x7e]+$/.test(product.sku)); }
