import { prepareInvoicePrint } from './invoicePrint';

export function billPdfName(number: string) {
  return `PatelOptics_${number.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 100) || 'Bill'}.pdf`;
}

export function pdfPageRanges(height: number, pageHeight: number, breaks: number[]) {
  const ranges: { start: number; height: number }[] = [];
  const candidates = [...new Set(breaks.map(Math.ceil))].sort((a, b) => a - b);
  for (let start = 0; start < height;) {
    const limit = Math.min(height, start + pageHeight);
    const safe = candidates.filter(point => point > start + pageHeight * .35 && point <= limit);
    const end = limit === height ? height : safe.at(-1) || limit;
    ranges.push({ start, height: end - start }); start = end;
  }
  return ranges;
}

/** Render the existing invoice, including shaped Gujarati text, as A4 PDF pages. */
export async function createBillPdf(root: HTMLElement, number: string): Promise<File> {
  await prepareInvoicePrint(root);
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas'), import('jspdf')]);
  const width = Math.ceil(root.getBoundingClientRect().width), height = Math.ceil(root.scrollHeight);
  if (!width || !height || height > 100000) throw new Error('This bill is too large to prepare here. Use Print / save PDF instead.');
  const top = root.getBoundingClientRect().top;
  const breaks = Array.from(root.querySelectorAll('.optical-invoice-header,.optical-customer,.optical-items tr,.optical-settlement,.optical-terms h2,.optical-terms li,.optical-thanks,.invoice-print-notice'))
    .map(element => element.getBoundingClientRect().bottom - top);
  const ranges = pdfPageRanges(height, Math.floor(width * 277 / 190), breaks);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  doc.setProperties({ title: `Invoice ${number}`, creator: 'Patel Optics' });
  for (const [index, range] of ranges.entries()) {
    const canvas = await html2canvas(root, { backgroundColor: '#ffffff', scale: 2, useCORS: true, logging: false,
      width, height: range.height, y: range.start, windowWidth: 1200, windowHeight: 1200 });
    if (index) doc.addPage();
    doc.addImage(canvas, 'PNG', 10, 10, 190, range.height * 190 / width, undefined, 'FAST');
    doc.setFontSize(8); doc.setTextColor(90);
    doc.text(`${index + 1} / ${ranges.length}`, 200, 292, { align: 'right' });
    canvas.width = 0; canvas.height = 0;
  }
  return new File([doc.output('blob')], billPdfName(number), { type: 'application/pdf' });
}

export function canShareBillPdf(file: File) {
  try { return typeof navigator.share === 'function' && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] }); }
  catch { return false; }
}

export function downloadBillPdf(file: File) {
  const url = URL.createObjectURL(file), anchor = document.createElement('a');
  anchor.href = url; anchor.download = file.name; anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
