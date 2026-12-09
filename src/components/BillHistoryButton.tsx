import { History } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from './ui';

export default function BillHistoryButton() {
  const navigate = useNavigate();
  return <Button variant="secondary" className="bill-history-button" aria-label="Bill history" title="Bill history (Ctrl+Alt+H)" onClick={() => navigate('/billing')}><History size={21} /><span><strong>Bill history</strong><small>View bills & drafts</small></span><kbd>Ctrl+Alt+H</kbd></Button>;
}
