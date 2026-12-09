import type { Database } from '../types';
import { money } from '../utils/format';

export interface ActivityField { path: string; before: string; after: string }
export interface ActivityChange { table: string; action: 'added' | 'updated' | 'deleted'; id: string; label: string; fields: ActivityField[] }
const tables = ['products', 'customers', 'prescriptions', 'invoices', 'payments', 'movements', 'expenses', 'backups'] as const;
const labels: Record<string, string> = { products: 'Frames', customers: 'Customers', prescriptions: 'Eye tests', invoices: 'Bills', payments: 'Payments', movements: 'Stock changes', expenses: 'Expenses', backups: 'Backups', settings: 'Settings', sph: 'SPH', cyl: 'CYL', axis: 'AXIS', va: 'VA', pd: 'PD', sku: 'SKU', id: 'ID', customerId: 'Customer ID', accountCustomerId: 'Payment account ID', accountCustomerName: 'Payment account', bookBy: 'Book by', orderBy: 'Order by', parentFrameId: 'Linked frame ID', pendingPaid: 'Payment received' };
const label = (key: string) => labels[key] || key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, char => char.toUpperCase());
const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
function display(value: unknown, key: string) {
  if (value === undefined || value === null || value === '') return '—';
  if (key === 'logo') return 'Shop image';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  return typeof value === 'string' ? value : JSON.stringify(value);
}
function difference(before: unknown, after: unknown, path = '', key = ''): ActivityField[] {
  if (JSON.stringify(before) === JSON.stringify(after)) return [];
  if (key === 'logo') return [{ path, before: display(before, key), after: display(after, key) }];
  if (Array.isArray(before) || Array.isArray(after)) {
    const left = Array.isArray(before) ? before : [], right = Array.isArray(after) ? after : [];
    if ([...left, ...right].every(value => object(value) && typeof value.id === 'string')) {
      const old = new Map(left.map(value => [value.id, value])), next = new Map(right.map(value => [value.id, value]));
      return [...new Set([...old.keys(), ...next.keys()])].flatMap(id => {
        const row = next.get(id) || old.get(id);
        return difference(old.get(id), next.get(id), `${path} › ${row?.name || row?.number || id}`);
      });
    }
  }
  if (object(before) || object(after)) {
    const left = object(before) ? before : {}, right = object(after) ? after : {};
    return [...new Set([...Object.keys(left), ...Object.keys(right)])].flatMap(field => difference(left[field], right[field], path ? `${path} › ${label(field)}` : label(field), field));
  }
  return [{ path: path || label(key), before: display(before, key), after: display(after, key) }];
}
export function activityChanges(previous: Database, next: Database): ActivityChange[] {
  const result: ActivityChange[] = [];
  const bills = new Map([...previous.invoices, ...next.invoices].map(row => [row.id, row]));
  const customers = new Map([...previous.customers, ...next.customers].map(row => [row.id, row]));
  const products = new Map([...previous.products, ...next.products].map(row => [row.id, row]));
  for (const table of tables) {
    const before = new Map(previous[table].map(row => [row.id, row])), after = new Map(next[table].map(row => [row.id, row]));
    for (const id of new Set([...before.keys(), ...after.keys()])) {
      const old = before.get(id), current = after.get(id), fields = difference(old, current);
      if (!fields.length) continue;
      const row = (current || old) as unknown as Record<string, unknown>;
      const bill = bills.get(String(row.invoiceId));
      const customer = customers.get(String(row.customerId));
      const product = products.get(String(row.productId));
      const name = table === 'invoices' ? `${row.number} · ${row.customerName}`
        : table === 'payments' ? `${money(Number(row.amount))} · Bill ${bill?.number || row.invoiceId}${bill ? ` · ${bill.customerName}` : ''}`
          : table === 'prescriptions' ? `${customer?.name || row.customerId} · Eye test ${String(row.date).slice(0, 10)}`
            : table === 'movements' ? `${product?.name || row.productId} · ${row.type} · ${row.quantity} units`
              : table === 'expenses' ? `${row.category} · ${money(Number(row.amount))}`
                : String(row.number || row.name || row.sku || row.filename || row.category || id);
      result.push({ table: labels[table], action: old ? current ? 'updated' : 'deleted' : 'added', id, label: name, fields });
    }
  }
  const fields = difference(previous.settings, next.settings);
  if (fields.length) result.push({ table: 'Settings', action: 'updated', id: 'workspace-settings', label: 'Workspace settings', fields });
  return result;
}
export function activityTitle(changes: ActivityChange[]) {
  if (changes.length === 1) {
    const change = changes[0], status = change.fields.find(field => field.path === 'Order › Status');
    if (change.table === 'Bills' && status) return `Order ${status.after} · Bill ${change.label}`;
    return `${change.table}: ${change.label} ${change.action}`;
  }
  const groups = new Map<string, number>();
  for (const change of changes) { const key = `${change.table.toLowerCase()} ${change.action}`; groups.set(key, (groups.get(key) || 0) + 1); }
  return [...groups].map(([key, count]) => `${count} ${key}`).join(' · ') || 'Workspace saved';
}
export function activityParts(changes: ActivityChange[]) {
  const text = Array.from(JSON.stringify(changes)), chunks: string[] = [];
  // Separate documents keep the 16-entry list small without shortening field details.
  for (let i = 0; i < text.length; i += 100000) chunks.push(text.slice(i, i + 100000).join(''));
  return chunks;
}
