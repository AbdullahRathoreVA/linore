// The fabric concierge. Deterministic: it reads the public catalogue and the approved knowledge only,
// so it cannot invent a price, a stock level or a policy. It never sees purchase prices.
import type { Lang, ProductPublic } from './types.ts';
import { parse, search, detectLang, norm } from './search.ts';
import { CONCEPTS } from './lexicon.ts';
import { quickEstimate } from './calculator.ts';
import { metres } from './money.ts';
import { LANGS } from './i18n.ts';

export type Tr = (lang: Lang, key: string, vars?: Record<string, string | number>) => string;
export interface Memory { uses: string[]; materials: string[] }
export interface Reply {
  lang: Lang; unsupported: boolean; intent: string; text: string[];
  products: { id: string; variantId?: string; why: string[] }[];
  estimate?: { cm: number; productId: string }; chips: string[]; handoff?: boolean; memory: Memory;
}
const RX = {
  secret: /prix d achat|prix achat|marge|fournisseur|purchase price|cost price|wholesale|margin|supplier|precio de compra|margen|proveedor|einkaufspreis|lieferant|prezzo d acquisto|margine|fornitore|سعر الشراء|هامش|مورد/,
  human: /conseill|humain|parler a |quelqu un|human|real person|someone|talk to|hablar con|persona real|mensch|mitarbeiter|operatore|parlare con|شخص|موظف/,
  delivery: /livr|expedi|envoy|delai|delivery|shipping|ship to|envio|entrega|versand|lieferung|spedizione|consegna|شحن|توصيل/,
  returns: /retour|rembours|echange|retractation|return|refund|exchange|devolucion|reembolso|ruckgabe|erstattung|reso|rimborso|ارجاع|استرجاع/,
  qty: /combien|quel metrage|how much fabric|how many met|how many yard|cuantos metros|cuanta tela|wie viel stoff|wie viele meter|quanti metri|quanto tessuto|كم متر/,
  compare: /difference|differences|versus| vs |compar| ou | or | o | oder | oppure |unterschied|diferencia|differenza|الفرق/,
  hello: /^(bonjour|bonsoir|salut|hello|hi|hey|hola|buenas|hallo|guten tag|ciao|buongiorno|مرحبا|السلام عليكم)\b/,
};
const labelKey = (id: string) => { const k = CONCEPTS.find(c => c.id === id)?.kind; return k === 'material' ? `mat.${id}` : k === 'colour' ? `col.${id}` : k === 'pattern' ? `pat.${id}` : k === 'use' ? `use.${id}` : k === 'season' ? `season.${id}` : `prop.${id}`; };

export function answer(msg: string, products: ProductPublic[], tr: Tr, pageLang: Lang, mem: Memory = { uses: [], materials: [] }): Reply {
  const p = parse(msg);
  const det = detectLang(p, pageLang);
  const lang: Lang = det === 'unsupported' ? 'en' : det;
  const t = (k: string, v?: Record<string, string | number>) => tr(lang, k, v);
  const n = ` ${norm(msg)} `;
  const base = { lang, unsupported: det === 'unsupported', products: [], chips: [] as string[], memory: mem };
  const out = (intent: string, text: string[], extra: Partial<Reply> = {}): Reply => ({ ...base, intent, text: base.unsupported ? [t('c.langNote'), ...text] : text, ...extra });
  const mats = p.concepts.filter(c => c.kind === 'material').map(c => c.id);
  const uses = p.concepts.filter(c => c.kind === 'use').map(c => c.id);

  if (RX.secret.test(n)) return out('confidential', [t('c.refuse')], { chips: [t('c.chip1'), t('c.chip3')] });
  if (RX.human.test(n)) return out('handoff', [t('c.human')], { handoff: true });
  if (RX.returns.test(n)) return out('returns', [t('c.policyReturns')]);
  if (RX.delivery.test(n)) return out('delivery', [t('c.policyDelivery')]);
  if (mats.length >= 2 && (RX.compare.test(n) || mats.length === 2 && !uses.length)) {
    const [a, b] = mats;
    return out('compare', [t('c.compare', { a: t(`mat.${a}`), b: t(`mat.${b}`) }), `${t(`mat.${a}`)} : ${t(`mat.${a}.d`)}`, `${t(`mat.${b}`)} : ${t(`mat.${b}.d`)}`],
      { chips: [t('c.chip1'), t('c.chip4')], memory: { uses: mem.uses, materials: [a, b] } });
  }
  if (!p.concepts.length && !p.words.length) {
    if (RX.qty.test(n) && mem.uses.length) return recommend('');
    return out(RX.hello.test(n.trim()) ? 'hello' : 'clarify', [t(RX.hello.test(n.trim()) ? 'c.hello' : 'c.ask')], { chips: [t('c.chip1'), t('c.chip2'), t('c.chip3'), t('c.chip4')] });
  }
  return recommend(msg);

  function recommend(query: string): Reply {
    const useList = uses.length ? uses : mem.uses;
    const q = [query, ...(!uses.length ? mem.uses : []), ...(!mats.length && !p.concepts.some(c => c.kind === 'colour' || c.kind === 'pattern') ? mem.materials : [])].join(' ');
    const r = search(products, q);
    const top = r.matches.filter(m => m.product.variants.some(v => v.stock !== 'out')).slice(0, 3);
    if (!top.length) return out('none', [t('c.noMatch')], { chips: [t('c.chip1'), t('c.chip2')] });
    const matNames = [...new Set(top.map(m => m.product.material))].map(m => t(`mat.${m}`));
    const use = useList[0];
    const text = [use ? t('c.rec', { project: t(`uc.${use}`), mats: matNames.join(', ') }) : t('c.recAny', { mats: matNames.join(', ') })];
    if (r.relaxed.length) text.push(t('c.relaxed', { c: r.relaxed.map(x => x === 'price' ? t('f.price') : x.startsWith('"') ? x : t(labelKey(x))).join(', ') }));
    const why = [...new Set(top[0].why.filter(w => !w.startsWith('"') && w !== 'price'))].map(w => t(labelKey(w)));
    if (why.length) text.push(t('c.why', { reasons: why.join(' · ') }));
    let estimate: Reply['estimate'];
    const est = use ? quickEstimate(use, top[0].product.widthCm) : null;
    if (est && top[0].product.unit === 'm') {
      estimate = { cm: est.buyCm, productId: top[0].product.id };
      text.push(t('c.est', { len: metres(est.buyCm, LANGS[lang].intl), w: top[0].product.widthCm }));
      text.push(t('c.verify'));
    }
    return out('recommend', text, {
      products: top.map(m => ({ id: m.product.id, variantId: m.variantId, why: m.why })), estimate,
      chips: [t('c.chip4'), t('c.chip3')], memory: { uses: useList, materials: mats.length ? mats : mem.materials },
    });
  }
}
