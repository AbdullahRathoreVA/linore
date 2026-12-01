// Shared data shapes. Money is always an integer in minor units (cents).
// Length is always an integer in centimetres; for unit 'piece' the same
// fields count pieces.

export type Lang = 'fr' | 'en' | 'es' | 'de' | 'it' | 'ar';
export type L10n = Partial<Record<Lang, string>>;
export type Unit = 'm' | 'piece';
export type Opacity = 'opaque' | 'semi' | 'sheer';
export type Direction = 'none' | 'one-way' | 'nap';
export type Costing = 'roll' | 'fifo' | 'wac';

export interface Variant { id: string; sku: string; colour: string; hex: string; hex2?: string; colourNo?: string }

export interface ProductCore {
  id: string; type: string; material: string; construction: 'woven' | 'knit' | 'lace' | 'notion';
  composition: [string, number][]; widthCm: number; gsm: number; stretchPct: number; stretchWay: 0 | 2 | 4;
  opacity: Opacity; drape: number; sheen: number; pattern: string; motif: string; scaleCm: number; repeatCm: number; direction: Direction;
  priceMinor: number; compareAtMinor?: number; lowest30Minor?: number; unit: Unit; incCm: number; minCm: number; pieceCm?: number;
  uses: string[]; seasons: string[]; care: string[]; origin?: string; certifications: string[];
  collections: string[]; isNew?: boolean; core?: boolean; status: 'published' | 'draft' | 'archived';
  /** Sold out but coming back: stays on the site, cannot be ordered. */ comingBack?: boolean;
  /** The supplier's design number written on the roll (private). */ designNo?: string;
  name: L10n; editorial: L10n; reviewed: Lang[]; createdAt: string;
  variants: Variant[];
}
export interface ProductPrivate extends ProductCore {
  costMinor: number; supplierId: string; keywords: string; notes?: string; seoTitle?: L10n; seoDesc?: L10n;
}
export interface PublicVariant extends Variant { maxCm: number; totalCm: number; stock: 'in' | 'low' | 'out' }
export interface ProductPublic extends Omit<ProductCore, 'variants'> { variants: PublicVariant[]; offer?: { id: string; pct: number } }

export interface Roll {
  id: string; productId: string; variantId: string; initialCm: number; remainingCm: number; reservedCm: number;
  costPerM: number; receivedAt: string; dyeLot: string; purchaseId?: string;
  status: 'available' | 'remnant' | 'quarantine' | 'damaged' | 'returned';
}

export interface Supplier { id: string; name: string; contact: string; email: string; phone: string; address: string; currency: 'EUR'; terms: string; notes: string }
export interface PurchaseLine { productId: string; variantId: string; rolls: number[]; unitCostMinor: number }
export interface Purchase {
  id: string; supplierId: string; invoiceNo: string; date: string; dueDate: string; status: 'ordered' | 'received' | 'cancelled';
  lines: PurchaseLine[]; extrasMinor: number; vatMinor: number; netMinor: number; grossMinor: number; paidMinor: number;
  attachment: boolean; notes: string; entryId?: string;
}
export interface Payment { id: string; supplierId: string; date: string; amountMinor: number; method: string; ref: string; idemKey: string; alloc: { purchaseId: string; amountMinor: number }[]; entryId: string; by: string; reversed?: boolean; note: string }
export interface Credit { id: string; supplierId: string; date: string; amountMinor: number; vatMinor: number; reason: string; purchaseId?: string; entryId: string; by: string }

export type Consent = 'opted_in' | 'soft_opt_in' | 'none' | 'withdrawn';
export interface Customer {
  id: string; name: string; email: string; country: string; lang: Lang; currency: string; createdAt: string; account: boolean;
  marketing: { status: Consent; at: string; source: string; wording: string };
  source: string; addresses: { line1: string; postcode: string; city: string; country: string }[]; deleted?: boolean;
}
export interface OrderLine { productId: string; variantId: string; sku: string; name: string; unit: Unit; qty: number; unitPriceMinor: number; totalMinor: number; cogsMinor: number; picks: { rollId: string; qty: number }[]; split: boolean }
export interface Order {
  id: string; number: string; customerId: string | null; email: string; date: string; lang: Lang; displayCurrency: string; fxMicro: number;
  country: string; lines: OrderLine[]; subtotalMinor: number; discountMinor: number; shippingMinor: number; vatMinor: number; vatBp: number; totalMinor: number;
  shippingMethod: string; status: 'paid' | 'preparing' | 'shipped' | 'delivered' | 'cancelled' | 'refunded' | 'partially_refunded';
  refundedMinor: number; attribution: { source: string; medium: string; campaign: string; channel: string }; demo: true;
  history: { at: string; status: string; by: string; note?: string }[]; tracking?: string;
  shipTo?: { name: string; address: string; postcode: string; city: string; country: string; phone: string }; payMethod?: string;
}
export interface Expense { id: string; date: string; category: 'ads' | 'packaging' | 'shipping' | 'fees' | 'software' | 'other'; amountMinor: number; vatMinor: number; note: string; entryId: string }

