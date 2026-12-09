import { useMemo } from 'react';
import QRCode from 'qrcode';
import type { Product } from '../types';
import { money } from '../utils/format';
import { skuFontSize } from '../services/labelSettings';

export function ProductQr({ sku }: { sku: string }) {
  const { path, size } = useMemo(() => {
    const qr = QRCode.create(sku, { errorCorrectionLevel: 'M' });
    let path = '';
    for (let row = 0; row < qr.modules.size; row++) {
      for (let column = 0; column < qr.modules.size; column++) if (qr.modules.get(row, column)) path += `M${column + 4},${row + 4}h1v1h-1z`;
    }
    return { path, size: qr.modules.size + 8 };
  }, [sku]);
  return <svg className="tag-qr" role="img" aria-label={`QR code for ${sku}`} data-sku={sku} viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges"><rect width={size} height={size} fill="#fff" /><path d={path} fill="#000" /></svg>;
}
export default function EyewearTag({ product, printable, patel = false, shopName = '', qrSize = 9 }: { product: Product; printable: number; patel?: boolean; shopName?: string; qrSize?: number }) {
  const longSku = product.sku.length > 24;
  const textWidth = (printable - qrSize - 4) / 2.25;
  if (patel) return <>
    <div className="tag-print-area" style={{ width: `${printable}mm` }}>
      <div className="tag-identity">
        <strong className="sku-full printed-sku-line" style={{ fontSize: `${skuFontSize(product.sku, textWidth, 7)}pt` }}>{product.sku}</strong>
        <span className="tag-model">{product.name}</span>
      </div>
      <div className="tag-code-panel"><ProductQr sku={product.sku} /></div>
      <div className="tag-details">
        <strong style={{ fontSize: `${skuFontSize(money(product.price), textWidth * 1.25 - 1, 8)}pt` }}>{money(product.price)}</strong>
        <span className="tag-shop-name" style={{ fontSize: `${skuFontSize(shopName, textWidth * 1.25 - 1, 6.5)}pt` }}>{shopName}</span>
      </div>
    </div>
    <div className="tag-tail" aria-hidden="true"><span>Blank fastening tail</span></div>
  </>;
  return <>
    <div className="tag-print-area" style={{ width: `${printable}mm` }}>
      <div className="tag-code-panel"><ProductQr sku={product.sku} /></div>
      <div className="tag-details">
        <strong style={{ fontSize: longSku || money(product.price).length > 10 ? '5.5pt' : '7pt' }}>{money(product.price)}</strong>
        <div className="tag-identity"><strong className="sku-full printed-sku-line" style={{ fontSize: `${skuFontSize(product.sku, printable / 2 - 3)}pt` }}>{product.sku}</strong></div>
        <span className="tag-brand" style={{ fontSize: longSku ? '4.5pt' : '5pt' }}>{product.brand}</span>
        {!longSku && <span className="tag-product-name">{product.name}</span>}
      </div>
    </div>
    <div className="tag-tail" aria-hidden="true"><span>Blank fastening tail</span></div>
  </>;
}
