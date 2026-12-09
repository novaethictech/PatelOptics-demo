import { useId } from 'react';
import { Banknote, Ellipsis, Smartphone } from 'lucide-react';
const methodIcons = { Cash: Banknote, UPI: Smartphone, Other: Ellipsis };

export default function BillingChoices<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (value: T) => void }) {
  const id = useId();
  const payment = label === 'Payment method' || label === 'Refund method';
  return <fieldset data-billing-choice={payment ? 'method' : label === 'Payment status' ? 'status' : undefined} className={`billing-choices ${payment ? 'payment-method-tiles' : ''}`}><legend>{label}<small>← → choose · Enter next</small></legend><div>{options.map(option => {
    const Icon = payment ? methodIcons[option.value as keyof typeof methodIcons] : undefined;
    return <label key={option.value} className={value === option.value ? 'selected' : ''}>
      <input data-entry-choice type="radio" name={id} value={option.value} checked={value === option.value} onChange={() => onChange(option.value)} /><span className="billing-choice-dot" aria-hidden="true" />{Icon && <Icon size={21} aria-hidden="true" />}<span>{option.label}</span>
    </label>;
  })}</div></fieldset>;
}