export type Acct = 'bank' | 'inventory' | 'vat_in' | 'ap' | 'vat_out' | 'equity' | 'sales' | 'shipping_income' | 'discounts' | 'refunds' |
  'cogs' | 'shipping_cost' | 'packaging' | 'fees' | 'ads' | 'software' | 'other' | 'shrinkage';
export interface EntryLine { a: Acct; dr: number; cr: number; party?: string }
export interface Entry {
  id: string; date: string; memo: string; kind: 'opening' | 'purchase' | 'payment' | 'credit' | 'sale' | 'cogs' | 'fee' | 'refund' | 'expense' | 'writeoff' | 'adjustment';
  refId: string; lines: EntryLine[]; by: string; at: string; reverses?: string; reversedBy?: string;
}
export interface Period { month: string; status: 'open' | 'closed'; closedAt?: string; closedBy?: string; snapshot?: unknown; notes: string[] }

export interface AuditEvent { at: string; actor: string; role: string; action: string; target: string; details: string }
export interface Approval { id: string; at: string; kind: string; title: string; risk: string; proposed: string; why: string; status: 'pending' | 'approved' | 'rejected'; decidedBy?: string; decidedAt?: string; auto: boolean }
export interface Ticket { id: string; at: string; customerId: string | null; email: string; subject: string; body: string; status: 'open' | 'answered' | 'closed'; channel: string }
export interface Campaign { id: string; name: string; kind: 'similar_products' | 'newsletter'; segment: string; subject: L10n; body: L10n; status: 'draft' | 'scheduled' | 'sent_demo'; scheduledFor?: string; createdAt: string; results?: { sent: number; opens: number; clicks: number; orders: number } }
export interface ContentItem { id: string; date: string; platform: 'instagram' | 'facebook' | 'tiktok' | 'pinterest'; format: string; title: string; caption: string; status: 'idea' | 'draft' | 'approved' | 'published_ref'; productIds: string[] }
export interface AnalyticsDay {
  date: string; sessions: number; users: number; newUsers: number; pageViews: number; productViews: number; searches: number;
  addToCart: number; checkouts: number; orders: number; revenueMinor: number;
  bySource: Record<string, number>; byCountry: Record<string, number>; byDevice: Record<string, number>;
}
export interface AdMonth { month: string; campaign: string; spendMinor: number; impressions: number; clicks: number; orders: number; revenueMinor: number }
export interface LiveEvent { at: string; kind: string; label: string; path: string; valueMinor?: number; consent: string; channel: string; team: boolean }
export interface Collection {
  id: string; name: L10n; active: boolean; from?: string; to?: string; order: number; productIds: string[]; nav: boolean;
  // an offer: a discount for the whole offer, by material or hand-picked, core fabrics left out, a % per fabric, best items first
  discountPct?: number; scope?: 'all' | 'materials' | 'manual'; materials?: string[]; excludeCore?: boolean; perProduct?: Record<string, number>; featured?: string[];
}

export interface Settings {
  freeShippingMinor?: number;
  costing: Costing; vatBp: number; lowStockCm: number; remnantCm: number; accountRequired: boolean; baseCurrency: 'EUR';
  feePct: number; feeFixedMinor: number; packagingMinor: number; shipCostMinor: number; newDays?: number;
}
export interface DB {
  version: number; seededAt: string; settings: Settings;
  products: ProductPrivate[]; rolls: Roll[]; suppliers: Supplier[]; purchases: Purchase[]; payments: Payment[]; credits: Credit[];
  customers: Customer[]; orders: Order[]; expenses: Expense[]; journal: Entry[]; periods: Period[];
  campaigns: Campaign[]; content: ContentItem[]; tickets: Ticket[]; approvals: Approval[]; audit: AuditEvent[];
  analytics: AnalyticsDay[]; live: LiveEvent[]; ads: AdMonth[]; collections: Collection[];
  site: { announcement: L10n; featured: string[]; contactEmail: string };
  seq: Record<string, number>;
}
