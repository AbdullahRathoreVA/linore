// 3D Fabric Studio in raw WebGL (no library). Illustrative, not physics: parametric shapes whose folds,
// sheen and transparency follow the fabric's recorded drape, sheen and opacity. Renders only on demand.
import { catalog, loadT, lang } from './store.ts';
import { swatchSvg } from '../core/swatch.ts';
import type { ProductPublic } from '../core/types.ts';

type Mode = 'flat' | 'drape' | 'folded' | 'curtain' | 'dress' | 'cushion';
type Fn = (u: number, v: number, soft: number) => [number, number, number];
const TAU = Math.PI * 2;
const SHAPES: Record<Mode, { f: Fn; nu: number; nv: number; uv: [number, number]; pitch: number }> = {
  flat: { f: (u, v) => [(u - .5) * 1.5, (v - .5) * 1.5, .015 * Math.sin(u * 9) * Math.sin(v * 7)], nu: 24, nv: 24, uv: [2, 2], pitch: .15 },
  drape: { f: (u, v, s) => { const a = (.03 + .11 * v) * (.5 + s * .5), k = 3 + Math.round(s * 4); return [(u - .5) * 1.3 * (1 + .12 * v * s), .9 - v * 1.75, a * Math.sin(u * k * TAU + v * 1.3)]; }, nu: 90, nv: 70, uv: [6.5, 8.75], pitch: .05 },
  curtain: { f: (u, v, s) => { const k = 8 + Math.round(s * 3), a = (.06 + .03 * (1 - v)) * (.6 + s * .4); return [(u - .5) * 2.1 - .1 * Math.sin(v * Math.PI) * (u - .5), 1 - v * 2.05, a * Math.sin(u * k * TAU)]; }, nu: 140, nv: 60, uv: [10.5, 10.25], pitch: .02 },
  folded: { f: (u, v) => {
    const x = (u - .5) * 1.4, w = .012 * Math.sin(u * 14 + v * 5);
    if (v < .45) { const t = v / .45; return [x, -.85 + t * 1.3, .075 + w]; }
    if (v < .55) { const a = (v - .45) / .1 * Math.PI; return [x, .45 + Math.sin(a) * .075, Math.cos(a) * .075]; }
    const t = (v - .55) / .45; return [x, .45 - t * 1.05, -.075 - w - t * .05];
  }, nu: 50, nv: 90, uv: [7, 11], pitch: .3 },
  dress: { f: (u, v, s) => {
    const th = u * TAU, y = .95 - v * 1.85, wv = .27;
    let r = v < wv ? .23 - .05 * Math.sin(v / wv * Math.PI / 2) : .18 + .5 * Math.pow((v - wv) / (1 - wv), 1.15) * (.55 + .45 * s);
    if (v > wv) r += .025 * (.5 + s) * Math.sin(th * (10 + Math.round(s * 6))) * ((v - wv) / (1 - wv));
    return [r * Math.cos(th), y, r * Math.sin(th) * .85];
  }, nu: 120, nv: 70, uv: [9, 9], pitch: .08 },
  cushion: { f: (u, v) => { const x = 2 * u - 1, y = 2 * v - 1; return [x * .65, y * .65, .2 * (1 - x ** 4) * (1 - y ** 4)]; }, nu: 40, nv: 40, uv: [3.25, 3.25], pitch: .35 },
};
const LIGHTS = { day: { dir: [-.5, .8, .7], col: [1, .99, .96], amb: [.42, .45, .5] }, warm: { dir: [.6, .6, .8], col: [1.05, .86, .66], amb: [.32, .27, .24] }, studio: { dir: [-.2, .5, 1], col: [1.1, 1.08, 1.04], amb: [.36, .36, .36] } };
function mesh(m: Mode, soft: number) {
  const { f, nu, nv } = SHAPES[m], pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [], e = 1e-3;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const u = i / nu, v = j / nv, p = f(u, v, soft), pu = f(Math.min(1, u + e), v, soft), pv = f(u, Math.min(1, v + e), soft);
    const du = [pu[0] - p[0], pu[1] - p[1], pu[2] - p[2]], dv = [pv[0] - p[0], pv[1] - p[1], pv[2] - p[2]];
    let n = [du[1] * dv[2] - du[2] * dv[1], du[2] * dv[0] - du[0] * dv[2], du[0] * dv[1] - du[1] * dv[0]];
    const l = Math.hypot(n[0], n[1], n[2]) || 1; n = n.map(x => -x / l);
    pos.push(...p); nor.push(...n); uv.push(u, v);
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), uv: new Float32Array(uv), idx: new Uint16Array(idx) };
}
const VS = `attribute vec3 p;attribute vec3 n;attribute vec2 t;uniform mat4 mvp;uniform mat4 model;varying vec3 vN;varying vec3 vP;varying vec2 vT;
void main(){vec4 w=model*vec4(p,1.);vP=w.xyz;vN=mat3(model)*n;vT=t;gl_Position=mvp*vec4(p,1.);}`;
const FS = `precision mediump float;uniform sampler2D tex;uniform vec3 L;uniform vec3 C;uniform vec3 A;uniform vec3 E;uniform float sh;uniform float gl;uniform float al;uniform float vel;uniform vec2 sc;varying vec3 vN;varying vec3 vP;varying vec2 vT;
void main(){vec3 N=normalize(vN);if(!gl_FrontFacing)N=-N;vec3 l=normalize(L);vec3 V=normalize(E-vP);vec3 H=normalize(l+V);vec3 b=texture2D(tex,vT*sc).rgb;
float w=max((dot(N,l)+.35)/1.35,0.);float s=pow(max(dot(N,H),0.),gl)*sh;float r=pow(1.-max(dot(N,V),0.),3.)*vel;
gl_FragColor=vec4(b*(A+C*w)+C*s+b*r*.7,al);}`;
const mul = (a: Float32Array, b: Float32Array) => { const o = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k]; o[i * 4 + j] = s; } return o; };
const persp = (fov: number, asp: number, n: number, f: number) => { const t = 1 / Math.tan(fov / 2); return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]); };
const rotY = (a: number) => new Float32Array([Math.cos(a), 0, -Math.sin(a), 0, 0, 1, 0, 0, Math.sin(a), 0, Math.cos(a), 0, 0, 0, 0, 1]);
const rotX = (a: number) => new Float32Array([1, 0, 0, 0, 0, Math.cos(a), Math.sin(a), 0, 0, -Math.sin(a), Math.cos(a), 0, 0, 0, 0, 1]);
const trans = (x: number, y: number, z: number) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);

