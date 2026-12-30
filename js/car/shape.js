// Master surfaces. Every panel is cut from these, so highlights run unbroken across shut lines.
// Base nets were fitted to points measured from photographs; creases, scoops and lips are pushed in on top.
import { Net, curve, fill, clamp, lerp, sstep, range, poly, side2, seg2, spl } from '../kernel.js';
import { WRAP, ROOF } from './shape-data.js';
import { O } from './outlines.js';
export const DIM = { xf: 1.4285, xr: -1.4285, rf: .336, rr: .337, tf: .809, tr: .8025, arcF: .374, arcR: .374 };
export const UE = WRAP.length - 1, VE = WRAP[0].length - 1;
export const wrap = new Net(WRAP, { u0: 'mirror', u1: 'mirror' }), roof = new Net(ROOF, { v1: 'mirror' });
const VR = 6; // waist row used as the running-length reference
const AN = 2000, AL = [0]; { let p = wrap.eval(0, VR).slice(); for (let i = 1; i <= AN; i++) { const q = wrap.eval(UE * i / AN, VR).slice(); AL.push(AL[i - 1] + Math.hypot(q[0] - p[0], q[2] - p[2])); p = q; } }
export const LEN = AL[AN], arcOf = u => { const t = clamp(u / UE) * AN, i = Math.min(AN - 1, t | 0); return lerp(AL[i], AL[i + 1], t - i); };
const bis = (a, b, f) => { for (let i = 0; i < 44; i++) { const m = (a + b) / 2; f(m) ? a = m : b = m; } return (a + b) / 2; };
export const uOfA = a => bis(0, UE, m => arcOf(m) < a), aX = x => arcOf(bis(0, UE, m => wrap.eval(m, VR)[0] > x));
export const uAtX = (x, v = VR) => bis(0, UE, m => wrap.eval(m, v)[0] > x), uAtZf = (z, v = VR) => bis(0, 9, m => wrap.eval(m, v)[2] < z), uAtZr = (z, v = VR) => bis(21, UE, m => wrap.eval(m, v)[2] > z);
export const S0 = (u, v) => wrap.eval(u, v, [0, 0, 0]), G0 = (u, v) => roof.eval(u, v, [0, 0, 0]);
export const AY = k => O[k].map(p => [p[0], p[1]]);
const sym = l => l.concat(l.filter(p => p[2] > .004).map(p => [p[0], p[1], -p[2], p[3]]));

/* ---------- hood and deck: thin-plate fills that leave the wrap along its top edge ---------- */
export let hood0; {
  const p = []; for (let u = 0; u <= 13.2; u += .55) for (const v of [11.3, 12]) p.push([...S0(u, v), v === 12 ? 1e-7 : 2e-5]);
  for (const [x, y] of [[1.9, .819], [1.7, .856], [1.5, .889], [1.3, .919], [1.1, .947], [.95, .966]]) p.push([x, y, 0, 1e-3], [x - .012, y - .002, .3, 1e-3]);
  for (const [x, z, y] of [[.950, 0, .9725], [.930, .18, .9725], [.906, .3, .9725], [.858, .42, .9725], [.795, .54, .9725], [.727, .64, .9725]]) p.push([x, y, z, 1e-4]);
  hood0 = fill(sym(p));
}
export let deck0; {
  const p = []; for (let u = 20; u <= UE; u += .4) for (const v of u > 24.4 ? [12] : [11.4, 12]) p.push([...S0(u, v), 2e-5]);
  for (const [x, y] of [[-1.8, 1.082], [-2.05, 1.0632], [-2.2, 1.0480]]) p.push([x, y, 0, 1e-4], [x, y - .0008, .3, 1e-4], [x, y - .0085, .52, 1e-4]);
  for (const [x, y, z] of [[-1.906, 0], [-1.905, .1125], [-1.902, .2286], [-1.898, .3486], [-1.8945, .4595], [-1.891, .5474], [-1.888, .6099]].map(([x, z]) => [x, 1.0750 - .0120 * (z / .61) ** 4, z])) p.push([x, y, z, 1e-5]);
  deck0 = fill(sym(p));
}

