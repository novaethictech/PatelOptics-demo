import { describe, expect, it } from 'vitest';
import { createSeed } from '../data/seed';
import { findBillingCustomers } from './customerSearch';
import { mergeSuggestions, removeStaffSuggestion, savedStaffNames } from './staffSuggestions';

describe('customer lookup and saved names', () => {
  it('matches name and city terms, formatted phone numbers and recent visits', () => {
    const db = createSeed();
    db.customers = [
      { ...db.customers[0], id: 'a', name: 'Áarav Shah', phone: '+919876543210', city: 'Bhuj', createdAt: '2026-11-01' },
      { ...db.customers[0], id: 'b', name: 'Meera Shah', phone: '+919876543211', city: 'Mandvi', createdAt: '2026-11-02' },
    ];
    db.invoices = [{ ...db.invoices[0], id: 'visit', customerId: 'a', status: 'final', finalizedAt: '2026-11-16' }];
    expect(findBillingCustomers(db, 'shah BHUJ').map(row => row.customer.id)).toEqual(['a']);
    expect(findBillingCustomers(db, '+91 98765-43211').map(row => row.customer.id)).toEqual(['b']);
    expect(findBillingCustomers(db, 'aarav').map(row => row.customer.id)).toEqual(['a']);
    expect(findBillingCustomers(db, '').map(row => row.customer.id)).toEqual(['a', 'b']);
    expect(findBillingCustomers(db, 'missing')).toEqual([]);
  });
  it('removes saved names from both pickers without changing historical bills', () => {
    const db = createSeed(); db.settings.bookingStaff = ['Typo', 'Asha Demo']; db.settings.orderStaff = ['Typo', 'Other'];
    const bills = structuredClone(db.invoices);
    removeStaffSuggestion(db, 'Typo');
    expect(savedStaffNames(db.settings)).toEqual(['Asha Demo', 'Other']);
    expect(db.invoices).toEqual(bills);
  });
  it('preserves concurrent additions when synchronizing a removal or readdition', () => {
    expect(mergeSuggestions(['Asha Demo', 'Typo', 'Mobile'], ['Asha Demo', 'Typo'], ['Asha Demo'])).toEqual(['Asha Demo', 'Mobile']);
    expect(mergeSuggestions(['Asha Demo', 'Mobile'], ['Asha Demo'], ['Asha Demo', 'Typo'])).toEqual(['Asha Demo', 'Mobile', 'Typo']);
  });
});
