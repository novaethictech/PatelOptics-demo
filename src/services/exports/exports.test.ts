import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import ExcelJS from 'exceljs';
import { createSeed } from '../../data/seed';
import { backupPayload, caCategories, csvText, generateCA, generateExport } from './index';
import { dateKey, now, periodRange } from '../../utils/format';

describe('usable business exports', () => {
  it('rejects a PDF summary requested for a specific dataset', async () => {
    await expect(generateExport(createSeed(), { from: '', to: '' }, 'Inventory', 'PDF summary')).rejects.toThrow('supported export');
  });
  it('preserves the entire database in a complete JSON backup', async () => {
    const db = createSeed(); const file = await generateExport(db, { from: '', to: '' }, 'All available records', 'JSON');
    const data = JSON.parse(await file.blob.text());
    expect(data.metadata.complete).toBe(true);
    expect(data.database).toEqual(db);
  });
  it('writes a valid ZIP with structured JSON and metadata', async () => {
    const db = createSeed(); const file = await generateExport(db, { from: '', to: '' }, 'All available records', 'ZIP');
    const zip = await JSZip.loadAsync(await file.blob.arrayBuffer());
    const data = JSON.parse(await zip.file('data.json')!.async('text'));
    expect(data.database.invoices).toHaveLength(db.invoices.length);
    expect(zip.file('README.txt')).not.toBeNull();
  });
  it('retains invoice references when a payment relates to an older sale', () => {
    const db = createSeed(); db.payments.push({ id: 'late-payment', invoiceId: db.invoices[0].id, amount: 1, method: 'Cash', date: now() });
    const payload = backupPayload(db, { from: dateKey(), to: dateKey() }, 'Payments');
    expect(payload.metadata.complete).toBe(false);
    expect(payload.records?.invoices.some(i => i.id === db.invoices[0].id)).toBe(true);
    payload.records?.payments.forEach(p => expect(payload.records?.invoices.some(i => i.id === p.invoiceId)).toBe(true));
  });
  it('generates a readable multi-sheet XLSX with real invoice amounts', async () => {
    const db = createSeed(); const file = await generateExport(db, { from: '', to: '' }, 'Bills & sales', 'Excel');
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(await file.blob.arrayBuffer());
    expect(book.worksheets.map(s => s.name)).toEqual(['Sales_Invoices', 'Invoice_Items', 'Orders', 'Order_Eyes']);
    expect(book.worksheets[0].rowCount).toBe(db.invoices.length + 1);
    const totalColumn = (book.worksheets[0].getRow(1).values as ExcelJS.CellValue[]).indexOf('Total');
    expect(book.worksheets[0].getCell(2, totalColumn).value).toBe(db.invoices[0].totals.total);
  }, 15000);
  it('escapes CSV cells that could be interpreted as formulas', () => {
    const csv = csvText([{ Name: '=DANGEROUS()', Note: 'has "quotes", and commas', Amount: 250 }]);
    expect(csv).toContain("\"'=DANGEROUS()\"");
    expect(csv).toContain('"has ""quotes"", and commas"');
  });
  it('packages genuine accountant workbooks and a PDF summary without invented purchases', async () => {
    const file = await generateCA(createSeed(), periodRange('This month'), [...caCategories]);
    const zip = await JSZip.loadAsync(await file.blob.arrayBuffer());
    expect(Object.keys(zip.files).sort()).toEqual(['Business_Summary.pdf', 'Expenses.xlsx', 'Payments_and_Dues.xlsx', 'READ_ME.txt', 'Sales_Invoices.xlsx', 'Stock_Movements.xlsx']);
    const pdf = await zip.file('Business_Summary.pdf')!.async('text');
    expect(pdf.startsWith('%PDF')).toBe(true);
  });
});
