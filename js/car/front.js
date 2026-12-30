// Nose: bumper, kidneys, intakes, headlights, hood.
import * as THREE from 'three';
import { Grid, Builder, curve, poly, spl, rpoly, side2, seg2, lerp, clamp, sstep, TAU, range, merge, at, box, cyl, cylX, cylZ, latheZ, sph, torus, ribbon, oval, extrude, mirrorZ, above } from '../kernel.js';
import { DIM, UE, wrap, arcOf, uOfA, aX, uAtX, S, SN, S0, PA, uvAY, AY, dWrap, hood, hoodBase, dHood, kidney, kidPts, NH, IN, setSplit, diagF, setInset, insetF } from './shape.js';
import { O } from './outlines.js';

/* orient a part built around +z so it looks along n, with +y as close to up as possible */
export function place(g, p, n, h = 0, up = [0, 1, 0], spin = 0) {
  const N = new THREE.Vector3(...n).normalize(), U = new THREE.Vector3(...up), X = new THREE.Vector3().crossVectors(U, N).normalize(); U.crossVectors(N, X);
  const m = new THREE.Matrix4().makeBasis(X, U, N).setPosition(p[0] + N.x * h, p[1] + N.y * h, p[2] + N.z * h), k = g.clone(); if (spin) k.rotateZ(spin); return k.applyMatrix4(m);
}
/* sharp-cornered path, resampled evenly in (a, y) */
export function path2(pts, step = .004, r = .006) {
  const n = pts.length, q = [pts[0]]; for (let i = 1; i < n - 1; i++) { const c = pts[i], a = pts[i - 1], b = pts[i + 1], la = Math.hypot(a[0] - c[0], a[1] - c[1]), lb = Math.hypot(b[0] - c[0], b[1] - c[1]), t = Math.min(r, la * .45, lb * .45), A = [c[0] + (a[0] - c[0]) / la * t, c[1] + (a[1] - c[1]) / la * t], B = [c[0] + (b[0] - c[0]) / lb * t, c[1] + (b[1] - c[1]) / lb * t]; for (let k = 0; k <= 4; k++) { const s = k / 4, u = 1 - s; q.push([u * u * A[0] + 2 * u * s * c[0] + s * s * B[0], u * u * A[1] + 2 * u * s * c[1] + s * s * B[1]]); } }
  q.push(pts[n - 1]); const L = [0]; for (let i = 1; i < q.length; i++) L.push(L[i - 1] + Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1])); const T = L[L.length - 1], m = Math.max(2, Math.round(T / step)), out = []; let k = 0;
  for (let i = 0; i <= m; i++) { const t = T * i / m; while (k < L.length - 2 && L[k + 1] < t) k++; const s = (t - L[k]) / (L[k + 1] - L[k] || 1); out.push([lerp(q[k][0], q[k + 1][0], s), lerp(q[k][1], q[k + 1][1], s)]); } return out;
}
export const sweep = (pts, h, prof) => { const P = pts.map(([a, y], i) => IN(a, y, typeof h === 'function' ? h(i / (pts.length - 1)) : h)); return ribbon(P, P.map(p => p.n), prof); };
/* smooth-shaded sheet through rows of points */
export function sheet(rows, { closed = false, flip = false } = {}) {
  const m = rows.length, n = rows[0].length, B = new Builder(), at3 = (i, j) => rows[clamp(i, 0, m - 1)][closed ? (j + n) % n : clamp(j, 0, n - 1)];
  for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) { const a = at3(i + 1, j), b = at3(i - 1, j), c = at3(i, j + 1), d = at3(i, j - 1), U = [0, 1, 2].map(k => a[k] - b[k]), V = [0, 1, 2].map(k => c[k] - d[k]); let N = [U[1] * V[2] - U[2] * V[1], U[2] * V[0] - U[0] * V[2], U[0] * V[1] - U[1] * V[0]]; const l = (Math.hypot(...N) || 1) * (flip ? -1 : 1), p = rows[i][j]; B.v(p[0], p[1], p[2], N[0] / l, N[1] / l, N[2] / l, j / n, i / m); }
  for (let i = 0; i < m - 1; i++) for (let j = 0; j < (closed ? n : n - 1); j++) { const a = i * n + j, b = i * n + (j + 1) % n, c = a + n, d = b + n; flip ? (B.tri(a, b, c), B.tri(b, d, c)) : (B.tri(a, c, b), B.tri(b, c, d)); }
  return B.geo();
}
/* inner wall of an opening: outline (a, y) taken straight back from depth d0 to d1; surf gives the front edge */
export function duct(outline, d0, d1, { surf = null, taper = 0, n = 3 } = {}) {
  let ar = 0; outline.forEach((p, i) => { const q = outline[(i + 1) % outline.length]; ar += p[0] * q[1] - q[0] * p[1]; }); const c = outline.reduce((s, p) => [s[0] + p[0] / outline.length, s[1] + p[1] / outline.length], [0, 0]);
  const front = outline.map(([a, y]) => surf ? surf(a, y) : IN(a, y, 0)), rows = [];
  for (let k = 0; k < n; k++) { const t = k / (n - 1), d = lerp(d0, d1, t); rows.push(outline.map(([a, y], i) => { const p = front[i], h = NH(uOfA(a)), s = taper * t; const r = IN(a + (c[0] - a) * s, y + (c[1] - y) * s, 0), f = IN(a, y, 0); return [p[0] + r[0] - f[0] - h[0] * d, p[1] + r[1] - f[1], p[2] + r[2] - f[2] - h[2] * d]; })); }
  return sheet(rows, { closed: true, flip: ar < 0 });
}
/* grid set back from the undisplaced body by h */
export const recess = (us, vs, h) => new Grid(us, vs, (u, v, o) => { wrap.eval(u, v, o); const n = NH(u), d = typeof h === 'function' ? h(u, v, o) : h; o[0] -= n[0] * d; o[2] -= n[2] * d; return o; }, { flip: true, arc: arcOf });
export const usBetween = (a0, a1, st) => { const r = []; const n = Math.max(2, Math.round((a1 - a0) / st)); for (let i = 0; i <= n; i++) r.push(uOfA(lerp(a0, a1, i / n))); return r; };
export const mir2 = g => merge([g, mirrorZ(g)]);
/* bar profile: [outward, across], front face up, small chamfers */
export const bar = (w, d, c = .0012) => [[0, -w / 2 + c], [0, w / 2 - c], [-c, w / 2], [-d, w / 2], [-d, -w / 2], [-c, -w / 2]];

