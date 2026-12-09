import { useLayoutEffect, useRef, type CSSProperties } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import JsBarcode from 'jsbarcode';
import { ArrowLeft, Printer } from 'lucide-react';
import { useDatabase } from '../store';
import { money } from '../utils/format';
import { Button, Empty } from '../components/ui';
import EyewearTag from '../components/EyewearTag';
import { readLabelSettings, labelPageHeight, skuFontSize, isTagTemplate, patelOpticsLabelName } from '../services/labelSettings';
import { labelBatchParams, readLabelBatch, resolveLabelBatch } from '../services/labelBatch';

function BarcodeImage({ value }: { value: string }) {
  const ref = useRef<SVGSVGElement>(null);
  useLayoutEffect(() => { if (ref.current) JsBarcode(ref.current, value, { format: 'CODE128', displayValue: false, width: 2, height: 36, margin: 0 }); }, [value]);
  return <svg ref={ref} role="img" aria-label={`Barcode for ${value}`} preserveAspectRatio="none" />;
}
export default function LabelPrint() {
  const db = useDatabase();
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const settings = readLabelSettings(params);
  const { width, height, template, printable, offsetX, offsetY, gap, feedMode, qrSize, guides, tailSide } = settings;
  const tag = isTagTemplate(template); const patel = template === 'patel-optics-v1';
  let batch: ReturnType<typeof readLabelBatch> = [], rows: ReturnType<typeof resolveLabelBatch> = [], error = '';
  try { batch = readLabelBatch(params, id); rows = resolveLabelBatch(db.products, batch, template); }
  catch (cause) { error = (cause as Error).message; }
  const from = typeof location.state?.from === 'string' && /^\/barcode-labels(?:\?|$)/.test(location.state.from) ? location.state.from : `/barcode-labels?${labelBatchParams(settings, batch)}`;
  if (error) return <Empty title="Labels unavailable" description={error} action={<Button onClick={() => navigate(from)}>Review selection</Button>} />;
  const count = rows.reduce((sum, row) => sum + row.quantity, 0);
  const labels = rows.flatMap(row => Array.from({ length: row.quantity }, (_, copy) => ({ product: row.product, key: `${row.product.id}-${copy}` })));
  const print = () => window.print();
  return <div className="label-print-page"><style>{`@media print { @page { size: ${width}mm ${labelPageHeight(settings)}mm; margin: 0; } }`}</style><div className="label-print-toolbar no-print"><div><strong>{patel ? `${patelOpticsLabelName} preview` : tag ? 'Spectacle tag preview' : 'Label preview'}</strong><p>{rows.length} product(s) · {count} label(s) · {width} × {height} mm · Gap {gap} mm · Feed pitch {height + gap} mm · {feedMode === 'driver' ? 'Gap sensor' : 'Continuous feed'}.</p><small>{tag ? `QR encodes SKU only. ${width - printable} mm ${tailSide}-side tail stays blank. Use die-cut tag stock and a 2D scanner.` : 'Print one test label first and check that your scanner reads it.'}</small><p className="form-note">Set printer Copies to 1. Product quantities are already included in this print job.</p><details className="label-print-summary"><summary>Products in this print job</summary><ul>{rows.map(row => <li key={row.product.id}>{row.product.name} · {row.product.sku} × {row.quantity}</li>)}</ul></details></div><div><Button variant="secondary" onClick={() => navigate(from)}><ArrowLeft size={17} />Back</Button> <Button onClick={print}><Printer size={17} />Print labels</Button></div></div><div className="label-print-list" style={{ '--label-preview-gap': `${feedMode === 'driver' ? gap : 0}mm` } as CSSProperties}>{labels.map(({ product, key }) => <div className="label-sheet" data-product-id={product.id} style={{ width: `${width}mm`, height: `${labelPageHeight(settings)}mm` }} key={key}><div data-tail-side={tailSide} className={`printed-label ${tag ? 'eyewear-tag' : ''} ${patel ? 'patel-optics-tag' : ''} ${guides ? 'calibration-guides' : ''}`} style={{ width: `${width}mm`, height: `${height}mm`, '--tag-offset-x': `${offsetX}mm`, '--tag-offset-y': `${offsetY}mm`, '--tag-qr-size': `${qrSize}mm` } as CSSProperties}>{tag ? <EyewearTag product={product} printable={printable} patel={patel} shopName={db.settings.name} qrSize={qrSize} /> : <><strong className="printed-name">{product.brand} {product.name}</strong><BarcodeImage value={product.sku} /><span className="printed-sku printed-sku-line" style={{ fontSize: `${skuFontSize(product.sku, width - 4, 8)}pt` }}>{product.sku}</span><strong className="printed-price">{money(product.price)}</strong></>}</div></div>)}</div></div>;
}
