import type { Lang } from './types.ts';

// Language registry (BCP 47). `status` is honest coverage, shown in the admin and the report.
export const LANGS: Record<Lang, { name: string; intl: string; dir: 'ltr' | 'rtl'; status: 'complete' | 'draft'; og: string }> = {
  fr: { name: 'Français', intl: 'fr-FR', dir: 'ltr', status: 'complete', og: 'fr_FR' },
  en: { name: 'English', intl: 'en-GB', dir: 'ltr', status: 'complete', og: 'en_GB' },
  es: { name: 'Español', intl: 'es-ES', dir: 'ltr', status: 'complete', og: 'es_ES' },
  de: { name: 'Deutsch', intl: 'de-DE', dir: 'ltr', status: 'draft', og: 'de_DE' },
  it: { name: 'Italiano', intl: 'it-IT', dir: 'ltr', status: 'draft', og: 'it_IT' },
  ar: { name: 'العربية', intl: 'ar-u-nu-latn', dir: 'rtl', status: 'draft', og: 'ar_AR' },
};
export const LANG_LIST = Object.keys(LANGS) as Lang[];
export const DEFAULT_LANG: Lang = 'fr';
// Ready in the architecture, not offered to customers until translated and reviewed.
export const PLANNED = ['nl', 'pt', 'pl', 'ur', 'tr', 'el', 'ro', 'sv', 'da', 'nb', 'fi', 'cs', 'hu', 'ja', 'ko', 'zh-Hans', 'fa', 'he', 'hi'];
// Languages we serve in each country, best first. The country decides the first page (the owner's rule:
// Germany opens in German, France in French); the browser only breaks ties inside a multilingual country.
// A choice the visitor made always wins, and every page links to every language.
export const COUNTRY_LANGS: Record<string, Lang[]> = {
  FR: ['fr'], MC: ['fr'], MA: ['fr', 'ar'], TN: ['fr', 'ar'], DZ: ['fr', 'ar'], SN: ['fr'], CI: ['fr'],
  BE: ['fr', 'de', 'en'], LU: ['fr', 'de'], CH: ['de', 'fr', 'it'], CA: ['en', 'fr'],
  DE: ['de'], AT: ['de'], LI: ['de'], IT: ['it'], SM: ['it'], VA: ['it'],
  ES: ['es'], MX: ['es'], AR: ['es'], CO: ['es'], CL: ['es'], PE: ['es'], UY: ['es'], EC: ['es'], VE: ['es'],
  GB: ['en'], IE: ['en'], US: ['en'], AU: ['en'], NZ: ['en'], MT: ['en'], PK: ['en'], IN: ['en'], NL: ['en', 'de'],
  SE: ['en'], DK: ['en', 'de'], NO: ['en'], FI: ['en'], PT: ['es', 'en'],
  SA: ['ar'], AE: ['ar', 'en'], QA: ['ar', 'en'], KW: ['ar'], BH: ['ar'], OM: ['ar'], EG: ['ar'], JO: ['ar'], LB: ['ar', 'fr'], IQ: ['ar'],
};
/**
 * Pick a language. Order: explicit choice, saved choice, language in the URL, the visitor's country
 * (browser languages only choose inside that country's list), then browser languages, then English,
 * or French when nothing at all is known (primary market).
 */
export function negotiate(s: { explicit?: string | null; saved?: string | null; url?: string | null; browser?: readonly string[]; country?: string | null }): Lang {
  const ok = (x?: string | null): x is Lang => !!x && x in LANGS;
  if (ok(s.explicit)) return s.explicit;
  if (ok(s.saved)) return s.saved;
  if (ok(s.url)) return s.url;
  const bases = (s.browser || []).map(b => String(b).toLowerCase().split('-')[0]).filter(Boolean);
  const list = s.country ? COUNTRY_LANGS[s.country.toUpperCase()] : undefined;
  if (list) return (bases.find(b => (list as string[]).includes(b)) as Lang | undefined) || list[0];
  return bases.find(ok) || (bases.length ? 'en' : DEFAULT_LANG);
}
export type Dict = Record<string, string>;
/** Translate with {placeholders}; falls back to French then to the key so a gap is visible, never blank. */
export function makeT(d: Dict, fallback: Dict) {
  return (key: string, vars?: Record<string, string | number>): string => {
    let s = d[key] ?? fallback[key] ?? key;
    if (vars) for (const k in vars) s = s.split(`{${k}}`).join(String(vars[k]));
    return s;
  };
}
export const pick = (l: Partial<Record<Lang, string>> | undefined, lang: Lang): string => (l && (l[lang] || l.en || l.fr)) || '';
