import { searchableBillReferences } from './billSeries';
import { isInventoryProduct } from './inventoryPolicy';
import type { Database } from '../types';
import { searchProduct } from './sku';
import { match } from '../utils/format';
import { accountSearchText } from './billingAccounts';
import { findBillingCustomers } from './customerSearch';
export function searchWorkspace(db: Database, query: string) {
  const exact = query.trim().toLowerCase();
  const rank = <T,>(rows: T[], getKey: (item: T) => string) => rows.sort((a, b) => Number(getKey(b).toLowerCase() === exact) - Number(getKey(a).toLowerCase() === exact)).slice(0, 4);
  return {
    products: rank(db.products.filter(p => isInventoryProduct(p) && !p.archived && searchProduct(p, query)), p => p.sku),
    invoices: rank(db.invoices.filter(i => match(query, ...searchableBillReferences(i), i.customerName, i.customerPhone, accountSearchText(db, i))), i => i.number),
    customers: rank(findBillingCustomers(db, query).map(row => row.customer), c => c.phone),
  };
}
