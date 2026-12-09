import type { BillItem, Database, Invoice, LensOrder, PaymentMethod, Product, ShopSettings } from '../types';
import { calculate } from '../services/calculations';
import { dateKey, daysAgo, now } from '../utils/format';

export const defaultSettings: ShopSettings = {
  name: 'Patel Optics - Demo', owner: 'Demo Shop Team',
  address: '12 Sample Arcade, Demo City, Gujarat (fictional address)',
  phone: '0000000000', email: 'hello@patel-optics-demo.example.com', gstin: '', logo: '',
  invoicePrefix: 'DEMO', taxEnabled: false, taxRate: 0, paymentMethod: 'UPI',
  footer: 'Portfolio demonstration • Fictional sample bill • No actual sale or payment.',
  appearanceDefaultVersion: 2, theme: 'sunlit-cobalt', compact: true, notifications: true, scanBeep: true,
  bookingStaff: ['Asha Demo', 'Ravi Demo', 'Mira Demo'],
  orderStaff: ['Asha Demo', 'Ravi Demo', 'Mira Demo'],
  orderSuppliers: ['Sample Lens Lab', 'Clearview Demo Supplies'],
  orderFitters: ['Demo Fitting Team'], orderOpeningHours: 'Monday–Saturday, 10 AM–8 PM (sample)',
  orderBrands: ['Lumora Demo', 'VistaCraft Demo', 'ClearNest Demo'],
  orderFrameTypes: ['Full rim', 'Half rim', 'Rimless'],
};
const firstNames = ['Aarav', 'Diya', 'Rohan', 'Anaya', 'Kabir', 'Meera', 'Vivaan', 'Isha', 'Arjun', 'Tara', 'Reyansh', 'Kavya', 'Dev', 'Naina', 'Neil', 'Riya'];
const surnames = ['Shah', 'Mehta', 'Desai', 'Joshi', 'Trivedi', 'Rao', 'Soni', 'Verma'];
const categoryNames = ['Frames', 'Lenses', 'Sunglasses', 'Contact Lenses', 'Accessories'];
const productNames = [
  ['Everyday Round', 'Metro Rectangle', 'Feather Rimless', 'Studio Square', 'Contour Cat Eye', 'Classic Browline', 'Kids Flex', 'Air Titanium', 'Urban Oval', 'Heritage Acetate', 'Active Sport', 'Minimal Half Rim'],
  ['Blue Filter', 'Single Vision', 'Progressive Comfort', 'Office Digital', 'Ultra Thin', 'Anti Glare', 'Photo Adaptive', 'Reading Plus', 'Drive Clear', 'Screen Guard', 'Wide Vision', 'Easy Focus'],
  ['Classic Aviator', 'Coastal Wayfarer', 'Urban Polarized', 'Sun Shield', 'Sport Wrap', 'Weekend Square', 'Travel Pilot', 'Retro Round', 'Summer Cat Eye', 'Mountain Guard', 'Ocean Mirror', 'City Gradient'],
  ['Daily Soft 10 Pack', 'Monthly Comfort Pair', 'Daily Soft 30 Pack', 'Hydra Monthly 3 Pack', 'Active Daily 10 Pack', 'Silk Monthly Pair', 'Clear Daily 30 Pack', 'Fresh Monthly 3 Pack', 'Aqua Daily 10 Pack', 'Pure Monthly Pair', 'Flex Daily 30 Pack', 'Breeze Monthly 3 Pack'],
  ['Lens Cleaner', 'Microfibre Kit', 'Premium Hard Case', 'Travel Pouch', 'Contact Solution', 'Lens Holder', 'Anti Fog Cloth', 'Sports Cord', 'Repair Kit', 'Care Bundle', 'Display Stand', 'Cleaning Spray'],
];
const brands = ['Lumora Demo', 'VistaCraft Demo', 'ClearNest Demo', 'AquaSight Demo', 'OptiCare Demo'];
const methods: PaymentMethod[] = ['UPI', 'Cash', 'Card', 'Online', 'UPI'];
export const DEMO_SALES_TOTAL = 800_000;
export const DEMO_HISTORY_DAYS = 112;

