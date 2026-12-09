import { expect, it } from 'vitest';
import { createSeed } from '../data/seed';
import { createBillingSession } from './billingSession';
import { accountLabel, findAccountCustomer, customerAccountSearch } from './billingAccounts';
import { findBillingCustomers } from './customerSearch';
import { searchWorkspace } from './search';
import { finalizeTransaction } from './transactions';
import { customerAccountStats } from './customerAccounts';
import { backupPayload } from './exports';
import { previewImport } from '../test-support/legacyImportValidation';

it('resolves saved accounts by name or full mobile number without guessing an ambiguous name', () => {
  const person = { id: 'a', name: 'Asha Demo', phone: '+919876543210', email: '', notes: '', createdAt: '' };
  expect(findAccountCustomer([person], 'asha demo')?.id).toBe('a');
  expect(findAccountCustomer([person], '9876543210')?.id).toBe('a');
  expect(findAccountCustomer([person], '+91 98765 43210')?.id).toBe('a');
  expect(findAccountCustomer([person], accountLabel(person))?.id).toBe('a');
  expect(findAccountCustomer([person, { ...person, id: 'b', phone: '9999999999' }], 'Asha Demo')).toBeUndefined();
  expect(findAccountCustomer([person], '9876')).toBeUndefined();
});

it('keeps a typed account name on the bill, searchable without a new contact or double remaining payment', () => {
  const db = createSeed(), before = db.customers.length;
  const customer = { id: 'buyer', name: 'Mira Asha Demo', phone: '', email: '', notes: '', createdAt: '2026-11-29T04:00:00Z' };
  const draft = createBillingSession(db, customer, { bookBy: 'Asha Demo', reference: '', accountName: '  Kiran Uncle  ' });
  draft.items = [{ id: 'repair', name: 'Repair', sku: 'SERVICE', kind: 'service', price: 150, cost: 0, quantity: 1, taxRate: 0, discount: 0 }];
  const invoice = finalizeTransaction(db, draft);
  expect(invoice).toMatchObject({ accountName: 'Kiran Uncle', accountCustomerId: customer.id });
  expect(db.customers).toHaveLength(before + 1);
  expect(db.customers.some(person => person.name === 'Kiran Uncle')).toBe(false);
  expect(customerAccountStats(db, customer.id).remaining).toBe(150);
  expect(findBillingCustomers(db, 'kiran uncle').map(row => row.customer.id)).toEqual([customer.id]);
  expect(customerAccountSearch(db).get(customer.id)).toContain('Kiran Uncle');
  expect(searchWorkspace(db, 'kiran uncle').invoices.map(bill => bill.id)).toEqual([invoice.id]);
  expect(searchWorkspace(db, 'kiran uncle').customers.map(person => person.id)).toEqual([customer.id]);
  const empty = createSeed(); empty.invoices = []; empty.customers = []; empty.payments = []; empty.prescriptions = []; empty.movements = [];
  const restored = previewImport(backupPayload(db, { from: '', to: '' }, 'All available records'), empty, { from: '', to: '' });
  expect(restored.selected.invoices).toEqual(expect.arrayContaining([expect.objectContaining({ id: invoice.id, accountName: 'Kiran Uncle' })]));
});
