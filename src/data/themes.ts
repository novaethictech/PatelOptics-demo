import type { ShopSettings } from '../types';

export type ThemeId = ShopSettings['theme'];
export const defaultTheme: ThemeId = 'sunlit-cobalt';
/** Older shared settings predate the Sunlit Cobalt default. Personal choices still take precedence. */
export const workspaceTheme = (settings: Pick<ShopSettings, 'theme' | 'appearanceDefaultVersion'>): ThemeId => (settings.appearanceDefaultVersion || 0) >= 2 ? resolveTheme(settings.theme, false) : defaultTheme;
export type ThemeMode = 'light' | 'dark';
export interface ThemeOption {
  id: Exclude<ThemeId, 'system' | 'patel-optics-auto'>;
  name: string;
  detail: string;
  mode: ThemeMode;
  bg: string;
  surface: string;
  accent: string;
  sidebar: string;
}

// The supplied logo's optical blue, warm ivory and charcoal, adapted for readable UI.
export const brandThemes = [
  { id: 'patel-optics-light', name: 'Patel Optics · Light', detail: 'Warm ivory · optical blue · charcoal', mode: 'light', bg: '#F4F3EF', surface: '#FFFEFA', accent: '#086BB5', sidebar: '#17181A' },
  { id: 'patel-optics-dark', name: 'Patel Optics · Dark', detail: 'Layered charcoal · soft ivory · luminous blue', mode: 'dark', bg: '#121416', surface: '#1C2024', accent: '#65BBFA', sidebar: '#17181A' },
] as const satisfies readonly ThemeOption[];

// Preview colors match the app's active surface tokens.
export const classicThemes = [
  { id: 'dark', name: 'Dark', detail: 'Graphite & teal', mode: 'dark', bg: '#0E1413', surface: '#151D1C', accent: '#2DD4BF', sidebar: '#12201F' },
  { id: 'forest', name: 'Forest', detail: 'Quiet greens', mode: 'light', bg: '#F3F6F6', surface: '#FFFFFF', accent: '#25634D', sidebar: '#12201F' },
] as const satisfies readonly ThemeOption[];

export const premiumThemes = [
  { id: 'midnight-ice', name: 'Midnight Ice', detail: 'Midnight · slate · ice blue', mode: 'dark', bg: '#101422', surface: '#272B3B', accent: '#A8DCE7', sidebar: '#191E2E' },
  { id: 'cobalt-mono', name: 'Cobalt Mono', detail: 'White · navy · deep cobalt', mode: 'light', bg: '#F3F4F8', surface: '#FFFFFF', accent: '#2C3480', sidebar: '#131626' },
  { id: 'sunlit-cobalt', name: 'Sunlit Cobalt', detail: 'Warm beige · ivory · cobalt', mode: 'light', bg: '#EDECE6', surface: '#FFFEFA', accent: '#1546D9', sidebar: '#15264D' },
  { id: 'ink-ivory', name: 'Ink & Ivory', detail: 'Deep ink · warm ivory', mode: 'dark', bg: '#031211', surface: '#102320', accent: '#E8E4D3', sidebar: '#081B18' },
] as const satisfies readonly ThemeOption[];

export const aestheticThemes = [
  { id: 'pearl-indigo', name: 'Pearl Indigo', detail: 'Pearl surfaces · rich indigo', mode: 'light', bg: '#F4F5FB', surface: '#FFFFFF', accent: '#4F46A5', sidebar: '#1E223A' },
  { id: 'rose-quartz', name: 'Rose Quartz', detail: 'Blush ivory · muted berry', mode: 'light', bg: '#FBF5F5', surface: '#FFFEFD', accent: '#A23F63', sidebar: '#33212B' },
  { id: 'pine-night', name: 'Pine Night', detail: 'Forest ink · silver sage', mode: 'dark', bg: '#111C17', surface: '#1A2A21', accent: '#A0D5AA', sidebar: '#0E1813' },
] as const satisfies readonly ThemeOption[];

