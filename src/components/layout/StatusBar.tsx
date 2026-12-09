import { HardDrive } from 'lucide-react';
import { useDemoStorageError } from '../../store';
export default function StatusBar({ owner }: { owner: string }) {
  const error = useDemoStorageError();
  return <footer className="status-bar"><span className="status-owner">{owner}</span><span className={error ? 'text-amber' : 'status-sync'} role="status">{error || 'Sample data saved in this browser'}</span><span className="status-network"><HardDrive size={12} />Demo · Local only</span></footer>;
}
