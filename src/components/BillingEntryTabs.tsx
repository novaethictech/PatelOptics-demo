import { Eye, Glasses, ScanBarcode, Wrench } from 'lucide-react';

export type BillingEntryMode = 'sku' | 'frame' | 'lens' | 'service';
const modes = [
  { value: 'sku', label: 'Scan SKU', key: 'F9', Icon: ScanBarcode },
  { value: 'frame', label: 'Unlisted frame', key: 'F4', Icon: Glasses },
  { value: 'lens', label: 'Only lens', key: 'F5', Icon: Eye },
  { value: 'service', label: 'Service', key: 'F10', Icon: Wrench },
] as const;

export default function BillingEntryTabs({ value, onChange, onEnter }: {
  value: BillingEntryMode; onChange: (mode: BillingEntryMode) => void; onEnter: (mode: BillingEntryMode) => void;
}) {
  return <div className="billing-entry-tabs" role="tablist" aria-label="Add item type" data-keyboard-native>
    {modes.map(({ value: mode, label, key, Icon }, index) => <button key={mode} type="button" role="tab"
      id={`entry-tab-${mode}`} aria-selected={value === mode} aria-controls={mode === 'sku' ? 'entry-panel-sku' : 'entry-panel-manual'} tabIndex={value === mode ? 0 : -1}
      onClick={() => onEnter(mode)} onKeyDown={event => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? modes.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + modes.length) % modes.length;
        onChange(modes[next].value);
        document.getElementById(`entry-tab-${modes[next].value}`)?.focus();
      }}><Icon size={16} /><span>{label}</span><kbd>{key}</kbd></button>)}
  </div>;
}
