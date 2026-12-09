export const categories = ['Frames', 'Lenses', 'Sunglasses', 'Contact Lenses', 'Accessories'] as const;
export type Category = string;
export type PaymentMethod = 'Cash' | 'Online' | 'UPI' | 'Card' | 'Other';
export const paymentMethods: PaymentMethod[] = ['Cash', 'Online', 'UPI', 'Card', 'Other'];
export interface Product {
  skuPending?: boolean; skuEditable?: boolean;
  skuAliases?: string[];
  id: string; name: string; sku: string; brand: string; category: Category;
  cost: number; price: number; stock: number; minStock: number; description: string;
  archived: boolean; createdAt: string;
}
export interface Customer {
  firstName?: string; middleName?: string; lastName?: string; city?: string; country?: string; countryCode?: string;
  id: string; name: string; phone: string; email: string; notes: string; createdAt: string;
}
export interface Eye { sph: string; cyl: string; axis: string; add: string; va: string; pd?: string }
export interface Prescription {
  id: string; customerId: string; date: string; right: Eye; left: Eye;
  pd: string; notes: string; createdAt: string;
}
export interface BillItem {
  notes?: string;
  kind?: 'frame' | 'lens' | 'item' | 'service'; parentFrameId?: string; lensCategory?: string;
  originalSku?: string;
  id: string; productId?: string; name: string; sku: string; quantity: number;
  price: number; cost: number; discount: number; discountType?: 'percent' | 'amount'; discountAmount?: number; taxRate: number;
}
export interface Totals { subtotal: number; discount: number; tax: number; total: number; cost: number }
export interface ShopSettings {
  orderSuppliers?: string[]; orderFitters?: string[]; productCategories?: string[];
  hiddenSuggestions?: Record<string, string[]>;
  appearanceDefaultVersion?: number;
  orderStaff?: string[]; orderOpeningHours?: string; orderReviewUrl?: string;
  orderArrivedTemplate?: string; orderDeliveredTemplate?: string;
  billMessageTemplate?: string; paymentReminderTemplate?: string;
  orderBrands?: string[]; orderFrameTypes?: string[];
  bookingStaff?: string[]; invoiceSequences?: Record<string, number>; skuSequence?: number;
  billSeries?: Record<string, { prefix: string; next: number; digits?: number }>;
  skuSeries?: { prefix: string; next: number; digits: number };
  scanBeep?: boolean;
  name: string; owner: string; address: string; phone: string; email: string; gstin: string; logo: string;
  invoicePrefix: string; taxEnabled: boolean; taxRate: number; paymentMethod: PaymentMethod;
  footer: string; theme: 'light' | 'dark' | 'system' | 'patel-optics-light' | 'patel-optics-dark' | 'patel-optics-auto' | 'ocean' | 'forest' | 'sand' | 'plum' | 'cobalt-mono' | 'sunlit-cobalt' | 'graphite-signal' | 'ink-ivory' | 'midnight-ice' | 'pearl-indigo' | 'velvet-indigo' | 'rose-quartz' | 'obsidian-rose' | 'sage-studio' | 'pine-night' | 'warm-copper' | 'copper-noir'; compact: boolean; notifications: boolean;
}
export interface Invoice {
  /** Supplier request stored with bills for existing offline/export compatibility. No sale until finalized. */
  orderOnly?: boolean; orderReference?: string; orderItemIds?: string[]; orderCancelledAt?: string;
  numberPending?: boolean; numberAliases?: string[]; editVersion?: number;
  revisions?: BillRevision[]; frameOrders?: Record<string, LensOrder>; orderChangedAt?: string; orderReviewRequired?: boolean;
  order?: LensOrder;
  methodDetails?: string;
  paymentMode?: 'full' | 'partial' | 'unpaid';
  accountCustomerId?: string; accountCustomerName?: string; accountName?: string; bookBy?: string; reference?: string; city?: string;
  deliveryDate?: string; noDeliveryDate?: boolean; pricing?: BillPricing;
  id: string; number: string; status: 'draft' | 'final'; customerId?: string;
  customerName: string; customerPhone: string; prescriptionId?: string;
  items: BillItem[]; totals: Totals; createdAt: string; finalizedAt?: string;
  notes: string; pendingPaid: number; method: PaymentMethod; shop?: ShopSettings;
}
export interface BillRevision {
  id: string; at: string; reason: string; by: string;
  previous: Omit<Invoice, 'revisions' | 'shop'>;
}
export type OrderStatus = 'pending' | 'process' | 'arrived' | 'delivered';
export interface OrderEyeDetails { productType: string; size: string; index: string; supplier: string; fitterName: string }
export interface LensOrder {
  brandType: string; frameType: string; orderBy: string;
  left: OrderEyeDetails; right: OrderEyeDetails; status: OrderStatus;
  updatedAt: string; processingAt?: string; arrivedAt?: string; deliveredAt?: string;
  prescription?: Prescription;
}
export interface BillPricing { discountMode: 'percent' | 'amount'; discountValue: number; gstEnabled: boolean; gstRate: number }
export interface Payment { id: string; invoiceId: string; amount: number; method: PaymentMethod; date: string; kind?: 'refund'; voidedAt?: string; voidReason?: string; replacesId?: string }
export interface StockMovement {
  id: string; productId: string; type: 'Opening' | 'Restock' | 'Adjustment' | 'Sale';
  quantity: number; balance: number; date: string; note: string; invoiceId?: string;
}
export const expenseCategories = ['Rent', 'Electricity', 'Product related', 'Maintenance', 'Other'] as const;
export interface Expense {
  id: string; date: string; category: typeof expenseCategories[number]; amount: number;
  note: string; method: PaymentMethod;
}
export interface BackupRecord {
  id: string; date: string; filename: string; format: string; size: number; scope: string;
}
export interface Database {
  /** Device-only count for labeling exports containing unconfirmed cloud writes. */
  localPending?: number;
  /** Device-only reservations; never included in a portable backup or cloud metadata. */
  localNumbers?: { bills: Record<string, NumberBlock>; products?: NumberBlock };
  mode?: 'live';
  schemaVersion: 1; revision: number; seededAt: string;
  products: Product[]; customers: Customer[]; prescriptions: Prescription[];
  invoices: Invoice[]; payments: Payment[]; movements: StockMovement[];
  expenses: Expense[]; backups: BackupRecord[]; settings: ShopSettings;
}
export interface NumberBlock { next: number; end: number; following?: NumberBlock }
export interface DateRange { from: string; to: string }
