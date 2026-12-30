import * as THREE from 'three';
import { wheelMaterials } from './car/wheels.js';
import { cabinMaterials } from './car/cabin.js';
import { exhaustMaterials } from './car/exhaust.js';
import { coolingMaterials } from './car/cooling-mats.js';
import { SKIN, MARKS } from './car/s58.js';
const canvas = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; };
const tex = (c, { srgb = true, rep = null, an = 8 } = {}) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; if (rep) t.repeat.set(...rep); t.anisotropy = an; return t; };
const rnd = (s => () => (s = Math.imul(s ^ s >>> 15, 1 | s) + 0x6D2B79F5 | 0, ((s ^ s >>> 14) >>> 0) / 4294967296))(7);

export const PAINTS = [
  { g: 'std', id: 'iom', name: 'Isle of Man Green', c: '#0a5a3c', m: 0.72, r: 0.34, f: 0.55 },
  { g: 'std', id: 'yellow', name: 'São Paulo Yellow', c: '#c9d21a', m: 0, r: 0.5, f: 0 },
  { g: 'std', id: 'toronto', name: 'Toronto Red', c: '#9e0f1b', m: 0.62, r: 0.34, f: 0.5 },
  { g: 'std', id: 'portimao', name: 'Portimao Blue', c: '#12429a', m: 0.66, r: 0.34, f: 0.55 },
  { g: 'std', id: 'brooklyn', name: 'Brooklyn Grey', c: '#8e989d', m: 0.6, r: 0.38, f: 0.45 },
  { g: 'std', id: 'skyscraper', name: 'Skyscraper Grey', c: '#5a5c5f', m: 0.68, r: 0.36, f: 0.5 },
  { g: 'std', id: 'white', name: 'Alpine White', c: '#e6e8e7', m: 0, r: 0.5, f: 0 },
  { g: 'std', id: 'black', name: 'Black Sapphire', c: '#0b0d11', m: 0.55, r: 0.36, f: 0.6 },
  { g: 'ind', id: 'tanzanite', name: 'Tanzanite Blue II', c: '#0b2350', m: 0.74, r: 0.33, f: 0.7 },
  { g: 'ind', id: 'sanmarino', name: 'San Marino Blue', c: '#0f3f9e', m: 0.7, r: 0.33, f: 0.6 },
  { g: 'ind', id: 'velvet', name: 'Velvet Blue', c: '#1c2050', m: 0.7, r: 0.34, f: 0.6 },
  { g: 'ind', id: 'voodoo', name: 'Voodoo Blue', c: '#0d4f97', m: 0, r: 0.5, f: 0 },
  { g: 'ind', id: 'laguna', name: 'Laguna Seca Blue', c: '#2b7dbf', m: 0, r: 0.5, f: 0 },
  { g: 'ind', id: 'dravit', name: 'Dravit Grey', c: '#39352f', m: 0.72, r: 0.36, f: 0.75 },
  { g: 'ind', id: 'oxide', name: 'Oxide Grey II', c: '#54524f', m: 0.7, r: 0.37, f: 0.55 },
  { g: 'ind', id: 'malachite', name: 'Malachite Green', c: '#0c3a30', m: 0.7, r: 0.34, f: 0.6 },
  { g: 'ind', id: 'signal', name: 'Signal Green', c: '#0f7a2f', m: 0, r: 0.5, f: 0 },
  { g: 'ind', id: 'mantis', name: 'Verde Mantis', c: '#4b9417', m: 0.3, r: 0.42, f: 0.3 },
  { g: 'ind', id: 'speed', name: 'Speed Yellow', c: '#e2ab00', m: 0, r: 0.5, f: 0 },
  { g: 'ind', id: 'dakar', name: 'Dakar Yellow', c: '#cf9110', m: 0, r: 0.5, f: 0 },
  { g: 'ind', id: 'fire', name: 'Fire Red', c: '#a30b18', m: 0.4, r: 0.38, f: 0.35 },
  { g: 'ind', id: 'imola', name: 'Imola Red', c: '#76070f', m: 0.15, r: 0.44, f: 0.1 },
  { g: 'ind', id: 'aventurin', name: 'Aventurin Red', c: '#560914', m: 0.74, r: 0.33, f: 0.75 },
  { g: 'jub', id: 'interlagos', name: 'Interlagos Blue', c: '#1b2f8c', m: 0.72, r: 0.33, f: 0.6 },
  { g: 'jub', id: 'techno', name: 'Techno Violet', c: '#3a2352', m: 0.7, r: 0.34, f: 0.6 },
  { g: 'jub', id: 'limerock', name: 'Lime Rock Grey', c: '#8a8d8f', m: 0.62, r: 0.38, f: 0.45 },
  { g: 'jub', id: 'cinnabar', name: 'Cinnabar Red', c: '#a61d12', m: 0, r: 0.5, f: 0 },
  { g: 'jub', id: 'fireorange', name: 'Fire Orange III', c: '#ca3c06', m: 0, r: 0.48, f: 0 },
  { g: 'fro', id: 'frozen', name: 'Frozen Portimao Blue', c: '#1d4c9c', m: 0.62, r: 0.46, f: 0.5, matte: true },
  { g: 'fro', id: 'fblack', name: 'Frozen Black', c: '#17181a', m: 0.6, r: 0.48, f: 0.5, matte: true },
  { g: 'fro', id: 'fdark', name: 'Frozen Dark Grey', c: '#3d4043', m: 0.64, r: 0.47, f: 0.5, matte: true },
  { g: 'fro', id: 'fpure', name: 'Frozen Pure Grey', c: '#8b8f91', m: 0.6, r: 0.47, f: 0.45, matte: true },
  { g: 'fro', id: 'fwhite', name: 'Frozen Brilliant White', c: '#dcdfe1', m: 0.35, r: 0.5, f: 0.3, matte: true },
  { g: 'fro', id: 'forange', name: 'Frozen Orange', c: '#c4511a', m: 0.62, r: 0.46, f: 0.5, matte: true },
];
/* Where each colour was offered. Shades are matched by eye, since BMW publishes no screen values. */
export const PAINT_GROUPS = [['std', 'Standard at launch'], ['ind', 'BMW Individual'], ['jub', '50 Jahre BMW M, US and Canada'], ['fro', 'Frozen (matte)']];
function flakes() {
  const n = 256, c = canvas(n, n, (g) => { const d = g.createImageData(n, n); for (let i = 0; i < n * n; i++) { const a = rnd() * 6.283, k = rnd() ** 2 * 70; d.data.set([128 + Math.cos(a) * k, 128 + Math.sin(a) * k, 235, 255], i * 4); } g.putImageData(d, 0, 0); });
  const t = tex(c, { srgb: false, rep: [15, 15], an: 16 }); return t;
}
function weave() {
  const n = 64, col = canvas(n, n, g => { for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const o = ((x + y) % 4) < 2; const gr = o ? g.createLinearGradient(x * 8, 0, x * 8 + 8, 0) : g.createLinearGradient(0, y * 8, 0, y * 8 + 8); const a = o ? ['#17181a', '#34363a', '#17181a'] : ['#0b0c0d', '#1c1d20', '#0b0c0d']; a.forEach((q, i) => gr.addColorStop(i / 2, q)); g.fillStyle = gr; g.fillRect(x * 8, y * 8, 8, 8); } });
  return tex(col, { rep: [62, 62], an: 16 });
}
function mpowerTex() { const c = document.createElement('canvas'); c.width = 1024; c.height = 190; const g = c.getContext('2d'); ['#4aa3df', '#1c3f94', '#e22718'].forEach((k, i) => { g.fillStyle = k; g.beginPath(); g.moveTo(70 + i * 46, 24); g.lineTo(112 + i * 46, 24); g.lineTo(72 + i * 46, 166); g.lineTo(30 + i * 46, 166); g.fill(); }); g.fillStyle = '#e6e9eb'; g.font = 'italic 700 176px "Barlow Condensed", "Arial Narrow", sans-serif'; g.textBaseline = 'middle'; g.fillText('M POWER', 226, 101, 760); return tex(c); }
function roundelTex() {
  return tex(canvas(1024, 1024, (g, w) => { const c = w / 2, ring = g.createLinearGradient(0, 0, w, w); ring.addColorStop(0, '#e8eaec'); ring.addColorStop(.5, '#9ea3a7'); ring.addColorStop(1, '#dfe2e4');
    const disc = (r, f) => { g.fillStyle = f; g.beginPath(); g.arc(c, c, r, 0, 7); g.fill(); }; disc(c, ring); disc(c * .955, '#08090b'); disc(c * .585, ring);
    for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#f4f5f5' : '#1f86d2'; g.beginPath(); g.moveTo(c, c); g.arc(c, c, c * .545, (i - .0) * Math.PI / 2, (i + 1) * Math.PI / 2); g.fill(); }
    g.fillStyle = '#eceeef'; g.font = '700 190px "Barlow Condensed",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const [t, a] of [['B', -.66], ['M', 0], ['W', .66]]) { g.save(); g.translate(c, c); g.rotate(a); g.scale(1.12, 1); g.fillText(t, 0, -c * .765); g.restore(); } }), {});
}
/* M tricolour + model name; also drives the small fender badge */
function badgeTex(sub = true) {
  if (sub) return tex(canvas(704, 320, g => { // 2025 trunk badge: squared letters joined to the stripes, thin silver outline, slanted plate
    const P = p => { g.beginPath(); p.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.closePath(); }, fill = (p, c) => { P(p); g.fillStyle = c; g.fill(); };
    const st = [[[92, 8], [149, 8], [81, 220], [26, 220]], [[149, 8], [199, 8], [145, 220], [81, 220]], [[199, 8], [258, 8], [208, 220], [145, 220]]], M = [[258, 8], [332, 8], [338, 104], [372, 8], [443, 8], [432, 220], [366, 220], [378, 120], [342, 220], [280, 220], [306, 124], [250, 220], [208, 220]], N = [[472, 8], [690, 8], [684, 98], [675, 113], [683, 128], [676, 220], [464, 220], [466, 168], [612, 168], [614, 137], [530, 137], [533, 91], [617, 91], [619, 60], [470, 60]];
    g.clearRect(0, 0, 704, 320); g.lineJoin = 'round'; g.strokeStyle = '#c6cbcf'; g.lineWidth = 11; for (const p of [[[92, 8], [258, 8], [208, 220], [26, 220]], M, N]) { P(p); g.stroke(); }
    fill(st[0], '#3f9fe4'); fill(st[1], '#1b2f77'); fill(st[2], '#dd2029'); fill(M, '#0b0c0e'); fill(N, '#0b0c0e');
    fill([[16, 234], [686, 234], [664, 316], [2, 316]], '#0b0c0e'); fill([[34, 258], [116, 258], [107, 290], [25, 290]], '#dfe2e4'); g.fillStyle = '#e6e8ea'; g.font = 'italic 600 76px "Barlow Condensed",sans-serif'; g.textBaseline = 'middle'; g.letterSpacing = '7px'; const k = 516 / g.measureText('competition').width; g.scale(k, 1); g.fillText('competition', 132 / k, 272); }), {});
  return tex(canvas(704, 320, (g, w, h) => { g.clearRect(0, 0, w, h); const H = sub ? 220 : 300, sk = H * .30, bar = (x, bw, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(x + sk, 8); g.lineTo(x + sk + bw, 8); g.lineTo(x + bw, H); g.lineTo(x, H); g.fill(); };
    bar(26, 50, '#37a5e6'); bar(80, 50, '#1b2f77'); bar(134, 54, '#e2202c'); g.save(); g.transform(1, 0, -.29, 1, 70, 0); g.fillStyle = sub ? '#0c0d0f' : '#dfe2e4'; g.strokeStyle = sub ? '#101113' : '#8d9296'; g.lineWidth = sub ? 7 : 4; g.font = `800 ${H * 1.22}px "Barlow Condensed",sans-serif`; g.textBaseline = 'alphabetic'; g.scale(sub ? 1.20 : 1.36, 1);
    const t = sub ? 'M3' : 'M', x = sub ? 214 : 182; g.strokeText(t, x, H - 6); g.fillText(t, x, H - 6); g.restore(); if (sub) { g.fillStyle = '#0b0c0e'; g.fillRect(4, 236, 668, 80); g.fillStyle = '#e6e8ea'; g.fillRect(20, 262, 78, 26); g.font = 'italic 600 74px "Barlow Condensed",sans-serif'; g.textBaseline = 'middle'; g.letterSpacing = '9px'; g.fillText('competition', 128, 274); } }), {});
}
/* glass: tinted body plus full-strength reflections on top, instead of fading the reflections with the tint */
function glazed(o) {
  const m = new THREE.MeshPhysicalMaterial({ metalness: 0, roughness: .01, transparent: true, depthWrite: false, clearcoat: 0, ior: 1.52, ...o });
  Object.assign(m, { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });
  m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'float gNV = saturate(dot(normal, normalize(vViewPosition))); float gF = .04 + .96 * pow(1. - gNV, 5.); vec3 gBody = totalDiffuse * diffuseColor.a + max(outgoingLight - totalDiffuse, vec3(0.)); gl_FragColor = vec4(gBody, clamp(diffuseColor.a + gF * (1. - diffuseColor.a), 0., 1.));'); };
  m.customProgramCacheKey = () => 'glazed'; return m;
}
/* paint that goes black inside the shut lines, where no light gets in */
function gapped(m) { m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('void main() {', 'varying float vDeep;\nvoid main() { vDeep = uv.x;'); s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying float vDeep;\nvoid main() {').replace('#include <opaque_fragment>', 'outgoingLight *= mix(1., .03, smoothstep(7., 34., vDeep));\n#include <opaque_fragment>'); }; m.customProgramCacheKey = () => 'gapped'; return m; }
/* light guide: brightest where you look straight into it, falling off towards its edges */
function tube(m) { m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance *= mix(.42, 1., pow(saturate(dot(normal, normalize(vViewPosition))), 1.6));'); }; m.customProgramCacheKey = () => 'tube'; return m; }
function plateTex() {
  return tex(canvas(1024, 510, (g, w, h) => { const G = g.createLinearGradient(0, 0, 0, h); G.addColorStop(0, '#dfe3e6'); G.addColorStop(1, '#f1f2f2'); g.fillStyle = G; g.fillRect(0, 0, w, h); g.strokeStyle = '#1b2025'; g.lineWidth = 9; g.beginPath(); g.roundRect(14, 14, w - 28, h - 28, 30); g.stroke(); g.fillStyle = '#12161a'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 290px "Barlow Condensed",sans-serif'; g.letterSpacing = '22px'; g.fillText('S58 M3', w / 2 + 10, h / 2 + 22);
    g.font = '600 52px "Barlow Condensed",sans-serif'; g.letterSpacing = '10px'; g.fillText('COMPETITION', w / 2, 66); g.fillText('xDRIVE', w / 2, h - 58); for (const x of [150, w - 150]) for (const y of [62, h - 62]) { g.fillStyle = '#9aa0a5'; g.beginPath(); g.arc(x, y, 15, 0, 7); g.fill(); } }), {});
}
function screenTex() {
  return tex(canvas(1024, 220, (g, w, h) => { g.fillStyle = '#05070a'; g.fillRect(0, 0, w, h); g.fillStyle = '#e9eef2'; g.font = '600 74px "Barlow Condensed",sans-serif'; g.textAlign = 'center'; g.fillText('0', 235, 122); g.font = '500 20px "Barlow Condensed",sans-serif'; g.fillStyle = '#8b98a3'; g.fillText('MPH', 235, 148);
    for (let i = 0; i < 30; i++) { g.fillStyle = i > 25 ? '#e4222a' : i < 4 ? '#58b7ff' : '#28333d'; g.fillRect(46 + i * 13, 22, 9, 12 + i * .5); } g.font = '700 40px "Barlow Condensed",sans-serif'; g.fillStyle = '#fff'; g.fillText('M1', 90, 110); g.fillText('D1', 385, 110);
    g.fillStyle = '#121a22'; g.fillRect(520, 14, 490, 192); g.strokeStyle = '#2f6fb8'; g.lineWidth = 5; g.beginPath(); g.moveTo(540, 170); g.bezierCurveTo(640, 60, 700, 190, 800, 90); g.stroke(); g.fillStyle = '#1b2732'; g.fillRect(830, 30, 164, 74); g.fillRect(830, 116, 164, 74); g.fillStyle = '#cfd8df'; g.font = '500 24px "Barlow Condensed",sans-serif'; g.fillText('4WD SPORT', 912, 76); g.fillText('M TRACTION 5', 912, 162); }), {});
}
function noiseTex(a, b, n = 128) { return tex(canvas(n, n, g => { const d = g.createImageData(n, n); for (let i = 0; i < n * n; i++) { const v = a + (b - a) * rnd(); d.data.set([v, v, v, 255], i * 4); } g.putImageData(d, 0, 0); }), { srgb: false, rep: [6, 6] }); }

/* ================= S58 engine surfaces (start) =================
   Sand-cast, shot-peened, ground, milled and honed metal, plus moulded plastic, rubber and foil. The grain is laid on from three sides in the part's own space,
   so nothing has to be unwrapped, and a small 3D map of how crowded each part is (built with the engine in s58.js) darkens its pockets and corners. */
const periodic = (n, cells, r) => { const c = Float32Array.from({ length: cells * cells }, r), out = new Float32Array(n * n), k = cells / n; for (let y = 0; y < n; y++) { const v = y * k, j = v | 0, t = v - j, w = t * t * (3 - 2 * t), a = j * cells, b = (j + 1) % cells * cells; for (let x = 0; x < n; x++) { const u = x * k, i = u | 0, s = u - i, q = s * s * (3 - 2 * s), i1 = (i + 1) % cells; out[y * n + x] = (c[a + i] * (1 - q) + c[a + i1] * q) * (1 - w) + (c[b + i] * (1 - q) + c[b + i1] * q) * w; } } return out; };
/* red, green: slope of the surface; blue: height; alpha: broad patches of tone */
function grainTex(n, octaves, pits = 0, depth = 1) {
  const r = (s => () => (s = Math.imul(s ^ s >>> 15, 1 | s) + 0x6D2B79F5 | 0, ((s ^ s >>> 14) >>> 0) / 4294967296))(octaves.length * 97 + pits), h = new Float32Array(n * n), m = periodic(n, 3, r), m2 = periodic(n, 7, r), m3 = periodic(n, 17, r); for (const [c, a] of octaves) { const o = periodic(n, c, r); for (let i = 0; i < h.length; i++) h[i] += (o[i] - .5) * a; }
  for (let k = 0; k < pits; k++) { const px = r() * n, py = r() * n, R = 2 + r() * r() * 9, d = (.25 + r() * .5) * (r() < .72 ? -1 : .6), c = Math.ceil(R); for (let y = -c; y <= c; y++) for (let x = -c; x <= c; x++) { const q = Math.hypot(x, y) / R; if (q < 1) h[((py + y | 0) + n) % n * n + ((px + x | 0) + n) % n] += d * (1 - q * q) ** 2; } }
  const d = new Uint8Array(n * n * 4), b = v => Math.max(0, Math.min(255, Math.round(v * 255))); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x, dx = h[y * n + (x + 1) % n] - h[y * n + (x + n - 1) % n], dy = h[(y + 1) % n * n + x] - h[(y + n - 1) % n * n + x]; d[i * 4] = b(.5 + dx * depth); d[i * 4 + 1] = b(.5 + dy * depth); d[i * 4 + 2] = b(.5 + h[i] * .5); d[i * 4 + 3] = b(m[i] * .5 + m2[i] * .3 + m3[i] * .2); }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
/* raised casting marks, data plates and printed labels, all on one sheet. The codes are made up for this model. */
function marksTex() {
  const W = 1024, H = 512, col = document.createElement('canvas'), hgt = document.createElement('canvas'); col.width = hgt.width = W; col.height = hgt.height = H; const g = col.getContext('2d'), k = hgt.getContext('2d'); k.fillStyle = '#000'; k.fillRect(0, 0, W, H);
  const F = '"Barlow Condensed","Arial Narrow",sans-serif', raise = (id, t, px, w = 600, sp = 4) => { const [x, y, a, b] = MARKS[id]; for (const [c, f] of [[g, '#a9acad'], [k, '#fff']]) { c.font = `${w} ${px}px ${F}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.letterSpacing = sp + 'px'; c.fillStyle = f; c.strokeStyle = f; c.lineWidth = 3; c.fillText(t, x + a / 2, y + b / 2 + 3, a - 12); if (px > 50) c.strokeText(t, x + a / 2, y + b / 2 + 3, a - 12); } };
  raise('cast1', 'S58B30', 92, 700, 10); raise('cast2', 'AlSi7Cu0.5Mg · 26 · 07', 62, 600, 6); raise('cast3', 'M3-ATL 114', 54); raise('cast4', '>PA6-GF35<', 46); raise('cast5', '>AlSi9Cu3<', 50); for (let i = 1; i < 8; i++) raise('n' + i, String(i), 60, 700, 0); { const [x, y] = MARKS.arrow; for (const [c, f] of [[g, '#a9acad'], [k, '#fff']]) { c.fillStyle = f; c.beginPath(); c.moveTo(x + 8, y + 32); c.lineTo(x + 34, y + 10); c.lineTo(x + 34, y + 24); c.lineTo(x + 56, y + 24); c.lineTo(x + 56, y + 40); c.lineTo(x + 34, y + 40); c.lineTo(x + 34, y + 54); c.fill(); } }
  const plate = (id, bg, ink, rows, rv) => { const [x, y, a, b] = MARKS[id]; g.fillStyle = bg; g.beginPath(); g.roundRect(x + 3, y + 3, a - 6, b - 6, 10); g.fill(); k.fillStyle = '#fff'; k.beginPath(); k.roundRect(x + 3, y + 3, a - 6, b - 6, 10); k.fill(); if (rv) { g.fillStyle = 'rgba(0,0,0,.35)'; for (const [u, v] of [[14, 14], [a - 14, 14], [14, b - 14], [a - 14, b - 14]]) { g.beginPath(); g.arc(x + u, y + v, 6, 0, 7); g.fill(); } } g.fillStyle = ink; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; for (const [t, u, v, px, w = 600] of rows) { g.font = `${w} ${px}px ${F}`; g.letterSpacing = '1px'; g.fillText(t, x + u, y + v, a - u - 14); } }, code = (x, y, s, m, ink) => { g.fillStyle = ink; let q = 7; for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { q = q * 48271 % 2147483647; if (i === 0 || j === m - 1 || (i === m - 1 || j === 0 ? (i + j) % 2 === 0 : q % 100 < 50)) g.fillRect(x + i * s, y + j * s, s, s); } };
  plate('plateT', '#b9bcbd', '#1c1e20', [['TURBOCHARGER', 28, 36, 26, 700], ['M3-ATLAS MODEL', 28, 62, 20], ['No. 026-1147', 28, 92, 22], ['n max: see manual', 28, 118, 18, 500], ['DRAWN, NOT MEASURED', 28, 142, 15, 500]], 1); code(714, 60, 4, 10, '#1c1e20'); plate('plateA', '#e4e4df', '#17191b', [['GENERATOR 14 V', 22, 38, 28, 700], ['M3-ATLAS MODEL', 22, 64, 20], ['+B30  IG  BSD', 22, 96, 22], ['26 / 48', 22, 126, 22]], 0); code(956, 66, 5, 10, '#17191b');
  { const [x, y] = MARKS.qr; g.fillStyle = '#eceae2'; g.fillRect(x + 2, y + 2, 124, 124); k.fillStyle = '#777'; k.fillRect(x + 2, y + 2, 124, 124); code(x + 12, y + 12, 8, 13, '#141516'); } plate('tag', '#e9e7df', '#17191b', [['026 1147 58', 14, 40, 30, 700], ['12V  CAN  LIN', 14, 72, 22], ['PA66-GF30', 14, 102, 22]], 0);
  { const [x, y, a] = MARKS.cap; for (const [c, f] of [[g, '#c9ccce'], [k, '#fff']]) { c.strokeStyle = f; c.fillStyle = f; c.lineWidth = 7; c.beginPath(); c.arc(x + a / 2, y + a / 2, 66, 0, 7); c.stroke(); c.font = `600 26px ${F}`; c.textAlign = 'center'; c.letterSpacing = '1px'; c.fillText('0W-30', x + a / 2, y + 118); c.lineWidth = 6; c.beginPath(); c.moveTo(x + 36, y + 78); c.lineTo(x + 58, y + 62); c.lineTo(x + 104, y + 62); c.lineTo(x + 124, y + 78); c.lineTo(x + 104, y + 88); c.lineTo(x + 58, y + 88); c.closePath(); c.stroke(); } }
  { const [x, y] = MARKS.hose; g.fillStyle = '#c6c8c9'; g.font = `600 30px ${F}`; g.textAlign = 'left'; g.letterSpacing = '3px'; g.fillText('EPDM  26.07  ▸  M3-ATLAS  ▸', x + 8, y + 32); k.fillStyle = '#555'; k.fillRect(x, y + 4, 512, 40); } plate('warn', '#e8b400', '#15140f', [['350 bar', 96, 48, 40, 700], ['FUEL UNDER PRESSURE', 96, 84, 20]], 0); { const [x, y] = MARKS.warn; g.strokeStyle = '#15140f'; g.lineWidth = 7; g.lineJoin = 'round'; g.beginPath(); g.moveTo(x + 48, y + 22); g.lineTo(x + 82, y + 82); g.lineTo(x + 14, y + 82); g.closePath(); g.stroke(); g.font = `700 44px ${F}`; g.fillText('!', x + 43, y + 76); } { const [x, y] = MARKS.dot; g.fillStyle = '#2f9e56'; g.beginPath(); g.arc(x + 64, y + 64, 54, 0, 7); g.fill(); k.fillStyle = '#444'; k.beginPath(); k.arc(x + 64, y + 64, 54, 0, 7); k.fill(); }
  k.filter = 'blur(1.6px)'; k.drawImage(hgt, 0, 0); const s = k.getImageData(0, 0, W, H).data, m = k.createImageData(W, H), L = (x, y) => s[(Math.max(0, Math.min(H - 1, y)) * W + Math.max(0, Math.min(W - 1, x))) * 4] / 255; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) m.data.set([128 - (L(x + 1, y) - L(x - 1, y)) * 210, 128 + (L(x, y + 1) - L(x, y - 1)) * 210, 220, 255], (y * W + x) * 4); k.filter = 'none'; k.putImageData(m, 0, 0);
  const n = tex(hgt, { srgb: false }), c = tex(col); for (const t of [n, c]) t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return { map: c, normalMap: n };
}
const SKIN_V = 'attribute float tone;\nvarying vec3 vOP, vON; varying vec2 vTg, vRt; varying float vTone;\n';
const SKIN_F = `uniform sampler2D uSkin; uniform highp sampler2D uTab; uniform mediump sampler3D uAO, uWO; uniform vec3 uAD, uWD; uniform vec4 uWA; uniform float uFull; uniform vec4 uK, uF, uG; uniform vec3 uHue; uniform int uM; uniform mat3 normalMatrix;
varying vec3 vOP, vON; varying vec2 vTg, vRt; varying float vTone; float eOcc = 1.;
vec3 tint(float h) { h = clamp(h, 0., 1.) * 5.; vec3 a = vec3(1.), b = vec3(1.08, .90, .60), c = vec3(.86, .56, .30), d = vec3(.52, .32, .36), e = vec3(.36, .42, .62), f = vec3(.62, .60, .60); return h < 1. ? mix(a, b, h) : h < 2. ? mix(b, c, h - 1.) : h < 3. ? mix(c, d, h - 2.) : h < 4. ? mix(d, e, h - 3.) : mix(e, f, h - 4.); }
`;
const SKIN_N = `#include <normal_fragment_maps>
{ vec3 oN = normalize(vON) * faceDirection, p = vOP, w = pow(abs(oN), vec3(5.)); w /= w.x + w.y + w.z; vec3 q = p * uK.x; vec4 a = texture2D(uSkin, q.zy), b = texture2D(uSkin, q.xz + .37), c = texture2D(uSkin, q.xy + .71);
  vec3 g = (vec3(0., a.g - .5, a.r - .5) * w.x + vec3(b.r - .5, 0., b.g - .5) * w.y + vec3(c.r - .5, c.g - .5, 0.) * w.z) * uK.y * 2.; float fine = dot(vec3(a.b, b.b, c.b), w) - .5, big = texture2D(uSkin, vec2(p.x + p.y * .72, p.z - p.y * .61) * uK.x * .19 + .13).a - .5, px = length(fwidth(p));
  float occ = 0.; vec3 T = vec3(0.), B = vec3(0.); vec2 s = vec2(0.);
  if (uM == 1) { float r = length(p.yz), x = smoothstep(.5, .85, abs(oN.x)), l = texture2D(uSkin, vec2(mix(p.x, r, x) * uG.x, .31)).r - .5, k = l * uG.y * clamp(1. - px * uG.x * .35, 0., 1.); g += mix(vec3(k, 0., 0.), vec3(0., p.y, p.z) / max(r, 1e-4) * k, x); fine += l * .8; }
  else if (uM == 2) { vec3 m = abs(oN); vec2 e = m.y > .8 ? p.xz : m.x > .8 ? p.zy : p.xy; float t = e.x + sqrt(max(0., .0196 - e.y * e.y)), l = texture2D(uSkin, vec2(t * uG.x, .31)).r - .5, k = l * uG.y * clamp(1. - px * uG.x * .35, 0., 1.); g += m.y > .8 ? vec3(k, 0., 0.) : m.x > .8 ? vec3(0., 0., k) : vec3(k, 0., 0.); fine += l; }
  else if (uM > 2) { vec2 u = vTg; if (uM == 3) { vec2 h = u / uG.x, k = vec2(1., 1.732), e = mod(h, k) - k * .5, f = mod(h + k * .5, k) - k * .5; e = dot(e, e) < dot(f, f) ? e : f; float r = length(e) * 2.35; s = r < 1. ? -e * 6. * (1. - r * r) * uG.y : vec2(0.); fine += r < 1. ? (1. - r * r) * .5 : 0.; }
    else if (uM == 4) { float h = u.x / uG.x * 6.2832; s = vec2(cos(h) * uG.y, 0.); fine += sin(h) * .5; occ += .35 * (1. - (sin(h) * .5 + .5)); }
    else if (uM == 5) { float h = fract(u.x / uG.x + u.y * uG.z), e = exp(-h * 22.); s = vec2(-e * uG.y, 0.); fine += (texture2D(uSkin, vec2(h * .6, u.y * 26. + floor(u.x / uG.x + u.y * uG.z) * .37)).b - .5) - e * .4; }
    else if (uM == 6) { float l = texture2D(uSkin, vec2(dot(u, vec2(.52, .854)) * uG.x, .31)).r + texture2D(uSkin, vec2(dot(u, vec2(-.52, .854)) * uG.x, .63)).r - 1.; s = vec2(0., l * uG.y * clamp(1. - px * uG.x * .35, 0., 1.)); fine += l; }
    vec3 dp = dFdx(-vViewPosition), dq = dFdy(-vViewPosition); vec2 du = dFdx(vTg), dv = dFdy(vTg); vec3 aa = cross(dq, normal), bb = cross(normal, dp); T = aa * du.x + bb * dv.x; B = aa * du.y + bb * dv.y; float k = max(dot(T, T), dot(B, B)); k = k > 0. ? inversesqrt(k) : 0.; T *= k; B *= k; }
  int id = uM > 2 ? 0 : int(vTg.x + .5); bool still = uM > 2;
  if (id > 0) { vec4 A = texelFetch(uTab, ivec2(0, id), 0), D = texelFetch(uTab, ivec2(1, id), 0), O = texelFetch(uTab, ivec2(2, id), 0); vec3 v = clamp((p - A.xyz) / A.w + oN * 2.1, vec3(.5), D.xyz - .5) + O.xyz; occ = max(occ, smoothstep(.24, .92, texture(uAO, v / uAD).r)); still = D.w > .5; }
  if (still && uFull > .5) { vec3 v = (p + oN * uWA.w * 2.3 - uWA.xyz) / uWA.w / uWD; occ = max(occ, .92 * smoothstep(.22, .80, texture(uWO, v).r)); }
  float cv = length(fwidth(normalize(vON))) / max(px, 1e-6), edge = smoothstep(420., 1500., cv) * smoothstep(.0011, .0003, px) * uF.w;
  vec3 col = diffuseColor.rgb * (1. + fine * uK.w + big * uF.y); if (uG.w > 0.) { float h = clamp(vTone + (big * .55 + fine * .12) * uG.w, 0., 1.) * step(.001, vTone); col *= tint(h); roughnessFactor += h * .08; }
  col = mix(col, col * uHue, clamp(occ * 1.15 + big * .35, 0., 1.)); col *= 1. + edge * .55; diffuseColor.rgb = col; roughnessFactor = clamp(roughnessFactor + fine * uK.z + big * uF.x + occ * .16 - edge * .16, .05, 1.); eOcc = 1. - occ * uF.z;
  g -= oN * dot(g, oN); g = vec3(g.x, vRt.x * g.y - vRt.y * g.z, vRt.y * g.y + vRt.x * g.z); normal = normalize(normal - normalMatrix * g + (T * s.x + B * s.y)); }`;
const skinned = (m, U, o) => {
  m.onBeforeCompile = s => { Object.assign(s.uniforms, U, { uK: { value: new THREE.Vector4(1 / (o.tile || .045), o.bump ?? .6, o.dr ?? .2, o.dc ?? .25) }, uF: { value: new THREE.Vector4(o.pr ?? .12, o.pc ?? .22, o.ao ?? .85, o.edge ?? .5) }, uG: { value: new THREE.Vector4(o.f || 1, o.k || 0, o.h || 0, o.heat || 0) }, uHue: { value: new THREE.Color(o.grime || '#8a8178') }, uM: { value: o.mode || 0 } }); if (o.skin) s.uniforms.uSkin = { value: o.skin };
    s.vertexShader = SKIN_V + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vOP = position; vON = normal; vTg = uv; vTone = tone; vRt = vec2(1., 0.);\n#ifdef USE_INSTANCING\n vRt = normalize(instanceMatrix[1].yz);\n#endif'); s.fragmentShader = SKIN_F + s.fragmentShader.replace('#include <normal_fragment_maps>', SKIN_N).replace('#include <aomap_fragment>', '#include <aomap_fragment>\n reflectedLight.indirectDiffuse *= eOcc; reflectedLight.indirectSpecular *= eOcc; reflectedLight.directSpecular *= mix(1., eOcc, .55); reflectedLight.directDiffuse *= mix(1., eOcc, .35);'); };
  m.customProgramCacheKey = () => 'skin'; return m;
};
function engineMaterials(M) {
  const D = THREE.DoubleSide, S = o => new THREE.MeshStandardMaterial({ side: D, ...o }), U = SKIN, sand = grainTex(512, [[9, .5], [21, .45], [47, .5], [96, .62], [171, .6]], 900, 1.05), peen = grainTex(512, [[13, .3], [37, .55], [64, .8]], 2600, .55); U.uSkin.value = sand; const K = (o, s) => skinned(S(o), U, s), marks = marksTex();
  const E = {
    ecast: K({ color: '#a9adad', metalness: .84, roughness: .56 }, { tile: .025, bump: .46, dr: .24, dc: .22, pr: .16, pc: .26, ao: .9, edge: .8, grime: '#6f675d' }),
    ealu: K({ color: '#b9bcbd', metalness: .92, roughness: .40 }, { tile: .030, bump: .42, dr: .22, dc: .20, pr: .14, pc: .18, ao: .9, edge: .7, grime: '#7d766c' }),
    emach: K({ color: '#c6c9ca', metalness: .97, roughness: .27 }, { tile: .05, bump: .06, dr: .14, dc: .12, pr: .16, pc: .10, ao: .85, edge: .3, mode: 2, f: 46, k: .16, grime: '#8f887e' }),
    eforged: K({ color: '#85888b', metalness: .93, roughness: .43 }, { skin: peen, tile: .026, bump: .50, dr: .22, dc: .26, pr: .18, pc: .22, ao: .88, edge: .7, grime: '#6d655c' }),
    eground: K({ color: '#d0d3d5', metalness: 1, roughness: .15 }, { tile: .04, bump: .015, dr: .12, dc: .08, pr: .07, pc: .05, ao: .85, edge: .2, mode: 1, f: 78, k: .15, grime: '#8b8378' }),
    esteel: K({ color: '#c0c4c7', metalness: 1, roughness: .27 }, { skin: peen, tile: .02, bump: .10, dr: .20, dc: .12, pr: .14, pc: .12, ao: .85, edge: .4, grime: '#7f776d' }),
    ezinc: K({ color: '#a7abab', metalness: .95, roughness: .36 }, { skin: peen, tile: .018, bump: .14, dr: .22, dc: .2, pr: .2, pc: .2, ao: .85, edge: .6, grime: '#6b645b' }),
    eiron: K({ color: '#5f6265', metalness: .86, roughness: .46 }, { skin: peen, tile: .024, bump: .40, dr: .22, dc: .28, pr: .16, pc: .22, ao: .85, edge: .8, grime: '#6a625a' }),
    ehot: K({ color: '#8f8378', metalness: .9, roughness: .50, emissive: '#ff3a08', emissiveIntensity: 0 }, { tile: .024, bump: .50, dr: .22, dc: .26, pr: .16, pc: .30, ao: .9, edge: .5, heat: 1, grime: '#5b4f45' }),
    esheet: K({ color: '#b4b6b6', metalness: .97, roughness: .30, emissive: '#ff3a08', emissiveIntensity: 0 }, { skin: peen, tile: .05, bump: .12, dr: .2, dc: .12, pr: .2, pc: .16, ao: .8, edge: .3, heat: 1, grime: '#6f665c' }),
    efoil: K({ color: '#c2c5c6', metalness: .96, roughness: .29 }, { skin: peen, tile: .05, bump: .10, dr: .1, dc: .1, pr: .14, pc: .14, ao: .85, edge: 0, mode: 3, f: .0052, k: .13, grime: '#7a7268' }),
    ecopper: K({ color: '#b87345', metalness: 1, roughness: .29 }, { skin: peen, tile: .02, bump: .10, dr: .2, dc: .16, pr: .14, pc: .18, ao: .85, edge: .3, grime: '#6c5646' }),
    eshell: K({ color: '#a9a49a', metalness: .95, roughness: .30 }, { tile: .04, bump: .03, dr: .16, dc: .1, pr: .12, pc: .12, ao: .85, edge: .3, mode: 1, f: 60, k: .12, grime: '#7b7063' }),
    ebore: K({ color: '#b2b5b7', metalness: .95, roughness: .30 }, { skin: peen, tile: .03, bump: .04, dr: .2, dc: .26, pr: .10, pc: .10, ao: .7, edge: 0, mode: 6, f: 30, k: .34, grime: '#8b8378' }),
    eskirt: K({ color: '#26282b', metalness: .30, roughness: .60 }, { skin: peen, tile: .012, bump: .20, dr: .2, dc: .3, pr: .1, pc: .2, ao: .7, edge: 0 }),
    ecoat: K({ color: '#17191b', metalness: .25, roughness: .42 }, { skin: peen, tile: .016, bump: .22, dr: .2, dc: .2, pr: .12, pc: .16, ao: .8, edge: .3 }),
    eplastic: K({ color: '#17191b', metalness: 0, roughness: .55 }, { tile: .010, bump: .34, dr: .22, dc: .22, pr: .10, pc: .20, ao: .8, edge: .5, grime: '#8f8a83' }),
    ecover: K({ color: '#141618', metalness: 0, roughness: .52 }, { tile: .0085, bump: .42, dr: .22, dc: .20, pr: .07, pc: .12, ao: .8, edge: .6 }),
    erubber: K({ color: '#121315', metalness: 0, roughness: .74 }, { skin: peen, tile: .02, bump: .22, dr: .18, dc: .25, pr: .12, pc: .30, ao: .8, edge: .3 }),
    eloom: K({ color: '#141517', metalness: 0, roughness: .62 }, { skin: peen, tile: .02, bump: .1, dr: .2, dc: .3, ao: .7, edge: 0, mode: 5, f: .011, k: .55, h: 1 }),
    efelt: K({ color: '#a88454', metalness: 0, roughness: .62 }, { skin: peen, tile: .02, bump: .1, dr: .2, dc: .3, ao: .7, edge: 0, mode: 5, f: .011, k: .55, h: 1 }),
    econduit: K({ color: '#16181a', metalness: 0, roughness: .50 }, { skin: peen, tile: .02, bump: .06, dr: .2, dc: .2, ao: .75, edge: 0, mode: 4, f: .0030, k: .80 }),
    esection: K({ color: '#a82a20', metalness: 0, roughness: .50 }, { skin: peen, tile: .03, bump: .10, dr: .14, dc: .10, pr: .1, pc: .10, ao: .55, edge: 0, grime: '#7a3a34' }),
    ejacket: K({ color: '#6f8791', metalness: .35, roughness: .66 }, { tile: .03, bump: .8, dr: .2, dc: .35, pr: .1, pc: .3, ao: .9, edge: .2, grime: '#4d565a' }),
    enylon: K({ color: '#b8a06b', metalness: 0, roughness: .46 }, { skin: peen, tile: .02, bump: .08, dr: .2, dc: .12, pr: .16, pc: .18, ao: .8, edge: .3, grime: '#8d7a56' }),
    echain: K({ color: '#4a5561', metalness: .93, roughness: .33 }, { skin: peen, tile: .012, bump: .12, dr: .2, dc: .2, pr: .2, pc: .2, ao: .8, edge: .8 }),
    espring: K({ color: '#7d8791', metalness: .95, roughness: .31 }, { skin: peen, tile: .008, bump: .30, dr: .2, dc: .2, pr: .1, pc: .1, ao: .7, edge: 0 }),
    egasket: K({ color: '#9aa4aa', metalness: .9, roughness: .38 }, { skin: peen, tile: .03, bump: .05, dr: .16, dc: .10, pr: .14, pc: .16, ao: .8, edge: .3 }),
    emarks: new THREE.MeshStandardMaterial({ ...marks, normalScale: new THREE.Vector2(1.4, 1.4), metalness: .55, roughness: .5, alphaTest: .45, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
  };
  for (const k of ['ehot', 'esheet']) Object.defineProperty(E[k], 'emissiveIntensity', { get: () => M.hot.emissiveIntensity * (k === 'ehot' ? 1 : .35), set() {} });
  for (const k of ['esteel', 'ezinc', 'eplastic', 'erubber', 'ealu', 'eloom', 'econduit', 'emarks', 'ecoat', 'ecopper', 'emach']) E[k + '~black'] = E[k]; // same look; the name tells the x-ray view to leave small hardware out
  return E;
}
/* ================= end of S58 engine surfaces ================= */

export function makeMaterials() {
  const P = o => new THREE.MeshPhysicalMaterial(o), S = o => new THREE.MeshStandardMaterial(o), fl = flakes(), cw = weave(), D = THREE.DoubleSide;
  const M = {
    paint: gapped(P({ color: '#0a5a3c', metalness: .72, roughness: .34, clearcoat: 1, clearcoatRoughness: .025, normalMap: fl, normalScale: new THREE.Vector2(.5, .5), side: D })),
    paintdark: P({ color: '#052c1e', metalness: .6, roughness: .4, clearcoat: 1, clearcoatRoughness: .05, side: D }),
    carbon: P({ map: cw, color: '#ffffff', metalness: .2, roughness: .42, clearcoat: 1, clearcoatRoughness: .03, side: D }),
    gloss: P({ color: '#08090a', metalness: 0, roughness: .22, clearcoat: 1, clearcoatRoughness: .04, side: D }),
    slatblack: P({ color: '#050607', roughness: .7, specularIntensity: .22, side: D }),
    satin: P({ color: '#0b0c0d', roughness: .38, clearcoat: .35, clearcoatRoughness: .3, side: D }),
    black: S({ color: '#121314', roughness: .72, metalness: .1, side: D }),
    void: new THREE.MeshBasicMaterial({ color: '#030404', side: D }),
    frit: S({ color: '#060707', roughness: .4, side: D }),
    glass: glazed({ color: '#0d1614', opacity: .30, envMapIntensity: 1.05 }),
    glassdark: glazed({ color: '#07090a', opacity: .80, envMapIntensity: 1.05 }),
    lens: glazed({ color: '#dfe8ee', opacity: .035, envMapIntensity: 1.25, ior: 1.75 }), gasket: S({ color: '#07080a', roughness: .62, side: D }),
    lensred: glazed({ color: '#5e0107', opacity: .60, envMapIntensity: 1.0 }),
    optic: P({ color: '#0b1118', roughness: .03, metalness: 0, clearcoat: 1, clearcoatRoughness: 0, envMapIntensity: 1.5 }),
    guide: glazed({ color: '#c9d3da', opacity: .30, roughness: .12 }),
    slat: S({ color: '#8b9094', roughness: .28, metalness: 1, side: D }),
    slatedge: S({ color: '#b9bec2', roughness: .22, metalness: 1, side: D }),
    meshblack: P({ color: '#040405', roughness: .42, metalness: 0, envMapIntensity: .30, side: D }),
    blueglow: S({ color: '#0d3f7c', emissive: '#62b2ff', emissiveIntensity: .95, roughness: .8, envMapIntensity: .2, side: D }),
    glassdark2: glazed({ color: '#0a0f0e', opacity: .42, envMapIntensity: 1.05 }),
    lenssmoke: glazed({ color: '#0a0506', opacity: .62, envMapIntensity: 1.0 }),
    tailbase: S({ color: '#4a0407', emissive: '#3a0204', emissiveIntensity: .5, roughness: .35, metalness: .3, side: D }),
    trimblack: P({ color: '#060708', roughness: .26, clearcoat: .8, clearcoatRoughness: .08, side: D }),
    liner: S({ color: '#0b0c0c', roughness: .95, side: D }),
    mirrorcap: P({ map: cw, color: '#ffffff', metalness: .2, roughness: .42, clearcoat: 1, clearcoatRoughness: .03, side: D }),
    mirrorlens: P({ color: '#565b60', roughness: .12, metalness: .3, clearcoat: 1, side: D }),
    ledge: P({ color: '#0d0e10', roughness: .30, clearcoat: .6, clearcoatRoughness: .22, side: D }),
    tip: P({ color: '#5c5e62', metalness: 1, roughness: .16, clearcoat: .6, clearcoatRoughness: .05, side: D }),
    tipbore: S({ color: '#33312f', metalness: .7, roughness: .5, side: D }),
    tailwarm: S({ color: '#b3141a', emissive: '#ff1c12', emissiveIntensity: .42, roughness: .3, side: D }),
    amber: S({ color: '#6b3a0c', emissive: '#c25a06', emissiveIntensity: .12, roughness: .25 }),
    lampdark: S({ color: '#0d0e10', roughness: .42, metalness: .35, side: D }),
    lampgrey: S({ color: '#2b2e32', roughness: .40, metalness: .6, side: D }),
    badgeM3: P({ map: badgeTex(true), alphaTest: .5, roughness: .42, specularIntensity: .5, clearcoat: .12, clearcoatRoughness: .2, side: D }),
    badgeM: P({ map: badgeTex(false), alphaTest: .5, roughness: .3, clearcoat: .6, side: D }),
    chrome: S({ color: '#b8bcc0', roughness: .14, metalness: 1, side: D }),
    drl: tube(S({ color: '#b4b9bd', emissive: '#f0f4fb', emissiveIntensity: .54, roughness: .30, side: D })),
    drlsoft: tube(S({ color: '#aab0b5', emissive: '#eaf0f8', emissiveIntensity: .30, roughness: .34, side: D })),
    drlcore: S({ color: '#c9d2da', emissive: '#f2f6ff', emissiveIntensity: .85, roughness: .22, side: D }),
    lampbrow: P({ color: '#101215', roughness: .30, metalness: .2, clearcoat: .5, clearcoatRoughness: .15, side: D }),
    lampbowl: S({ color: '#aab1b8', roughness: .20, metalness: 1, side: D }),
    projlens: glazed({ color: '#c4d2de', opacity: .10, envMapIntensity: 1.5, ior: 1.8, side: D }),
    blueaccent: S({ color: '#1f74b4', emissive: '#2388d2', emissiveIntensity: .40, roughness: .30, envMapIntensity: .9, side: D }),
    bluestep: S({ color: '#0f4c80', emissive: '#1668a8', emissiveIntensity: .30, roughness: .34, side: D }),
    tailglow: S({ color: '#8a0a16', emissive: '#ff1a2c', emissiveIntensity: 1.0, roughness: .4 }),
    tailred: S({ color: '#6a040d', emissive: '#7c0410', emissiveIntensity: .36, roughness: .25 }),
    mirrorglass: S({ color: '#cfd6da', roughness: .02, metalness: 1 }),
    roundel: P({ map: roundelTex(), roughness: .25, clearcoat: 1, side: D }),
    plate: S({ map: plateTex(), roughness: .5 }),
    tire: S({ color: '#131415', roughness: .86, bumpMap: noiseTex(110, 150), bumpScale: .4 }),
    // mechanicals
    alu: S({ color: '#a9adb0', metalness: .92, roughness: .42, side: D }),
    insul: S({ color: '#1b1c1e', roughness: .95, bumpMap: noiseTex(60, 120), bumpScale: 1.2, side: D }),
    covertop: P({ color: '#101113', roughness: .46, clearcoat: .35, clearcoatRoughness: .3, bumpMap: noiseTex(110, 145), bumpScale: .25, side: D }),
    mpower: P({ map: mpowerTex(), transparent: true, roughness: .3, metalness: .2, clearcoat: .6, side: D }),
    tankwhite: P({ color: '#c9ccc6', roughness: .42, clearcoat: .2, side: D }),
    cast: S({ color: '#83878a', metalness: .82, roughness: .58, bumpMap: noiseTex(90, 165), bumpScale: .5, side: D }),
    iron: S({ color: '#5b5e61', metalness: .85, roughness: .5, side: D }),
    steel: S({ color: '#c3c7ca', metalness: 1, roughness: .24, side: D }),
    dark: S({ color: '#25282b', metalness: .55, roughness: .55, side: D }),
    plastic: S({ color: '#17191b', metalness: 0, roughness: .62, side: D }),
    rubber: S({ color: '#101112', metalness: 0, roughness: .9, side: D }),
    exhaust: S({ color: '#8d837a', metalness: .95, roughness: .38, side: D }),
    hot: S({ color: '#6d5a4c', metalness: .9, roughness: .5, emissive: '#ff3a08', emissiveIntensity: 0, side: D }),
    copper: S({ color: '#b36b3c', metalness: 1, roughness: .3, side: D }),
    disc: S({ color: '#9b9fa2', metalness: .95, roughness: .3, emissive: '#ff3a06', emissiveIntensity: 0, side: D }),
    caliper: P({ color: '#123a8c', metalness: .2, roughness: .4, clearcoat: 1, clearcoatRoughness: .1 }),
    rimface: S({ color: '#c6cacd', metalness: 1, roughness: .2, side: D }),
    rimdark: P({ color: '#1b1d1f', metalness: .75, roughness: .32, clearcoat: .7, clearcoatRoughness: .12, side: D }),
    leather: S({ color: '#17181a', roughness: .62, bumpMap: noiseTex(100, 160), bumpScale: .6, side: D }),
    accent: S({ color: '#5a2417', roughness: .6, bumpMap: noiseTex(100, 160), bumpScale: .6, side: D }),
    trim: P({ map: cw, roughness: .4, metalness: .2, clearcoat: 1, clearcoatRoughness: .06, side: D }),
    redbtn: S({ color: '#c5121b', roughness: .35, emissive: '#5a0206', emissiveIntensity: .5 }),
    floorpan: S({ color: '#3b3f42', metalness: .45, roughness: .6, side: D }),
    biw: S({ color: '#777d81', metalness: .55, roughness: .5, side: D }),
    coolant: S({ color: '#2d3236', metalness: .7, roughness: .5, side: D }),
    hot2: S({ color: '#8c7a6c', metalness: 1, roughness: .32, side: D }),
    // inside the engine
    forged: S({ color: '#8b8d90', metalness: .92, roughness: .44, bumpMap: noiseTex(100, 155), bumpScale: .25, side: D }), graphite: S({ color: '#2b2d30', metalness: .35, roughness: .62, side: D }), gasketsteel: S({ color: '#98a2a8', metalness: .9, roughness: .4, side: D }),
    chainblue: S({ color: '#46525f', metalness: .92, roughness: .34, side: D }), nylon: S({ color: '#b39a63', metalness: 0, roughness: .5, side: D }), spring: S({ color: '#7d8791', metalness: .95, roughness: .3, side: D }), section: S({ color: '#a3271f', metalness: 0, roughness: .62, side: D }), bore: S({ color: '#b4b8bb', metalness: .95, roughness: .3, side: D }), mark: S({ color: '#f2c200', metalness: 0, roughness: .45, side: D }),
    screen: S({ color: '#000000', emissive: '#ffffff', emissiveMap: screenTex(), emissiveIntensity: .9, roughness: .2, side: D }),
    mblue: S({ color: '#1c69d4', roughness: .4, metalness: .2 }),
  };
  Object.assign(M, wheelMaterials(), cabinMaterials(), exhaustMaterials(), coolingMaterials(), engineMaterials(M)); return M;
}
export function setPaint(M, p) {
  for (const k of ['paint']) { const m = M[k]; m.color.set(p.c); m.metalness = p.m; m.roughness = p.r; m.normalScale.set(p.f * .16, p.f * .16); m.clearcoat = p.matte ? .35 : 1; m.clearcoatRoughness = p.matte ? .42 : .025; }
  M.paintdark.color.set(p.c).multiplyScalar(.45); M.paintdark.metalness = p.m;
}
