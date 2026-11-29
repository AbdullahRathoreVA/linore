# Research and evidence ledger

Access date for everything below: 29 Nov 2026. Labels: **VERIFIED** (checked this session at the source),
**INFERRED** (established knowledge, not re-checked this session: verify before relying on it), **ESTIMATED**,
**UNVERIFIED**, **BLOCKED** (source refused automated access; nothing bypassed).

## Source materials
| Item | Status |
|---|---|
| Voice recordings (waleed 1-3) | Not provided (Part 3 says requirements were extracted elsewhere and given in the prompt). Requirements were taken from the prompt text only. |
| Rascol screenshot | Not available in this session; its contents are described in Part 3 and were used from that description. |
| rascol.com / rascol.co.uk | VERIFIED homepage fetch: 919 KB and 749 KB HTML, 33-34 scripts, ~1,000-1,400 links, no hreflang, JSON-LD Organization + SearchAction, "livraison offerte", Trustpilot, PayPal, Black Friday and Christmas sections, currency selector present. |
| tissuslolieshop.fr | BLOCKED (Cloudflare 403 to an automated request). |

## Competitors (homepage structure, VERIFIED unless noted)
| Shop | Observed | Opportunity for us |
|---|---|---|
| Rascol (FR/UK) | Very large haberdashery + fabric, 1,000+ links on the homepage, no hreflang between .com and .co.uk | Calmer navigation, explicit hreflang, clearer fabric facts |
| Ma Petite Mercerie | Sells by 10 cm and 50 cm steps, samples ("échantillon"), coupons, 2 hreflang | Same cut rules, plus continuous-piece guarantee and calculator |
| Cousette | "Tissus au mètre", 30+ materials, OEKO-TEX mentions, free delivery claims | We show certifications only when documented |
| Atelier Brunette | Designer collections, currency selector, 3 hreflang, swatches | Comparable editorial tone at lower price points |
| ikatee | Pattern-led, swatches, Black Friday, 6 hreflang | Projects-first navigation like theirs, but fabric-first catalogue |
| Les Coupons de Saint-Pierre | 3 m coupon model, OEKO-TEX, 4 hreflang | Coupons supported as fixed pieces |
| tissus.net | Price-led ("pas cher"), samples, currency | Compete on clarity, not only price |
| Mood Fabrics (US) | 2.1 MB HTML, 144 scripts, swatches, by the yard | Lighter pages (our home is ~40 KB HTML) |
| Minerva (UK) | Dressmaking + patterns, swatches, Black Friday 20 % | Honest promotions (lowest 30-day price shown) |
| The Fabric Store (NZ) | Premium merino/linen, Liberty | Premium tier inspiration |
| Mondial Tissus | BLOCKED (403) for the homepage; reviews read via search | see complaints below |
| Liberty London fabrics | BLOCKED (fetch failed) | n/a |

## What customers complain about (VERIFIED snippets via web search; partial samples, not statistics)
- Mondial Tissus (Trustpilot 3/5 on one location page, 457 reviews): late deliveries (~15 days), stock refunded a week after ordering, colour not as expected after two months, slow after-sales replies, tracking communication. Positives: in-store advice.
- Rascol (Trustpilot, 77,395 reviews listed): visible snippets mostly positive (fast shipping, choice); one note that colour differs slightly from photos.
- Design response: stock is reserved at checkout and checked per continuous piece; colours explained as illustrative with a 10 cm scale; delivery times shown before payment; the assistant hands questions to the team.

## Market size
- VERIFIED (search results): French apparel online share 21.7 % in 2024 (Kantar/Fevad via press); sector -1.6 % in 2025. No reliable figure found for fabric-by-the-metre or home-sewing practitioners in France (UNVERIFIED: ~3,000 haberdasheries, €450-500 M, unsourced business-plan site). Treat market sizing as open.

## Law and compliance (summaries, not legal advice)
| Topic | Finding | Label |
|---|---|---|
| Mandatory accounts | EDPB Recommendations 2/2025 adopted 3 Dec 2025 for public consultation: guest mode recommended as the most privacy-protective option; industry pushback (Ecommerce Europe, Bitkom, Fevad, Cdiscount, Zalando) Feb 2026. Final version not confirmed. | VERIFIED (status of final text UNVERIFIED) |
| Withdrawal right on cut fabric | L221-28 excludes goods "made to the consumer's specifications or clearly personalised"; no ruling found on standard fabric cut to length; case law on "nettement personnalisé" points to specific work for the buyer. Demo assumes the 14-day right applies until a lawyer decides. | VERIFIED (search), interpretation REQUIRES LEGAL REVIEW |
| Price reductions | Crossed-out price must be the lowest price of the previous 30 days (EU Omnibus, French L112-1-1). Implemented. | INFERRED |
| Textile labelling | Fibre composition with EU fibre names and percentages must be available before purchase online (Reg. 1007/2011). Composition shown on every product, never translated by hand. | INFERRED |
| Geo-blocking | EU Reg. 2018/302: browsing open to all; delivery may be limited but must be stated. Implemented (browse anywhere, delivery per market). | INFERRED |
| VAT | EU distance sales above €10,000/year use destination VAT via OSS; UK: seller charges UK VAT on parcels up to £135 (registration needed); Switzerland: import VAT and customs. UK and CH marked "not yet". | INFERRED, REQUIRES accountant |
| Cookies | CNIL: refusal must be as easy as acceptance; consent before non-exempt trackers. Implemented. | INFERRED |
| Marketing e-mail | France/UK: prior consent, or existing-customer exception for similar products with opt-out at collection and in every message. Implemented as `opted_in` / `soft_opt_in`. | INFERRED, REQUIRES LEGAL REVIEW |
| Accessibility | European Accessibility Act applies to e-commerce from 28 June 2025; microenterprises are exempt for services, but WCAG 2.2 AA is still the target. | INFERRED |
| Legal notices | LCEN mentions légales, CGV, médiateur de la consommation, privacy policy: drafts with placeholders only. | INFERRED |

## Platforms and costs (for docs/BUSINESS.md)
| Item | Finding | Label |
|---|---|---|
| Cloudflare Pages free | 500 builds/month, 20,000 files per site, Pages Functions use the Workers free quota (100,000 requests/day per third-party source) | VERIFIED (docs via search); commercial use on the free plan INFERRED |
| Vercel Hobby | non-commercial use only | INFERRED |
| GitHub Pages | not for running an online business or e-commerce | INFERRED |
| Frankfurter API (ECB rates) | Works without a key: EUR→USD 1.0957, GBP 0.83504 on 27 Nov 2026 | VERIFIED |
| TMview trademark search | Automated request rejected | BLOCKED |
| Domains | linore.fr, linore.eu, maisonlinore.com available; linore.com taken | VERIFIED (Vercel registry check, 29 Nov) |

## SEO and GEO basis
- Google: x-default for language-selector or auto-redirecting homepages; reciprocal hreflang; don't redirect by IP between language versions (INFERRED from Google Search Central).
- Product structured data with UnitPriceSpecification (per metre) and offers equal to the visible price; no reviews or GTINs invented.
- llms.txt published as an optional summary only: no search engine is known to require it (INFERRED).
- AI visibility can't be measured before launch; Bing Webmaster Tools and referral channels after launch.
