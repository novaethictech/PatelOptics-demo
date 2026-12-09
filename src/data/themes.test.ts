import { describe, expect, it } from 'vitest';
import { defaultTheme, workspaceTheme, allThemes, appearanceThemeForMode, automaticThemeFor, brandThemes, classicThemes, paletteTokens, premiumThemes, resolveTheme, themeModeFor, type ThemeId } from './themes';

function luminance(hex: string) {
  const channels = hex.match(/[a-f\d]{2}/gi)!.map(value => parseInt(value, 16) / 255).map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
  return channels[0] * .2126 + channels[1] * .7152 + channels[2] * .0722;
}
function contrast(a: string, b: string) { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); }

describe('appearance mode preferences', () => {
  it('keeps control boundaries distinguishable from each supported palette surface', () => {
    for (const theme of allThemes) {
      const tokens = paletteTokens(theme);
      expect(contrast(tokens['control-border'], theme.surface), theme.id).toBeGreaterThanOrEqual(3);
      expect(contrast(tokens['control-border'], theme.bg), theme.id).toBeGreaterThanOrEqual(3);
    }
  });
  it.each([
    ['patel-optics-light', 'patel-optics-dark'],
    ['forest', 'pine-night'],
    ['cobalt-mono', 'ink-ivory'],
  ] as const)('keeps the %s palette family when switching modes', (light, dark) => {
    expect(themeModeFor(light)).toBe('light');
    expect(themeModeFor(dark)).toBe('dark');
    expect(appearanceThemeForMode(light, 'dark')).toBe(dark);
    expect(appearanceThemeForMode(dark, 'light')).toBe(light);
    expect(appearanceThemeForMode(light, 'light')).toBe(light);
    expect(appearanceThemeForMode(dark, 'dark')).toBe(dark);
  });

  it('preserves every classic and premium palette when its current mode is selected', () => {
    for (const theme of [...classicThemes, ...premiumThemes]) {
      expect(themeModeFor(theme.id)).toBe(theme.mode);
      expect(appearanceThemeForMode(theme.id, theme.mode)).toBe(theme.id);
    }
  });

  it.each([
    ['sunlit-cobalt', 'dark'],
    ['ocean', 'dark'],
    ['midnight-ice', 'light'],
    ['graphite-signal', 'light'],
  ] as const)('uses the classic opposite mode for unpaired %s', (theme, mode) => {
    expect(appearanceThemeForMode(theme, mode)).toBe(mode === 'light' ? 'sunlit-cobalt' : 'dark');
  });

  it('keeps system automatic until a specific mode is selected', () => {
    expect(themeModeFor('system')).toBeNull();
    expect(appearanceThemeForMode('system', 'light')).toBe('sunlit-cobalt');
    expect(appearanceThemeForMode('system', 'dark')).toBe('dark');
  });

  it('follows device appearance without losing the Patel Optics palette', () => {
    expect(resolveTheme('patel-optics-auto', false)).toBe('patel-optics-light');
    expect(resolveTheme('patel-optics-auto', true)).toBe('patel-optics-dark');
    expect(automaticThemeFor('patel-optics-light')).toBe('patel-optics-auto');
    expect(automaticThemeFor('patel-optics-dark')).toBe('patel-optics-auto');
    expect(appearanceThemeForMode('patel-optics-auto', 'dark')).toBe('patel-optics-dark');
    expect(resolveTheme('patel-optics-light', true)).toBe('patel-optics-light');
    expect(resolveTheme('patel-optics-dark', false)).toBe('patel-optics-dark');
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('sunlit-cobalt');
  });

  it('keeps brand text, secondary text and button labels readable in both modes', () => {
    for (const theme of brandThemes) {
      const tokens = paletteTokens(theme);
      for (const background of [theme.bg, theme.surface, tokens['surface-2']]) {
        expect(contrast(tokens.text, background), theme.id).toBeGreaterThanOrEqual(4.5);
        expect(contrast(tokens['text-muted'], background), theme.id).toBeGreaterThanOrEqual(4.5);
        expect(contrast(tokens['accent-text'], background), theme.id).toBeGreaterThanOrEqual(4.5);
      }
      expect(contrast(tokens['on-accent'], theme.accent), theme.id).toBeGreaterThanOrEqual(4.5);
      expect(contrast(tokens['sidebar-text'], theme.sidebar), theme.id).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('allows an older saved palette id to fall back to a chosen mode', () => {
    const oldPreference = 'retired-palette' as ThemeId;
    expect(themeModeFor(oldPreference)).toBeNull();
    expect(appearanceThemeForMode(oldPreference, 'dark')).toBe('dark');
  });
});

it('uses Sunlit Cobalt for old workspace defaults on every new or reset device, regardless of OS dark mode', () => {
  expect(workspaceTheme({ theme: 'patel-optics-auto' })).toBe('sunlit-cobalt');
  expect(resolveTheme(defaultTheme, true)).toBe('sunlit-cobalt');
  expect(resolveTheme(defaultTheme, false)).toBe('sunlit-cobalt');
  expect(workspaceTheme({ theme: 'dark', appearanceDefaultVersion: 1 })).toBe('sunlit-cobalt');
  expect(workspaceTheme({ theme: 'dark', appearanceDefaultVersion: 2 })).toBe('dark');
});

it('offers only the selected eleven palettes and resolves retired choices safely', () => {
  expect(allThemes.map(theme => theme.id).sort()).toEqual(['sunlit-cobalt', 'patel-optics-light', 'patel-optics-dark', 'cobalt-mono', 'ink-ivory', 'forest', 'pine-night', 'pearl-indigo', 'rose-quartz', 'midnight-ice', 'dark'].sort());
  for (const old of ['light', 'ocean', 'sand', 'plum', 'graphite-signal', 'velvet-indigo', 'obsidian-rose', 'sage-studio', 'warm-copper', 'copper-noir'] as ThemeId[]) {
    expect(resolveTheme(old, true)).toBe(defaultTheme);
    expect(workspaceTheme({ theme: old, appearanceDefaultVersion: 2 })).toBe(defaultTheme);
  }
});
