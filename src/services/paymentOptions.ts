import type { PaymentMethod } from '../types';

// Keep legacy methods in the data model and reports; new entry has three choices.
export const paymentOptions: { value: PaymentMethod; label: string }[] = [
  { value: 'Cash', label: 'Cash' },
  { value: 'UPI', label: 'UPI' },
  { value: 'Other', label: 'Others' },
];
export const paymentChoice = (method: PaymentMethod): PaymentMethod => method === 'Cash' || method === 'UPI' ? method : 'Other';
export const paymentLabel = (method: PaymentMethod) => method === 'Other' ? 'Others' : method;