export const allThemes: readonly ThemeOption[] = [...brandThemes, ...aestheticThemes, ...premiumThemes, ...classicThemes];
/** Palette values are shared by swatches and screen CSS; density and print rules are independent. */
export function paletteTokens(theme: ThemeOption): Record<string, string> {
  const dark = theme.mode === 'dark';
  const branded = theme.id.startsWith('patel-optics-');
  return {
    bg: theme.bg, surface: theme.surface, 'surface-2': `color-mix(in srgb, ${theme.surface} 92%, ${dark ? '#FFFFFF' : theme.accent})`,
    'surface-alt': 'var(--surface-2)', border: dark ? '#52606A' : '#D5DDE0', 'control-border': dark ? '#A2B2BA' : '#66757D',
    text: dark ? '#F1F5F7' : '#17252E', 'text-muted': dark ? '#C1CBD0' : '#52616A', muted: 'var(--text-muted)', subtle: 'var(--text-muted)',
    accent: theme.accent, 'accent-hover': `color-mix(in srgb, ${theme.accent} 86%, ${dark && theme.id !== 'graphite-signal' ? '#FFFFFF' : '#000000'})`,
    'accent-soft': `color-mix(in srgb, ${theme.accent} 12%, ${theme.surface})`, 'accent-text': theme.id === 'graphite-signal' ? '#FFB4AE' : theme.accent,
    'on-accent': dark && theme.id !== 'graphite-signal' ? theme.bg : '#FFFFFF',
    'sidebar-bg': theme.sidebar, sidebar: 'var(--sidebar-bg)', 'sidebar-text': '#C1CDD6', 'sidebar-text-active': '#FFFFFF',
    'sidebar-hover': `color-mix(in srgb, ${theme.sidebar} 88%, white)`, 'sidebar-border': '#52616A',
    'sidebar-active': `color-mix(in srgb, ${theme.accent} 18%, ${theme.sidebar})`, 'sidebar-accent': `color-mix(in srgb, ${theme.accent} 40%, white)`,
    success: dark ? '#86EFAC' : '#146C35', 'success-soft': dark ? '#123623' : '#DCFCE7', warning: dark ? '#FCD68A' : '#8A4800', 'warning-soft': dark ? '#3B2A13' : '#FEF3C7',
    danger: dark ? '#FCA5A5' : '#B91C1C', 'danger-soft': dark ? '#402220' : '#FEE2E2', info: dark ? '#93C5FD' : '#1D4ED8', 'info-soft': dark ? '#192E4C' : '#DBEAFE',
    'dialog-shadow': dark ? '0 20px 60px rgb(0 0 0 / 28%)' : '0 20px 60px rgb(15 31 30 / 18%)',
    'floating-shadow': dark ? 'none' : '0 -2px 12px rgb(15 31 30 / 6%)',
    green: 'var(--success)', amber: 'var(--warning)', red: 'var(--danger)', highlight: '#F9B318', overlay: dark ? 'rgb(0 0 0 / 56%)' : 'rgb(0 0 0 / 36%)',
    ...(branded ? {
      'surface-2': dark ? '#252B31' : '#ECEFEF', border: dark ? '#424C56' : '#D7DAD8', 'control-border': dark ? '#7B8C9A' : '#73818A',
      text: dark ? '#F3EFE5' : '#20292F', 'text-muted': dark ? '#B5C1CB' : '#53626C',
      'sidebar-text': '#B8C4CE', 'sidebar-text-active': '#F3EFE5', 'sidebar-accent': '#87CCFF',
      'sidebar-active': '#15364D', 'sidebar-hover': '#262D33', 'sidebar-border': '#3E4B55',
      'dialog-shadow': dark ? '0 24px 80px rgb(0 0 0 / 45%)' : '0 24px 70px rgb(28 40 50 / 16%)',
      'floating-shadow': dark ? '0 -4px 20px rgb(0 0 0 / 24%)' : '0 -4px 20px rgb(28 40 50 / 7%)',
    } : {}),
  };
}
export function paletteCss() {
  return `@media screen { ${allThemes.map(theme => `:root[data-theme="${theme.id}"] { color-scheme: ${theme.mode}; ${Object.entries(paletteTokens(theme)).map(([key, value]) => `--${key}:${value};`).join('')} }`).join('\n')} }`;
}
export function themeModeFor(id: ThemeId): ThemeMode | null { return allThemes.find(theme => theme.id === id)?.mode ?? null; }
export function resolveTheme(id: ThemeId, prefersDark: boolean): ThemeOption['id'] {
  if (id === 'patel-optics-auto') return prefersDark ? 'patel-optics-dark' : 'patel-optics-light';
  if (id === 'system') return prefersDark ? 'dark' : 'sunlit-cobalt';
  return allThemes.some(theme => theme.id === id) ? id : defaultTheme as ThemeOption['id'];
}
export function automaticThemeFor(id: ThemeId): ThemeId { return id.startsWith('patel-optics-') ? 'patel-optics-auto' : 'system'; }
const pairs = [ ['patel-optics-light', 'patel-optics-dark'], ['forest', 'pine-night'], ['cobalt-mono', 'ink-ivory'] ] as const;
export function appearanceThemeForMode(id: ThemeId, mode: ThemeMode): ThemeId {
  if (id === 'patel-optics-auto') return mode === 'light' ? 'patel-optics-light' : 'patel-optics-dark';
  const pair = pairs.find(pair => pair.some(candidate => candidate === id));
  if (pair) return pair[mode === 'light' ? 0 : 1];
  // Preserve a selected classic/premium palette when its current mode is clicked.
  return themeModeFor(id) === mode ? id : mode === 'light' ? 'sunlit-cobalt' : 'dark';
}
