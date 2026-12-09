import { supplierOrderFor, supplierOrderItems } from '../orderItems';
import { isInventoryProduct } from '../inventoryPolicy';
import { lineDiscount } from '../discounts';
import type { BillItem, Database, DateRange, Invoice, LensOrder } from '../../types';
import { dueFor, paidFor, paymentValue, report } from '../calculations';
import { dateKey, inRange, now, validRange } from '../../utils/format';
import { portableDatabase } from '../workspaceSnapshot';

export const exportCategories = ['All available records', 'Bills & sales', 'Inventory', 'Customers', 'Prescriptions', 'Expenses', 'Payments'] as const;
export type ExportCategory = typeof exportCategories[number];
export type ExportFormat = 'Excel' | 'CSV' | 'JSON' | 'ZIP' | 'PDF summary';
export function allowedFormats(category: ExportCategory): ExportFormat[] { return ['ZIP', 'JSON', 'Excel', 'CSV', ...(category === 'All available records' ? ['PDF summary' as const] : [])]; }
type Row = Record<string, string | number | boolean>;
export interface ExportFile { blob: Blob; filename: string }
export function download(file: ExportFile) {
  const url = URL.createObjectURL(file.blob);
  const link = document.createElement('a');
  link.href = url; link.download = file.filename; document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
export function datasetRows(db: Database, range: DateRange): Record<string, Row[]> {
  const invoices = db.invoices.filter(i => inRange(i.finalizedAt || i.createdAt, range));
  const orders = invoices.filter(i => i.status === 'final' || i.orderReference).flatMap<{ invoice: Invoice; frame?: BillItem; order?: LensOrder }>(invoice => supplierOrderItems(invoice).map(frame => ({ invoice, frame, order: supplierOrderFor(invoice, frame.id) })));
  return {
    Sales_Invoices: invoices.map(i => ({ ID: i.id, Invoice: i.number, Number_Pending: !!i.numberPending, Older_References: (i.numberAliases || []).join(' / '), Edit_Version: i.editVersion || 0, Status: i.orderOnly ? 'order' : i.status, Order_Reference: i.orderReference || '', Order_Cancelled_At: i.orderCancelledAt || '', Date: i.finalizedAt || i.createdAt, Customer: i.customerName, Mobile: i.customerPhone, Subtotal: i.totals.subtotal, Discount: i.totals.discount, Tax: i.totals.tax, Total: i.totals.total, Paid: paidFor(db, i.id), Balance: dueFor(db, i), Notes: i.notes, Prescription_ID: i.prescriptionId || '', Account_Customer_ID: i.accountCustomerId || i.customerId || '', Account_Name: i.accountCustomerName || i.customerName, Typed_Account_Name: i.accountName || '', Book_By: i.bookBy || '', Reference: i.reference || '', City: i.city || '', Delivery_Date: i.deliveryDate || '', Bill_Discount_Mode: i.pricing?.discountMode || '', Bill_Discount_Value: i.pricing?.discountValue || 0, GST_Enabled: i.pricing?.gstEnabled || false, GST_Rate: i.pricing?.gstEnabled ? i.pricing.gstRate : 0, Payment_Mode: i.paymentMode || '', Payment_Method: i.method, Payment_Method_Details: i.methodDetails || '' })),
    Invoice_Items: invoices.flatMap(i => i.items.map(item => ({ Invoice_ID: i.id, Invoice: i.number, Item_ID: item.id, Product_ID: item.productId || '', Name: item.name, SKU: item.sku, Quantity: item.quantity, Unit_Price: item.price, Unit_Cost: item.cost, Discount_Type: item.discountType || 'percent', Discount_Percent: item.discount, Discount_Amount: lineDiscount(item), Tax_Percent: item.taxRate, Kind: item.kind || '', Parent_Frame_ID: item.parentFrameId || '', Lens_Category: item.lensCategory || '', Notes: item.notes || '' }))),
    Orders: orders.map(({ invoice: i, frame, order }) => ({ Invoice_ID: i.id, Invoice: i.number, Order_Reference: i.orderReference || '', Unbilled: i.status !== 'final', Cancelled_At: i.orderCancelledAt || '', Frame_ID: frame?.id || '', Frame_Name: frame?.name || '', Customer: i.customerName, Mobile: i.customerPhone, Status: order?.status || 'pending', Brand_Type: order?.brandType || '', Frame_Type: order?.frameType || '', Order_By: order?.orderBy || '', Updated: order?.updatedAt || '', Processing_At: order?.processingAt || '', Arrived_At: order?.arrivedAt || '', Delivered_At: order?.deliveredAt || '', Prescription_ID: order?.prescription?.id || '', Prescription_Date: order?.prescription?.date || '' })),
    Order_Eyes: orders.flatMap(({ invoice: i, frame, order }) => order ? (['left', 'right'] as const).map(side => ({ Invoice_ID: i.id, Invoice: i.number, Order_Reference: i.orderReference || '', Unbilled: i.status !== 'final', Cancelled_At: i.orderCancelledAt || '', Frame_ID: frame?.id || '', Frame_Name: frame?.name || '', Customer: i.customerName, Eye: side === 'left' ? 'L.E. / OS' : 'R.E. / OD', Product_Type: order[side].productType, Size: order[side].size, Index: order[side].index, Supplier: order[side].supplier, Fitter_Name: order[side].fitterName, SPH: order.prescription?.[side].sph || '', CYL: order.prescription?.[side].cyl || '', AXIS: order.prescription?.[side].axis || '', ADD: order.prescription?.[side].add || '', VA: order.prescription?.[side].va || '', PD: order.prescription?.[side].pd || '', Binocular_PD: order.prescription?.pd || '' })) : []),
    Inventory: db.products.map(p => ({ ID: p.id, SKU: p.sku, Name: p.name, Brand: p.brand, Category: p.category, Purchase_Price: p.cost, Selling_Price: p.price, Current_Stock: p.stock, Minimum_Stock: p.minStock, Current_Cost_Value: p.cost * p.stock, Archived: p.archived })),
    Customers: db.customers.map(c => ({ ID: c.id, Name: c.name, Mobile: c.phone, Email: c.email, Created: c.createdAt, Notes: c.notes, First_Name: c.firstName || '', Middle_Name: c.middleName || '', Last_Name: c.lastName || '', City: c.city || '', Country: c.country || '', Country_Code: c.countryCode || '' })),
    Prescriptions: db.prescriptions.filter(p => inRange(p.date, range)).map(p => ({ ID: p.id, Customer_ID: p.customerId, Customer: db.customers.find(c => c.id === p.customerId)?.name || '', Date: p.date, OD_SPH: p.right.sph, OD_CYL: p.right.cyl, OD_AXIS: p.right.axis, OD_ADD: p.right.add, OD_VA: p.right.va, OD_PD: p.right.pd || '', OS_SPH: p.left.sph, OS_CYL: p.left.cyl, OS_AXIS: p.left.axis, OS_ADD: p.left.add, OS_VA: p.left.va, OS_PD: p.left.pd || '', PD: p.pd, Notes: p.notes })),
    Expenses: db.expenses.filter(e => inRange(e.date, range)).map(e => ({ ID: e.id, Date: e.date, Category: e.category, Amount: e.amount, Method: e.method, Note: e.note })),
    Payments: db.payments.filter(p => inRange(p.date, range)).map(p => ({ ID: p.id, Invoice_ID: p.invoiceId, Invoice: db.invoices.find(i => i.id === p.invoiceId)?.number || '', Date: p.date, Amount: p.amount, Net_Amount: paymentValue(p), Kind: p.kind || 'receipt', Status: p.voidedAt ? 'Corrected / void' : 'Active', Correction_Reason: p.voidReason || '', Replaces_ID: p.replacesId || '', Method: p.method })),
    Stock_Movements: db.movements.filter(m => inRange(m.date, range)).map(m => ({ ID: m.id, Product_ID: m.productId, Product: db.products.find(p => p.id === m.productId)?.name || '', Date: m.date, Type: m.type, Quantity: m.quantity, Balance_After: m.balance, Reference: m.note, Invoice_ID: m.invoiceId || '' }))
  };
}
const categorySheets: Record<ExportCategory, string[]> = {
  'All available records': ['Sales_Invoices', 'Invoice_Items', 'Orders', 'Order_Eyes', 'Inventory', 'Customers', 'Prescriptions', 'Expenses', 'Payments', 'Stock_Movements'],
  'Bills & sales': ['Sales_Invoices', 'Invoice_Items', 'Orders', 'Order_Eyes'], Inventory: ['Inventory', 'Stock_Movements'],
  Customers: ['Customers'], Prescriptions: ['Prescriptions'], Expenses: ['Expenses'], Payments: ['Payments']
};
export async function workbookBlob(sheets: Record<string, Row[]>) {
  const { default: ExcelJS } = await import('exceljs');
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Patel Optics Business Manager';
  workbook.created = new Date();
  for (const [name, rows] of Object.entries(sheets)) {
    const sheet = workbook.addWorksheet(name);
    if (!rows.length) { sheet.addRow(['No records in the selected period']); continue; }
    const keys = Object.keys(rows[0]);
    sheet.columns = keys.map(key => ({ header: key.replaceAll('_', ' '), key, width: Math.min(44, Math.max(15, key.length + 4)) }));
    rows.forEach(row => sheet.addRow(row));
    sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF134D46' } };
    sheet.getRow(1).height = 25;
    sheet.views = [{ state: 'frozen', ySplit: 1 }];
    sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: rows.length + 1, column: keys.length } };
    sheet.eachRow((row, index) => { if (index > 1) row.eachCell(cell => { if (typeof cell.value === 'number') cell.numFmt = '#,##0.00'; }); });
  }
  const buffer = await workbook.xlsx.writeBuffer();
  return new Blob([new Uint8Array(buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
export function csvText(rows: Row[]) {
  if (!rows.length) return '\uFEFFNo records in the selected period\r\n';
  const keys = Object.keys(rows[0]);
  const escape = (value: unknown) => {
    const raw = String(value ?? '');
    const safe = typeof value === 'string' && /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    return `"${safe.replaceAll('"', '""')}"`;
  };
  return '\uFEFF' + [keys.map(escape).join(','), ...rows.map(row => keys.map(key => escape(row[key])).join(','))].join('\r\n');
}
export async function summaryPdf(db: Database, range: DateRange) {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF();
  const r = report(db, range);
  doc.setFillColor(23, 24, 26); doc.rect(0, 0, 210, 42, 'F');
  const branded = false;
  doc.setTextColor(243, 239, 229); doc.setFontSize(branded ? 18 : 23); doc.text(db.settings.name, branded ? 78 : 20, 20);
  doc.setFontSize(10); doc.text('BUSINESS SUMMARY', branded ? 78 : 20, 30);
  doc.setFillColor(8, 107, 181); doc.rect(0, 40, 210, 2, 'F');
  doc.setTextColor(35, 47, 45); doc.setFontSize(12);
  doc.text(`Period: ${range.from || 'Beginning'} to ${range.to || dateKey()}`, 20, 56);
  doc.setFontSize(9); doc.text(`Generated ${now()} | Currency: INR`, 20, 65);
  const rows = [
    ['Completed sales (incl. tax)', r.sales], ['Completed invoices', r.invoices.length], ['Payments received in period', r.received],
    ['Remaining payments on selected invoices', r.remainingPayment], ['Expenses in period', r.spent], ['Tax collected (demo)', r.tax],
    ['Historical cost of goods sold', r.cost], ['Estimated profit', r.profit],
    ['Current stock units (active products)', db.products.filter(p => isInventoryProduct(p) && !p.archived).reduce((s, p) => s + p.stock, 0)],
    ['Current stock value at purchase cost', db.products.filter(p => isInventoryProduct(p) && !p.archived).reduce((s, p) => s + p.cost * p.stock, 0)]
  ] as const;
  rows.forEach(([label, value], i) => {
    const y = 83 + i * 12;
    if (i % 2 === 0) { doc.setFillColor(242, 246, 244); doc.rect(18, y - 7, 174, 12, 'F'); }
    doc.setFontSize(10); doc.text(label, 22, y); doc.text(new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(value), 186, y, { align: 'right' });
  });
  doc.setFontSize(9);
  doc.text(doc.splitTextToSize('Estimated profit = sales excluding tax - historical item purchase costs - recorded expenses. Services have zero recorded direct cost. Product-related expenses may overlap inventory costs; reconcile before accounting use. This is a business estimate, not certified accounts or a GST filing.', 170), 20, 218);
  doc.text(doc.splitTextToSize('Payments are grouped by receipt date. Remaining payments reflect payments recorded up to export time. Inventory figures are current, not historical closing stock. All seeded records are fictional.', 170), 20, 246);
  return doc.output('blob');
}
export function backupPayload(db: Database, range: DateRange, category: ExportCategory) {
  if (!validRange(range)) throw new Error('The end date must be on or after the start date.');
  const complete = category === 'All available records' && !range.from && !range.to;
  if (complete) return { metadata: { application: 'Patel Optics', schemaVersion: 1, exportedAt: now(), complete: true, pendingDeviceOperations: db.localPending || 0, scope: 'Full workspace snapshot', warning: 'Contains private customer and prescription data. Keep this downloaded copy safe.' }, database: portableDatabase(db) };
  const movements = ['All available records', 'Inventory', 'Bills & sales'].includes(category) ? db.movements.filter(m => inRange(m.date, range)) : [];
  const periodPayments = ['All available records', 'Payments'].includes(category) ? db.payments.filter(p => inRange(p.date, range)) : [];
  const invoiceIds = new Set([
    ...(['All available records', 'Bills & sales'].includes(category) ? db.invoices.filter(i => inRange(i.finalizedAt || i.createdAt, range)).map(i => i.id) : []),
    ...periodPayments.map(p => p.invoiceId),
    ...movements.flatMap(m => m.invoiceId ? [m.invoiceId] : [])
  ]);
  const invoices = db.invoices.filter(i => invoiceIds.has(i.id));
  // Related master records and payment histories remain intact in a scoped relational export.
  return {
    metadata: { application: 'Patel Optics', schemaVersion: 1, exportedAt: now(), complete: false, range, category, scope: 'Scoped relational export; not a full restoration backup', masterData: 'Current products and customers included to retain references' },
    records: { settings: db.settings, products: db.products, customers: db.customers,
      invoices,
      payments: db.payments.filter(p => invoiceIds.has(p.invoiceId)),
      prescriptions: db.prescriptions.filter(p => ['All available records', 'Prescriptions'].includes(category) && inRange(p.date, range) || invoices.some(i => i.prescriptionId === p.id)),
      expenses: ['All available records', 'Expenses'].includes(category) ? db.expenses.filter(e => inRange(e.date, range)) : [],
      movements
    }
  };
}
export async function generateExport(db: Database, range: DateRange, category: ExportCategory, format: ExportFormat): Promise<ExportFile> {
  if (!validRange(range)) throw new Error('The end date must be on or after the start date.');
  if (!exportCategories.includes(category) || !allowedFormats(category).includes(format)) throw new Error('Choose a supported export category and format. PDF summary is available only for all records.');
  const base = `Patel-Optics-${category.replaceAll(' ', '-').replace('&', 'and')}-${dateKey()}`;
  if (format === 'JSON') return { filename: `${base}.json`, blob: new Blob([JSON.stringify(backupPayload(db, range, category), null, 2)], { type: 'application/json' }) };
  if (format === 'ZIP') {
    const { default: JSZip } = await import('jszip');
    const zip = new JSZip();
    const payload = backupPayload(db, range, category);
    zip.file('data.json', JSON.stringify(payload, null, 2));
    zip.file('README.txt', `Patel Optics data export\nGenerated: ${now()}\nFull snapshot: ${payload.metadata.complete}\nSchema version: 1\n${payload.metadata.complete ? 'Preserves record IDs, relationships, invoice snapshots, payments, stock ledger, settings, and metadata. Backup & storage offers reviewed add-only JSON/ZIP import: existing records and settings are not overwritten. Imports save in groups of 200, with a 100 MB file limit. Use Device recovery & full restore to replace the complete workspace.' : 'Scoped export. Do not use as a complete database restore.'}\nA local download is not a verified external recovery copy. Protect private customer records.\n`);
    return { filename: `${base}.zip`, blob: await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' }) };
  }
  if (format === 'PDF summary') return { filename: `${base}.pdf`, blob: await summaryPdf(db, range) };
  const all = datasetRows(db, range);
  const sheets = Object.fromEntries(categorySheets[category].map(name => [name, all[name]]));
  if (format === 'Excel') return { filename: `${base}.xlsx`, blob: await workbookBlob(sheets) };
  const entries = Object.entries(sheets);
  if (entries.length === 1) return { filename: `${base}.csv`, blob: new Blob([csvText(entries[0][1])], { type: 'text/csv;charset=utf-8' }) };
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  entries.forEach(([name, rows]) => zip.file(`${name}.csv`, csvText(rows)));
  return { filename: `${base}-CSV.zip`, blob: await zip.generateAsync({ type: 'blob' }) };
}
export const caCategories = ['Sales invoices', 'Expenses', 'Payments and dues', 'Stock movements', 'Business summary'] as const;
export async function generateCA(db: Database, range: DateRange, selected: string[]): Promise<ExportFile> {
  if (!validRange(range) || !range.from || !range.to) throw new Error('Choose a valid start and end date.');
  if (!selected.length) throw new Error('Select at least one report.');
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  const rows = datasetRows(db, range);
  if (selected.includes('Sales invoices')) zip.file('Sales_Invoices.xlsx', await (await workbookBlob({ Invoices: rows.Sales_Invoices, Line_Items: rows.Invoice_Items })).arrayBuffer());
  if (selected.includes('Expenses')) zip.file('Expenses.xlsx', await (await workbookBlob({ Expenses: rows.Expenses })).arrayBuffer());
  if (selected.includes('Payments and dues')) zip.file('Payments_and_Dues.xlsx', await (await workbookBlob({ Payments: rows.Payments, Invoice_Balances: rows.Sales_Invoices.filter(row => row.Status === 'final') })).arrayBuffer());
  if (selected.includes('Stock movements')) zip.file('Stock_Movements.xlsx', await (await workbookBlob({ Movements: rows.Stock_Movements, Current_Stock: rows.Inventory })).arrayBuffer());
  if (selected.includes('Business summary')) zip.file('Business_Summary.pdf', await (await summaryPdf(db, range)).arrayBuffer());
  zip.file('READ_ME.txt', `Patel Optics accountant export\nPeriod: ${range.from} to ${range.to}\nGenerated: ${now()}\nCurrency: INR\nOnly recorded datasets are included. Purchase records are not implemented. Stock and invoice balances are current at export time. Review draft status before using sales data. Estimated profit is sales excluding tax less historical cost of goods sold less recorded expenses. Reconcile possible product expense/stock cost overlap. This is not a statutory audit or GST filing.\n`);
  return { filename: `Patel-Optics-CA-Export-${range.from}-to-${range.to}.zip`, blob: await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' }) };
}
