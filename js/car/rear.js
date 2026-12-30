// Tail: quarter panels, trunk lid, lamps, bumper, diffuser, spoiler.
import * as THREE from 'three';
import { Grid, Builder, curve, poly, spl, rpoly, side2, lerp, clamp, sstep, TAU, range, merge, at, box, cylX, cylZ, latheX, latheZ, sph, torus, ribbon, extrude, mirrorZ, above } from '../kernel.js';
import { DIM, UE, uOfA, aX, uAtX, uAtZr, S, SN, S0, G0, PA, PX, AY, NH, IN, uvAY, wrap, arcOf, deck, dWrap } from './shape.js';
import { place, sheet, duct, sensorGeo, mir2, recess, usBetween, sweep, bar, path2, aRear, GAP } from './front.js';
import { sDQ, sillY, groove, vh } from './sides.js';
import { O } from './outlines.js';

export function buildRear(ctx) {
  const { add, side, q, gM, gR, trim, sym2, step, pan, badges: BD } = ctx;
  const zR = .5925, uR = uAtZr(zR, 12), aR = arcOf(uR), xR = S0(uR, 12)[0];   // where the lid seam comes over the rim
  const seamZ = curve([-2.30, xR, -2.09, -1.98, -1.917, -1.85], [zR - .004, zR, .6170, .6275, .6285, .6260]);
  const rb = curve([-2.12, -2.106, -2.087, -2.064, -2.040, -2.010, -1.985, -1.929, -1.852, -1.673, -1.58], [.835, .797, .7715, .744, .7195, .701, .692, .677, .656, .6135, .592]), RB = p => p.x < -2.115 ? p.y - 9 : p.y - rb(p.x);
  const lidP = [[aR, 1.05], [aR, 1.0165], [5.330, .9998], [5.349, .9866], [5.370, .9536], [5.3835, .919], [5.391, .885], [5.401, .840], [5.415, .800], [5.4235, .770], [5.4355, .7400], [5.456, .702], [5.480, .673], [5.510, .655], [5.555, .6440], [5.640, .6390], [5.80, .6385], [6.3, .6395], [6.3, 1.05]], lid = poly(rpoly(lidP, .012, 4));
  const tailP = spl(AY('tail').slice(0, 5), 1, false).concat(AY('tail').slice(5)), tail0 = rpoly(AY('tail'), .006, 3), tail = poly(tail0), T = p => p.x < -1.9 ? tail(p.a, p.y) : -1, LID = p => p.x < -2.0 ? lid(p.a, p.y) : -1;

  /* ---- quarter panel: wrap below, blended patch up to the C-pillar and trunk seam ---- */
  const V1 = 11, xE = xR, quarter = p => Math.min(-sDQ(p.x, p.y) - GAP, -aRear(p), p.x < -1.58 ? RB(p) - GAP : 9, p.x > -1.2 || p.y < .5 ? p.y - sillY(p.x) - GAP : 9, -T(p) - .0010, -LID(p) - GAP, p.x > xE ? V1 - p.v : 9);
  const fuel = poly(rpoly(O.fuel.map(p => [p[2], p[1]]), .017, 6)), FG = p => p.x > -1.40 || p.x < -1.75 || p.y < .74 ? 9 : Math.abs(fuel(p.x, p.y)) - .0010;
  const qf = pan(new Builder(), [gM, gR], p => Math.min(quarter(p), FG(p)), { flange: .022, K: 6 });
  const inn = (() => { const P = []; for (let u = 7.2; u <= 9.451; u += .05) { const v = vh(u), p = G0(u, v), r = G0(u, v + .1), l = Math.hypot(r[0] - p[0], r[1] - p[1], r[2] - p[2]); P.push([...p, (r[1] - p[1]) / l, (r[2] - p[2]) / l]); } const x0 = P[P.length - 1][0]; for (let x = Math.min(x0 - .02, -1.912); x > xE - .02; x -= .02) { const z = seamZ(x); P.push([x, deck(x, z), z, (deck(x, z - .02) - deck(x, z)) / .02, -1]); } P.sort((a, b) => a[0] - b[0]); const X = P.map(p => p[0]), sm = (k, w) => P.map(p => { let a = 0, b = 0; for (const q of P) { const g = Math.exp(-(((q[0] - p[0]) / w) ** 2)); a += q[k] * g; b += g; } return a / b; }); return [1, 2, 3, 4].map(k => curve(X, k > 2 ? sm(k, .09) : P.map(p => p[k]))); })();
  /* true section through the finished body: up the wrap, over the rim, in across the deck to the lid seam */
  const secs = new Map(), along = (x, t) => { let c = secs.get(x); if (!c) { const P = [], sz = seamZ(x); for (let v = V1; v <= 12.001; v += .1) { const s = S(uAtX(x, Math.min(12, v)), Math.min(12, v)); if (v > 11.6 && s[2] < sz) break; P.push([s[1], s[2]]); } for (let z = P[P.length - 1][1] - .004; z > sz; z -= .004) P.push([deck(x, z), z]); P.push([deck(x, sz), sz]); const L = [0]; for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); secs.set(x, c = { P, L }); } const d = clamp(t) * c.L[c.L.length - 1]; let i = 0; while (i < c.L.length - 2 && c.L[i + 1] < d) i++; const f = (d - c.L[i]) / (c.L[i + 1] - c.L[i] || 1); return [lerp(c.P[i][0], c.P[i + 1][0], f), lerp(c.P[i][1], c.P[i + 1][1], f)]; };
  const patch = (x, t, o) => { const u = uAtX(x, V1), A = S(u, V1), A2 = S(u, V1 - .12), l = Math.hypot(A[1] - A2[1], A[2] - A2[2]), ty = (A[1] - A2[1]) / l, tz = (A[2] - A2[2]) / l, B = inn.map(f => f(x)), bl = Math.hypot(B[2], B[3]), L = Math.hypot(A[1] - B[0], A[2] - B[1]) * 1.0, w = sstep(-2.00, xE, x);
    const t2 = t * t, t3 = t2 * t, h0 = 2 * t3 - 3 * t2 + 1, h1 = t3 - 2 * t2 + t, h2 = -2 * t3 + 3 * t2, h3 = t3 - t2; o[0] = x; o[1] = h0 * A[1] + h1 * ty * L + h2 * B[0] + h3 * B[2] / bl * L; o[2] = h0 * A[2] + h1 * tz * L + h2 * B[1] + h3 * B[3] / bl * L;
    if (w > 0) { const [py, pz] = along(x, t); o[1] = lerp(o[1], py, w); o[2] = lerp(o[2], pz, w); } return o; };
  const gP = new Grid(range(-1.345, xE, .0085 / q), range(0, 1, 1 / 30), patch, { flip: true }), PR = p => Math.min(-sDQ(p.x, p.y) - GAP, p.x < -1.885 ? p.z - seamZ(p.x) - GAP : 9, FG(p));
  // borrow the wrap's own normals along the lower edge of the patch so the highlight does not break
  for (let i = 0; i < gP.nu; i++) { const u = uAtX(gP.us[i], V1), n = SN(u, V1), k = i * gP.nv * 3; for (let j = 0; j < 4; j++) { const f = 1 - j / 4; for (let c = 0; c < 3; c++) gP.N[k + j * 3 + c] = lerp(gP.N[k + j * 3 + c], n[c], f); } }
  { const T = []; for (let u = 7.2; u <= 9.451; u += .05) { const v = vh(u), p = G0(u, v), a = G0(u + .02, v), b = G0(u - .02, v), c = G0(u, v + .05), d = G0(u, v - .05), U = [0, 1, 2].map(k => a[k] - b[k]), V = [0, 1, 2].map(k => c[k] - d[k]), n = [U[1] * V[2] - U[2] * V[1], U[2] * V[0] - U[0] * V[2], U[0] * V[1] - U[1] * V[0]], l = Math.hypot(...n), s = n[1] < 0 ? -1 : 1; T.push([p[0], ...n.map(q => q / l * s)]); } T.sort((a, b) => a[0] - b[0]);
    const nT = [1, 2, 3].map(k => curve(T.map(t => t[0]), T.map(t => t[k]))), x0 = T[0][0], R = 20; for (let i = 0; i < gP.nu; i++) { const x = gP.us[i], w = sstep(x0 - .03, x0 + .02, x), k = i * gP.nv * 3; if (w) for (let j = 0; j <= R; j++) { const f = w * sstep(R, 0, j), o = k + (gP.nv - 1 - j) * 3; let l = 0; for (let c = 0; c < 3; c++) { gP.N[o + c] = lerp(gP.N[o + c], nT[c](x), f); l += gP.N[o + c] ** 2; } l = Math.sqrt(l); for (let c = 0; c < 3; c++) gP.N[o + c] /= l; } } }
  qf.trim(gP, PR, { flange: .012, K: 8 }); side('shell', 'void', trim(gP, p => p.x > -1.40 || p.x < -1.75 ? -1 : .006 - Math.abs(fuel(p.x, p.y)), { offset: -.007, flange: 0 }).trim(gM, p => p.x > -1.40 || p.y < .74 || p.v > V1 ? -1 : .006 - Math.abs(fuel(p.x, p.y)), { offset: -.007, flange: 0 }).geo()); add('shell', 'paint', qf.mirror().geo());
  side('shell', 'black', sheet([range(-1.88, -2.22, .02).map(x => [x, deck(x, seamZ(x)) - .014, seamZ(x) + .008]), range(-1.88, -2.22, .02).map(x => [x, deck(x, seamZ(x)) - .020, seamZ(x) + .003]), range(-1.88, -2.22, .02).map(x => [x, deck(x, seamZ(x)) - .020, seamZ(x) - .012])], {}));

  /* ---- luggage compartment: one moulded carpet tub from the opening down to the floor ---- */
  { const rim = [[-1.49, .950, .520], [-1.60, .950, .525], [-1.70, .952, .530], [-1.80, .960, .540], [-1.87, .985, .555], ...[-1.92, -1.98, -2.04, -2.10, -2.16, -2.21].map(x => [x, deck(x, seamZ(x)) - .030, seamZ(x) - .022]), [-2.240, .972, .560], [-2.270, .940, .558], [-2.285, .900, .554], [-2.296, .840, .550], [-2.306, .785, .542], [-2.316, .747, .534], [-2.330, .705, .520], [-2.342, .680, .502], [-2.352, .662, .478], [-2.366, .650, .436], [-2.384, .645, .35], [-2.396, .643, .25], [-2.400, .642, .12], [-2.402, .642, 0]];
    const N = rim.length - 1, pr = [[0, 0, 0], [.10, .10, .04], [.38, .40, .10], [.68, .72, .22], [.78, .92, .50], [.84, 1, .86], [.93, 1.04, .96], [.985, 1.10, 1], [1, 1.24, 1]], fl = .508;   // [drop, inset, inset along x]
    const tub = pr.map(([d, k, kx]) => rim.map(([x, y, z], i) => { const back = sstep(-2.24, -2.37, x), z1 = Math.min(z, .425) * (1 - .06 * back), x1 = Math.max(x, -2.300) ; return [lerp(x, x1, clamp(kx + .25 * k * back)), lerp(y, fl, d), Math.max(0, lerp(z, z1, clamp(k)) - .06 * Math.max(0, k - 1) * (1 - back))]; }));
    tub.push(tub[tub.length - 1].map(p => [clamp(p[0], -2.27, -1.49), fl - .0005, p[2] * .5]), tub[tub.length - 1].map(p => [clamp(p[0], -2.24, -1.49), fl - .0005, 0]));
    const uv = g => { const p = g.attributes.position, t = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { t[i * 2] = p.getX(i) + p.getY(i) * .7; t[i * 2 + 1] = p.getZ(i) + p.getY(i) * .7; } g.setAttribute('uv', new THREE.BufferAttribute(t, 2)); return g; };
    side('shell', 'c_carpet', uv(sheet(tub, {}))); side('shell', 'rubber', ribbon(rim.slice(4).map(([x, y, z], i, a) => [x - (i > 6 ? .006 : 0), y + .006, z + .004]), [0, 1, 0], [[-.010, -.006], [.004, -.007], [.009, 0], [.004, .007], [-.010, .006]]));
    add('shell', 'c_carpet', uv(at(box(.02, .46, 1.02, .004), -1.485, .725, 0))); add('shell', 'c_plastic', at(box(.030, .006, .14, .003), -2.20, .511, 0)); side('shell', 'chrome', merge([at(torus(.013, .0022, 24, 8), -2.10, .522, .33), at(torus(.013, .0022, 24, 8), -1.62, .522, .33)]));
    add('shell', 'c_plastic', sheet([range(-.50, .50, .05).map(z => [-2.418, .634, z]), range(-.50, .50, .05).map(z => [-2.404 , .646, z]), range(-.50, .50, .05).map(z => [-2.372, .646, z]), range(-.50, .50, .05).map(z => [-2.360, .628, z])].map(r => r.map(p => [p[0] + .055 * (Math.abs(p[2]) / .5) ** 3, p[1] + .012 * (Math.abs(p[2]) / .5) ** 4, p[2]])), { flip: true })); }

  /* ---- trunk lid ---- */
  const tailEdge = []; for (let u = uAtX(-1.95, 12); u <= UE + .001; u += .05) { const s = S(Math.min(UE, u), 12); tailEdge.push([s[0], s[2]]); }
  const rwx = curve([0, .1125, .2286, .3486, .4595, .5474, .6099, .66], [-1.9063, -1.905, -1.9019, -1.8983, -1.8945, -1.8908, -1.8877, -1.885]), inD = poly([[-1.7, .75], ...tailEdge, [tailEdge[tailEdge.length - 1][0], -.3], [-1.7, -.3]]);
  const gD = new Grid(range(-1.86, -2.42, .0075 / q), range(0, .66, .0075 / q), (x, z, o) => { o[0] = x; o[1] = deck(x, z); o[2] = z; }, { flip: false });
  for (let i = 0; i < gD.nu; i++) { const k = i * gD.nv * 3, l = Math.hypot(gD.N[k], gD.N[k + 1]); gD.N[k] /= l; gD.N[k + 1] /= l; gD.N[k + 2] = 0; }
  if (gD.N[1] < 0) for (let i = 0; i < gD.N.length; i++) gD.N[i] *= -1;
  const tb = new Builder().trim(gD, p => Math.min(inD(p.x, p.z) + .0006, rwx(p.z) - .004 - p.x, seamZ(p.x) - GAP - p.z), { flange: .016 }).trim(gR, p => Math.min(LID(p) - GAP, -T(p) - .0010), { flange: .018 });
  add('trunk', 'paint', tb.mirror().geo());
  { // stepped carbon lip: tall at the sides, lower across the middle
    const E = [], N = 64; for (let i = 0; i <= N; i++) { const t = i / N, z = .588 * t, u = uAtZr(Math.max(.0004, z), 12), s = S0(u, 12); E.push([s[0], s[1], z]); }
    const H = E.map((e, i) => { const z = e[2]; return { e, h: lerp(.0135, .0235, sstep(.235, .275, z)) * sstep(.592, .440, z) ** .8 + .0010, o: lerp(.010, .016, sstep(.235, .275, z)) * sstep(.592, .47, z), n: (() => { const a = E[Math.max(0, i - 1)], b = E[Math.min(N, i + 1)], x = -(b[2] - a[2]), y = b[0] - a[0], l = Math.hypot(x, y) || 1; return i === 0 ? [-1, 0] : [x / l, y / l]; })() }; });
    const L = (d, k) => { const r = H.map(({ e, h, o, n }) => { const b = typeof d === 'function' ? d(h, o) : d < 0 ? d * lerp(.12, 1, sstep(.590, .45, e[2])) : d, x = e[0] + n[0] * b, z = e[2] + n[1] * b; return [x, (b < 0 ? Math.max(deck(x, Math.max(0, z)), e[1]) : e[1]) + (typeof k === 'function' ? k(h) : k * h), z]; }); return r; };
    const full = r => [...r.slice(1).reverse().map(p => [p[0], p[1], -p[2]]), ...r];
    add('spoiler', 'carbon', merge([sheet([full(L(-.062, h => .0004)), full(L(-.045, h => h * .16 + .0004)), full(L(-.022, .52)), full(L((h, o) => o * .55, .93)), full(L((h, o) => o * .9, 1))], { flip: true }), sheet([full(L((h, o) => o * .9, 1)), full(L((h, o) => o, .92)), full(L((h, o) => o * .92, .78))], { flip: true }), sheet([full(L((h, o) => o * .92, .78)), full(L(.003, .10)), full(L(.0015, h => -.006))], { flip: true })])); }
  { const s = PA(6.02, .9455), n = SN(...uvAY(6.02, .9455)), p = [s[0], s[1], 0], m = [n[0], n[1], 0], k = .92; add('trunk', 'chrome', place(latheZ([[.0385, .0005], [.0395, .0032], [.0412, .0036], [.0424, .0024], [.0426, -.002]].map(([r, z]) => [r * k, z]), 72), p, m, .0008)); add('trunk', 'roundel', place(BD.dome(.0390 * k), p, m, .0028));
    const c = O.m3[0], b = PA(c[0], c[1]); add('trunk', 'badgeM3', place(BD.letters(.108, .049, .0036, 8), b, b.n, .0004));
    const w = PA(6.02, .782); add('trunk', 'plate', place(new THREE.PlaneGeometry(.305, .152), [w[0], .776, 0], [-1, -.10, 0], .012)); add('trunk', 'black', place(box(.318, .165, .010, .004), [w[0], .776, 0], [-1, -.10, 0], .006));
    add('trunk', 'black', merge([at(box(.040, .018, .11, .006), w[0] - .004, .880, 0), at(cylX(.0085, .012, 24), w[0] - .026, .874, .034), at(box(.026, .012, .05, .004), w[0] - .012, .876, -.045)])); add('trunk', 'optic', at(sph(.0062, 20, 14), w[0] - .031, .874, .034)); }

  /* ---- tail lamps ---- */
  buildTail(ctx, { tail, tail0, LID, T });

  /* ---- bumper ---- */
  const diffTop = curve([4.70, 4.761, 4.954, 5.130, 5.282, 5.4105, 5.418, 5.4302, 5.450, 5.474, 5.510, 5.5465, 5.630, 5.672, 6.3], [.290, .3005, .345, .3595, .3665, .3670, .388, .414, .428, .439, .448, .4530, .4570, .4592, .461]), dT = p => p.y - diffTop(p.a);
  const reflA = AY('refl').map((p, i) => [p[0] + [0, 0, .0055, .0045, .001, 0][i], p[1]]), towP = poly(rpoly([[5.546, .4622], [5.632, .4640], [5.632, .5065], [5.546, .5025]], .006, 4)), refl = poly(rpoly(reflA, .003, 3)), bump = p => Math.min(p.x < -1.55 ? -(p.x < -2.115 ? -9 : RB(p)) - GAP : -1, -aRear(p), -LID(p) - GAP, -T(p) - .0010);
  add('rear-bumper', 'paint', pan(new Builder(), [gR, gM], p => Math.min(bump(p), dT(p) - .0008, p.a > 5 && p.a < 5.3 ? -refl(p.a, p.y) : 9, p.a > 5.53 && p.a < 5.65 ? Math.abs(towP(p.a, p.y)) - .0008 : 9), { flange: .024 }).mirror().geo());
  side('rear-bumper', 'gloss', duct(rpoly(reflA, .003, 3), .0005, .010, { surf: (a, y) => PA(a, y) })); side('rear-bumper', 'lensred', trim(recess(usBetween(5.11, 5.20, .006), range(1, 9, .1), 0), p => refl(p.a, p.y) - .0010, { offset: -.006, flange: .006, K: 3 }).geo()); { const g = new Grid(usBetween(5.11, 5.20, .004), range(0, 9, .06), (u, v, o) => wrap.eval(u, v, o), { flip: true, arc: arcOf }).displace(dWrap); side('rear-bumper', 'lensred', trim(g, p => refl(p.a, p.y) - .0008, { offset: -.0028, flange: .003 }).geo()); side('rear-bumper', 'tailred', trim(g, p => refl(p.a, p.y) + .001, { offset: -.0095, flange: 0 }).geo()); }
  const sens = (a, y, r) => { const s = PA(a, y), g = sensorGeo(r); side('rear-bumper', 'paint', place(merge([g.paint, g.bezel]), s, s.n)); side('rear-bumper', 'void', place(g.gap, s, s.n)); }; for (const [i, r] of [[0, .0135], [1, .0095]]) sens(O.rSensor[i][0], O.rSensor[i][1], r); sens(O.rSensor2[0][0], O.rSensor2[0][1], .0100);
  { const g = recess(usBetween(5.53, 5.65, .006), range(2, 8, .1), 0); side('rear-bumper', 'void', trim(new Grid(usBetween(5.53, 5.65, .006), range(2, 8, .1), (u, v, o) => wrap.eval(u, v, o), { flip: true, arc: arcOf }).displace(dWrap), p => .005 - Math.abs(towP(p.a, p.y)), { offset: -.006, flange: 0, K: 2 }).geo()); }

  /* ---- diffuser: gloss surround, deep tunnel, four fins ---- */
  const tun = rpoly([[5.475, .3750], [5.520, .4120], [5.640, .4270], [6.4, .4320], [6.4, .02], [5.50, .02], [5.462, .20]], .012, 4), tunnel = poly(tun), LH = a => lerp(.004, .017, sstep(5.40, 5.52, a)), D = p => Math.min(-dT(p) - LH(p.a) + .002, -aRear(p), p.a < 4.75 ? -1 : 9);
  add('diffuser', 'gloss', pan(new Builder(), [gR, gM], p => Math.min(D(p), p.a > 5.3 ? -tunnel(p.a, p.y) : 9), { flange: .020, border: [0, 0, 1, 0] }).mirror().geo());
  { // bright top ledge: a chamfer that steps out from under the bumper skin
    const A = [...range(4.755, 5.38, .02), ...range(5.39, 5.54, .006), ...range(5.55, 6.0239, .015)], pr = [[.0010, -.003], [.0010, .0000], [.70, 1], [.82, 1.06], [.92, .92], [1.04, .10], [1.06, -.4]], rows = pr.map(([k, h]) => A.map(a => { const H = LH(a), p = PA(a, diffTop(a) - (k < .01 ? .0009 : k * H)), e = h * lerp(.0010, .0085, sstep(5.38, 5.52, a)); return [p[0] + p.n[0] * e, p[1], p[2] + p.n[2] * e]; }));
    add('diffuser', 'ledge', mir2(sheet(rows, {}))); }
  { const A = [5.4745, ...range(5.480, 5.52, .008), ...range(5.53, 6.0239, .02)], top = curve([5.4740, 5.480, 5.52, 5.64, 6.03], [.3680, .3850, .4120, .4270, .4320]), W0 = range(.186, .374, .012).map(y => PA(lerp(5.4625, 5.4745, clamp((y - .2) / .175)), y)); side('diffuser', 'gloss', sheet([0, .012, .05, .12, .24, .40].map(d => W0.map(p => [p[0] + d, p[1], p[2] - .010 * sstep(0, .02, d)])), {}));
    const sec = [[0, .001], [.012, .000], [.026, -.006], [.040, -.030], [.052, -.075], [.070, -.125], [.105, -.165], [.18, -.195], [.34, -.225], [.60, -.250]], rows = sec.map(([d, h]) => A.map(a => { const y = top(a), p = PA(a, y), n = NH(uOfA(a)), f = sstep(0, .06, d); return [p[0] + lerp(-n[0] * d, d, f), Math.max(.178, y + h), p[2] - n[2] * d * (1 - f) - .012 * f]; }));
    add('diffuser', 'gloss', mir2(sheet(rows, {})));
    /* strakes: slim blades with a bright facet on the nose, hollowed flanks and a swept tail */
    const F = []; for (const z of [.168, .448]) { const u = uAtZr(z), a = arcOf(u), t = PA(a, .425), X = (d, y) => [t[0] + d, y]; const L = [[X(.060, .412), X(-.006, .4215)], [X(.060, .400), X(-.0165, .4100)], [X(.066, .385), X(-.0170, .3900)], [X(.080, .350), X(-.0125, .3500)], [X(.100, .310), X(-.0060, .3100)], [X(.125, .282), X(.0030, .2830)], [X(.160, .260), X(.0150, .2600)], [X(.200, .246), X(.0330, .2430)]], w = [.0030, .0048, .0052, .0058, .0066, .0078, .0088, .0070];
      for (const s of [1, -1]) F.push(sheet(L.map(([f, b], i) => [[f[0], f[1], -w[i] * 1.9], [lerp(f[0], b[0], .55), lerp(f[1], b[1], .55), -w[i] * 1.05], [b[0] + .0035, b[1], -w[i] * .8], [b[0], b[1], -w[i] * .35], [b[0], b[1], w[i] * .35], [b[0] + .0035, b[1], w[i] * .8], [lerp(f[0], b[0], .55), lerp(f[1], b[1], .55), w[i] * 1.05], [f[0], f[1], w[i] * 1.9]].map(p => [p[0], p[1], s * z + p[2]])), {})); } add('diffuser', 'gloss', merge(F)); }
  /* underside of the corners, so nothing shows through behind the winglets */
  { const A = range(4.76, 5.475, .02); side('diffuser', 'black', sheet([[0, .274], [.03, .262], [.09, .248], [.22, .240], [.40, .236]].map(([d, y]) => A.map(a => { const p = PA(a, .28), n = NH(uOfA(a)); return [p[0] - n[0] * d, y, p[2] - n[2] * d]; })), {})); }
  /* corner winglets */
  { // straight-edged, as moulded: a dark slot above, one flat facet leaning up to the light, a thin square edge
    const lin = P => a => { let i = 0; while (i < P.length - 2 && P[i + 1][0] < a) i++; return lerp(P[i][1], P[i + 1][1], clamp((a - P[i][0]) / (P[i + 1][0] - P[i][0]))); };
    const top = lin([[4.828, .2800], [4.953, .3059], [5.122, .3139], [5.150, .3248], [5.271, .3231], [5.420, .3128], [5.478, .2880]]), slot = lin([[5.122, 0], [5.152, .0215], [5.250, .0230], [5.360, .0150], [5.430, 0]]), bot = lin([[4.828, .2795], [4.97, .2825], [5.10, .2830], [5.21, .2815], [5.316, .2835], [5.478, .2872]]), out = lin([[4.828, .001], [4.95, .019], [5.07, .027], [5.32, .027], [5.478, .002]]);
    const A = [...range(4.828, 5.116, .012), 5.121, 5.123, ...range(5.128, 5.148, .005), 5.151, 5.154, ...range(5.162, 5.426, .012), 5.431, ...range(5.440, 5.478, .0095)], R = f => A.map(a => { const [y, e] = f(a), s = PA(a, y), n = NH(uOfA(a)); return [s[0] + n[0] * e, y, s[2] + n[2] * e]; });
    const m = a => top(a) - slot(a) - .0004, t0 = R(a => [top(a), .0008]), t1 = R(a => [m(a), -.004 * clamp(slot(a) / .02)]), t2 = R(a => [m(a) - .0004, -.0035 * clamp(slot(a) / .02) + .0010]), e0 = R(a => [bot(a), out(a)]), e1 = R(a => [bot(a) - .0035, out(a) + .0002]), e2 = R(a => [bot(a) - .0045, out(a) - .002]), e3 = R(a => [bot(a) - .0060, -.012]);
    side('diffuser', 'satin', sheet([t0, t1], { flip: true })); side('diffuser', 'satin', sheet([t2, e0], { flip: true })); side('diffuser', 'gloss', merge([sheet([e0, e1, e2], { flip: true }), sheet([e2, e3], { flip: true })])); }
}

