// The workshop TV page (/atelier/). Private: never indexed, never linked from the shop. The script is a classic one
// written for old TV browsers; if it cannot run, the page says so in words.
import { horizontal, DARK } from '../core/logo.ts';

export function screenHtml(version: string): string {
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Lisiavelle · Écran atelier</title><meta name="robots" content="noindex, nofollow"><link rel="icon" href="/brand/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.bunny.net" crossorigin><link rel="stylesheet" href="https://fonts.bunny.net/css?family=figtree:400,600,700,800|cormorant-garamond:600&display=swap">
<link rel="stylesheet" href="/css/screen.css"></head><body>
<header class="top"><div class="brand" id="brand">${horizontal(DARK)}</div><div class="ttl"><span id="title">Écran atelier</span><span class="status" id="status"></span></div>
<div class="time"><div class="clock" id="clock"></div><div class="date" id="date"></div></div>
<div class="btns"><button type="button" id="btn-sound"></button><button type="button" id="btn-full"></button><button type="button" id="btn-lang"></button></div></header>
<main class="board off" id="board"><section class="tiles" id="tiles"></section><section class="row"><div class="latest" id="latest"></div><div class="next" id="next"></div></section></main>
<footer class="tipbar"><span class="tip-label">i</span><span id="tip"></span></footer>
<div class="flash" id="flash" role="status" aria-live="assertive"></div><div class="pair" id="pair"></div>
<p class="old" id="old">Si ce message reste affiché, le navigateur de cet écran est trop ancien. Ouvrez cette page sur un ordinateur, une tablette ou un boîtier Android / Chromecast branché à la télé. · If this message stays, this screen's browser is too old.</p>
<script src="/js/${version}/client/screen.js" defer></script></body></html>`;
}