/* flush parking sensor: ring groove, bezel, membrane */
export function sensorGeo(r = .0125) { return { paint: latheZ([[0, .0012], [r * .62, .0012], [r * .68, .0002]], 40), bezel: latheZ([[r * .70, -.002], [r * .70, .0008], [r * .98, .0022], [r * 1.12, .0014], [r * 1.18, 0]], 40), gap: latheZ([[r * .60, .0004], [r * .74, .0004]], 40) }; }

export const NOSE = (() => {
  const hs = [[-.2, .740], [0, .7400], [.040, .7402], [.054, .7422], [.070, .7470], [.086, .7498], [.105, .7506], [.191, .7515], [.323, .7465], [.366, .7385], [.416, .7285], [.476, .7225], [.543, .7185], [.590, .7115]], top = AY('lampCut');
  const seam = [[.875, .7515], [.92, .763], [.98, .7755], [1.06, .7895], [1.16, .8045], [1.39, .8355], [1.686, .868], [1.957, .897], [2.10, .911], [2.3, .925]], lampTop = top.filter(p => p[0] > .60 && p[0] < .87 && p[1] > .69).sort((a, b) => a[0] - b[0]);
  const A = [...hs, ...lampTop, ...seam]; return { hoodSeam: above(A.map(p => p[0]), A.map(p => p[1])) };
})();
export const lampCutP = spl(AY('lampCut'), 5), lampCut = poly(lampCutP), lampGlassP = spl(AY('lampGlass'), 5), lampGlass = poly(lampGlassP);
export const bfSeam = above([1.55, 1.618, 1.66, 1.697, 1.72, 1.80, 1.95], [.640, .664, .688, .714, .7165, .7165, .7165]); // bumper | fender, by x
const arch = (cx, cy, R) => p => { const r = R - Math.hypot(p.x - cx, p.y - cy), b = p.y < cy ? R - Math.abs(p.x - cx) : -1; return Math.max(r, b); };
export const aFront = arch(DIM.xf, DIM.rf, DIM.arcF), aRear = arch(DIM.xr, DIM.rr, DIM.arcR);
export const GAP = .00175;
export const cowlX = curve([0, .18, .3, .42, .54, .64, .70, .76], [.961, .942, .917, .869, .806, .738, .695, .650]);