/* ================= tail lamp ================= */
function buildTail({ side, q, trim }, { tail, tail0, LID, T }) {
  const st = .0042 / q, us = usBetween(4.93, 5.68, st), vs = range(7.6, 11.6, .05 / q), g = new Grid(us, vs, (u, v, o) => wrap.eval(u, v, o), { flip: true, arc: arcOf }), W = h => recess(usBetween(4.93, 5.68, st), vs, h), tr = (gg, r, o) => new Builder().trim(gg, r, { K: 3, ...o }).geo();
  const red = poly(rpoly(AY('tailRed'), .005, 3)), R = p => red(p.a, p.y);
  const part = [['taillight', p => -LID(p) - GAP], ['lidlamp', p => LID(p) - GAP]];
  for (const [id, f] of part) {
    side(id, 'lensred', tr(g, p => Math.min(T(p) - .0008, R(p), f(p)), { offset: .0022, flange: .006, round: 1.3 })); side(id, 'lenssmoke', tr(g, p => Math.min(T(p) - .0008, -R(p), f(p)), { offset: .0010, flange: .005, round: 1.2 }));
    side(id, 'lampdark', tr(W(.044), p => Math.min(T(p) + .001, f(p)), { flange: 0, K: 2 })); side(id, 'lampdark', tr(W(.004), p => { const d = Math.min(T(p), f(p)); return Math.min(d - .0002, .0024 - d); }, { flange: .040, round: 0 }));
    side(id, 'tailbase', tr(W(.030), p => Math.min(R(p) - .003, T(p) - .003, f(p) - .003), { flange: .008 }));
  }
  /* light guide: one thick L that turns up into the corner */
  const L = AY('tailGuide').map(([a, y]) => [a, y]), G = path2([[5.6420, .8175], [5.540, .8185], [5.425, .8185], [5.339, .8180], [5.262, .8175], [5.214, .8270], [5.176, .8560], [5.140, .8920], [5.098, .9110], [5.000, .9150]], .006, .020);
  const seam = a => 5.4085, lg = G.filter(p => p[0] > 5.4175), qg = G.filter(p => p[0] < 5.3995);
  for (const [id, P] of [['taillight', qg], ['lidlamp', lg]]) { side(id, 'tailglow', sweep(P, -.0125, bar(.0150, .010, .0030))); side(id, 'tailred', sweep(P, -.0185, bar(.0270, .008, .0020))); side(id, 'slat', sweep(P.map(([a, y]) => [a, y]), -.0255, bar(.0330, .003, .001))); }
  { const wd = poly(rpoly([[5.128, .8985], [5.092, .8985], [5.1335, .8480], [5.186, .8090], [5.262, .8045], [5.206, .8175], [5.166, .8480]], .004, 3)); side('taillight', 'tailwarm', tr(W(.0165), p => wd(p.a, p.y), { flange: .010 })); }
  /* second reflector plane under the guide, ribbed */
  for (const [a0, a1, id] of [[5.02, 5.395, 'taillight'], [5.422, 5.62, 'lidlamp']]) { const rb = []; for (let i = 0; i < 5; i++) { const y = .8020 - i * .0042, P = range(a0 + (id === 'taillight' ? .05 + i * .012 : 0), a1, .02).map(a => [a, y]); rb.push(sweep(P, -.018 - (i % 2) * .002, bar(.0022, .006, .0006))); } side(id, 'tailred', merge(rb)); }
  /* clear strips: indicator / reversing optics with vertical flutes */
  for (const [id, a0, a1, y0, h] of [['taillight', 5.206, 5.378, .8830, .0230], ['lidlamp', 5.520, 5.632, .8700, .0135]]) {
    const P = range(a0, a1, .006).map(a => [a, y0]); side(id, 'chrome', sweep(P, -.0300, bar(h, .003, .001))); const fl = []; const n = Math.round((a1 - a0) / .0085); for (let i = 0; i <= n; i++) { const a = lerp(a0, a1, i / n); fl.push(sweep([[a, y0 - h / 2], [a, y0], [a, y0 + h / 2]], -.0225, bar(.0060, .007, .0022))); } side(id, 'guide', merge(fl)); side(id, 'slatedge', merge([-1, 1].map(s => sweep(P, -.0205, [[0, s * h * .56 - .0006], [.0006, s * h * .56], [0, s * h * .56 + .0006], [-.004, s * h * .56]]))));
  }
  { const P = range(5.235, 5.395, .01).map(a => [a, .8510]); side('taillight', 'slat', sweep(P, -.026, bar(.0016, .010, .0004))); const P2 = range(5.425, 5.645, .01).map(a => [a, .8460]); side('lidlamp', 'slat', sweep(P2, -.026, bar(.0016, .010, .0004))); }
}