export async function init() {
  const t = await loadT(), cat = await catalog();
  const stage = document.querySelector<HTMLElement>('.stage')!, canvas = stage.querySelector('canvas')!, form = document.querySelector<HTMLFormElement>('[data-studio-controls]')!;
  const pre = new URLSearchParams(location.search).get('f');
  if (pre && form.fabric.querySelector(`option[value="${CSS.escape(pre)}"]`)) form.fabric.value = pre;
  const find = (vid: string): [ProductPublic, ProductPublic['variants'][0]] | null => { for (const p of cat.products) { const v = p.variants.find(x => x.id === vid); if (v) return [p, v]; } return null; };
  const start = async () => {
    const gl = canvas.getContext('webgl', { antialias: true, premultipliedAlpha: false });
    if (!gl) { (form.querySelector('[data-studio-fallback]') as HTMLElement).hidden = false; const f = find(form.fabric.value); if (f) (stage.querySelector('.stage-poster') as HTMLImageElement).src = `/img/sw/${f[1].id}.svg`; return; }
    stage.classList.add('live');
    const sh = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const prog = gl.createProgram()!; gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog); gl.useProgram(prog);
    const U = (n: string) => gl.getUniformLocation(prog, n);
    const buf = (data: Float32Array, attr: string, size: number) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); const loc = gl.getAttribLocation(prog, attr); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0); };
    const ibo = gl.createBuffer();
    let count = 0, yaw = -.35, zoom = 1, raf = 0;
    const textures = new Map<string, WebGLTexture>();
    const texture = (p: ProductPublic, v: ProductPublic['variants'][0]) => new Promise<WebGLTexture>(res => {
      if (textures.has(v.id)) return res(textures.get(v.id)!);
      const img = new Image(), svg = swatchSvg({ id: v.id, pattern: p.pattern, type: p.type, hex: v.hex, hex2: v.hex2, scaleCm: p.scaleCm, sheen: 0, opacity: 'opaque' }, 512);
      img.onload = () => {
        const c = document.createElement('canvas'); c.width = c.height = 512; c.getContext('2d')!.drawImage(img, 0, 0, 512, 512);
        const tx = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, tx); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, c);
        gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        textures.set(v.id, tx); res(tx);
      };
      img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    });
    const build = () => {
      const f = find(form.fabric.value); if (!f) return;
      const soft = (f[0].drape - 1) / 4, m = mesh(form.mode.value as Mode, soft);
      buf(m.pos, 'p', 3); buf(m.nor, 'n', 3); buf(m.uv, 't', 2);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.idx, gl.STATIC_DRAW); count = m.idx.length;
      stage.classList.toggle('flat', form.mode.value === 'flat');
    };
    const resize = () => { const d = Math.min(devicePixelRatio || 1, 2), r = canvas.getBoundingClientRect(); canvas.width = Math.round(r.width * d); canvas.height = Math.round(r.height * d); };
    const draw = async () => {
      raf = 0;
      const a = find(form.fabric.value), b = form.compare.value ? find(form.compare.value) : null;
      if (!a) return;
      const views = b ? [a, b] : [a], mode = form.mode.value as Mode, Lt = LIGHTS[form.light.value as keyof typeof LIGHTS] || LIGHTS.day;
      const tex = await Promise.all(views.map(([p, v]) => texture(p, v)));
      gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(.93, .91, .86, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.enable(gl.SCISSOR_TEST);
      views.forEach(([p], i) => {
        const w = canvas.width / views.length, x = Math.round(w * i);
        gl.viewport(x, 0, Math.round(w), canvas.height); gl.scissor(x, 0, Math.round(w), canvas.height);
        const model = mul(rotY(yaw), rotX(SHAPES[mode].pitch));
        const view = trans(0, 0, -3.1 / zoom), proj = persp(.72, w / canvas.height, .1, 20), mvp = mul(proj, mul(view, model));
        gl.uniformMatrix4fv(U('mvp'), false, mvp); gl.uniformMatrix4fv(U('model'), false, model);
        gl.uniform3fv(U('L'), Lt.dir); gl.uniform3fv(U('C'), Lt.col); gl.uniform3fv(U('A'), Lt.amb); gl.uniform3fv(U('E'), [0, 0, 3.1 / zoom]);
        gl.uniform1f(U('sh'), [.04, .12, .35, .55][p.sheen] ?? .04); gl.uniform1f(U('gl'), p.sheen >= 2 ? 48 : 12); gl.uniform1f(U('vel'), p.type.includes('velvet') || p.type === 'corduroy' ? .55 : 0);
        gl.uniform1f(U('al'), p.opacity === 'sheer' ? .62 : p.opacity === 'semi' ? .88 : 1); gl.uniform2fv(U('sc'), SHAPES[mode].uv);
        gl.bindTexture(gl.TEXTURE_2D, tex[i]);
        gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
      });
      gl.disable(gl.SCISSOR_TEST);
      const labels = stage.querySelector('.cmp-labels') || stage.appendChild(Object.assign(document.createElement('p'), { className: 'cmp-labels note' }));
      labels.textContent = b ? `${a[0].name[lang()] || a[0].name.fr}  |  ${b[0].name[lang()] || b[0].name.fr}` : '';
    };
    const render = () => { if (!raf) raf = requestAnimationFrame(() => { draw(); }); };
    resize(); build(); render();
    new ResizeObserver(() => { resize(); render(); }).observe(canvas);
    form.addEventListener('change', e => { const n = (e.target as HTMLInputElement).name; if (n === 'mode' || n === 'fabric') build(); render(); });
    form.zoom.addEventListener('input', () => { zoom = Number(form.zoom.value); render(); });
    let drag: number | null = null;
    canvas.addEventListener('pointerdown', e => { drag = e.clientX; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', e => { if (drag === null) return; yaw += (e.clientX - drag) * .01; drag = e.clientX; render(); });
    canvas.addEventListener('pointerup', () => { drag = null; });
    canvas.addEventListener('keydown', e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { yaw += e.key === 'ArrowLeft' ? -.15 : .15; render(); } });
    canvas.tabIndex = 0;
    let auto = !matchMedia('(prefers-reduced-motion: reduce)').matches, vis = true;
    const spin = () => { if (!auto || !vis || document.hidden) return; yaw += .006; render(); requestAnimationFrame(spin); };
    const stop = () => { auto = false; };
    canvas.addEventListener('pointerdown', stop); canvas.addEventListener('keydown', stop);
    new IntersectionObserver(([e]) => { const was = vis; vis = e.isIntersecting; if (vis && !was) requestAnimationFrame(spin); }).observe(canvas);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) requestAnimationFrame(spin); });
    requestAnimationFrame(spin);
  };
  start();
  void t;
}