/* ---------- hood sculpting ---------- */
const rOut = curve([.8, 1.2, 1.5, 1.77, 2.0, 2.14], [.60, .575, .545, .508, .43, .35]), rIn = curve([.9, 1.3, 1.52, 1.855, 2.14], [.30, .265, .232, .165, .058]);
export function dHood(x, z) {
  const a = Math.abs(z), t = a - rOut(x), w = sstep(.86, 1.25, x), soft = Math.sqrt(t * t + 1.3e-4);
  let h = w * (.0135 * Math.exp(-soft / .055)) * sstep(2.19, 2.05, x);                                       // outer ridge
  const s = a - rIn(x), u = Math.sqrt(s * s + 9e-5);
  h += .0045 * w * Math.exp(-u / .03) * sstep(2.2, 2.1, x);                                                    // edge of the centre spine
  h -= .0090 * sstep(0, .042, s) * sstep(.045, .100, rOut(x) - a) * sstep(2.052, 2.018, x + .06 * (a - .2)) * sstep(1.30, 1.80, x); // sunk panels
  return h;
}
const rim = (u0, u1, f) => { const E = []; for (let u = u0; u <= u1; u += .03) { const s = S0(u, VE), z = s[2]; E.push([s[0], z, s[1] - f(s[0], z)]); } return (x, z) => { const a = Math.abs(z); let d = 1e9, r = 0; for (const e of E) { const l = (e[0] - x) ** 2 + (e[1] - a) ** 2; if (l < d) { d = l; r = e[2]; } } return r * Math.exp(-Math.sqrt(d) / .05); }; };
const rimH = rim(0, 13.6, hood0), rimD = rim(20, UE, deck0);
export const hoodBase = (x, z) => hood0(x, z) + rimH(x, z), hood = (x, z) => hoodBase(x, z) + dHood(x, z), deck = (x, z) => deck0(x, z) + rimD(x, z);
/* plan-view normal of the body side: everything recessed (lamps, ducts, grilles) is set back along this */
export const NH = u => { const a = wrap.eval(Math.min(UE, u + .05), VR, []), b = wrap.eval(Math.max(0, u - .05), VR, []); let x = -(a[2] - b[2]), z = a[0] - b[0]; const l = Math.hypot(x, z) || 1; if (u < .05) return [1, 0, 0]; if (u > UE - .05) return [-1, 0, 0]; return [-x / l, 0, -z / l]; };
export const IN = (a, y, h = 0) => { const u = uOfA(a); let lo = 0, hi = VE; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; wrap.eval(u, m)[1] < y ? lo = m : hi = m; } const p = S0(u, lo), n = NH(u); p[0] += n[0] * h; p[2] += n[2] * h; p.n = n; return p; };

/* ---------- front bumper sculpting (running length a, height y) ---------- */
const sh = AY('shoulder'), insetF0 = poly([...spl(sh, 5, false), [-.3, .5255], [-.3, -.1], [.972, -.1]]);
export const diagF = side2(AY('diag')), kidPts = spl(AY('kidR'), 4), kidney = poly(kidPts);
const dg = AY('diag'), dgl = Math.hypot(dg[3][0] - dg[0][0], dg[3][1] - dg[0][1]), dgx = (dg[3][0] - dg[0][0]) / dgl, dgy = (dg[3][1] - dg[0][1]) / dgl;
const roundMin = (d, r) => d <= 0 ? 0 : d < r ? d * d / (2 * r) : d - r / 2; // crease with a small radius
const RF = .003, RR = .004; let inset = 0; export const setInset = v => { inset = v; }; // -1 / +1: evaluate only the skin outside / inside the big crease, so panels can be cut exactly along it
export const insetF = (a, y) => insetF0(a, y) - RF / 2, insetR = (a, y) => insetR0(a, y) - RR / 2;
const sunk = (d, r) => inset > 0 ? Math.max(d - r / 2, -.02) : roundMin(d, r);
let split = 0; export const setSplit = v => { split = v; }; // -1 / +1: evaluate only one side of the scoop's blade edge
function dFront(q) {
  const { a, y } = q; if (a > 1.02) return 0; let h = 0;
  const k = -kidney(a, y);
  if (y < .60) {
    const d = insetF0(a, y);
    if (inset >= 0 && (d > 0 || (inset > 0 && d > -.03))) {
      const D = lerp(.020, .036, sstep(.38, .72, a)) * sstep(.02, .10, a), e = diagF(a, y), al = (a - dg[0][0]) * dgx + (y - dg[0][1]) * dgy;
      let g = D * (1 - Math.exp(-sunk(d, RF) / .040));
      g -= .027 * sstep(-.012, .055, al) * sstep(.95, .80, a) * (e > 0 || split > 0 ? Math.exp(-Math.max(e, 0) / .062) : Math.max(split < 0 ? 0 : sstep(-.0055, 0, e), sstep(dgl - .012, dgl + .03, al) * Math.exp(e / .05))) * sstep(.195, .345, y); // blade edge of the scoop
      g *= 1 - .8 * sstep(.290, .205, y) * sstep(.88, .62, a);                                                  // lower lip comes back out
      h -= g;
    }
  }
  if (k > -.02 && k < .09) h += .0040 * Math.exp(-(((k - .003) / .021) ** 2)) * sstep(.018, .06, a);             // rolled rim round the kidneys
  if (y > .60) h -= .0045 * sstep(.112, .060, a) * sstep(.63, .69, y) * sstep(.768, .750, y);                                          // shallow channel under the badge
  return h;
}

