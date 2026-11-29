// Festive particles over the page: snow at Christmas, slow gold dust for Black Friday. One canvas that
// never takes a tap (pointer-events: none), draws at 30 frames a second, rests in hidden tabs and is
// skipped for people who ask for reduced motion. Fewer particles on phones.
export function festive(kind: 'christmas' | 'blackfriday') {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || document.querySelector('canvas.festive')) return;
  const c = document.createElement('canvas'); c.className = 'festive'; c.setAttribute('aria-hidden', 'true'); document.body.append(c);
  const g = c.getContext('2d'); if (!g) return;
  const dpr = Math.min(devicePixelRatio || 1, 1.5); let W = 0, H = 0;
  const size = () => { W = innerWidth; H = innerHeight; c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); g.setTransform(dpr, 0, 0, dpr, 0, 0); };
  size(); addEventListener('resize', size, { passive: true });
  const snow = kind === 'christmas', n = innerWidth < 720 ? (snow ? 38 : 26) : (snow ? 80 : 50);
  const P = Array.from({ length: n }, () => ({ x: Math.random() * W, y: Math.random() * H, r: snow ? 1.2 + Math.random() * 2.6 : .9 + Math.random() * 1.7, v: snow ? .4 + Math.random() * .9 : .18 + Math.random() * .4, s: Math.random() * 6.283, a: snow ? .55 + Math.random() * .45 : .45 + Math.random() * .5 }));
  let last = 0;
  const frame = (t: number) => {
    requestAnimationFrame(frame);
    if (document.hidden || t - last < 33) return;
    last = t; g.clearRect(0, 0, W, H);
    for (const p of P) {
      p.y += p.v; p.s += .02; p.x += Math.sin(p.s) * (snow ? .5 : .25);
      if (p.y > H + 6) { p.y = -6; p.x = Math.random() * W; }
      g.globalAlpha = snow ? p.a : p.a * (.55 + .45 * Math.sin(p.s * 3));
      g.fillStyle = snow ? '#ffffff' : '#E9C46A';
      g.shadowColor = snow ? 'rgba(62,95,134,.55)' : 'rgba(201,166,70,.9)'; g.shadowBlur = snow ? 3 : 6;
      g.beginPath(); g.arc(p.x, p.y, p.r, 0, 6.283); g.fill();
    }
  };
  requestAnimationFrame(frame);
}
