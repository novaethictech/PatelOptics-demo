import { useState } from 'react';
import { Download } from 'lucide-react';
import { promptInstallation, useInstallation } from '../services/installation';
import { Button, Card, ErrorMessage, Modal, SectionHeader, toast } from './ui';
import BrandWordmark from './BrandWordmark';

export default function InstallApplication() {
  const status = useInstallation(), [help, setHelp] = useState(false), [error, setError] = useState('');
  const apple = /iPad|iPhone|iPod/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  const install = () => {
    setError('');
    // Invoke the browser prompt directly in this click, preserving user activation.
    if (status !== 'available') { setHelp(true); return; }
    void promptInstallation().then(result => {
      if (result === 'installed' || result === 'installing') { setHelp(false); toast('Confirm installation in your browser.'); }
    }).catch(reason => { setError(reason instanceof Error ? reason.message : 'The install prompt could not open.'); setHelp(true); });
  };
  return <><Card tone="supporting"><SectionHeader title="Install on your device" /><div className="card-content"><div className="install-brand"><BrandWordmark /><p className="body-copy">Patel Optics, ready on your PC or phone.</p></div><Button variant="secondary" className="full-width" disabled={status === 'installed' || status === 'installing'} onClick={install}><Download size={16} />{status === 'installed' ? 'App installed' : status === 'installing' ? 'Installation requested' : 'Install application'}</Button><p className="form-note">Your browser asks for the final install confirmation.</p></div></Card>
    {help && <Modal title="Install Patel Optics" onClose={() => setHelp(false)}><ErrorMessage message={error} />{status === 'available' ? <><p>The app is ready to install on this device.</p><Button onClick={install}><Download size={16} />Install now</Button></> : <><p>{apple ? 'In Safari, tap Share, then Add to Home Screen and Add.' : 'Open this website in Chrome or Edge. Choose Install app from the address bar or browser menu.'}</p><p className="form-note">If the install prompt is not ready yet, keep this page open for a moment. A previous dismissal or an unsupported browser can prevent the prompt.</p>{!window.isSecureContext && <p className="form-note">Installation needs an HTTPS website.</p>}</>}<div className="form-actions"><Button variant="secondary" onClick={() => setHelp(false)}>Close</Button></div></Modal>}
  </>;
}
