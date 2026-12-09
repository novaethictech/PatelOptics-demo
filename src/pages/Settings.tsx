import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Save, Store } from 'lucide-react';
import { useDatabase } from '../store';
import { saveSettings } from '../services/business';
import type { ShopSettings } from '../types';
import BillSeriesSettings from '../components/BillSeriesSettings';
import ProductSeriesSettings from '../components/ProductSeriesSettings';
import ThemePicker from '../components/ThemePicker';
import { setDeviceAppearance } from '../services/appearance';
import { Badge, Button, Card, ErrorMessage, Field, PageHeader, SectionHeader, toast, useFormAction } from '../components/ui';
import { useUnsavedWork } from '../components/UnsavedWork';

export default function Settings() {
  const db = useDatabase();
  const [original, setOriginal] = useState<ShopSettings>(() => structuredClone(db.settings));
  const [value, setValue] = useState<ShopSettings>(() => structuredClone(db.settings));
  const { error, busy, run } = useFormAction();
  useUnsavedWork({ dirty: JSON.stringify(value) !== JSON.stringify(original), busy });
  const set = <K extends keyof ShopSettings>(key: K, next: ShopSettings[K]) => setValue(old => ({ ...old, [key]: next }));
  return <div className="page settings-page"><PageHeader eyebrow="DEMO PREFERENCES" title="Settings" description="Explore shop preferences and invoice numbering with fictional data." action={<Badge>Local demo</Badge>} />
    <form onSubmit={event => run(async () => { await saveSettings(value, original); setDeviceAppearance({ theme: value.theme, compact: value.compact }); setOriginal(structuredClone(value)); toast('Demo settings saved'); }, event)}>
      <ErrorMessage message={error} /><div className="settings-grid"><div className="settings-main">
        <Card><SectionHeader title="Sample shop profile" subtitle="Fictional details used on new sample invoices" action={<Store size={20} />} /><div className="card-content"><div className="form-grid">
          <Field label="Shop name"><input readOnly value="Patel Optics - Demo" /></Field>
          <Field label="Demo owner"><input value={value.owner} required maxLength={100} onChange={event => set('owner', event.target.value)} /></Field>
          <Field label="Sample address" className="full"><textarea value={value.address} rows={2} maxLength={500} onChange={event => set('address', event.target.value)} /></Field>
          <Field label="Placeholder phone"><input readOnly value={value.phone} /></Field>
          <Field label="Sample email"><input readOnly value={value.email} /></Field>
          <Field label="Payment method"><select value={value.paymentMethod} onChange={event => set('paymentMethod', event.target.value as ShopSettings['paymentMethod'])}>{['UPI', 'Cash', 'Card', 'Online', 'Other'].map(method => <option key={method}>{method}</option>)}</select></Field>
          <Field label="Currency"><input readOnly value="INR — Indian rupee (₹)" /></Field>
          <Field label="Invoice footer" className="full"><textarea value={value.footer} rows={2} maxLength={500} onChange={event => set('footer', event.target.value)} /></Field>
        </div></div></Card>
        <Card><SectionHeader title="Appearance" subtitle="Choose a palette for this demo" /><div className="card-content"><ThemePicker value={value.theme} onChange={theme => set('theme', theme)} /><div className="setting-row"><div><strong>Compact interface</strong><small>Use smaller controls and tighter rows</small></div><button type="button" role="switch" aria-label="Compact interface" aria-checked={value.compact} className={`switch ${value.compact ? 'on' : ''}`} onClick={() => set('compact', !value.compact)}><span /></button></div></div></Card>
        <div className="settings-save"><p>Changes apply to this browser’s demo workspace.</p><Button type="submit" disabled={busy}><Save size={16} />{busy ? 'Saving…' : 'Save settings'}</Button></div>
      </div><aside className="settings-aside"><Card><SectionHeader title="About this workspace" /><div className="card-content"><p className="demo-intro">Patel Optics - Demo is a portfolio showcase. Every starting record is fictional. Changes are stored in your browser and can be reset from Demo & exports.</p><Link className="btn btn-secondary" to="/backup">Demo details & reset</Link></div></Card></aside></div>
    </form><BillSeriesSettings /><ProductSeriesSettings />
  </div>;
}
