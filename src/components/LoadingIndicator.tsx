import { useLoading } from '../services/loading';

export function LoadingIndicator({ label = 'Working…', variant = 'inline' }: { label?: string; variant?: 'inline' | 'login' | 'background' | 'page' }) {
  return <span className={`optics-loader optics-loader-${variant}`} role={label ? 'status' : undefined} aria-live={label ? 'polite' : undefined} aria-hidden={!label || undefined}><span className="optics-loader-content"><span className="optics-loader-mark" aria-hidden="true"><i /><i /><b /></span>{label && <span className="optics-loader-label">{label}</span>}</span></span>;
}
export default function WorkspaceLoading({ syncing = false }: { syncing?: boolean }) {
  const busy = useLoading();
  return busy || syncing ? <div className="workspace-loading"><LoadingIndicator variant="background" label={busy ? 'Saving your work…' : 'Syncing in background…'} /></div> : null;
}