export function buildFront(ctx) {
  const { add, side, q, gF, gM, trim, sym2, step } = ctx, M3 = ctx.badges;
  const { hoodSeam } = NOSE, HS = p => hoodSeam(p.a, p.y);
  const intakeP = rpoly(AY('intake').map(([a, y]) => [a, y]), .014, 5), intake = poly(intakeP), slit = poly(spl(AY('slit'), 5));
  const base = curve([-.1, .162, .371, .513, .598, .651, .714, .83, .955, 1.06, 1.3], [.187, .186, .181, .181, .186, .202, .211, .222, .230, .228, .226]), under = p => base(p.a) - p.y;
  const bumper = p => Math.min(p.x > 1.56 && p.x < 1.90 ? -bfSeam(p.x, p.y) - GAP : p.x <= 1.56 ? -1 : 9, -HS(p) - GAP, -aFront(p), p.x - 1.45);
  const cut = p => Math.min(bumper(p), -lampCut(p.a, p.y));

  /* ---- painted shell, cut in two along the scoop's blade so that edge stays razor sharp ---- */
  const shell = p => Math.min(cut(p), -kidney(p.a, p.y), -intake(p.a, p.y), -slit(p.a, p.y), -under(p)), BP = new Builder();
  const uA = gF.us.filter(u => arcOf(u) > .40 && arcOf(u) < 1.02), iv = gF.vs.filter(v => v < 9.2), two = (k, i) => { setSplit(k); setInset(i); const g = new Grid(gF.us, gF.vs, (u, v, o) => wrap.eval(u, v, o), { flip: true, arc: arcOf, mu0: true }).displace(dWrap); setSplit(0); setInset(0); return g; }, IF = p => p.y < .60 && p.a < 1.02 ? insetF(p.a, p.y) : -1;
  const os = { flange: .026, bare: (x, y, z) => (z < .385 && y < .70) || (y < .47 && y > .2 && z < .76 && x > 1.9) }; BP.trim(two(0, -1), p => Math.min(shell(p), -IF(p), ctx.off(p)), os).trim(two(1, 1), p => Math.min(shell(p), IF(p), diagF(p.a, p.y), ctx.off(p)), os).trim(two(-1, 1), p => Math.min(shell(p), IF(p), -diagF(p.a, p.y), ctx.off(p)), os).trim(ctx.rgF, shell, os);
  add('front-bumper', 'paint', BP.mirror().geo());
  /* openings get deep returns so there is real thickness to look at */
  const outA = (pts, k = 1) => pts, sf = (a, y) => PA(a, y);
  add('front-bumper', 'paint', mir2(duct(intakeP, .003, .036, { surf: sf }))); add('front-bumper', 'black', mir2(duct(intakeP, .034, .13, { surf: sf })));
  const slitP = spl(AY('slit'), 5); add('front-bumper', 'black', mir2(duct(slitP, .002, .10, { surf: sf, taper: .12 })));
  add('front-bumper', 'void', sym2(recess(usBetween(.87, 1.0, .01), range(0, 8, .25), .095), p => slit(p.a, p.y) + .010, { flange: 0, K: 2 }));

  /* ---- lower intakes: long and short hexagons ---- */
  const H = .0310, L = [.050, .0215], sl = .0155, P = L[0] + L[1] + 2 * sl;
  const hex = (a, y) => { let x = (a - .285) % P; if (x < 0) x += P; let c = 0; if (x > L[0] + sl) { x -= L[0] + sl; c = 1; } const yy = y - .2075 - (c ? H / 2 : 0); if (x <= L[c]) { const r = Math.abs(yy - Math.round(yy / H) * H); return r; } const t = (x - L[c]) / sl; let d = 1e9; const k0 = Math.floor(yy / H); for (let k = k0; k <= k0 + 1; k++) for (const s of [-1, 1]) { const yl = k * H + s * t * H / 2; d = Math.min(d, Math.abs(yy - yl) * .708); } return d; };
  const back = h => recess(usBetween(.255, .705, .0042), wrap.sampleV(3, .0042, 0, 7.4), h), fine = back(.058);
  add('front-bumper', 'meshblack', new Builder().trim(fine, p => Math.min(intake(p.a, p.y) + .016, .00155 - hex(p.a, p.y)), { flange: .014, round: .9, K: 3 }).mirror().geo());
  add('front-bumper', 'void', sym2(recess(usBetween(.25, .71, .012), range(0, 7.4, .25), .125), p => intake(p.a, p.y) + .016, { flange: 0, K: 2 }));

  /* ---- black lower lip, corner winglets, undertray ---- */
  add('splitter', 'satin', sym2(gF, p => Math.min(bumper(p), under(p) - .0008), { flange: .02, offset: -.002, border: [0, 0, 1, 0] }));
  { const topY = curve([.60, .651, .714, .83, .966, 1.06], [.196, .2025, .211, .222, .2285, .2275]), botY = curve([.60, .64, .75, .864, .95, 1.06], [.192, .189, .181, .1735, .1745, .179]), out = curve([.60, .66, .76, .90, 1.0, 1.06], [0, .010, .026, .034, .030, .022]);
    const A = range(.602, 1.052, .009), tip = curve([.60, .66, .74, .84, .96, 1.06], [-.030, -.021, -.006, .002, .006, .002]), pt = (a, t, h) => { const y = lerp(topY(a), botY(a), t), s = PA(a, topY(a) + .001), n = NH(uOfA(a)), e = IN(a, .235, tip(a)), k = h / .034, d = (e[0] - s[0]) * n[0] + (e[2] - s[2]) * n[2]; return [s[0] + n[0] * d * k, y, s[2] + n[2] * d * k]; };
    const wing = A => { const row = (t, h) => A.map(a => pt(a, t, h)); return [sheet([row(0, -.002), row(.12, .000), row(.35, .004), row(.62, .013), row(.86, .028)], { flip: true }), sheet([row(.86, .028), row(.90, .0315), row(.96, .0318), row(1.0, .0295)], { flip: true }), sheet([row(1.0, .0295), row(1.02, 0), row(1.02, -.05)], { flip: true })]; }, W = wing(A.filter(a => a > .69)), W0 = wing(A.filter(a => a < .70));
    add('splitter', 'satin', mir2(W[0])); add('splitter', 'gloss', mir2(merge(W.slice(1)))); add('splitter', 'gasket', mir2(merge(W0)));
    /* dark chin tucked in behind the painted lip, sweeping up to nothing at the corners */
    const cA = range(-1.0, 1.0, .02), low = a => lerp(.1330, .1800, sstep(.50, .86, a) ** 1.3), chin = [[.010, 1], [.030, .62], [.046, .26], [.060, .06], [.085, 0], [.36, -.02]].map(([d, k]) => cA.map(c => { const a = Math.max(.0004, Math.abs(c)), p = PA(a, .192), n = NH(uOfA(a)); return [p[0] - n[0] * d, lerp(low(a), .188, k), (p[2] - n[2] * d) * (c < 0 ? -1 : 1)]; }));
    add('splitter', 'gasket', sheet(chin, {})); }

  /* ---- kidneys ---- */
  const K = p => kidney(p.a, p.y), kf = new Grid(gF.us.filter(u => arcOf(u) < .385), gF.vs, (u, v, o) => wrap.eval(u, v, o), { flip: true, mu0: true, arc: arcOf }).displace(dWrap);
  const kg = (r, o) => new Builder().trim(kf, r, o).mirror().geo();
  const inset = (P, k) => { const n = P.length, c = P.map((p, i) => { const a = P[(i - 2 + n) % n], b = P[(i + 2) % n], x = b[1] - a[1], y = a[0] - b[0], l = Math.hypot(x, y) || 1; return [x / l, y / l]; }); let ar = 0; P.forEach((p, i) => { const q = P[(i + 1) % n]; ar += p[0] * q[1] - q[0] * p[1]; }); const s = ar > 0 ? -1 : 1; return P.map((p, i) => [p[0] + c[i][0] * k * s, p[1] + c[i][1] * k * s]); };
  const kp = spl(AY('kidR'), 6), ringOf = (k, d) => inset(kp, k).map(([a, y]) => { const p = PA(a, y), n = NH(uOfA(Math.max(.03, a))); return [p[0] - n[0] * d, p[1], p[2] - n[2] * d]; });
  let sg = 0; kp.forEach((p, i) => { const q = kp[(i + 1) % kp.length]; sg += p[0] * q[1] - q[0] * p[1]; });
  const sh = (...r) => mir2(sheet(r.map(([k, d]) => ringOf(k, d)), { closed: true, flip: sg < 0 }));
  add('kidneys', 'paint', sh([0, .0015], [.0012, .012], [.0018, .024])); add('kidneys', 'gloss', sh([.0012, .0135], [.0040, .0120], [.0075, .0128], [.0092, .0150])); add('kidneys', 'satin', sh([.0092, .0150], [.0122, .020], [.0140, .036], [.0145, .095]));
  add('kidneys', 'black', sym2(recess(usBetween(.0, .40, .012), range(0, 11.5, .25), .090), p => K(p) + .02, { flange: 0, K: 2 }));
  /* twin blades, drawn to the outline at every height */
  const span = y => { let a0 = null, a1 = null; for (let a = .012; a < .372; a += .0012) if (kidney(a, y) > .0100) { a0 ??= a; a1 = a; } return a0 === null ? null : [a0, a1]; };
  const slat = [], edge = [], ribs = [];
  const row = (y, d, w, dep) => { const s = span(y); if (!s) return; const n = Math.max(8, Math.round((s[1] - s[0]) / .010)), pts = [], nr = []; for (let i = 0; i <= n; i++) { const a = lerp(s[0], s[1], i / n), p = IN(a, y, -d); pts.push([p[0], p[1], p[2]]); nr.push(p.n); }
    slat.push(ribbon(pts, nr, [[0, -w * .3], [0, w * .3], [-.0014, w * .5], [-dep, w * .42], [-dep, -w * .42], [-.0014, -w * .5]])); edge.push(ribbon(pts.map((p, i) => [p[0] + nr[i][0] * .0003, p[1] + w * .34, p[2] + nr[i][2] * .0003]), nr, [[-.0004, -.0007], [.0004, 0], [-.0006, .0009], [-.0030, .0010]])); };
  for (const y of [.6385, .5735, .4185, .3535, .2965]) { row(y, .015, .0062, .050); row(y - .0185, .022, .0048, .042); }
  row(.5290, .015, .0062, .05);
  add('kidneys', 'slatblack', mir2(merge(slat))); add('kidneys', 'slatedge', mir2(merge(edge)));
  /* sensor band behind the plate line */
  add('kidneys', 'satin', kg(p => Math.min(K(p) - .0082, .0262 - Math.abs(p.y - .4795)), { offset: -.019, flange: .045 }));
  add('kidneys', 'gloss', kg(p => Math.min(K(p) - .016, .0165 - Math.abs(p.y - .4795), p.a - .055, .285 - p.a), { offset: -.0165, flange: .004 }));
  { const g = []; const s = PA(.312, .4795, -.017), n = [s.n[0], 0, s.n[2]]; g.push(place(cylZ(.0165, .010, 36), s, n), place(torus(.0128, .0016, 40, 10), s, n, .0052), place(cylZ(.0088, .004, 28), s, n, .0056)); const c = merge(g); add('kidneys', 'black', merge([c, mirrorZ(c)])); }
  for (const a of [.085, .160, .235, .300]) for (const s of [1, -1]) { const p0 = PA(a, .64, -.070), p1 = PA(a, .30, -.070); ribs.push(at(box(.006, .36, .008, .002), (p0[0] + p1[0]) / 2, .465, s * p0[2], 0, 0, Math.atan2(p1[0] - p0[0], .34))); }
  add('kidneys', 'black', merge(ribs));
  { const c = [.0, .5785]; const s = PA(.0004, .5785); add('front-bumper', 'gloss', place(merge([cylZ(.0066, .004, 28), at(torus(.0068, .0011, 32, 8), 0, 0, .0018)]), [s[0], s[1], 0], [1, 0, 0])); add('front-bumper', 'optic', place(sph(.0036, 20, 14), [s[0], s[1], 0], [1, 0, 0], .0016)); } // surround-view camera
  { const s = PA(.262, .640, -.004); add('kidneys', 'badgeM3', place(M3.letters(.060, .0273), [s[0] + .003, s[1] - .006, -s[2]], [s.n[0], 0, -s.n[2]], .0012)); }

  /* ---- sensors, tow-eye cover ---- */
  const sens = (a, y, r) => { const s = PA(a, y), g = sensorGeo(r); side('front-bumper', 'paint', place(merge([g.paint, g.bezel]), s, s.n)); side('front-bumper', 'void', place(g.gap, s, s.n)); };
  sens(.761, .425, .0135); sens(1.171, .548, .0085);
  { const g = new Grid(gF.us.filter(u => Math.abs(arcOf(u) - .431) < .05), gF.vs.filter(v => v > 2 && v < 8), (u, v, o) => wrap.eval(u, v, o), { flip: true, arc: arcOf }).displace(dWrap), r = p => Math.hypot(p.a - .431, p.y - .4565) - .0325; add('front-bumper', 'void', new Builder().trim(g, p => .0009 - Math.abs(r(p)), { offset: .0004, flange: 0 }).mirror().geo()); }

  buildLamp(ctx);

  /* ---- hood: the wrap above the shut line, then the crown ---- */
  const hr = p => Math.min(HS(p) - GAP, p.x - cowlX(p.z) - GAP, p.a < .9 ? -lampCut(p.a, p.y) - .0005 : 9);
  const edgeP = []; for (let u = 0; u <= 13.6; u += .06) { const s = S(u, 12); edgeP.push([s[0], s[2]]); }
  const crown = poly([...edgeP, [.5, .80], [.5, -.2], [edgeP[0][0], -.2]]), gH = new Grid(range(.64, 2.13, step * .9), range(0, .80, step * .9), (x, z, o) => { o[0] = x; o[1] = hoodBase(x, z); o[2] = z; }, { flip: true }).displace(p => dHood(p.x, p.z) * sstep(.5, .85, p.ny) * (p.x > 1.6 ? sstep(-.001, .040, crown(p.x, p.z)) : 1));
  for (let i = 0; i < gH.nu; i++) { const k = i * gH.nv * 3, l = Math.hypot(gH.N[k], gH.N[k + 1]); gH.N[k] /= l; gH.N[k + 1] /= l; gH.N[k + 2] = 0; }
  // near the rim take the wrap's own normals, so the reflection runs across the join unbroken
  { const rim = edgeP.map((e, i) => ({ e, n: null, u: i * .06 })); for (let i = 0; i < gH.nu; i++) for (let j = 0; j < gH.nv; j++) { const x = gH.us[i], z = gH.vs[j], d = crown(x, z); if (d < -.02 || d > .055) continue; let b = 0, bd = 1e9; rim.forEach((r, m) => { const q = (r.e[0] - x) ** 2 + (r.e[1] - z) ** 2; if (q < bd) { bd = q; b = m; } }); if (bd > .0036) continue; const r = rim[b]; r.n ??= SN(r.u, 11.99); const f = sstep(.055, .004, d), k = (i * gH.nv + j) * 3; let l = 0; for (let c = 0; c < 3; c++) { gH.N[k + c] = lerp(gH.N[k + c], r.n[c], f); l += gH.N[k + c] ** 2; } l = Math.sqrt(l); for (let c = 0; c < 3; c++) gH.N[k + c] /= l; } }
  const hb = new Builder().trim(gH, p => Math.min(crown(p.x, p.z) + .0006, p.x - cowlX(p.z) - GAP), { flange: 0 }).trim(gF, hr, { flange: .020 }).trim(gM, p => p.x > .55 ? hr(p) : -1, { flange: .020 });
  add('hood', 'paint', hb.mirror().geo());
  { const pts = []; for (let i = -30; i <= 30; i++) { const z = i / 30 * .70, x = cowlX(Math.abs(z)); pts.push([x + .002, hood(x, Math.abs(z)) - .011, z]); } add('hood', 'black', ribbon(pts, [0, 1, 0], [[.009, -.004], [.009, .003], [-.012, .003], [-.012, -.004]])); }
  { // roundel, seated on the nose
    const s = PA(0.0004, .7015), n = SN(...uvAY(.0004, .7015)), p = [s[0], s[1], 0]; add('front-bumper', 'chrome', place(latheZ([[.0350, .0005], [.0357, .0028], [.0368, .0032], [.0378, .0022], [.0380, -.002]], 72), p, [n[0], n[1], 0], .0008)); add('front-bumper', 'roundel', place(M3.dome(.0353), p, [n[0], n[1], 0], .0028)); }
}

