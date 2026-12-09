import { setDeviceAppearance } from '../services/appearance';
import { useState, type CSSProperties } from 'react';
import { Check, Moon, Sun } from 'lucide-react';
import type { ShopSettings } from '../types';
import { defaultTheme, aestheticThemes, allThemes, brandThemes, classicThemes, premiumThemes, type ThemeMode, type ThemeOption } from '../data/themes';
import BrandWordmark from './BrandWordmark';

type Filter = 'all' | ThemeMode;
export default function ThemePicker({ value, onChange }: { value: ShopSettings['theme']; onChange: (value: ShopSettings['theme']) => void }) {
  const [filter, setFilter] = useState<Filter>('all');
  const selected = allThemes.find(theme => theme.id === value);
  const groups = [
    { name: 'Patel Optics Theme', detail: 'Your identity: optical blue, warm ivory and charcoal. Light and Dark stay in the same color family.', themes: brandThemes },
    { name: 'Color collections', detail: 'Pearl, rose and forest tones.', themes: aestheticThemes },
    { name: 'Premium Themes', detail: 'Your original premium palettes.', themes: premiumThemes },
    { name: 'Classic Themes', detail: 'Familiar workspace colors.', themes: classicThemes },
  ];
  return <div className="theme-collections aesthetic-picker"><div className="brand-theme-intro"><BrandWordmark /><div><strong>Made for Patel Optics</strong><p>A clear view, day or night.</p></div></div><div className="theme-picker-intro"><button type="button" className="btn btn-secondary" onClick={() => { setDeviceAppearance({ theme: defaultTheme }); onChange(defaultTheme); }}>Default theme · Sunlit Cobalt</button><span>Selected: <strong>{selected?.name || 'Sunlit Cobalt'}</strong></span><span>{allThemes.length} palettes</span></div><div className="theme-mode-filter" role="group" aria-label="Filter themes by appearance">{([['all', 'All palettes'], ['light', 'Light'], ['dark', 'Dark']] as const).map(([id, label]) => <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}>{id === 'light' ? <Sun size={15} /> : id === 'dark' ? <Moon size={15} /> : null}{label}<span>{id === 'all' ? allThemes.length : allThemes.filter(theme => theme.mode === id).length}</span></button>)}</div>
    {groups.map(group => {
      const visible = group.themes.filter(theme => filter === 'all' || theme.mode === filter);
      return visible.length ? <section className={group.name === 'Patel Optics Theme' ? 'brand-theme-collection' : undefined} key={group.name} aria-label={group.name}><div className="theme-collection-heading"><h3>{group.name}</h3><p>{group.detail}</p></div><div className="theme-picker" role="group" aria-label={group.name}>{visible.map(theme => <ThemeCard key={theme.id} theme={theme} selected={value === theme.id} onChange={onChange} />)}</div></section> : null;
    })}
  </div>;
}
function ThemeCard({ theme, selected, onChange }: { theme: ThemeOption; selected: boolean; onChange: (value: ShopSettings['theme']) => void }) {
  const colors = [...new Set([theme.bg, theme.surface, theme.sidebar, theme.accent])];
  return <button type="button" className={`theme-option ${selected ? 'chosen' : ''}`} aria-label={theme.name} aria-pressed={selected} onClick={() => onChange(theme.id)} style={{ '--swatch-bg': theme.bg, '--swatch-surface': theme.surface, '--swatch-accent': theme.accent, '--swatch-sidebar': theme.sidebar } as CSSProperties}><span className="theme-preview" aria-hidden="true"><i /><span><b /><b /><b /></span></span><span className="theme-label"><strong>{theme.name}</strong>{selected && <Check size={16} />}</span><small>{theme.detail}</small><span className="theme-card-footer"><span className="theme-palette" aria-hidden="true">{colors.map(color => <i key={color} style={{ background: color }} />)}</span><span className="theme-mode-label">{theme.mode === 'dark' ? <Moon size={11} /> : <Sun size={11} />}{theme.mode === 'dark' ? 'Dark' : 'Light'}</span></span>{theme.id === 'sunlit-cobalt' && <span className="theme-default">Default</span>}</button>;
}