/* ---------- flanks ---------- */
const shoulderY = curve([-1.9, -1.713, -1.443, -1.012, -.362, -.017, .583, .828, 1.05, 1.3], [.922, .913, .905, .891, .884, .872, .850, .838, .826, .81]);
const lowY = curve([-1.1, -.73, -.304, .3, .73], [.445, .430, .372, .335, .317]);
function dSide(q) {
  const { x, y } = q; let h = 0;
  { const f = sstep(1.25, .8, x) * sstep(-2.02, -1.75, x), t = y - shoulderY(x); if (f > 0) h += f * (.0034 * Math.exp(-Math.sqrt(t * t + 6e-6) / .020) - .0022 * Math.exp(-(((t + .055) / .035) ** 2)) - .0028 * Math.exp(-(((t - .05) / .03) ** 2))); }
  { const f = sstep(.86, .60, x) * sstep(-1.05, -.80, x), t = y - lowY(x); if (f > 0) h += f * .0045 * Math.exp(-(((t) / .034) ** 2)); }
  for (const [cx, cy, R] of [[DIM.xf, DIM.rf, DIM.arcF], [DIM.xr, DIM.rr, DIM.arcR]]) {   // flat band round each arch with a crisp outer edge
    const r = Math.hypot(x - cx, Math.max(y, cy) - cy) - R; if (r > -.05 && r < .16) { const b = .040; h += r < b ? .0042 - .0072 * roundMin(b - r, .003) / b : .0042 * Math.exp(-(r - b) / .032) * sstep(.16, .08, r); }
  }
  return h;
}