export function createSeed(): Database {
  const seededAt = now(), currentTime = Date.parse(seededAt);
  const timestamp = (age: number, index = 0) => {
    const start = Date.parse(`${dateKey(daysAgo(age))}T00:00:00+05:30`);
    // Keep every sample record at or before the current moment, including morning visits.
    return new Date(Math.min(start + (10 * 60 + index % 450) * 60_000, currentTime)).toISOString();
  };
  const db: Database = {
    schemaVersion: 1, revision: 0, seededAt,
    settings: { ...structuredClone(defaultSettings), skuSequence: 60, skuSeries: { prefix: 'P', next: 61, digits: 7 } },
    products: Array.from({ length: 60 }, (_, i): Product => {
      const group = Math.floor(i / 12), variant = i % 12;
      const price = [1200 + variant * 100, 2400 + variant * 100, 3000 + variant * 150, 1000 + variant * 100, 150 + variant * 25][group];
      return {
        id: `demo-product-${i + 1}`, name: productNames[group][variant], brand: brands[group],
        category: categoryNames[group], cost: Math.round(price * 0.4), price,
        stock: i % 17 === 0 ? 0 : i % 11 === 0 ? 2 : 8 + i % 24, minStock: 4,
        sku: 'P' + String(i + 1).padStart(7, '0'), skuEditable: true,
        description: 'Fictional portfolio catalog item. No association with an actual brand or supplier.',
        archived: i === 59, createdAt: timestamp(130),
      };
    }),
    customers: Array.from({ length: 128 }, (_, i) => ({
      id: `demo-customer-${i + 1}`, firstName: firstNames[i % 16], lastName: surnames[Math.floor(i / 16)],
      name: `${firstNames[i % 16]} ${surnames[Math.floor(i / 16)]}`,
      phone: '00000' + String(i + 1).padStart(5, '0'),
      email: `customer${i + 1}@example.com`, city: ['Demo City', 'Sample Town', 'Example Nagar', 'Model Village'][i % 4],
      notes: 'Invented demo person. Placeholder phone cannot be used for contacting. No real customer information.',
      createdAt: timestamp(125),
    })),
    invoices: [], payments: [], prescriptions: [], movements: [], expenses: [], backups: [],
  };
  for (let i = 0; i < 96; i++) {
    const at = timestamp(115 - Math.floor(i * 109 / 95), i);
    db.prescriptions.push({
      id: `demo-rx-${i + 1}`, customerId: db.customers[i].id, date: dateKey(at), createdAt: at,
      right: { sph: String(-0.5 - i % 6 * 0.25), cyl: '-0.25', axis: String(80 + i % 20), add: i % 3 === 0 ? '+1.00' : '', va: '6/6', pd: '31' },
      left: { sph: String(-0.75 - i % 5 * 0.25), cyl: '-0.50', axis: String(85 + i % 15), add: i % 3 === 0 ? '+1.00' : '', va: '6/6', pd: '31' },
      pd: '62', notes: 'Fictional prescription for interface demonstration only.',
    });
  }
  const line = (product: Product, id: string, kind: BillItem['kind'], price = product.price, quantity = 1): BillItem => ({
    id, productId: product.id, name: `${product.brand} ${product.name}`, sku: product.sku,
    price, quantity, cost: product.cost, discount: 0, taxRate: 0, kind,
  });
  const makeOrder = (status: LensOrder['status'], at: string): LensOrder => ({
    brandType: 'ClearNest Demo', frameType: 'Full rim', orderBy: 'Asha Demo', status, updatedAt: at,
    left: { productType: 'Single vision', size: '52', index: '1.56', supplier: 'Sample Lens Lab', fitterName: 'Demo Fitting Team' },
    right: { productType: 'Single vision', size: '52', index: '1.56', supplier: 'Sample Lens Lab', fitterName: 'Demo Fitting Team' },
    ...(status !== 'pending' ? { processingAt: at } : {}),
    ...(['arrived', 'delivered'].includes(status) ? { arrivedAt: at } : {}),
    ...(status === 'delivered' ? { deliveredAt: at } : {}),
  });
  // 32 cycles with totals 3200 + 4100 + 5000 + 5900 + 6800 = exactly Rs 8,00,000.
  for (let i = 0; i < 160; i++) {
    const age = Math.floor((159 - i) * 111 / 159), at = timestamp(age, i * 17);
    const customer = db.customers[i % db.customers.length], total = 3200 + i % 5 * 900;
    const discount = i % 3 * 100, accessory = db.products[48 + i % 11];
    let items: BillItem[];
    if (i % 5 === 0 || i % 13 === 0) {
      const contact = i % 13 === 0, product = db.products[(contact ? 36 : 24) + i % 12], quantity = contact ? 2 : 1;
      items = [line(product, `demo-line-${i}-1`, 'item', (total - 200 + discount) / quantity, quantity), line(accessory, `demo-line-${i}-2`, 'item', 200)];
    } else {
      const frame = db.products[i % 12], lens = db.products[12 + i * 5 % 12];
      const frameLine = line(frame, `demo-line-${i}-1`, 'frame');
      items = [frameLine, { ...line(lens, `demo-line-${i}-2`, 'lens', total - frame.price - 200 + discount), parentFrameId: frameLine.id, lensCategory: 'Single vision' }, line(accessory, `demo-line-${i}-3`, 'item', 200)];
    }
    const pricing = { discountMode: 'amount' as const, discountValue: discount, gstEnabled: false, gstRate: 0 };
    const rx = db.prescriptions.find(row => row.customerId === customer.id && row.createdAt <= at);
    const hasLens = items.some(item => item.kind === 'lens');
    const status: LensOrder['status'] = age > 12 ? 'delivered' : (['pending', 'process', 'arrived', 'delivered'] as const)[i % 4];
    const delivery = dateKey(new Date(Math.min(Date.parse(at) + 3 * 86400000, currentTime)));
    const invoice: Invoice = {
      id: `demo-invoice-${i + 1}`, number: `DEMO-${dateKey(at).slice(0, 4)}-${String(i + 1).padStart(4, '0')}`,
      status: 'final', numberPending: false, editVersion: 0, revisions: [],
      customerId: customer.id, customerName: customer.name, customerPhone: customer.phone,
      accountCustomerId: customer.id, accountCustomerName: customer.name, city: customer.city,
      bookBy: defaultSettings.bookingStaff![i % 3], reference: 'Portfolio sample',
      items, pricing, totals: calculate(items, pricing), createdAt: at, finalizedAt: at,
      notes: 'Fictional portfolio sale. No actual money was collected.', pendingPaid: 0, method: methods[i % methods.length],
      shop: structuredClone(db.settings), ...(rx ? { prescriptionId: rx.id } : {}),
      ...(hasLens ? { deliveryDate: delivery, frameOrders: { [items[0].id]: { ...makeOrder(status, at), ...(rx ? { prescription: structuredClone(rx) } : {}) } } } : { noDeliveryDate: true }),
    };
    const paid = i % 11 === 0 ? 0 : i % 7 === 0 ? Math.round(total * 0.5) : total;
    invoice.paymentMode = paid === 0 ? 'unpaid' : paid < total ? 'partial' : 'full';
    db.invoices.push(invoice);
    if (paid) db.payments.push({ id: `demo-payment-${i + 1}`, invoiceId: invoice.id, amount: paid, method: invoice.method, date: at });
  }
  for (let i = 0; i < 8; i++) {
    const customer = db.customers[110 + i], at = timestamp(i % 5, i);
    const frame = line(db.products[i], `demo-order-line-${i}-1`, 'frame');
    const items = [frame, { ...line(db.products[12 + i], `demo-order-line-${i}-2`, 'lens'), parentFrameId: frame.id, lensCategory: 'Single vision' }];
    const orderReference = `ORD-DEMO-${String(i + 1).padStart(4, '0')}`;
    db.invoices.push({
      id: `demo-order-${i + 1}`, number: `DRAFT-${dateKey(at).slice(0, 4)}-DEMO-${i + 1}`,
      status: 'draft', orderOnly: true, orderReference, orderItemIds: [frame.id],
      customerId: customer.id, customerName: customer.name, customerPhone: customer.phone, city: customer.city,
      bookBy: 'Mira Demo', items, totals: calculate(items), createdAt: at, notes: 'Fictional unbilled supplier order.',
      pendingPaid: 0, method: 'UPI', deliveryDate: dateKey(),
      frameOrders: { [frame.id]: makeOrder((['pending', 'process', 'arrived'] as const)[i % 3], at) },
    });
  }
  for (const product of db.products) {
    const sales = db.invoices.filter(invoice => invoice.status === 'final').flatMap(invoice => invoice.items.filter(item => item.productId === product.id).map(item => ({ invoice, item })));
    let balance = product.stock + sales.reduce((sum, sale) => sum + sale.item.quantity, 0);
    db.movements.push({ id: `demo-opening-${product.id}`, productId: product.id, type: 'Opening', quantity: balance, balance, date: product.createdAt, note: 'Fictional opening inventory' });
    for (const { invoice, item } of sales) {
      balance -= item.quantity;
      db.movements.push({ id: `demo-sale-${item.id}`, productId: product.id, type: 'Sale', quantity: -item.quantity, balance, date: invoice.createdAt, note: invoice.number, invoiceId: invoice.id });
    }
  }
  const expenseKinds = ['Rent', 'Electricity', 'Product related', 'Maintenance', 'Other'] as const;
  for (let i = 0; i < 30; i++) {
    const at = timestamp(110 - Math.floor(i * 110 / 29));
    db.expenses.push({ id: `demo-expense-${i + 1}`, date: dateKey(at), category: expenseKinds[i % 5],
      amount: [12000, 1850, 2350, 650, 420][i % 5], method: methods[i % 5],
      note: ['Sample shop rent', 'Sample electricity', 'Sample packing supplies', 'Sample equipment service', 'Sample stationery'][i % 5] + ' (fictional)' });
  }
  const years = [...new Set(db.invoices.filter(row => row.status === 'final').map(row => dateKey(row.createdAt).slice(0, 4)))];
  db.settings.billSeries = Object.fromEntries(years.map(year => [year, { prefix: `DEMO-${year}-`, next: 161, digits: 4 }]));
  db.settings.invoiceSequences = Object.fromEntries(years.map(year => [year, 160]));
  return db;
}
