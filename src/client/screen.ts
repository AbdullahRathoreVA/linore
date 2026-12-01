// Workshop TV: big boxes the whole team can read from across the room. How many orders today, to cut, being cut,
// ready, shipped, metres to cut; the latest order in detail; what must leave first. It refreshes itself every
// 10 seconds and chimes on a new order. Times are in this screen's own time zone. It only reads: orders are moved
// along on the staff page. Written for old TV browsers too (no newer syntax), and it explains itself in words.
(function () {
  'use strict';
  type L2 = { fr: string; en: string };
  type Line = { name: L2; colour: L2; sw: string; design: string; colourNo: string; material: string; unit: string; qty: number; split: boolean; direction: string };
  type Order = { id: string; number: string; created_at: string; ship_by: string; status: string; method: string; country: string; city: string; postcode: string; who: string; lines: Line[]; demo: number; shipped_at: string | null };
  const TX: Record<string, Record<string, string>> = {
    fr: { title: 'Écran atelier', live: 'En direct', offline: 'Connexion perdue, nouvel essai…', today: 'Commandes aujourd’hui', tocut: 'À couper', cutting: 'En coupe', ready: 'Prêtes à expédier', shipped: 'Expédiées aujourd’hui', metres: 'Mètres à couper', latest: 'Dernière commande', first: 'À expédier en premier', none: 'Aucune commande pour le moment', noneSub: 'Les nouvelles commandes apparaissent ici en quelques secondes, avec une sonnerie.', ago: 'il y a', now: 'à l’instant', ship: 'À expédier', before: 'avant', late: 'EN RETARD', relay: 'Point relais', home: 'Domicile', design: 'Dessin', colour: 'Coloris', several: 'plusieurs morceaux', newOrder: 'Nouvelle commande', sound: 'Activer le son', soundOn: 'Son activé', full: 'Plein écran', demo: 'DÉMONSTRATION · commandes fictives', link: 'Relier cet écran', linkHow: 'Dans l’admin Lisiavelle, ouvrez « Équipe et écran (TV) » et tapez ce code :', valid: 'Valable {n} min · un nouveau code arrive tout seul', seeDemo: 'Voir la démonstration', revoked: 'Cet écran a été retiré dans l’admin. Reliez-le de nouveau avec un code.', tz: 'Heure de', pieces: 'pièce(s)', updated: 'Mis à jour', more: '+{n} autres',
      tips: 'Prendre le bon rouleau : vérifier le numéro de dessin et de coloris sur la fiche.|Mesurer à plat sans tirer ; couper droit, jamais plus court que la fiche.|Motif à sens ou tissu à poil : toutes les coupes dans le même sens.|Velours : rouler sur un tube, ne jamais plier.|Satin, soie, mousseline : rouler avec du papier de soie.|Coton, lin, laine : plier proprement en trois, mettre en sachet.|Poser la fiche sur le tissu coupé, puis la glisser dans le colis.|Étiquette d’adresse : admin → Commande → Étiquette colis 10×15.|Point relais : déposer avant 17 h.' },
    en: { title: 'Workshop screen', live: 'Live', offline: 'Connection lost, retrying…', today: 'Orders today', tocut: 'To cut', cutting: 'Cutting', ready: 'Ready to ship', shipped: 'Shipped today', metres: 'Metres to cut', latest: 'Latest order', first: 'Ship first', none: 'No order for now', noneSub: 'New orders appear here within seconds, with a chime.', ago: '', now: 'just now', ship: 'Ship', before: 'before', late: 'LATE', relay: 'Relay point', home: 'Home', design: 'Design', colour: 'Colour', several: 'several pieces', newOrder: 'New order', sound: 'Turn sound on', soundOn: 'Sound on', full: 'Full screen', demo: 'DEMONSTRATION · fictional orders', link: 'Link this screen', linkHow: 'In the Lisiavelle admin, open “Team and TV screen” and type this code:', valid: 'Valid {n} min · a new code comes by itself', seeDemo: 'See the demonstration', revoked: 'This screen was removed in the admin. Link it again with a code.', tz: 'Time in', pieces: 'piece(s)', updated: 'Updated', more: '+{n} more',
      tips: 'Take the right roll: check the design and colour numbers on the ticket.|Measure flat without pulling; cut straight, never shorter than the ticket.|One-way print or napped fabric: every cut the same way.|Velvet: roll on a tube, never fold.|Satin, silk, chiffon: roll with tissue paper.|Cotton, linen, wool: fold neatly in three, bag it.|Put the ticket on the cut fabric, then slip it into the parcel.|Address label: admin → Order → Parcel label 10×15.|Relay point: drop off before 5 pm.' },
  };
  const qs = new URLSearchParams(location.search);
  let L = qs.get('lang') === 'en' || localStorage.getItem('linore.screenLang') === 'en' ? 'en' : 'fr';
  const t = (k: string, n?: number) => (TX[L][k] || k).replace('{n}', String(n));
  const $ = (id: string) => document.getElementById(id) as HTMLElement;
  const esc = (s: unknown) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as Record<string, string>)[c]);
  const loc = () => (L === 'fr' ? 'fr-FR' : 'en-GB');
  const tzName = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { return ''; } })();
  const TOKEN = 'linore.screenToken';
  let token = '', orders: Order[] = [], seen: Record<string, boolean> = {}, first = true, soundOn = false, ac: AudioContext | null = null, failures = 0, demo = false, tip = 0, lastOk = '';

  // ---------- times ----------
  const hm = (iso: string) => new Intl.DateTimeFormat(loc(), { hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
  const dayLabel = (iso: string) => {
    const d = new Date(iso), n = new Date(), tm = new Date(); tm.setDate(n.getDate() + 1);
    if (d.toDateString() === n.toDateString()) return L === 'fr' ? 'aujourd’hui' : 'today';
    if (d.toDateString() === tm.toDateString()) return L === 'fr' ? 'demain' : 'tomorrow';
    return new Intl.DateTimeFormat(loc(), { weekday: 'long' }).format(d);
  };
  const age = (iso: string) => {
    const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
    if (m < 1) return t('now');
    const v = m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0');
    return L === 'fr' ? t('ago') + ' ' + v : v + ' ago';
  };
  const len = (x: Line) => x.unit === 'm' ? (x.qty / 100).toLocaleString(loc(), { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' m' : '× ' + x.qty + ' ' + t('pieces');
  const isToday = (iso: string | null) => !!iso && new Date(iso).toDateString() === new Date().toDateString();

  // ---------- sound: a short two-note chime (only after a tap, as browsers require) ----------
  function chime() {
    if (!soundOn || !ac) return;
    try {
      const g = ac.createGain(); g.connect(ac.destination); g.gain.value = 0.12;
      [880, 1175, 1568].forEach((f, i) => { const o = ac!.createOscillator(); o.type = 'sine'; o.frequency.value = f; o.connect(g); o.start(ac!.currentTime + i * 0.16); o.stop(ac!.currentTime + i * 0.16 + 0.22); });
    } catch (e) { /* no sound on this TV */ }
  }

  // ---------- drawing ----------
  function tile(cls: string, n: string, label: string) { return '<div class="tile ' + cls + '"><b>' + esc(n) + '</b><span>' + esc(label) + '</span></div>'; }
  function lineHtml(x: Line, big: boolean) {
    return '<li class="ln' + (big ? ' big' : '') + '"><img src="/img/sw/' + esc(x.sw) + '.svg" alt="" width="64" height="64"><span class="ref">' +
      (x.design ? t('design') + ' <b>' + esc(x.design) + '</b>' : '') + (x.colourNo ? ' · ' + t('colour') + ' <b>' + esc(x.colourNo) + '</b>' : '') +
      '<i>' + esc(x.name[L as 'fr'] || x.name.fr) + ' — ' + esc(x.colour[L as 'fr'] || x.colour.fr) + (x.split && x.unit === 'm' ? ' · ' + t('several') : '') + '</i></span><strong>' + esc(len(x)) + '</strong></li>';
  }
  function draw() {
    const open = orders.filter(o => o.status !== 'shipped');
    const count = (s: string) => orders.filter(o => o.status === s).length;
    const metres = orders.filter(o => o.status === 'new' || o.status === 'cutting').reduce((s, o) => s + o.lines.reduce((u, x) => u + (x.unit === 'm' ? x.qty : 0), 0), 0);
    $('tiles').innerHTML = tile('t-today', String(orders.filter(o => isToday(o.created_at)).length), t('today')) + tile('t-new', String(count('new')), t('tocut')) +
      tile('t-cut', String(count('cutting')), t('cutting')) + tile('t-ready', String(count('ready')), t('ready')) +
      tile('t-ship', String(orders.filter(o => o.status === 'shipped' && isToday(o.shipped_at)).length), t('shipped')) +
      tile('t-m', (metres / 100).toLocaleString(loc(), { maximumFractionDigits: 1 }) + ' m', t('metres'));
    const latest = orders.slice().sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
    $('latest').innerHTML = '<h2>' + esc(t('latest')) + '</h2>' + (latest ?
      '<div class="lt ' + (latest.status) + '"><p class="no"><b>' + esc(latest.number || '—') + '</b><span>' + esc(age(latest.created_at)) + '</span></p>' +
      '<p class="dest"><span class="m">' + esc(latest.method === 'relay' ? t('relay') : t('home')) + '</span> ' + esc(latest.who) + ' · ' + esc(latest.postcode + ' ' + latest.city) + ' · ' + esc(latest.country) + '</p>' +
      '<p class="ship' + (Date.parse(latest.ship_by) < Date.now() && latest.status !== 'shipped' ? ' late' : '') + '">' + esc(t('ship')) + ' ' + esc(dayLabel(latest.ship_by)) + ' ' + esc(t('before')) + ' ' + esc(hm(latest.ship_by)) + '</p>' +
      '<ul>' + latest.lines.slice(0, 4).map(x => lineHtml(x, true)).join('') + '</ul>' + (latest.lines.length > 4 ? '<p class="more">' + esc(t('more', latest.lines.length - 4)) + '</p>' : '') + '</div>'
      : '<div class="none"><p>' + esc(t('none')) + '</p><small>' + esc(t('noneSub')) + '</small></div>');
    const next = open.slice().sort((a, b) => a.ship_by.localeCompare(b.ship_by)).slice(0, 6);
    $('next').innerHTML = '<h2>' + esc(t('first')) + '</h2>' + (next.length ? '<ol>' + next.map(o => {
      const late = Date.parse(o.ship_by) < Date.now(), m = o.lines.reduce((s, x) => s + (x.unit === 'm' ? x.qty : 0), 0);
      return '<li class="' + o.status + (late ? ' late' : '') + '"><b>' + esc(o.number || '—') + '</b><span class="when">' + (late ? esc(t('late')) : esc(dayLabel(o.ship_by) + ' ' + hm(o.ship_by))) + '</span><span class="st">' + esc(t(o.status === 'new' ? 'tocut' : o.status)) + '</span><span class="mm">' + (m ? (m / 100).toLocaleString(loc(), { maximumFractionDigits: 1 }) + ' m' : '') + '</span></li>';
    }).join('') + '</ol>' + (open.length > 6 ? '<p class="more">' + esc(t('more', open.length - 6)) + '</p>' : '') : '<p class="quiet">—</p>');
  }
  function clock() {
    const n = new Date();
    $('clock').innerHTML = esc(new Intl.DateTimeFormat(loc(), { hour: '2-digit', minute: '2-digit' }).format(n)) + '<small>' + esc(String(n.getSeconds()).padStart(2, '0')) + '</small>';
    const d = new Intl.DateTimeFormat(loc(), { weekday: 'long', day: 'numeric', month: 'long' }).format(n);
    $('date').textContent = d.charAt(0).toUpperCase() + d.slice(1) + (tzName ? ' · ' + t('tz') + ' ' + tzName.split('/').pop()!.replace(/_/g, ' ') : '');
  }
  function status(ok: boolean) {
    const s = $('status'); s.className = 'status ' + (ok ? 'ok' : 'bad');
    s.textContent = demo ? t('demo') : ok ? t('live') + (lastOk ? ' · ' + t('updated') + ' ' + lastOk : '') : t('offline');
  }
  function flash(o: Order) {
    const f = $('flash');
    f.innerHTML = '<p>' + esc(t('newOrder')) + '</p><b>' + esc(o.number || '—') + '</b><span>' + esc(o.lines.map(x => (x.design ? t('design') + ' ' + x.design + ' · ' : '') + len(x)).join('   ·   ')) + '</span>';
    f.className = 'flash on'; chime();
    setTimeout(() => { f.className = 'flash'; }, 9000);
  }

  // ---------- data ----------
  function take(list: Order[]) {
    const fresh = list.filter(o => !seen[o.id]);
    list.forEach(o => { seen[o.id] = true; });
    orders = list; draw();
    if (!first && fresh.length) flash(fresh.sort((a, b) => b.created_at.localeCompare(a.created_at))[0]);
    first = false;
  }
  function poll() {
    fetch('/api/screen/orders', { headers: { authorization: 'Bearer ' + token }, cache: 'no-store' }).then(r => {
      if (r.status === 401) { localStorage.removeItem(TOKEN); token = ''; $('board').className = 'board off'; pair(t('revoked')); throw new Error('revoked'); }
      if (!r.ok) throw new Error('http ' + r.status);
      return r.json();
    }).then((j: { orders: Order[] }) => {
      failures = 0; lastOk = new Intl.DateTimeFormat(loc(), { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date());
      take(j.orders); status(true); setTimeout(poll, 10000);
    }).catch((e: Error) => { if (e.message === 'revoked') return; failures++; status(false); setTimeout(poll, Math.min(60000, 10000 * failures)); });
  }

  // ---------- linking: show a code, wait for the owner to type it in the admin ----------
  let pairTimer = 0;
  function pair(note?: string) {
    clearTimeout(pairTimer);
    $('pair').className = 'pair on';
    fetch('/api/screen/pair', { method: 'POST' }).then(r => { if (!r.ok) throw new Error('http ' + r.status); return r.json(); }).then((p: { id: string; code: string; poll: string; minutes: number }) => {
      const until = Date.now() + p.minutes * 60000;
      $('pair').innerHTML = '<div class="pair-box">' + $('brand').innerHTML + '<h1>' + esc(t('link')) + '</h1>' + (note ? '<p class="note">' + esc(note) + '</p>' : '') + '<p>' + esc(t('linkHow')) + '</p><p class="code">' + esc(p.code.slice(0, 3)) + ' ' + esc(p.code.slice(3)) + '</p><p class="small">' + esc(t('valid', p.minutes)) + '</p><p><a href="#demo">' + esc(t('seeDemo')) + '</a></p></div>';
      const wait = () => {
        if (Date.now() > until) { pair(); return; }
        fetch('/api/screen/pair/' + p.id + '?s=' + encodeURIComponent(p.poll), { cache: 'no-store' }).then(r => r.status === 410 ? { expired: true } : r.json()).then((j: { token?: string; expired?: boolean }) => {
          if (j.token) { token = j.token; localStorage.setItem(TOKEN, token); $('pair').className = 'pair'; begin(); return; }
          if (j.expired) { pair(); return; }
          pairTimer = window.setTimeout(wait, 3000);
        }).catch(() => { pairTimer = window.setTimeout(wait, 6000); });
      };
      pairTimer = window.setTimeout(wait, 3000);
    }).catch(() => { $('pair').innerHTML = '<div class="pair-box"><h1>' + esc(t('offline')) + '</h1></div>'; pairTimer = window.setTimeout(() => pair(note), 15000); });
  }

  // ---------- demonstration: fictional orders, nothing sent or read ----------
  function sample(): Order[] {
    const n = Date.now(), iso = (min: number) => new Date(n - min * 60000).toISOString(), soon = (min: number) => new Date(n + min * 60000).toISOString();
    const ln = (fr: string, en: string, cfr: string, cen: string, sw: string, design: string, no: string, qty: number, split = false): Line => ({ name: { fr: fr, en: en }, colour: { fr: cfr, en: cen }, sw: sw, design: design, colourNo: no, material: '', unit: 'm', qty: qty, split: split, direction: 'none' });
    return [
      { id: 'd1', number: 'LN-2026-0214', created_at: iso(3), ship_by: soon(240), status: 'new', method: 'relay', country: 'FR', city: 'Lyon', postcode: '69003', who: 'Camille T.', demo: 1, shipped_at: null, lines: [ln('Popeline de coton « Prairie »', 'Cotton poplin ‘Meadow’', 'Écru', 'Ecru', 'cot-prairie-ecru', '2300', '1', 240, true), ln('Lin lavé « Dune »', 'Washed linen ‘Dune’', 'Naturel', 'Natural', 'lin-dune-naturel', '2335', '1', 150)] },
      { id: 'd2', number: 'LN-2026-0213', created_at: iso(48), ship_by: soon(150), status: 'cutting', method: 'home', country: 'FR', city: 'Paris', postcode: '75011', who: 'Inès S.', demo: 1, shipped_at: null, lines: [ln('Velours extensible « Opéra »', 'Stretch velvet ‘Opera’', 'Émeraude', 'Emerald', 'vel-opera-emeraude', '2398', '2', 300)] },
      { id: 'd3', number: 'LN-2026-0212', created_at: iso(130), ship_by: soon(90), status: 'ready', method: 'relay', country: 'BE', city: 'Bruxelles', postcode: '1050', who: 'Léa M.', demo: 1, shipped_at: null, lines: [ln('Satin duchesse « Gala »', 'Duchess satin ‘Gala’', 'Ivoire', 'Ivory', 'sat-gala-ivoire', '2391', '3', 420, true)] },
      { id: 'd4', number: 'LN-2026-0209', created_at: iso(1500), ship_by: iso(20), status: 'new', method: 'home', country: 'FR', city: 'Nantes', postcode: '44000', who: 'Hugo B.', demo: 1, shipped_at: null, lines: [ln('Double gaze de coton « Confettis »', 'Cotton double gauze ‘Confetti’', 'Moutarde', 'Mustard', 'cot-confettis-moutarde', '2314', '2', 200)] },
      { id: 'd5', number: 'LN-2026-0207', created_at: iso(300), ship_by: iso(-60), status: 'shipped', method: 'relay', country: 'FR', city: 'Lille', postcode: '59000', who: 'Sarah K.', demo: 1, shipped_at: iso(25), lines: [ln('Jersey de coton « Essentiel »', 'Cotton jersey ‘Essential’', 'Marine', 'Navy', 'jer-essentiel-marine', '2342', '3', 180)] },
    ];
  }

  function begin() {
    $('board').className = 'board';
    if (demo) { take(sample()); status(true); return; }
    poll();
  }
  function start() {
    const old = document.getElementById('old'); if (old && old.parentNode) old.parentNode.removeChild(old);
    document.documentElement.lang = L;
    const h = location.hash;
    if (/^#t=[\w-]{20,}$/.test(h)) { token = h.slice(3); localStorage.setItem(TOKEN, token); history.replaceState(null, '', location.pathname + location.search); }
    demo = h === '#demo';
    token = token || localStorage.getItem(TOKEN) || '';
    $('title').textContent = t('title');
    $('btn-sound').textContent = t('sound'); $('btn-full').textContent = t('full'); $('btn-lang').textContent = L === 'fr' ? 'EN' : 'FR';
    $('btn-sound').onclick = () => {
      try { const C = (window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }); ac = ac || new (C.AudioContext || C.webkitAudioContext!)(); void ac.resume(); } catch (e) { /* no sound */ }
      soundOn = true; $('btn-sound').textContent = t('soundOn'); chime();
      try { const n = navigator as unknown as { wakeLock?: { request(k: string): Promise<unknown> } }; if (n.wakeLock) void n.wakeLock.request('screen').catch(() => null); } catch (e) { /* the TV may sleep */ }
    };
    $('btn-full').onclick = () => { const d = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void }; try { if (d.requestFullscreen) { const r = d.requestFullscreen() as Promise<void> | undefined; if (r && r.catch) r.catch(() => null); } else if (d.webkitRequestFullscreen) d.webkitRequestFullscreen(); } catch (e) { /* not on this TV */ } };
    $('btn-lang').onclick = () => { L = L === 'fr' ? 'en' : 'fr'; localStorage.setItem('linore.screenLang', L); location.reload(); };
    clock(); setInterval(clock, 1000);
    const tips = t('tips').split('|');
    const showTip = () => { $('tip').textContent = tips[tip % tips.length]; tip++; };
    showTip(); setInterval(showTip, 9000);
    setInterval(() => { if (orders.length) draw(); }, 30000);
    window.addEventListener('hashchange', () => location.reload());
    if (demo || token) begin(); else { $('board').className = 'board off'; pair(); }
  }
  start();
})();
