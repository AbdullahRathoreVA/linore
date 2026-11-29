import type { DB, Settings } from './types.ts';

export const DEFAULT_SETTINGS: Settings = {
  costing: 'roll', vatBp: 2000, lowStockCm: 300, remnantCm: 50, accountRequired: false, baseCurrency: 'EUR',
  feePct: 150, feeFixedMinor: 25, packagingMinor: 0, shipCostMinor: 0,
};
export function emptyDb(settings: Partial<Settings> = {}): DB {
  return {
    version: 1, seededAt: '', settings: { ...DEFAULT_SETTINGS, ...settings },
    products: [], rolls: [], suppliers: [], purchases: [], payments: [], credits: [], customers: [], orders: [], expenses: [],
    journal: [], periods: [], campaigns: [], content: [], tickets: [], approvals: [], audit: [], analytics: [], live: [], ads: [],
    collections: [], site: { announcement: {}, featured: [], contactEmail: '' }, seq: {},
  };
}
