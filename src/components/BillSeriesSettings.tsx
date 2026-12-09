import { useState } from 'react';
import { useDatabase } from '../store';
import { seriesInfo } from '../services/billSeries';
import { saveBillSeries } from '../services/business';
import { Button, Card, ErrorMessage, Field, Modal, NumberInput, SectionHeader, toast, useFormAction } from './ui';

export default function BillSeriesSettings() {
  const db = useDatabase(), info = seriesInfo(db);
  const [opened, setOpened] = useState(false);
  return <><Card><SectionHeader title="Bill number series" subtitle="A local sequence for this demo workspace." /><div className="card-content"><p>Next number: <strong>{info.number}</strong></p><p className="form-note">Completed demo bills receive the next available number immediately. Drafts use no issued number.</p><Button variant="secondary" onClick={() => setOpened(true)}>Change / new series format</Button></div></Card>{opened && <SeriesForm close={() => setOpened(false)} />}</>;
}
function SeriesForm({ close }: { close: () => void }) {
  const db = useDatabase();
  const [initial] = useState(() => ({ info: seriesInfo(db), series: structuredClone(db.settings.billSeries), reserved: structuredClone(db.settings.invoiceSequences) }));
  const [prefix, setPrefix] = useState(initial.info.prefix), [next, setNext] = useState(initial.info.next), [digits, setDigits] = useState(initial.info.digits);
  const { error, busy, run } = useFormAction(close);
  const previewDb = { ...db, settings: { ...db.settings, billSeries: { ...db.settings.billSeries, [initial.info.year]: { prefix: prefix.trim().toUpperCase(), next, digits } } } };
  const preview = seriesInfo(previewDb, initial.info.year).number;
  return <Modal title="Change / new series format" subtitle={`Series for ${initial.info.year}`} onClose={close} busy={busy}>
    <form onSubmit={event => run(async () => { await saveBillSeries(prefix, next, initial.series, initial.reserved, digits); toast('Bill series saved. Existing bills keep their numbers.'); }, event)}>
      <p className="form-note">Choose the format and starting sequence you want. Unused gaps are available; current bill numbers are skipped automatically. Renaming a bill frees its old number.</p>
      <div className="form-grid"><Field label="Series prefix"><input maxLength={24} value={prefix} onChange={event => setPrefix(event.target.value.toUpperCase())} /></Field><Field label="Next sequence"><NumberInput required min={1} max={99999999} step={1} value={next} onValueChange={setNext} /></Field><Field label="Sequence digits"><NumberInput required min={1} max={8} step={1} value={digits} onValueChange={setDigits} /></Field></div>
      <p>Next available bill preview: <strong>{preview}</strong></p>
      <p className="form-note">Existing bills are never renumbered here. To correct one bill, open it and choose Edit bill. For example: prefix 2026 + sequence 19 + 4 digits gives 20260019. If used, the next available number is chosen. Update the app on all billing devices.</p>
      <ErrorMessage message={error} /><div className="form-actions"><Button variant="secondary" onClick={close}>Cancel</Button><Button type="submit" disabled={busy}>Save series</Button></div>
    </form>
  </Modal>;
}
