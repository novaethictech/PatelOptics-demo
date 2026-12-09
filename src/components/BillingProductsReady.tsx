import { Check, Plus } from 'lucide-react';
import { Button } from './ui';

export default function BillingProductsReady({ confirmed, deliveryNeeded, onAdd, onConfirm }: {
  confirmed: boolean; deliveryNeeded: boolean; onAdd: () => void; onConfirm: () => void;
}) {
  return <div className="billing-products-ready" data-keyboard-native>
    <div><strong>{confirmed ? 'Products confirmed' : 'Products added'}</strong><small>{deliveryNeeded ? 'Add another item, or continue to delivery and payment.' : 'Ready to take payment · no delivery needed.'}</small></div>
    <div className="billing-products-buttons" onKeyDown={event => {
      if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey || event.nativeEvent.isComposing || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
      event.preventDefault(); event.stopPropagation();
      const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('button')];
      buttons.find(button => button !== event.target)?.focus();
    }}>
      <Button variant="secondary" data-add-another-product onClick={onAdd}><Plus size={16} />Add another product</Button>
      <Button data-confirm-products onClick={onConfirm}><Check size={16} />Confirm products & continue</Button>
    </div>
  </div>;
}
