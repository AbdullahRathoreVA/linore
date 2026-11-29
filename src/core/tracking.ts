// Consent-aware measurement. Nothing is measured without consent; Meta events are only *built*
// (for the inspector) and never sent from the demo. Browser and server copies share event_id for deduplication.
export interface ConsentState { v: 1; analytics: boolean; marketing: boolean; at: string }
export const NO_CONSENT: ConsentState = { v: 1, analytics: false, marketing: false, at: '' };
export type EventName = 'page_view' | 'view_item' | 'search' | 'add_to_cart' | 'begin_checkout' | 'add_payment_info' | 'purchase';
export const META_NAME: Record<EventName, string> = {
  page_view: 'PageView', view_item: 'ViewContent', search: 'Search', add_to_cart: 'AddToCart',
  begin_checkout: 'InitiateCheckout', add_payment_info: 'AddPaymentInfo', purchase: 'Purchase',
};
export interface EventData { ids?: string[]; valueMinor?: number; currency?: string; query?: string; items?: { id: string; quantity: number }[] }
export function eventId(seed: string): string {
  let h = 2166136261;
  for (const ch of seed) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return `ev_${(h >>> 0).toString(36)}_${seed.length.toString(36)}`;
}
/** The pair a production setup would send: Pixel in the browser, Conversions API from the server, same event_id. */
export function metaPair(name: EventName, d: EventData, consent: ConsentState, ctx: { url: string; id: string; time: number }) {
  if (!consent.marketing) return null;
  const custom: Record<string, unknown> = {};
  if (d.ids?.length) { custom.content_ids = d.ids; custom.content_type = 'product'; }
  if (d.items?.length) { custom.contents = d.items; custom.num_items = d.items.reduce((s, i) => s + i.quantity, 0); }
  if (d.valueMinor !== undefined) { custom.value = d.valueMinor / 100; custom.currency = d.currency || 'EUR'; }
  if (d.query) custom.search_string = d.query;
  return {
    pixel: { call: 'fbq', args: ['track', META_NAME[name], custom, { eventID: ctx.id }] },
    capi: {
      event_name: META_NAME[name], event_time: Math.floor(ctx.time / 1000), event_id: ctx.id, action_source: 'website', event_source_url: ctx.url,
      user_data: { client_ip_address: '(added by the server)', client_user_agent: '(added by the server)', fbp: '(_fbp cookie, if set)', em: name === 'purchase' ? '(SHA-256 of e-mail, server side)' : undefined },
      custom_data: custom,
    },
    sent: false, reason: 'demo: events are shown here and never sent to Meta',
  };
}
/** Where a visit came from, in the owner's words (taxonomy adapted from the Alrobel admin). */
export function channelOf(utm: { source?: string; medium?: string }, referrer = ''): string {
  const s = (utm.source || '').toLowerCase(), m = (utm.medium || '').toLowerCase(), r = referrer.toLowerCase();
  if (/cpc|paid|ads|ppc/.test(m)) return 'paid';
  if (m === 'email' || /newsletter|brevo|mail/.test(s)) return 'email';
  if (/chatgpt|openai|perplexity|gemini|copilot|claude/.test(s + r)) return 'ai';
  if (/instagram|facebook|fb|meta|tiktok|pinterest|youtube|t\.co|x\.com|linkedin/.test(s + r) || m === 'social') return 'social';
  if (/google|bing|duckduckgo|qwant|ecosia|yahoo/.test(s + r) || m === 'organic') return 'organic';
  if (r && !/linore/.test(r)) return 'referral';
  return 'direct';
}
