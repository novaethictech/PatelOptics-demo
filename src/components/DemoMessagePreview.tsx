import { useState } from 'react';
import { Copy } from 'lucide-react';
import { Button, Field, Modal } from './ui';

export default function DemoMessagePreview({ title, recipient, message: initial, onClose }: { title: string; recipient: string; message: string; onClose: () => void }) {
  const [message, setMessage] = useState(initial), [status, setStatus] = useState('');
  return <Modal title={title} subtitle="Sample message preview" onClose={onClose}>
    <p className="demo-message-note">Portfolio demo: this is a fictional contact and a sample message. Messaging is disabled.</p>
    <Field label="Sample contact"><input readOnly value={recipient} /></Field>
    <Field label="Message preview"><textarea rows={14} data-dialog-autofocus value={message} onChange={event => setMessage(event.target.value)} /></Field>
    {status && <p className="form-note" role="status">{status}</p>}
    <div className="form-actions"><Button variant="secondary" onClick={onClose}>Close</Button><Button onClick={async () => { try { await navigator.clipboard.writeText(message); setStatus('Sample message copied'); } catch { setStatus('Select the message above to copy it.'); } }}><Copy size={16} />Copy sample text</Button></div>
  </Modal>;
}