/* ---------- tail sculpting ---------- */
const rs = AY('rShoulder'), insetR0 = poly([[7, .6728], [7, -.1], [5.118, -.1], ...spl(rs, 5, false).reverse()]);
const rLowY = curve([5.363, 5.414, 5.468, 5.542, 5.669, 6.03], [.470, .499, .520, .532, .535, .533]);
const faceY = curve([5.36, 5.397, 5.433, 5.499, 5.588, 5.705, 5.866, 6.03], [.915, .931, .947, .9634, .977, .988, .9965, .998]);
const edgeY = curve([5.40, 5.515, 5.674, 5.813, 6.03], [.9065, .900, .8905, .8885, .887]), undY = curve([5.45, 5.546, 5.689, 5.895, 6.03], [.693, .689, .683, .674, .670]);
/* the lid tucks under above its seam; the bumper below it starts recessed and rolls back out as a lit shelf */
const lidLine = curve([5.330, 5.349, 5.370, 5.3835, 5.401, 5.4235, 5.4355, 5.456, 5.480, 5.510, 5.555, 5.640, 6.03], [.9998, .9866, .9536, .919, .840, .770, .740, .702, .673, .655, .644, .639, .639]);
const rollY = curve([5.10, 5.20, 5.27, 5.36, 5.45, 5.55, 6.03], [.500, .520, .545, .592, .640, .655, .655]);
let lidMode = 0; export const setLid = v => { lidMode = v; }; // +1: lid skin only, -1: bumper skin only, 0: whichever is really there
function dRear(q) {
  const { a, y } = q; if (a < 5.02) return 0; let h = 0; const onLid = lidMode ? lidMode > 0 : a > 5.33 && y > lidLine(a);
  if (y < .70) {
    const d = insetR0(a, y), D = onLid ? lerp(.010, .034, sstep(5.66, 5.30, a)) : lerp(.021, .034, sstep(5.52, 5.28, a)), len = onLid ? .045 : lerp(.022, .045, sstep(5.50, 5.28, a)), r = rollY(a);
    if (inset >= 0 && (d > 0 || (inset > 0 && d > -.03))) h -= sstep(.238, .318, y) * D * (1 - Math.exp(-sunk(d, RR) / len)) * (onLid ? 1 - .55 * sstep(5.24, 5.50, a) : 1 - .88 * sstep(5.17, 5.52, a) * sstep(r + .030, r - .110, y));
    const t = rLowY(a) - y; if (t > 0) h -= .20 * Math.min(roundMin(t, .004), .10) * sstep(5.34, 5.46, a);
  }
  if (a > 5.38 && y > .60) {
    const t = y - faceY(a), f = sstep(5.38, 5.44, a); h += f * .0050 * Math.exp(-Math.sqrt(t * t + 6e-6) / .022);  // hard line under the spoiler
    const e = edgeY(a) - y, l = sstep(5.655, 5.70, a - .10 * (.89 - y));                                               // number-plate recess between the lamps
    if (e > 0) h -= l * .021 * sstep(0, .007, e) * sstep(.655, .75, y);
    const u = undY(a) - y; if (u > 0 && onLid) h -= f * .30 * roundMin(u, .004);                                                // undercut at the bottom of the lid
  }
  return h;
}
export function dWrap(q) {
  let h = 0; if (q.x > 1.02) h += dFront(q); if (q.x < -1.9) h += dRear(q); if (q.z > .55) h += dSide(q);
  if (q.x > .8 && q.y > .68) { const w = sstep(.5, .85, q.ny); if (w) h += w * dHood(q.x, q.z); } return h;
}
/* displaced wrap at any parameter, and its normal */
export function S(u, v) {
  const p = wrap.eval(u, v, [0, 0, 0]), h = .02, a = wrap.eval(Math.min(UE, u + h), v, []), b = wrap.eval(Math.max(0, u - h), v, []), c = wrap.eval(u, Math.min(VE, v + h), []), d = wrap.eval(u, Math.max(0, v - h), []);
  const U = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], V = [c[0] - d[0], c[1] - d[1], c[2] - d[2]]; let n = [V[1] * U[2] - V[2] * U[1], V[2] * U[0] - V[0] * U[2], V[0] * U[1] - V[1] * U[0]]; const l = Math.hypot(...n) || 1; n = n.map(k => k / l);
  const g = dWrap({ x: p[0], y: p[1], z: p[2], u, v, a: arcOf(u), ny: n[1] }); const o = [p[0] + n[0] * g, p[1] + n[1] * g, p[2] + n[2] * g]; o.n = n; return o;
}
export function SN(u, v) { const h = .012, a = S(Math.min(UE, u + h), v), b = S(Math.max(0, u - h), v), c = S(u, Math.min(VE, v + h)), d = S(u, Math.max(0, v - h)), U = [0, 1, 2].map(i => a[i] - b[i]), V = [0, 1, 2].map(i => c[i] - d[i]), n = [V[1] * U[2] - V[2] * U[1], V[2] * U[0] - V[0] * U[2], V[0] * U[1] - V[1] * U[0]], l = Math.hypot(...n) || 1; return n.map(k => k / l); }
/* point on the body at drawing coordinates (a, y), and at (x, y) on the flank */
export const uvAY = (a, y) => { const u = uOfA(a); return [u, bis(0, VE, m => S(u, m)[1] < y)]; };
export const PA = (a, y, h = 0) => { const [u, v] = uvAY(a, y), p = S(u, v), n = SN(u, v), o = [p[0] + n[0] * h, p[1] + n[1] * h, p[2] + n[2] * h]; o.n = n; return o; };
export const PX = (x, y, h = 0) => { let u = uAtX(x), v = VR; for (let k = 0; k < 4; k++) { v = bis(0, VE, m => S(u, m)[1] < y); u = bis(0, UE, m => wrap.eval(m, v)[0] > x); } const p = S(u, v), n = SN(u, v), o = [p[0] + n[0] * h, p[1] + n[1] * h, p[2] + n[2] * h]; o.n = n; return o; };

