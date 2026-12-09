import { useState } from 'react';
import { useDatabase } from '../store';
import { productSeriesInfo } from '../services/productSeries';
import { saveProductSeries } from '../services/business';
import { Button, Card, ErrorMessage, Field, Modal, NumberInput, SectionHeader, toast, useFormAction } from './ui';

export default function ProductSeriesSettings() {
  const db = useDatabase(), info = productSeriesInfo(db), [open, setOpen] = useState(false);
  return <><Card><SectionHeader title="Product number / SKU series" subtitle="One shared series for inventory on PC and mobile." /><div className="card-content"><p>Next available SKU: <strong>{info.number}</strong></p><p className="form-note">Automatic numbering skips used codes, including archived products and saved scan codes. Edit a product to change its SKU; its previous current code becomes available again.</p><Button variant="secondary" onClick={() => setOpen(true)}>Change / new SKU series format</Button></div></Card>{open && <SeriesForm close={() => setOpen(false)} />}</>;
}
function SeriesForm({ close }: { close: () => void }) {
  const db = useDatabase();
  const [initial] = useState(() => ({ info: productSeriesInfo(db), series: structuredClone(db.settings.skuSeries) }));
  const [prefix, setPrefix] = useState(initial.info.prefix), [next, setNext] = useState(initial.info.next), [digits, setDigits] = useState(initial.info.digits);
  const { error, busy, run } = useFormAction(close);
  const preview = productSeriesInfo({ ...db, settings: { ...db.settings, skuSeries: { prefix: prefix.trim().toUpperCase(), next, digits } } }).number;
  return <Modal title="Change / new SKU series format" onClose={close} busy={busy}>
    <form onSubmit={event => run(async () => { await saveProductSeries(prefix, next, digits, initial.series); toast('SKU series saved. Existing products keep their codes.'); }, event)}>
      <p className="form-note">Choose any available starting point. Used codes are skipped automatically. Old device number reservations do not block unused gaps.</p>
      <div className="form-grid"><Field label="SKU series prefix"><input data-dialog-autofocus value={prefix} maxLength={24} onChange={event => setPrefix(event.target.value.toUpperCase())} /></Field><Field label="Next SKU sequence"><NumberInput required min={1} max={99999999} step={1} value={next} onValueChange={setNext} /></Field><Field label="SKU sequence digits"><NumberInput required min={1} max={8} step={1} value={digits} onValueChange={setDigits} /></Field></div>
      <p>Next available SKU preview: <strong>{preview}</strong></p><p className="form-note">For example: P + 1 + 7 digits gives P0000001. Existing products and saved bills are unchanged. Automatic SKUs are confirmed when products sync; offline products use a unique temporary reference. Update the app on all inventory devices.</p>
      <ErrorMessage message={error} /><div className="form-actions"><Button variant="secondary" onClick={close}>Cancel</Button><Button type="submit" disabled={busy}>Save SKU series</Button></div>
    </form>
  </Modal>;
}
