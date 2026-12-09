import { useListState } from '../hooks/useListState';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, Pencil, Plus, Printer } from 'lucide-react';
import { useDatabase } from '../store';
import type { Prescription } from '../types';
import DeleteRecordButton from '../components/DeleteRecordButton';
import PrescriptionForm from '../components/PrescriptionForm';
import { dateLabel, initials, match } from '../utils/format';
import { ResponsiveTable, Badge, Button, Card, Empty, Modal, PageHeader, SearchInput } from '../components/ui';

export function PrescriptionView({ prescription }: { prescription: Prescription }) {
  return <div className="prescription-content"><div className="table-wrap"><table className="rx-table"><thead><tr><th>Eye</th><th>SPH</th><th>CYL</th><th>AXIS</th><th>ADD</th><th>VA</th><th>PD (mm)</th></tr></thead><tbody>{(['right', 'left'] as const).map(side => <tr key={side}><th>{side === 'right' ? 'Right (OD)' : 'Left (OS)'}</th>{(['sph', 'cyl', 'axis', 'add', 'va', 'pd'] as const).map(k => <td key={k}>{prescription[side][k] || '—'}{k === 'axis' && prescription[side][k] ? '°' : ''}</td>)}</tr>)}</tbody></table></div><p className="pd-value">Binocular PD <strong>{prescription.pd ? `${prescription.pd} mm` : 'Not recorded'}</strong></p>{prescription.notes && <div className="note-box"><strong>Notes</strong><p>{prescription.notes}</p></div>}</div>;
}
export default function Prescriptions() {
  const db = useDatabase();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useListState('prescriptions:query', '', 'q');
  const close = () => setParams({});
  const chosen = db.prescriptions.find(p => p.id === (params.get('view') || params.get('edit')));
  const customer = db.customers.find(c => c.id === chosen?.customerId);
  const filtered = db.prescriptions.filter(p => { const c = db.customers.find(c => c.id === p.customerId); return match(query, c?.name, c?.phone, p.date); }).sort((a, b) => b.date.localeCompare(a.date));
  return <div className="page"><PageHeader eyebrow="CARE, CLEARLY RECORDED" title="Eye prescriptions" description="Record eye tests and find customer prescriptions." action={<Button onClick={() => setParams({ new: '1' })}><Plus size={17} />Record eye test</Button>} /><div className="subtle-banner"><Eye size={21} /><div><strong>Every detail brings a clearer picture.</strong><p>Prescriptions stay linked to customer profiles and can be attached to an invoice.</p></div><Badge>{db.prescriptions.length} records</Badge></div><Card><div className="toolbar"><SearchInput value={query} onChange={setQuery} placeholder="Search customer, mobile number or date…" /></div><div className="table-wrap"><ResponsiveTable className=""><thead><tr><th>Customer</th><th>Test date</th><th>Right eye (SPH)</th><th>Left eye (SPH)</th><th>PD</th><th>Actions</th></tr></thead><tbody>{filtered.map(p => { const c = db.customers.find(c => c.id === p.customerId); return <tr key={p.id}><td><div className="person-cell"><span className="avatar">{initials(c?.name || '?')}</span><div><button className="table-title" onClick={() => setParams({ view: p.id })}>{c?.name || 'Customer unavailable'}</button><small>{c?.phone}</small></div></div></td><td data-label="Test date">{dateLabel(p.date)}</td><td data-label="Right SPH">{p.right.sph || '—'}</td><td data-label="Left SPH">{p.left.sph || '—'}</td><td data-label="PD">{p.pd ? `${p.pd} mm` : '—'}</td><td><button className="text-link" onClick={() => setParams({ view: p.id })}>View prescription</button></td></tr>; })}</tbody></ResponsiveTable></div>{!filtered.length && <Empty title="No prescriptions found" description="Record an eye test or try another search." />}</Card>
    {(params.has('new') || params.has('edit') && chosen) && <PrescriptionForm key={params.has('edit') ? `edit-${chosen?.id}` : `new-${params.get('customer') || ''}`} prescription={params.has('edit') ? chosen : undefined} customerId={chosen?.customerId || params.get('customer') || undefined} close={close} />}
    {params.has('view') && chosen && <Modal title={customer?.name || 'Prescription'} subtitle={`Eye test · ${dateLabel(chosen.date)} · ${customer?.phone || ''}`} onClose={close} wide><PrescriptionView prescription={chosen} /><div className="form-actions"><DeleteRecordButton type="prescription" id={chosen.id} label={`Eye test · ${dateLabel(chosen.date)}`} onDeleted={close} /><Button variant="secondary" onClick={() => setParams({ edit: chosen.id })}><Pencil size={16} />Edit prescription</Button><Button onClick={() => navigate(`/print/prescription/${chosen.id}`)}><Printer size={16} />Print prescription</Button></div></Modal>}
  </div>;
}