/* ================= headlight ================= */
function buildLamp({ side, q }) {
  const st = .0040 / q, us = usBetween(.395, 1.20, st), vs = range(6.6, 11.6, .045 / q), g = new Grid(us, vs, (u, v, o) => wrap.eval(u, v, o), { flip: true, arc: arcOf }), T = (gg, r, o) => new Builder().trim(gg, r, { K: 3, ...o }).geo();
  const deep = (h, c = 1) => recess(usBetween(.395, 1.20, st * c), range(6.6, 11.6, .045 * c / q), h), G = p => lampGlass(p.a, p.y), C = p => lampCut(p.a, p.y), cutO = spl(AY('lampCut'), 6), glO = spl(AY('lampGlass'), 6);
  /* recess between paint and glass, then the glass with a thick polished edge */
  side('headlight', 'gasket', duct(cutO, .0012, .022)); side('headlight', 'gasket', T(deep(.0095), p => Math.min(C(p) + .0015, .0040 - G(p)), { flange: 0 }));
  side('headlight', 'lens', T(g, p => G(p) - .0004, { offset: -.0020, flange: 0 })); side('headlight', 'lens', duct(glO, .0022, .0085));
  side('headlight', 'gloss', T(deep(.0088), p => { const d = G(p); return Math.min(d, .0050 - d); }, { flange: 0 }));                 // printed border
  side('headlight', 'lampdark', duct(glO, .009, .095, { taper: .05 })); side('headlight', 'lampdark', T(deep(.092, 2), p => G(p) + .002, { flange: 0, K: 2 }));
  /* everything below is laid out in (a, y, depth) and matched to photographs of the 2025 lamp */
  const at = (p, r, t) => p.map((v, i) => lerp(v, r[i], t)), fine = (P, m) => P.flatMap((p, i) => i === P.length - 1 ? [p] : Array.from({ length: m }, (_, k) => at(p, P[i + 1], k / m)));
  const pane = (A, B, m = 6, n = 2) => { const l = fine(A, m), r = fine(B, m); return sheet(l.map((p, i) => Array.from({ length: n + 1 }, (_, k) => IN(...at(p, r[i], k / n))))); }, back = (P, d) => P.map(p => [p[0], p[1], p[2] - d]), L = (mat, g) => side('headlight', mat, g);
  /* brow: the smooth hood over the light units, ending in one straight ledge */
  const ledge = curve([.425, .45, .48, .58, .70, .80, .953, 1.05, 1.09], [.6575, .6650, .6695, .6812, .6900, .6968, .7112, .7225, .7270]), roof = curve([.4241, .4310, .4469, .4723, .5154, .5995, .6717, .7634, .8296, .8778, .9398, 1.023, 1.0927, 1.1442], [.6571, .6624, .6680, .6739, .6828, .7002, .7137, .7281, .7378, .7459, .7482, .7465, .7375, .7189]);
  { const s = [], e = [], b = []; for (let a = .432; a <= 1.0881; a += .012) { const y = ledge(a), t = Math.max(y + .001, roof(a) - .0015); s.push([a, t, -.0092]); e.push([a, y, -.0205]); b.push([a, y - .0012, -.0212]); } L('lampbrow', pane(s, e, 1, 6)); L('lampgrey', pane(e, b, 1, 1)); L('lampdark', pane(b, b.map(p => [p[0], p[1] - .001, -.078]), 1, 3)); }
  { const A = [[.8825, .7462, -.0034], [.8530, .7318, -.0034], [.8210, .7125, -.0034]]; L('gloss', pane(A, [[.8755, .7446, -.0034], [.8492, .7304, -.0034], [.8210, .7123, -.0034]])); L('slatedge', pane([[.8848, .7462, -.0036], [.8545, .7316, -.0036], [.8216, .7122, -.0036]], A)); }   // moulded fold running in from the hood corner
  /* stepped rim, widest round the inner tip */
  { const n = glO.length, c = [], k = a => 1 - .80 * sstep(.53, .62, a); let ar = 0; glO.forEach((p, i) => { const r = glO[(i + 1) % n]; ar += p[0] * r[1] - r[0] * p[1]; }); const sg = ar > 0 ? 1 : -1;
    for (let i = 0; i < n; i++) { const p = glO[i], r = glO[(i + 1) % n], o = glO[(i - 1 + n) % n], tx = r[0] - o[0], ty = r[1] - o[1], l = Math.hypot(tx, ty) || 1; c.push([p[0], p[1], -ty / l * sg, tx / l * sg]); }
    const from = c.findIndex(p => p[0] < .470), to = c.length - 1 - [...c].reverse().findIndex(p => p[0] < 1.075), seg = c.slice(from, to + 1), off = (f, h) => seg.map((p, i) => { const d = f(k(p[0]) * sstep(8, 22, i)) * lerp(.35, 1, sstep(4, 20, i)); return [p[0] + p[2] * d, p[1] + p[3] * d, h]; });
    const a0 = off(() => .0042, -.0092), a1 = off(s => .0048 + .0072 * s, -.0165), b0 = off(s => .0052 + .0074 * s, -.0290), b1 = off(s => .0056 + .0150 * s, -.0350);
    L('lampdark', pane(a0, a1, 1, 3)); L('lampdark', pane(a1, b0, 1, 2)); L('lampdark', pane(b0, b1, 1, 3)); L('lampdark', pane(b1, back(b1, .056), 1, 3)); for (const [r, d] of [[a1, .0004], [b1, .0004]]) L('slat', sweep(r.map(p => [p[0], p[1]]), i => r[0][2] + d, [[0, -.0004], [.0005, 0], [0, .0004], [-.0008, 0]])); }
  /* two light units: a 7-shaped block with a step in its outer edge, a grey carrier beside it, and the blue slats */
  const unit = ({ cap, capLow, lt, lb, rt, rb, edge, foot, carrier, blue, tail }) => {
    const zi = -.0275, zr = -.0225, ze = -.0290, T = edge.map(p => p[2]), l = T.map(t => [...at(lt, lb, t), zi]), r = T.map(t => [...at(rt, rb, t), zr]), e = edge.map(p => [p[0], p[1], ze]);
    L('drl', pane(l, r, 5, 3)); L('drlsoft', pane(r, e, 5, 3)); L('drlsoft', pane(e, back(e, .026), 5, 2)); L('drlsoft', pane(l, back(l, .026), 5, 2));
    { const n = 46, w = .00105, s = [[], [], []]; for (let i = 0; i <= n; i++) { const p = at([...rt, 0], [...rb, 0], .035 + .945 * i / n), h = zr + .0006 + (i % 2 ? .0008 : 0); s[0].push(IN(p[0] - w, p[1], zr - .0002)); s[1].push(IN(p[0], p[1], h)); s[2].push(IN(p[0] + w, p[1], zr - .0004)); } L('drlcore', sheet(s)); }    // prism line down the ridge
    const ct = cap.map(p => [...p, -.0262]), cl = capLow.map(p => [...p, -.0218]); L('drlsoft', pane(ct, cl, 5, 2)); L('drlsoft', pane(cl, back(cl, .012), 5, 1)); L('drlsoft', pane(ct, back(ct, .024), 5, 2));
    L('drlsoft', pane([[...foot[0], -.0225], [...foot[1], -.0225]], [[...foot[0], -.050], [...foot[1], -.050]], 4, 2));
    const [c0, c1, c2, c3] = carrier; L('lampgrey', pane([[...c0, -.0315], [...c3, -.0315]], [[...c1, -.0350], [...c2, -.0350]], 8, 4)); L('guide', pane([[...c0, -.0285], [...c3, -.0285]], [[...c1, -.0300], [...c2, -.0300]], 8, 2)); L('slatedge', pane([[...c1, -.0298], [...c2, -.0298]], [[c1[0] + .0016, c1[1], -.0290], [c2[0] + .0016, c2[1], -.0290]], 8, 1)); L('lampdark', pane([[...c1, -.030], [...c2, -.030]], [[...c1, -.074], [...c2, -.074]], 6, 2));
    const [b0, b1, b2, b3] = blue, P = (t, s) => at(at(b0, b1, t), at(b3, b2, t), s), n = 6;
    for (let i = 0; i < n; i++) { const t = i / n, u = (i + 1) / n, v = lerp(t, u, .84); L('blueaccent', pane([[...P(t, 0), -.0362], [...P(t, 1), -.0382]], [[...P(v, 0), -.0340], [...P(v, 1), -.0360]], 5, 3)); L('bluestep', pane([[...P(v, 0), -.0340], [...P(v, 1), -.0360]], [[...P(u, 0), -.0361], [...P(u, 1), -.0381]], 5, 1)); }
    L('blueglow', pane([[...P(0, 0), -.0332], [...P(1, 0), -.0332]], [[...P(0, .10), -.0326], [...P(1, .10), -.0326]], 10, 1)); L('lampdark', pane([[...P(0, 1), -.0356], [...P(1, 1), -.0356]], [[...P(0, 1), -.076], [...P(1, 1), -.076]], 8, 2));
    const [q0, q1, q2, w0, w1] = tail; L('blueaccent', pane([[...q0, -.0325], [...q1, -.0325], [...q2, -.0325]], [[...w0, -.0325], [...w1, -.0325], [q2[0], q2[1] - .0005, -.0325]], 10, 2)); L('blueglow', pane([[...q0, -.0322], [...q1, -.0322], [...q2, -.0322]], [[q0[0] + .002, q0[1] - .0013, -.0318], [q1[0], q1[1] - .0010, -.0318], [q2[0], q2[1] - .0003, -.0318]], 10, 1));
  };
  unit({ cap: [[.6250, .6786], [.6445, .6806], [.6765, .6838], [.6850, .6790]], capLow: [[.6256, .6744], [.6445, .6752], [.6735, .6778], [.6846, .6783]], lt: [.6445, .6750], lb: [.6212, .6100], rt: [.6635, .6768], rb: [.6296, .6104],
    edge: [[.6846, .6782, 0], [.6650, .6472, .48], [.6492, .6418, .57], [.6352, .6146, .94], [.6424, .6112, 1]], foot: [[.6212, .6096], [.6424, .6108]], carrier: [[.6440, .6748], [.6262, .6742], [.6030, .6100], [.6208, .6098]],
    blue: [[.6950, .6790], [.6610, .6345], [.6750, .6378], [.7160, .6775]], tail: [[.6950, .6792], [.7220, .6835], [.7520, .6880], [.7070, .6782], [.7260, .6797]] });
  unit({ cap: [[.8922, .7046], [.9175, .7056], [.9530, .7092], [.9640, .7026]], capLow: [[.8945, .6996], [.9175, .7002], [.9495, .7034], [.9635, .7018]], lt: [.9172, .7000], lb: [.8755, .6275], rt: [.9385, .7022], rb: [.8845, .6282],
    edge: [[.9635, .7017, 0], [.9310, .6625, .50], [.9130, .6580, .59], [.8905, .6322, .94], [.8990, .6290, 1]], foot: [[.8755, .6270], [.8990, .6286]], carrier: [[.9166, .6998], [.8940, .6992], [.8545, .6265], [.8750, .6272]],
    blue: [[.9775, .7058], [.9250, .6545], [.9440, .6605], [1.0000, .7045]], tail: [[.9775, .7060], [1.0430, .7165], [1.0980, .7222], [.9930, .7048], [1.0450, .7118]] });
  /* dark facets and bright edges between the units: they catch the room and break up the black */
  for (const [t0, t1, b1, b0, h0, h1] of [[[.5850, .6715], [.6050, .6750], [.5795, .6170], [.5560, .6170], -.040, -.058], [[.8440, .6985], [.8745, .7010], [.8420, .6330], [.8150, .6330], -.052, -.070], [[.7300, .6900], [.7560, .6925], [.7090, .6180], [.6830, .6180], -.056, -.072], [[1.0100, .7085], [1.0350, .7105], [.9900, .6620], [.9640, .6500], -.046, -.062]]) { L('gloss', pane([[...t0, h0], [...b0, h0]], [[...t1, h1], [...b1, h1]], 6, 3)); L('slat', pane([[...t0, h0 + .0004], [...b0, h0 + .0004]], [[t0[0] + .0011, t0[1], h0], [b0[0] + .0011, b0[1], h0]], 6, 1)); }
  { const g = []; for (let i = 0; i < 5; i++) g.push(sweep(path2([[1.040 + i * .0145, .7105 + i * .0020], [1.016 + i * .0170, .6760 + i * .0060]], .006), -.036 - .004 * (i % 2), bar(.0018, .034, .0005))); L('lampgrey', merge(g)); }
  /* the single projector: chamfered bezel, reflector bowl, cut-off shield, thick clear lens */
  {
    const c = IN(.793, .6515, -.0480), up = [c.n[2] * -.055, 1, c.n[0] * .055], P3 = (g, h = 0) => place(g, c, c.n, h, up), oct = (w, h, k) => [[-w + k, -h], [w - k, -h], [w, -h + k], [w, h - k], [w - k, h], [-w + k, h], [-w, h - k], [-w, -h + k]];
    const sup = (rw, rh, e = .40, n = 72) => Array.from({ length: n }, (_, i) => { const t = i / n * TAU, C = Math.cos(t), D = Math.sin(t); return [Math.sign(C) * Math.abs(C) ** e * rw, Math.sign(D) * Math.abs(D) ** e * rh]; }), w = .0355, h = .0195;
    L('lampdark', P3(extrude(oct(.0470, .0292, .0110), .030, { bevel: .0022, holes: [sup(w + .001, h + .001).reverse()] }), -.004)); L('slat', P3(extrude(oct(.0476, .0298, .0112), .0016, { bevel: .0004, holes: [oct(.0462, .0284, .0107).reverse()] }), .0100)); L('slatedge', P3(extrude(sup(w + .0016, h + .0016), .0026, { bevel: .0005, holes: [sup(w, h).reverse()] }), .0112));
    const dome = (rw, rh, d, sgn, e = .46) => { const g = new THREE.SphereGeometry(1, 64, 26, 0, TAU, 0, Math.PI / 2).rotateX(Math.PI / 2), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), r = Math.hypot(x, y), t = Math.atan2(y, x), C = Math.cos(t), D = Math.sin(t); P.setXYZ(i, Math.sign(C) * Math.abs(C) ** e * r * rw, Math.sign(D) * Math.abs(D) ** e * r * rh, sgn * Math.sqrt(Math.max(0, 1 - r ** 2.4)) * d); } g.computeVertexNormals(); return g; };
    L('lampbowl', P3(dome(w, h, .024, -1), -.004)); L('black', P3(box(w * 1.84, .0052, .003, .001), -.012)); L('lampbowl', P3(box(w * .52, .0105, .003, .001).translate(w * .52, .0035, 0), -.014)); L('lampbowl', P3(box(w * .52, .0105, .003, .001).translate(-w * .52, .0035, 0), -.014)); L('projlens', P3(dome(w - .0006, h - .0006, .0125, 1), .0030));
  }
  /* grey plate at the inner end with its own small lamp */
  { const T = [[.4400, .6500, -.040], [.4850, .6640, -.040], [.5670, .6765, -.040]], B = [[.4560, .6300, -.040], [.4950, .6270, -.040], [.5500, .6320, -.040]]; L('lampgrey', pane(T, B, 6, 4)); L('slat', pane([[.5670, .6765, -.0398], [.5500, .6320, -.0398]], [[.5680, .6765, -.043], [.5510, .6320, -.043]], 8, 1)); L('lampdark', pane(B, B.map(p => [p[0], p[1] - .002, -.075]), 6, 2));
    const c = IN(.5180, .6505, -.0385), up = [c.n[2] * .10, 1, -c.n[0] * .10], P3 = (g, h = 0) => place(g, c, c.n, h, up), R = (w, h) => [[-w, -h], [w, -h], [w, h], [-w, h]];
    L('gloss', P3(extrude(R(.0215, .0118), .012, { bevel: .0008, holes: [R(.0180, .0088).reverse()] }), .002)); L('slatedge', P3(extrude(R(.0182, .0090), .0014, { bevel: .0003, holes: [R(.0172, .0080).reverse()] }), .0062)); L('lampbowl', P3(box(.036, .0176, .002, .0005), -.006)); for (const x of [-.0088, 0, .0088]) L('slatedge', P3(box(.0010, .0170, .008, .0003).translate(x, 0, 0), -.002)); { const g = new THREE.CylinderGeometry(.0130, .0130, .0344, 40, 1, false, -Math.PI / 4.4, Math.PI / 2.2).rotateZ(Math.PI / 2).translate(0, 0, -.0098); L('projlens', P3(g, .0040)); } }
}
