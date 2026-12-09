import { useMemo, useState } from 'react';
import { Circle, Glasses, Package, Plus, Search, Sun } from 'lucide-react';
import type { BillItem, Product } from '../types';
import { money } from '../utils/format';
import { isInventoryProduct } from '../services/inventoryPolicy';

export default function BillingCatalog({ products, items, availableStock, onAdd }: {
  products: Product[]; items: BillItem[]; availableStock: (id: string) => number; onAdd: (product: Product) => boolean;
}) {
  const [category, setCategory] = useState<string | null>(null), [query, setQuery] = useState('');
  const active = useMemo(() => products.filter(p => !p.archived && isInventoryProduct(p)), [products]);
  const categories = [null, ...new Set(['Frames', 'Lenses', 'Contact Lenses', 'Sunglasses', ...active.map(p => p.category)])];
  const filtered = active.filter(p => (category === null || p.category === category) && `${p.name} ${p.brand} ${p.sku}`.toLowerCase().includes(query.trim().toLowerCase()));
  return <details className="billing-catalog"><summary><Package size={16} />Browse products<span>Choose by category</span></summary>
    <div className="catalog-body"><div className="catalog-categories" role="group" aria-label="Product categories">{categories.map(value => <button type="button" key={value === null ? 'all-products' : `category-${value}`} aria-pressed={category === value} onClick={() => setCategory(value)}>{value === null ? 'All products' : value === 'Contact Lenses' ? 'Contact' : value}</button>)}</div>
      <label className="catalog-search"><Search size={16} aria-hidden="true" /><input type="search" aria-label="Find a billing product" placeholder="Name, brand or SKU" value={query} onChange={event => setQuery(event.target.value)} /></label>
      <div className="catalog-products">{filtered.slice(0, 40).map(product => {
        const remaining = availableStock(product.id) - items.filter(item => item.productId === product.id).reduce((sum, item) => sum + item.quantity, 0);
        const kind = product.category.toLowerCase();
        const Icon = kind === 'frames' ? Glasses : kind === 'sunglasses' ? Sun : kind.includes('lens') ? Circle : Package;
        return <button type="button" className="catalog-product" key={product.id} disabled={remaining <= 0} aria-label={`Add ${product.name} to bill`} onClick={() => onAdd(product)}>
          <span className="catalog-icon" data-category={kind}><Icon size={21} /></span><span className="catalog-product-name"><strong>{product.name}</strong><small>{product.brand} · {product.sku}</small><small>{remaining > 0 ? `${remaining} available` : 'Out of stock'}</small></span><span className="catalog-price">{money(product.price)}<Plus size={16} aria-hidden="true" /></span>
        </button>;
      })}</div>{!filtered.length && <p className="form-note" role="status">No matching products. Try another category or search.</p>}{filtered.length > 40 && <p className="form-note">Showing 40 of {filtered.length} products. Search to narrow the list.</p>}
    </div>
  </details>;
}