/* ---------- greenhouse: twin roof bows, window outline, parameter lookup ---------- */
export function dRoof(q) { if (q.u < 2.9 || q.u > 7.4 || q.v < 4.8) return 0; const z = Math.abs(q.z), f = sstep(3.0, 3.7, q.u) * sstep(7.35, 6.7, q.u); const c = .262 + .012 * (q.u - 5); return f * (.0095 * sstep(c - .013, c + .013, z) * sstep(c + .20, c + .05, z)); }
export const uvG = P => { let b = [1e9, 0, 0]; for (let i = 0; i <= 50; i++) for (let j = 0; j <= 40; j++) { const p = G0(i / 5, j / 5), d = (p[0] - P[0]) ** 2 + (p[1] - P[1]) ** 2 + (p[2] - P[2]) ** 2; if (d < b[0]) b = [d, i / 5, j / 5]; } let [, u, v] = b; for (let st = .1; st > 1e-4; st *= .5) for (let k = 0; k < 4; k++) for (const [a, c] of [[st, 0], [-st, 0], [0, st], [0, -st]]) { const U = clamp(u + a, 0, 10), V = clamp(v + c, 0, 8), p = G0(U, V), d = (p[0] - P[0]) ** 2 + (p[1] - P[1]) ** 2 + (p[2] - P[2]) ** 2; if (d < b[0]) { b = [d, U, V]; u = U; v = V; } } return [u, v]; };
/* point on the greenhouse side at (x, y) */
export const GX = (x, y, h = 0) => { let u = clamp(3.6 - x * 3, .1, 9.8), v = 2; for (let i = 0; i < 60; i++) { const o = G0(u, v), e = .01, U = Math.min(u, 10 - e), a = G0(U + e, v), b = G0(U, v), c = G0(u, v + e), A = (a[0] - b[0]) / e, B = (c[0] - o[0]) / e, C = (a[1] - b[1]) / e, D = (c[1] - o[1]) / e, ex = x - o[0], ey = y - o[1], det = A * D - B * C; if (Math.abs(ex) + Math.abs(ey) < 1e-6 || Math.abs(det) < 1e-9) break; u = clamp(u + clamp((D * ex - B * ey) / det, -.4, .4), 0, 10); v = clamp(v + clamp((A * ey - C * ex) / det, -.4, .4), 0, 7.9); } const p = G0(u, v), e = .02, a = G0(Math.min(10, u + e), v), b = G0(Math.max(0, u - e), v), c = G0(u, v + e), d = G0(u, Math.max(0, v - e)), U = [0, 1, 2].map(i => a[i] - b[i]), V = [0, 1, 2].map(i => c[i] - d[i]), n = [V[1] * U[2] - V[2] * U[1], V[2] * U[0] - V[0] * U[2], V[0] * U[1] - V[1] * U[0]], l = Math.hypot(...n) || 1; const N = n.map(k => k / l), o = p.map((k, i) => k + N[i] * h); o.n = N; o.uv = [u, v]; return o; };
export const beltY = curve([-1.5, -1.395, -.39, .20, .50, .675, .80], [1.012, 1.004, .976, .953, .935, .919, .908]);
export const DLO = [[.675, .919], [.644, .939], [.552, .995], [.455, 1.059], [.318, 1.142], [.183, 1.221], [.060, 1.284], [-.04, 1.322], [-.16, 1.348], [-.32, 1.363], [-.462, 1.3675], [-.62, 1.366], [-.86, 1.348], [-1.0, 1.328], [-1.157, 1.296], [-1.296, 1.250], [-1.392, 1.210], [-1.462, 1.172], [-1.500, 1.128], [-1.506, 1.078], [-1.467, 1.030], [-1.395, 1.004]];

/* wheel-arch rings: polar grids whose rows follow the lip and the crease, so both stay clean */
export const RING = .062;
export function archRing(cx, cy, R, y0 = .16) {
  const path = []; for (let y = y0; y < cy - .008; y += .02) path.push([1, 0, y]); const L = path.length, n = 100; for (let i = 0; i <= n; i++) path.push([Math.cos(i / n * Math.PI), Math.sin(i / n * Math.PI), cy]); for (let i = L - 1; i >= 0; i--) path.push([-1, 0, path[i][2]]);
  const rs = [-.004, 0, .008, .016, .024, .030, .0345, .0375, .0392, .0405, .0420, .0445, .048, .053, RING].map(r => r + R); let g = [uAtX(cx + R), 3], row = [];
  return { us: range(0, path.length - 1, 1), vs: rs, fn: (i, r, o) => { const [c, s, y] = path[Math.round(i)], X = cx + c * r, Y = y + s * r; if (r === rs[0] && row.length) g = row; let [u, v] = g; for (let k = 0; k < 14; k++) { const e = .01, p = wrap.eval(u, v, []), a = wrap.eval(u + e, v, []), b = wrap.eval(u, v + e, []), A = (a[0] - p[0]) / e, B = (b[0] - p[0]) / e, C = (a[1] - p[1]) / e, D = (b[1] - p[1]) / e, det = A * D - B * C, ex = X - p[0], ey = Y - p[1]; if (Math.abs(ex) + Math.abs(ey) < 1e-7) break; u = clamp(u + clamp((D * ex - B * ey) / det, -.5, .5), 0, UE - .02); v = clamp(v + clamp((A * ey - C * ex) / det, -.6, .6), 0, VE - .02); } g = [u, v]; if (r === rs[0]) row = g; wrap.eval(u, v, o); o[3] = arcOf(u); return o; } };
}
