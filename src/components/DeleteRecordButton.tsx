import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { deleteRecord, type DeletableType } from '../services/deleteRecords';
import { Button, Confirm, toast } from './ui';

export default function DeleteRecordButton({ type, id, label, onDeleted }: { type: DeletableType; id: string; label: string; onDeleted?: () => void }) {
  const [open, setOpen] = useState(false);
  return <><Button variant="ghost" onClick={() => setOpen(true)}><Trash2 size={16} />Delete {type}</Button>{open && <Confirm title={`Delete ${type}?`} description={`${label}. This permanently removes the record from the local demo workspace. Linked records are checked before deletion; download a sample export to keep a copy.`} confirm={`Delete ${type}`} onClose={() => setOpen(false)} onConfirm={async () => { await deleteRecord(type, id); toast(`${type} deleted`); onDeleted?.(); }} />}</>;
}
