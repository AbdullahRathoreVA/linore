// Where we deliver. Browsing is open to every country (EU geo-blocking rules); only delivery is limited.
// All rates, delays and VAT handling here are DEMO ASSUMPTIONS to be confirmed by the business and its accountant.
export interface ShipMethod { id: string; key: string; minor: number; days: [number, number] }
export interface Market { country: string; name: Record<string, string>; active: boolean; vatBp: number; methods: ShipMethod[]; note?: string; postcode: RegExp }

const eu = (country: string, fr: string, en: string, es: string, vatBp: number, home: number, postcode: RegExp, days: [number, number] = [3, 6]): Market => ({
  country, name: { fr, en, es }, active: true, vatBp, postcode,
  methods: [{ id: 'relay', key: 'ship.relay', minor: home - 200, days }, { id: 'home', key: 'ship.home', minor: home, days }],
});
export const MARKETS: Market[] = [
  eu('FR', 'France', 'France', 'Francia', 2000, 690, /^\d{5}$/, [2, 4]),
  eu('BE', 'Belgique', 'Belgium', 'Bélgica', 2100, 990, /^\d{4}$/),
  eu('LU', 'Luxembourg', 'Luxembourg', 'Luxemburgo', 1700, 990, /^\d{4}$/),
  eu('DE', 'Allemagne', 'Germany', 'Alemania', 1900, 1190, /^\d{5}$/, [3, 7]),
  eu('ES', 'Espagne', 'Spain', 'España', 2100, 1190, /^\d{5}$/, [3, 7]),
  eu('IT', 'Italie', 'Italy', 'Italia', 2200, 1190, /^\d{5}$/, [3, 7]),
  eu('NL', 'Pays-Bas', 'Netherlands', 'Países Bajos', 2100, 1190, /^\d{4}\s?[A-Z]{2}$/i, [3, 7]),
  eu('PT', 'Portugal', 'Portugal', 'Portugal', 2300, 1290, /^\d{4}-\d{3}$/, [4, 8]),
  eu('IE', 'Irlande', 'Ireland', 'Irlanda', 2300, 1290, /^[A-Z]\d{2}\s?[A-Z0-9]{4}$/i, [4, 8]),
  { country: 'GB', name: { fr: 'Royaume-Uni', en: 'United Kingdom', es: 'Reino Unido' }, active: false, vatBp: 2000, methods: [], postcode: /^[A-Z]{1,2}\d[A-Z\d]?\s?\d[A-Z]{2}$/i, note: 'needs UK VAT registration and a customs process' },
  { country: 'CH', name: { fr: 'Suisse', en: 'Switzerland', es: 'Suiza' }, active: false, vatBp: 810, methods: [], postcode: /^\d{4}$/, note: 'non-EU: import VAT and customs to organise' },
];
export const market = (country: string) => MARKETS.find(m => m.country === country);
export const CURRENCIES = ['EUR', 'USD'] as const;
export type DisplayCurrency = typeof CURRENCIES[number];
// ECB reference rate via frankfurter.dev, refreshed at each build; this is the offline fallback.
export const FALLBACK_RATES = { date: '2026-11-27', USD: 1.0957, GBP: 0.83504, source: 'ECB via frankfurter.dev' };
