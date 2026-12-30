// Everything under the skin. Car frame: +x nose, +y up, +z right-hand side. Metres.
import * as THREE from 'three';
import { TAU, lerp, clamp, sstep, merge, at, both, mirrorZ, box, cyl, cylX, cylZ, lathe, latheX, latheZ, sph, torus, tube, rod, helix, extrude, ribbon, oval, rpoly, spl, range } from '../kernel.js';
import { DIM } from './body.js';

export const ENG = { x0: 1.625, pitch: .091, crankY: .292, throw: .045, rod: .1445, deck: .222, order: [1, 5, 3, 6, 2, 4], phase: [0, 240, 120, 120, 240, 0] };
export const cylX0 = i => ENG.x0 - i * ENG.pitch;
export const WHEELS = { FR: [DIM.xf, DIM.rf, DIM.tf, 1], FL: [DIM.xf, DIM.rf, -DIM.tf, -1], RR: [DIM.xr, DIM.rr, DIM.tr, 1], RL: [DIM.xr, DIM.rr, -DIM.tr, -1] };
const bolts = (n, R, r, h, ph = 0) => Array.from({ length: n }, (_, i) => { const a = i / n * TAU + ph; return at(cylZ(r, h, 6), Math.cos(a) * R, Math.sin(a) * R, 0); });
const hose = (p, r, o) => tube(p, r, o);

/* ================= wheels, tyres, brakes (local: axis z, outboard +z) ================= */
function tyre(R, rim, w) {
  const h = w / 2, p = [[rim - .010, -h * .80], [rim + .006, -h * .86], [rim + .022, -h * .95], [rim + (R - rim) * .48, -h * 1.0], [R - .026, -h * .965], [R - .010, -h * .90], [R - .0035, -h * .80]];
  const tread = []; const g = [-.56, -.19, .19, .56]; for (const c of g) { const k = c * h, a = .0052; tread.push([R - .0012 * Math.abs(c) * 2, k - a], [R - .0075, k - a + .0012], [R - .0075, k + a - .0012], [R - .0012 * Math.abs(c) * 2, k + a]); }
  const all = [...p, ...tread, ...p.slice().reverse().map(([a, b]) => [a, -b])]; return latheZ(all.map(([a, b]) => [a, b]), 120);
}
function rimParts(R, w, front) {
  const h = w / 2, dark = [], face = [], hubZ = front ? .040 : .030, edge = h - .008;
  dark.push(latheZ([[R + .010, -h], [R + .012, -h + .006], [R - .004, -h + .014], [R - .012, -h + .05], [R - .030, -.02], [R - .030, .02], [R - .014, h - .05], [R - .006, h - .020], [R + .009, h - .010], [R + .011, h - .002], [R + .006, h], [R - .002, h - .002], [R - .010, h - .018], [R - .020, h - .05], [R - .037, .02], [R - .037, -.02], [R - .020, -h + .05], [R - .010, -h + .012]], 96));
  face.push(latheZ([[R + .0115, h - .003], [R + .0065, h + .0008], [R - .0015, h - .001], [R - .003, h - .004]], 96));
  const zc = r => lerp(hubZ, edge - .010, Math.pow(clamp((r - .05) / (R - .065)), 1.75));
  // spoke = polygon following a bent centre line, dished to follow the concave face
  const spoke = (pts, ws, depth, lift, bevel) => {
    const n = 14, c = spl(pts, 5, false), m = c.length, L = [], Q = [];
    c.forEach((q, i) => { const a = c[Math.max(0, i - 1)], b = c[Math.min(m - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy), t = i / (m - 1), wd = ws(t); L.push([q[0] - dy / l * wd, q[1] + dx / l * wd]); Q.push([q[0] + dy / l * wd, q[1] - dx / l * wd]); });
    const g = extrude([...Q, ...L.reverse()], depth, { bevel, seg: 2 }), P = g.attributes.position;
    for (let i = 0; i < P.count; i++) { const r = Math.hypot(P.getX(i), P.getY(i)); P.setZ(i, P.getZ(i) - depth / 2 + zc(r) + lift); } g.computeVertexNormals(); return g;
  };
  const pol = (r, a) => [Math.cos(a) * r, Math.sin(a) * r], D = Math.PI / 180;
  for (let k = 0; k < 5; k++) for (const s of [-1, 1]) {
    const A = k * 72 * D + 90 * D, main = [pol(.046, A + s * 13 * D), pol(.10, A + s * 9.5 * D), pol(.17, A + s * 11.5 * D), pol(R - .008, A + s * 14.5 * D)];
    const br = [pol(.128, A + s * 11 * D), pol(.18, A + s * 19 * D), pol(R - .008, A + s * 26.5 * D)];
    dark.push(spoke(main, t => lerp(.0135, .0125, t), .030, 0, .0035), spoke(br, t => lerp(.009, .0098, t), .026, -.0015, .003));
    face.push(spoke(main, t => lerp(.0088, .0078, t), .0024, .0016, .0008), spoke(br, t => lerp(.004, .0055, t), .0024, .0002, .0008));
  }
  dark.push(latheZ([[.0, hubZ - .034], [.068, hubZ - .034], [.072, hubZ - .010], [.058, hubZ + .002], [.036, hubZ + .004], [.034, hubZ - .004], [0, hubZ - .004]], 48));
  const nuts = bolts(5, .056, .0095, .022, Math.PI / 2 + 36 * D).map(g => at(g, 0, 0, hubZ - .002));
  return { dark: merge(dark), face: merge(face), nuts: merge(nuts), cap: at(new THREE.CircleGeometry(.033, 36), 0, 0, hubZ + .001) };
}
function disc(R, r0, t) {
  const ring = z => { const holes = []; for (let k = 0; k < 3; k++) for (let i = 0; i < 24; i++) { const a = (i + k * .333) / 24 * TAU, r = lerp(r0 + .012, R - .012, (k + .5) / 3); holes.push(Array.from({ length: 7 }, (_, j) => [Math.cos(a) * r + Math.cos(-j / 7 * TAU) * .0036, Math.sin(a) * r + Math.sin(-j / 7 * TAU) * .0036])); }
    holes.push(Array.from({ length: 72 }, (_, j) => [Math.cos(-j / 72 * TAU) * r0, Math.sin(-j / 72 * TAU) * r0]));
    return at(extrude(Array.from({ length: 96 }, (_, j) => [Math.cos(j / 96 * TAU) * R, Math.sin(j / 96 * TAU) * R]), .0105, { bevel: .0008, holes }), 0, 0, z); };
  const vanes = []; for (let i = 0; i < 48; i++) { const a = i / 48 * TAU, m = (R + r0) / 2; vanes.push(at(box(R - r0 - .008, .0045, t - .02, .001, 1), Math.cos(a) * m, Math.sin(a) * m, 0, 0, 0, a + .35)); }
  const hat = latheZ([[r0 + .006, -.004], [r0 + .006, .004], [r0 - .010, .006], [r0 - .016, .040], [.040, .042], [.040, .036], [r0 - .022, .034], [r0 - .016, -.002]], 64);
  return { disc: merge([ring(t / 2 - .005), ring(-t / 2 + .005), vanes]), hat: merge([hat, bolts(10, r0 - .002, .004, .016)]) };
}
function caliper(R, r0, front) {
  const span = front ? .62 : .42, a0 = Math.PI, o = R + .022, i0 = front ? r0 + .012 : r0 + .02, arc = (r, a, b, n = 18) => Array.from({ length: n + 1 }, (_, i) => { const t = lerp(a, b, i / n); return [Math.cos(t) * r, Math.sin(t) * r]; });
  const half = (z, d, inb) => at(extrude(rpoly([...arc(o, a0 - span, a0 + span, 8), ...arc(i0 + .014, a0 + span * .92, a0 - span * .92, 6)], .010, 3), d, { bevel: .005 }), 0, 0, z);
  const g = []; const T = front ? .0195 : .017, d = front ? .034 : .028; g.push(half(T + d / 2, d), half(-T - d / 2, d));
  for (const [a, w] of front ? [[-.52, .10], [.52, .10], [0, .16]] : [[-.32, .12], [.32, .12]]) g.push(at(extrude([...arc(o + .004, a0 + a - w, a0 + a + w, 5), ...arc(R + .006, a0 + a + w, a0 + a - w, 5)], T * 2 + d, { bevel: .003 }), 0, 0, 0));
  const pads = [], pist = []; for (const s of [1, -1]) { pads.push(at(extrude([...arc(R - .004, a0 - span * .72, a0 + span * .72, 12), ...arc(r0 + .016, a0 + span * .72, a0 - span * .72, 12)], .010, { bevel: .001 }), 0, 0, s * (front ? .0245 : .0195)));
    const n = front ? 3 : 1; for (let k = 0; k < n; k++) { const a = a0 + (k - (n - 1) / 2) * .40, r = (o + i0) / 2; pist.push(at(cylZ(front ? .021 - k * .0015 : .027, .008, 28), Math.cos(a) * r, Math.sin(a) * r, s * (T + d + .001))); } }
  return { body: merge(g), pads: merge(pads), pist: merge(pist) };
}
function wheels(add) {
  const F = { R: .3385, rim: .2413, w: .275, rw: .241 }, B = { R: .3395, rim: .2540, w: .285, rw: .267 };
  const mk = (o, front) => ({ tyre: tyre(o.R, o.rim, o.w), rim: rimParts(o.rim, o.rw, front), d: disc(front ? .190 : .185, front ? .112 : .118, front ? .036 : .030), c: caliper(front ? .190 : .185, front ? .112 : .118, front) });
  const f = mk(F, true), b = mk(B, false);
  for (const [k, [x, , , s]] of Object.entries(WHEELS)) {
    const o = x > 0 ? f : b, M = s > 0 ? g => g : mirrorZ, w = { wheel: k, spin: true }, zd = -.030;
    add('tire.' + k, 'tire', M(o.tyre), w); add('rim.' + k, 'rimdark', M(o.rim.dark), w); add('rim.' + k, 'rimface', M(o.rim.face), w); add('rim.' + k, 'steel', M(o.rim.nuts), w); add('rim.' + k, 'roundel', M(o.rim.cap), w);
    add('disc.' + k, 'disc', M(at(o.d.disc, 0, 0, zd)), w); add('disc.' + k, 'alu', M(at(o.d.hat, 0, 0, zd)), w);
    const flip = g => at(g, 0, 0, zd, 0, 0, x > 0 ? 0 : Math.PI);
    add('caliper.' + k, 'caliper', M(flip(o.c.body)), { wheel: k }); add('caliper.' + k, 'dark', M(flip(o.c.pads)), { wheel: k }); add('caliper.' + k, 'steel', M(flip(o.c.pist)), { wheel: k });
  }
}

/* ================= S58 ================= */
function engine(add) {
  const { crankY: Y, deck } = ENG, xf = cylX0(0) + .062, xb = cylX0(5) - .062, L = xf - xb, xm = (xf + xb) / 2, top = Y + deck;
  const slab = (prof, x0 = xb, x1 = xf, holes = []) => { const g = extrude(prof, x1 - x0, { bevel: .003, holes }); return at(g, (x0 + x1) / 2, 0, 0, 0, Math.PI / 2, 0); }; // profile (−z, y)
  /* block: closed deck, ribbed crankcase */
  const prof = [[-.105, Y - .055], [-.105, Y + .03], [-.078, Y + .075], [-.074, top], [.074, top], [.078, Y + .075], [.105, Y + .03], [.105, Y - .055]];
  const parts = [slab(rpoly(prof, .01))];
  for (let i = 0; i <= 6; i++) { const x = cylX0(0) + ENG.pitch / 2 - i * ENG.pitch; for (const s of [1, -1]) { parts.push(at(box(.010, .165, .018, .003), x, Y + .125, s * .082)); parts.push(at(box(.010, .075, .02, .003), x, Y - .01, s * .108)); } }
  for (const y of [.035, .11, .165]) for (const s of [1, -1]) parts.push(at(box(L * .98, .008, .014, .003), xm, Y + y, s * (y < .05 ? .105 : .080)));
  parts.push(at(latheX([[0, -.006], [.128, -.006], [.132, 0], [.132, .012], [.118, .020], [0, .020]], 48), xb - .006, Y + .02, 0));
  for (let i = 0; i < 5; i++) parts.push(at(cylZ(.012, .012, 16), cylX0(i) - ENG.pitch / 2, Y + .145, -.086));
  add('engine-block', 'cast', merge(parts));
  // bores seen from above
  const bores = []; for (let i = 0; i < 6; i++) bores.push(at(new THREE.CylinderGeometry(.0425, .0425, .16, 40, 1, true), cylX0(i), top - .078, 0)); add('engine-block', 'steel', merge(bores));
  add('engine-block', 'steel', merge([0, 1, 2, 3, 4, 5].map(i => at(new THREE.RingGeometry(.0425, .0465, 40).rotateX(-Math.PI / 2), cylX0(i), top + .0006, 0))));
  /* head */
  const hp = rpoly([[-.115, top + .004], [-.128, top + .055], [-.120, top + .108], [.120, top + .108], [.132, top + .055], [.115, top + .004]], .008), hg = [slab(hp)];
  for (let i = 0; i < 6; i++) { const x = cylX0(i); hg.push(at(box(.055, .040, .03, .008), x, top + .045, -.128), at(cylZ(.021, .034, 24), x, top + .050, .134)); hg.push(at(cyl(.012, .05, 16), x + .03, top + .02, -.122)); }
  add('cylinder-head', 'cast', merge(hg)); add('cylinder-head', 'steel', merge([0, 1, 2, 3, 4, 5, 6].flatMap(i => [.09, -.09].map(z => at(cyl(.007, .012, 6), cylX0(0) + ENG.pitch / 2 - i * ENG.pitch, top + .112, z)))));
  /* cam cover + coils + engine cover */
  const cp = rpoly([[-.118, top + .110], [-.112, top + .150], [-.085, top + .182], [-.028, top + .182], [-.018, top + .160], [.018, top + .160], [.028, top + .182], [.085, top + .182], [.112, top + .150], [.118, top + .110]], .012);
  add('cam-cover', 'plastic', merge([slab(cp, xb + .004, xf - .004), [-1, 1].flatMap(s => range(xb + .03, xf - .03, .06).map(x => at(cyl(.005, .012, 6), x, top + .116, s * .119)))]));
  add('cam-cover', 'dark', merge([0, 1, 2, 3, 4, 5].flatMap(i => [at(box(.044, .030, .034, .006), cylX0(i), top + .178, 0), at(cyl(.012, .03, 16), cylX0(i), top + .158, 0), at(box(.026, .018, .04, .004), cylX0(i) + .004, top + .186, -.03)])));
  const cy = top + .205; { const g = extrude(rpoly([[xb + .01, -.105, .03], [xf - .03, -.115, .03], [xf - .01, 0, .05], [xf - .03, .115, .03], [xb + .01, .105, .03]], .03), .022, { bevel: .007 }); add('engine-cover', 'plastic', at(g, 0, cy, 0, -Math.PI / 2, 0, 0)); }
  add('engine-cover', 'trim', merge([-.052, .052].map(z => at(box(L * .70, .006, .034, .002), xm - .01, cy + .012, z))));
  [['mblue', '#', .19], ['blueaccent', '#', .175], ['redbtn', '#', .16]].forEach(([m], i) => add('engine-cover', m, at(box(.010, .005, .030, .001), xf - .055 - i * .013, cy + .0125, 0)));
  /* oil pan */
  add('oil-pan', 'alu', merge([slab(rpoly([[-.100, Y - .058], [-.092, Y - .105], [-.060, Y - .135], [.070, Y - .135], [.098, Y - .10], [.100, Y - .058]], .012)), range(xb + .05, xf - .05, .05).map(x => at(box(.006, .012, .15, .002), x, Y - .138, .005)), at(cylZ(.030, .22, 28), DIM.xf, Y - .055 + .015, 0)]));
  /* crankshaft: node spins about x at (0, crankY, 0) */
  const cr = [], cw = []; const J = .0325;
  for (let i = 0; i <= 6; i++) cr.push(at(cylX(J, .024, 36), cylX0(0) + ENG.pitch / 2 - i * ENG.pitch, 0, 0));
  for (let i = 0; i < 6; i++) { const a = -ENG.phase[i] * Math.PI / 180, x = cylX0(i), rot = g => at(g, x, 0, 0, a, 0, 0); cr.push(rot(at(cylX(.0265, .026, 32), 0, ENG.throw, 0)));
    const web = extrude(spl([[0, .078], [.030, .064], [.040, .02], [.062, -.030], [.050, -.066], [0, -.080], [-.050, -.066], [-.062, -.030], [-.040, .02], [-.030, .064]], 5), .0135, { bevel: .0015 });
    for (const s of [1, -1]) cw.push(rot(at(web, s * .0262, 0, 0, 0, Math.PI / 2, 0))); }
  cr.push(at(cylX(.022, .07, 28), xf + .025, 0, 0)); cw.push(at(cylX(.125, .012, 72), xb - .030, 0, 0), at(cylX(.129, .018, 96), xb - .030, 0, 0));
  add('crankshaft', 'steel', merge(cr), { node: 'crank', pos: [0, Y, 0] }); add('crankshaft', 'iron', merge(cw), { node: 'crank', pos: [0, Y, 0] });
  /* pistons + rods */
  for (let i = 0; i < 6; i++) {
    const p = merge([lathe([[0, .026], [.026, .026], [.031, .030], [.0405, .030], [.0418, .029], [.0418, .0235], [.0402, .0235], [.0402, .0215], [.0418, .0215], [.0418, .0165], [.0402, .0165], [.0402, .0145], [.0418, .0145], [.0418, .0090], [.0402, .0090], [.0402, .0065], [.0418, .0065], [.0418, .002], [.038, .0], [.036, .014], [0, .014]], 48), at(box(.030, .030, .012, .004), 0, -.006, .0375), at(box(.030, .030, .012, .004), 0, -.006, -.0375)]);
    const rings = merge([.0225, .0155, .0078].map(y => at(torus(.0413, .0009, 48, 6), 0, y, 0, Math.PI / 2, 0, 0)));
    const pin = cylX(.0112, .058, 24);
    add('pistons', 'alu', p, { node: 'piston' + i, pos: [cylX0(i), Y + ENG.throw + ENG.rod, 0] }); add('pistons', 'dark', rings, { node: 'piston' + i, pos: [cylX0(i), Y + ENG.throw + ENG.rod, 0] }); add('pistons', 'steel', pin, { node: 'piston' + i, pos: [cylX0(i), Y + ENG.throw + ENG.rod, 0] });
    const rodG = merge([at(extrude([[-.0095, -.115], [-.0135, -.022], [.0135, -.022], [.0095, -.115]].map(([a, b]) => [a * 1, b]), .010, { bevel: .002 }), 0, 0, 0, 0, Math.PI / 2, 0), at(cylX(.018, .021, 32), 0, 0, 0), at(cylX(.0385, .021, 36), 0, -ENG.rod, 0), at(box(.018, .02, .096, .004), 0, -ENG.rod - .002, 0)]);
    add('pistons', 'steel', rodG, { node: 'rod' + i, pos: [cylX0(i), Y + ENG.throw + ENG.rod, 0] });
  }
  /* cams + valves; exhaust +z, intake −z */
  const camY = top + .128; for (const s of [1, -1]) {
    const c = [cylX(.0125, L + .02, 24).translate(xm, 0, 0)], lobe = extrude(spl([[0, -.0175], [.0155, -.0085], [.0165, .004], [.0075, .022], [0, .0265], [-.0075, .022], [-.0165, .004], [-.0155, -.0085]], 6), .011, { bevel: .001 });
    for (let i = 0; i < 6; i++) { const k = ENG.order.indexOf(i + 1) * 60 * Math.PI / 180, cen = (s > 0 ? 125 : 235) * Math.PI / 180; for (const d of [-.0195, .0195]) c.push(at(at(lobe, 0, 0, 0, 0, Math.PI / 2, 0), cylX0(i) + d, 0, 0, Math.PI + k + cen, 0, 0)); }
    c.push(at(cylX(.040, .024, 40), xb - .012, 0, 0), at(cylX(.024, .012, 24), xb - .030, 0, 0)); add('camshafts', 'steel', merge(c), { node: s > 0 ? 'camE' : 'camI', pos: [0, camY, s * .058] });
    for (let i = 0; i < 6; i++) { const v = []; for (const d of [-.0195, .0195]) v.push(at(merge([lathe([[0, 0], [.0155, 0], [.0162, .0016], [.0062, .0085], [.0030, .016], [.0028, .098], [0, .098]], 28), at(helix(.0105, .030, 5, .0014, 70), 0, .080, 0), at(cyl(.012, .003, 20), 0, .096, 0)]), d, 0, 0)); add('valves', s > 0 ? 'hot2' : 'steel', merge(v), { node: (s > 0 ? 'vE' : 'vI') + i, pos: [cylX0(i), top + .006, s * .026], rot: [s * .27, 0, 0] }); }
  }
  /* timing drive at the flywheel end */
  { const x = xb - .016, loop = []; const R1 = .034, R2 = .041; const C = [[0, 0, R1], [-.058, deck + .128, R2], [.058, deck + .128, R2]]; const seg = (c, a, b, n = 12) => { for (let i = 0; i <= n; i++) { const t = lerp(a, b, i / n); loop.push([x, Y + c[1] + Math.sin(t) * c[2], c[0] + Math.cos(t) * c[2]]); } }; seg(C[0], Math.PI + .1, TAU - .1); seg(C[2], -.1, Math.PI / 2); seg(C[1], Math.PI / 2, Math.PI + .1);
    const c = new THREE.CatmullRomCurve3(loop.map(p => new THREE.Vector3(...p)), true), n = 150, links = []; for (let i = 0; i < n; i++) { const p = c.getPointAt(i / n), t = c.getTangentAt(i / n); links.push(at(box(.0095, .0052, .0075, .0014, 1), p.x + (i % 2 ? .002 : -.002), p.y, p.z, Math.atan2(-t.y, t.z), Math.PI / 2 * 0, 0)); }
    add('timing-chain', 'iron', merge(links)); add('timing-chain', 'plastic', merge([ribbon([[x, Y + .05, .052], [x, Y + .16, .070], [x, Y + .30, .096]], [0, 0, 1], [[.006, .010], [.006, -.010], [0, -.010], [0, .010]]), ribbon([[x, Y + .05, -.052], [x, Y + .16, -.070], [x, Y + .30, -.096]], [0, 0, -1], [[.006, .010], [.006, -.010], [0, -.010], [0, .010]])])); }
  /* accessory drive at the nose */
  { const x = xf + .035, pul = [[0, Y, .078], [.125, Y + .06, .034], [-.125, Y + .04, .046], [.085, Y + .165, .030], [-.075, Y + .165, .036]]; const g = pul.map(([z, y, r]) => at(latheX([[0, -.012], [r, -.012], [r + .003, -.009], [r, -.006], [r + .001, 0], [r, .006], [r + .003, .009], [r, .012], [r * .55, .012], [r * .5, .004], [0, .004]], 44), x, y, z));
    add('belt-drive', 'dark', merge([g, at(cylX(.058, .13, 32), x - .085, Y + .04, -.150), at(cylX(.050, .11, 32), x - .075, Y + .06, .150), at(sph(.05, 24, 16), x - .035, Y + .165, -.07, 0, 0, 0, [.7, 1, 1.1])]));
    const pts = []; const hull = [[-.125 - .046, Y + .04], [-.11, Y - .005], [-.035, Y - .076], [.035, Y - .074], [.125, Y + .025], [.158, Y + .06], [.130, Y + .095], [.095, Y + .192], [.07, Y + .192], [0, Y + .14], [-.055, Y + .20], [-.09, Y + .198], [-.150, Y + .08]]; for (const [z, y] of hull) pts.push([x, y, z]);
    add('belt-drive', 'rubber', ribbon(spl(pts, 5), spl(pts, 5).map(p => [0, p[1] - Y - .06, p[2]]), [[.002, .010], [.002, -.010], [-.002, -.010], [-.002, .010]], true)); }
  /* exhaust manifolds (1-3, 4-6) + twin mono-scroll turbos, right-hand side */
  const T = [[cylX0(1) + .004, Y + .125, .235], [cylX0(4) + .004, Y + .125, .235]], man = [];
  for (let g = 0; g < 2; g++) for (let k = 0; k < 3; k++) { const x = cylX0(g * 3 + k), [tx, ty, tz] = T[g]; man.push(tube([[x, top + .050, .140], [x, top + .046, .178], [lerp(x, tx, .55), top + .012, .205], [tx - .028, ty + .060, tz - .006]], .0185, { rad: 16, seg: 28 }), at(box(.058, .046, .010, .004), x, top + .050, .147)); }
  add('exhaust-manifold', 'hot', merge(man));
  const volute = (R, r0, r1, sgn) => { const p = [], n = 44; const pts = [], rad = []; for (let i = 0; i <= n; i++) { const t = i / n, a = t * TAU * .97; pts.push([0, Math.cos(a) * (R + r1 * t * .3), sgn * Math.sin(a) * (R + r1 * t * .3)]); rad.push(lerp(r0, r1, t)); }
    const B = []; const c = new THREE.CatmullRomCurve3(pts.map(q => new THREE.Vector3(...q))), g = new THREE.TubeGeometry(c, n * 2, 1, 18); const P = g.attributes.position, N = g.attributes.normal; for (let i = 0; i < P.count; i++) { const s = Math.floor(i / 19) / (n * 2), q = c.getPointAt(clamp(s)), rr = lerp(r0, r1, s); P.setXYZ(i, q.x + N.getX(i) * rr, q.y + N.getY(i) * rr, q.z + N.getZ(i) * rr); } return g; };
  T.forEach(([x, y, z], g) => {
    add('turbos', 'hot', merge([at(volute(.036, .010, .0215, 1), x - .028, y, z), at(cylX(.036, .034, 32), x - .030, y, z), at(cylX(.030, .035, 32, .034), x - .060, y, z)]));
    add('turbos', 'iron', merge([at(latheX([[0, -.022], [.030, -.022], [.030, -.014], [.022, -.010], [.022, .010], [.032, .014], [.032, .022], [0, .022]], 32), x + .006, y, z), at(cyl(.010, .05, 16), x + .006, y - .036, z)]));
    add('turbos', 'alu', merge([at(volute(.040, .008, .0195, -1), x + .042, y, z), at(cylX(.038, .026, 32), x + .042, y, z), at(new THREE.CylinderGeometry(.031, .031, .034, 32, 1, true).rotateZ(-Math.PI / 2), x + .070, y, z), at(torus(.0315, .003, 32, 8), x + .087, y, z, 0, Math.PI / 2, 0)]));
    add('turbos', 'dark', merge([at(cyl(.020, .030, 28), x - .01, y - .05, z + .052), at(cyl(.024, .008, 28), x - .01, y - .034, z + .052), rod([x - .01, y - .034, z + .052], [x - .045, y + .01, z + .048], .003)]));
    const blades = (n, r, h, tw) => merge(Array.from({ length: n }, (_, i) => { const b = new THREE.PlaneGeometry(h, r * .78, 4, 3), P = b.attributes.position; for (let j = 0; j < P.count; j++) { const u = P.getX(j) / h + .5; P.setZ(j, Math.sin(u * 1.4) * tw); P.setY(j, P.getY(j) * (1 - u * .22) + r * .60 - u * r * .10); } b.computeVertexNormals(); return at(b, 0, 0, 0, i / n * TAU, 0, 0); }));
    add('turbos', 'steel', merge([blades(11, .029, .022, .010), latheX([[0, .016], [.006, .010], [.010, -.004], [.026, -.012], [0, -.012]], 24)]), { node: 'spool' + g, pos: [x + .062, y, z] });
    add('turbos', 'iron', merge([blades(9, .028, .020, -.010), latheX([[0, -.014], [.006, -.008], [.024, .010], [0, .010]], 24)]), { node: 'spoolT' + g, pos: [x - .052, y, z] });
  });
  // oil / coolant lines
  add('turbos', 'copper', merge(T.flatMap(([x, y, z]) => [hose([[x + .006, y + .022, z], [x + .012, y + .07, z + .02], [x + .03, y + .10, .16], [x + .03, y + .08, .108]], .0042), hose([[x + .006, y - .06, z], [x + .002, y - .11, z - .03], [x, Y - .03, .11]], .007)])));
  /* cold side: intake plenum with integrated water-to-air charge cooler, left-hand side */
  const iz = -.235, iy = top + .035; add('intake', 'plastic', merge([at(box(L * .94, .135, .125, .028, 4), xm, iy, iz), range(xb + .07, xf - .07, .05).map(x => at(box(.008, .145, .132, .024, 3), x, iy, iz)), [0, 1, 2, 3, 4, 5].map(i => ribbon([[cylX0(i), iy + .01, iz + .05], [cylX0(i), top + .052, -.165], [cylX0(i), top + .046, -.142]], [0, 1, 0], oval(.021, .028, 18)))]));
  add('intake', 'alu', merge([at(box(L * .60, .020, .10, .006), xm, iy + .072, iz), at(cylX(.040, .055, 36), xf + .025, iy + .005, iz), at(torus(.040, .004, 36, 8), xf + .05, iy + .005, iz, 0, Math.PI / 2, 0), at(cylX(.012, .05, 16), xm + .12, iy + .08, iz - .04, 0, 0, Math.PI / 2), at(cylX(.012, .05, 16), xm - .12, iy + .08, iz - .04, 0, 0, Math.PI / 2)]));
  // charge pipes over the nose of the engine
  add('charge-pipes', 'dark', merge([hose([[T[0][0] + .042, T[0][1] + .062, T[0][2] + .01], [xf + .01, Y + .235, .235], [xf + .085, Y + .262, .13], [xf + .095, iy - .005, -.08], [xf + .085, iy + .004, iz + .03], [xf + .05, iy + .005, iz]], .027, { rad: 20, seg: 90 }), hose([[T[1][0] + .042, T[1][1] + .062, T[1][2] + .01], [T[1][0] + .08, Y + .20, .29], [T[0][0] + .02, Y + .215, .30], [xf + .01, Y + .25, .26], [xf + .05, Y + .262, .19]], .024, { rad: 20, seg: 80 })]));
  /* induction: two air boxes behind the headlights */
  const ab = []; for (const s of [1, -1]) ab.push(at(box(.20, .15, .19, .03, 3), 1.80, .665, s * .50), at(box(.17, .02, .17, .01), 1.80, .745, s * .50), at(box(.13, .05, .16, .015), 1.95, .70, s * .47));
  add('air-boxes', 'plastic', merge(ab)); add('air-boxes', 'rubber', merge([hose([[1.72, .68, .46], [1.66, .66, .40], [T[0][0] + .13, T[0][1] + .03, .29], [T[0][0] + .09, T[0][1], T[0][2]]], .033, { rad: 18 }), hose([[1.72, .68, .52], [1.55, .64, .44], [T[1][0] + .16, T[1][1] + .06, .345], [T[1][0] + .09, T[1][1], T[1][2]]], .031, { rad: 18, seg: 50 }), hose([[1.80, .74, -.45], [1.76, .765, -.25], [1.76, .765, .2], [1.80, .74, .45]], .026, { rad: 16, seg: 50 })]));
}

/* ================= driveline ================= */
export const FD = { x: DIM.xf, y: .245, z: -.150 }, RD = { x: -1.395, y: .335 };
function driveline(add) {
  const y = .292, bell = latheX([[.128, 1.075], [.132, 1.070], [.130, 1.045], [.118, .98], [.106, .93], [.108, .90], [.108, .72], [.102, .69], [.090, .60], [.078, .52], [.074, .46], [.078, .44], [.078, .43], [0, .43]].map(([r, x]) => [r, x]), 56);
  const ribs = []; for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; ribs.push(at(box(.16, .012, .005, .002), .80, Math.sin(a) * .108, Math.cos(a) * .108, -a, 0, 0)); } for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; ribs.push(at(cylX(.007, .026, 6), 1.062, Math.sin(a) * .122, Math.cos(a) * .122)); }
  for (const x of [.89, .83, .77, .71]) ribs.push(at(torus(.1085, .0028, 56, 8), x, 0, 0, 0, Math.PI / 2, 0));
  add('transmission', 'cast', at(merge([bell, ribs]), 0, y, 0)); add('transmission', 'plastic', merge([at(box(.42, .055, .21, .016), .76, y - .118, 0), range(.60, .92, .045).map(x => at(box(.006, .012, .18, .002), x, y - .148, 0))])); add('transmission', 'dark', merge([at(cyl(.026, .05, 20), .68, y - .03, -.115, Math.PI / 2, 0, 0), at(box(.09, .05, .03, .008), .74, y + .03, .115)]));
  // internal planetary sets, visible in x-ray
  const pl = []; [[.93, .072], [.80, .068], [.70, .064], [.60, .058]].forEach(([x, R]) => { pl.push(at(torus(R, .007, 48, 8), x, 0, 0, 0, Math.PI / 2, 0), at(cylX(.024, .03, 28), x, 0, 0)); for (let i = 0; i < 4; i++) { const a = i / 4 * TAU; pl.push(at(cylX(.0185, .026, 20), x, Math.cos(a) * (R - .025), Math.sin(a) * (R - .025))); } }); pl.push(at(cylX(.014, .60, 20), .74, 0, 0)); add('gearsets', 'steel', merge(pl), { node: 'gears', pos: [0, y, 0] });
  add('gearsets', 'copper', merge([at(torus(.082, .030, 56, 20), 1.0, y, 0, 0, Math.PI / 2, 0, [1, 1, 1.15])]));
  /* transfer case: clutch pack + chain to the front output */
  add('transfer-case', 'cast', merge([at(latheX([[0, .43], [.086, .43], [.090, .42], [.090, .30], [.078, .275], [.056, .245], [.05, .215], [0, .215]], 48), 0, y, 0), at(box(.075, .15, .20, .03, 3), .285, y - .010, -.085), at(cylX(.055, .085, 36), .285, y - .02, -.165), at(box(.07, .08, .08, .012), .36, y + .085, .035)]));
  const plates = []; for (let i = 0; i < 11; i++) plates.push(at(latheX([[.030, -.0018], [.066, -.0018], [.066, .0018], [.030, .0018], [.030, -.0018]], 48), .405 - i * .0085, 0, 0)); add('xdrive-clutch', 'steel', merge(plates.filter((_, i) => i % 2)), { node: 'clutchA', pos: [0, y, 0] }); add('xdrive-clutch', 'copper', merge(plates.filter((_, i) => !(i % 2))), { node: 'clutchB', pos: [0, y, 0] });
  /* shafts */
  const joint = (p, r) => at(sph(r, 24, 16), ...p), flange = (x, yy, z, r) => at(cylX(r, .012, 32), x, yy, z);
  add('propshaft', 'dark', merge([at(cylX(.036, .60, 40), -.105, y + .003, 0), at(cylX(.036, .66, 40), -.79, y + .024, 0, 0, 0, -.035), joint([.21, y, 0], .040), joint([-.43, y + .006, 0], .040), at(box(.05, .05, .20, .012), -.40, y - .005, 0)])); add('propshaft', 'rubber', merge([at(cylX(.056, .028, 40), .195, y, 0), at(cylX(.052, .026, 40), -1.135, y + .040, 0)])); add('propshaft', 'steel', merge([flange(.215, y, 0, .05), flange(-1.155, y + .041, 0, .046)]));
  add('front-shaft', 'dark', merge([rod([.24, y - .02, -.165], [FD.x - .10, FD.y, FD.z - .012], .0165, 24)])); add('front-shaft', 'steel', merge([joint([.235, y - .02, -.165], .030), joint([FD.x - .095, FD.y, FD.z - .012], .030)]));
  add('front-diff', 'cast', merge([at(sph(.075, 32, 20), FD.x, FD.y, FD.z, 0, 0, 0, [1.05, .95, .8]), at(cylX(.040, .09, 28, .052), FD.x - .075, FD.y, FD.z - .012), at(cylZ(.050, .13, 32), FD.x, FD.y, FD.z), range(0, 5, 1).map(i => at(box(.13, .005, .02, .002), FD.x, FD.y - .05 + i * .02, FD.z - .055))]));
  const hs = (x, yy, s, zi, zo, yo, part) => { add(part, 'steel', merge([rod([x, yy, s * zi], [x < 0 ? DIM.xr : DIM.xf, yo, s * zo], .0145, 20)])); add(part, 'rubber', merge([[zi + .035, 1], [zo - .03, -1]].map(([z, d]) => { const t = (z - zi) / (zo - zi); return at(latheZ([[.016, -.055 * d], [.022, -.045 * d], [.020, -.036 * d], [.030, -.026 * d], [.027, -.016 * d], [.039, -.004 * d], [.036, .006 * d], [.047, .018 * d], [.047, .03 * d]], 32), lerp(x, x < 0 ? DIM.xr : DIM.xf, t), lerp(yy, yo, t), s * z, 0, s < 0 ? Math.PI : 0, 0); }))); add(part, 'iron', merge([at(cylZ(.050, .05, 32), x, yy, s * (zi - .005)), at(cylZ(.048, .06, 32), x < 0 ? DIM.xr : DIM.xf, yo, s * zo)])); };
  hs(FD.x, FD.y + .02, 1, .15, .68, DIM.rf, 'half-shafts.F'); hs(FD.x, FD.y, -1, .235, .68, DIM.rf, 'half-shafts.F'); hs(RD.x, RD.y, 1, .165, .67, DIM.rr, 'half-shafts.R'); hs(RD.x, RD.y, -1, .165, .67, DIM.rr, 'half-shafts.R');
  /* Active M differential */
  add('m-diff', 'cast', merge([at(sph(.120, 40, 26), RD.x, RD.y, 0, 0, 0, 0, [1.05, .92, .88]), at(cylX(.055, .15, 36, .072), RD.x + .165, RD.y, 0), at(cylZ(.082, .27, 40), RD.x, RD.y, 0), at(cylZ(.056, .33, 36), RD.x, RD.y, 0), range(-3, 3, 1).map(i => at(box(.018, .10, .005, .002), RD.x - .115, RD.y - .01, i * .021)), [-1, 1].map(s => at(box(.05, .04, .05, .012), RD.x + .10, RD.y + .075, s * .10))])); add('m-diff', 'dark', merge([at(cylZ(.034, .08, 28), RD.x + .06, RD.y + .098, .055), at(box(.07, .035, .05, .008), RD.x + .06, RD.y + .098, -.02)]));
  const ring = []; for (let i = 0; i < 40; i++) { const a = i / 40 * TAU; ring.push(at(box(.010, .007, .024, .001, 1), Math.cos(a) * .074, Math.sin(a) * .074, .030, .25, 0, a)); } add('m-diff-gears', 'steel', merge([ring, at(latheZ([[.030, .020], [.076, .018], [.076, .040], [.030, .046], [.030, .020]], 56), 0, 0, 0)]), { node: 'crown', pos: [RD.x, RD.y, 0] });
  const mp = []; for (let i = 0; i < 9; i++) mp.push(at(latheZ([[.020, -.0014], [.050, -.0014], [.050, .0014], [.020, .0014], [.020, -.0014]], 40), RD.x, RD.y, -.055 - i * .0062)); add('m-diff-gears', 'copper', merge(mp)); add('m-diff-gears', 'iron', at(latheX([[.012, .0], [.026, .002], [.016, .040], [.014, .16], [0, .16]], 28), RD.x + .035, RD.y, 0));
}

/* ================= exhaust ================= */
function exhaust(add) {
  const Y = ENG.crankY, z1 = .115, z2 = .195, t1 = [cylX0(1) - .06, Y + .125, .235], t2 = [cylX0(4) - .06, Y + .125, .235];
  add('downpipes', 'exhaust', merge([tube([t1, [t1[0] - .05, Y + .115, .262], [t1[0] - .16, Y + .03, .305], [1.10, .235, .285], [.92, .185, z2 + .02], [.70, .165, z2]], .031, { rad: 20, seg: 80 }), tube([t2, [t2[0] - .05, Y + .11, .24], [t2[0] - .13, Y + .01, .225], [.92, .19, z1 + .025], [.70, .165, z1]], .031, { rad: 20, seg: 70 }), at(cylX(.050, .13, 36), 1.045, .213, .258, 0, .15, .12), at(cylX(.050, .13, 36), 1.02, .225, .170, 0, .30, .20)]));
  add('exhaust', 'exhaust', merge([tube([[.70, .165, z1], [.3, .155, z1], [.05, .155, z1 - .01]], .031, { rad: 20 }), tube([[.70, .165, z2], [.3, .155, z2], [.05, .155, z2 - .01]], .031, { rad: 20 }), at(box(.44, .11, .24, .045, 4), -.15, .158, .148), tube([[-.36, .155, z1], [-.7, .155, z1 - .02], [-1.0, .175, .10], [-1.25, .19, .13], [-1.62, .20, .16], [-1.82, .235, .16]], .031, { rad: 20, seg: 80 }), tube([[-.36, .155, z2], [-.7, .155, z2], [-1.0, .175, .19], [-1.25, .19, .24], [-1.62, .20, .27], [-1.82, .235, .27]], .031, { rad: 20, seg: 80 })]));
  const muff = extrude(rpoly([[-.105, -.085, .06], [.105, -.085, .06], [.115, .0, .06], [.105, .085, .06], [-.105, .085, .06], [-.115, 0, .06]], .06, 6), .92, { bevel: .014 }); add('muffler', 'exhaust', merge([at(muff, -2.02, .270, 0), [-.30, -.1, .1, .30].map(z => at(box(.225, .175, .008, .06, 2), -2.02, .270, z))]));
  add('muffler', 'exhaust', merge([-1, 1].flatMap(s => [.285, .405].map(z => tube([[-2.11, .262, s * z], [-2.25, .262, s * z], [-2.34, .262, s * z]], .033, { rad: 20 }))))); add('muffler', 'dark', merge([-1, 1].map(s => at(cyl(.020, .05, 20), -2.19, .325, s * .345))));
  const tip = latheX([[.044, -2.33], [.050, -2.345], [.0505, -2.492], [.0485, -2.497], [.0455, -2.494], [.044, -2.36]].map(([r, x]) => [r, x]), 48); add('muffler', 'gloss', merge([-1, 1].flatMap(s => [.285, .405].map(z => at(tip, 0, .262, s * z)))));
}

/* ================= suspension, steering, structure ================= */
function chassis(add) {
  const S = (part, mat, g) => add(part, mat, both(merge([g])));
  /* front: double-joint spring strut */
  const top = [1.375, .842, .555], bot = [1.415, .43, .640], ax = (t) => bot.map((v, i) => lerp(v, top[i], t)), dir = new THREE.Vector3(top[0] - bot[0], top[1] - bot[1], top[2] - bot[2]), Q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize()), along = (g, t) => { const p = ax(t); return g.clone().applyQuaternion(Q).translate(...p); }, len = dir.length();
  S('front-suspension', 'dark', [along(cyl(.027, len * .62, 28), .24), along(cyl(.030, .04, 28), .03)]); S('front-suspension', 'steel', [along(cyl(.011, len * .5, 20), .76)]); S('front-springs', 'mblue', [along(helix(.062, len * .60, 5.2, .0068, 170), .66)]); S('front-suspension', 'rubber', [along(cyl(.040, .03, 28), .985), along(cyl(.022, .10, 24), .88)]); S('front-suspension', 'alu', [along(latheYcup(.074), .36), along(at(cyl(.082, .012, 36), 0, 0, 0), 1.02), along(merge(bolts(3, .060, .006, .03).map(g => g.rotateX(Math.PI / 2))), 1.04)]);
  // knuckle, wishbone, tension strut
  S('front-suspension', 'alu', [at(cylZ(.048, .075, 36), DIM.xf, DIM.rf, .705), ribbon([[1.415, .47, .655], [1.425, .38, .692], [1.43, .28, .704], [1.43, .195, .715]], [1, 0, 0], oval(.022, .030, 14)), ribbon([[1.43, .185, .715], [1.44, .188, .55], [1.45, .196, .36]], [0, 1, 0], oval(.013, .024, 14)), ribbon([[1.41, .188, .70], [1.28, .182, .56], [1.10, .186, .40]], [0, 1, 0], oval(.014, .020, 14)), ribbon([[1.43, .30, .70], [1.51, .285, .69], [1.555, .27, .675]], [0, 1, 0], oval(.012, .015, 12))]);
  S('front-suspension', 'rubber', [at(cylX(.026, .045, 24), 1.45, .196, .355), at(cyl(.030, .045, 24), 1.095, .186, .395), at(sph(.020, 20, 14), 1.43, .178, .712), at(sph(.018, 20, 14), 1.41, .180, .698)]);
  /* anti-roll bars */
  add('anti-roll-bars', 'steel', merge([tube([[1.30, .33, .62], [1.62, .235, .60], [1.70, .225, .42], [1.70, .225, -.42], [1.62, .235, -.60], [1.30, .33, -.62]], .0135, { seg: 120, tension: .15 }), tube([[-1.55, .30, .60], [-1.68, .245, .52], [-1.70, .24, .30], [-1.70, .24, -.30], [-1.68, .245, -.52], [-1.55, .30, -.60]], .011, { seg: 110, tension: .15 }), both(merge([rod([1.30, .33, .62], [1.385, .50, .632], .006), rod([-1.55, .30, .60], [-1.50, .235, .62], .006)]))]));
  /* steering */
  add('steering', 'alu', merge([at(cylZ(.026, .62, 28), 1.585, .262, 0), at(cylZ(.040, .15, 28), 1.60, .268, .16), at(cyl(.030, .08, 24), 1.575, .30, -.20)])); add('steering', 'dark', merge([at(cylZ(.048, .12, 32), 1.655, .262, .12), at(box(.07, .06, .07, .01), 1.655, .262, .20)])); add('steering', 'steel', merge([both(rod([1.585, .262, .33], [1.556, .27, .675], .008)), rod([1.575, .33, -.20], [1.12, .60, -.33], .010), rod([1.12, .60, -.33], [.45, .875, -.37], .012)])); add('steering', 'rubber', both(latheZ([[.026, .28], [.032, .295], [.022, .31], [.030, .325], [.020, .34], [.027, .355], [.017, .37], [.022, .385], [.010, .40]], 24).translate(1.585, .262, 0)));
  /* subframes + shear panel */
  add('front-subframe', 'alu', merge([both(merge([ribbon([[1.68, .215, .40], [1.52, .20, .37], [1.36, .20, .36], [1.08, .195, .42]], [0, 1, 0], [[.022, .030], [.022, -.030], [-.022, -.030], [-.022, .030]]), at(cyl(.022, .10, 24), 1.68, .23, .43), at(cyl(.022, .09, 24), 1.08, .215, .44)])), at(box(.09, .05, .76, .014), 1.52, .195, 0), at(box(.06, .04, .80, .012), 1.10, .188, 0)]));
  { const h = []; const holes = [[[1.44, -.24], [1.44, .24], [1.22, .20], [1.22, -.20]]]; add('shear-panel', 'alu', at(extrude(rpoly([[1.72, -.36], [1.72, .36], [1.50, .44], [1.06, .46], [1.02, .30], [1.02, -.30], [1.06, -.46], [1.50, -.44]], .03), .004, { bevel: .001, holes: [rpoly([[1.62, -.16], [1.62, .16], [1.56, .16], [1.56, -.16]], .02).reverse()] }), 0, .163, 0, Math.PI / 2, 0, 0)); }
  add('rear-subframe', 'dark', merge([both(merge([ribbon([[-1.02, .30, .48], [-1.20, .285, .40], [-1.42, .28, .37], [-1.62, .29, .40], [-1.74, .31, .46]], [0, 1, 0], [[.028, .028], [.028, -.028], [-.028, -.028], [-.028, .028]]), at(cyl(.032, .09, 28), -1.02, .315, .49), at(cyl(.032, .09, 28), -1.74, .325, .47)])), at(box(.07, .06, .80, .016), -1.20, .27, 0), at(box(.07, .06, .82, .016), -1.62, .275, 0), at(box(.05, .05, .74, .012), -1.60, .43, 0)]));
  /* rear five-link */
  const kn = [-1.43, .3395, .665]; S('rear-suspension', 'alu', [at(cylZ(.050, .07, 36), DIM.xr, DIM.rr, .700), ribbon([[-1.40, .50, .625], [-1.42, .40, .668], [-1.43, .28, .675], [-1.44, .205, .668]], [1, 0, 0], oval(.026, .034, 14)), ribbon([[-1.45, .200, .668], [-1.48, .185, .54], [-1.50, .235, .38]], [0, 1, 0], [[.018, .055], [.018, -.055], [.004, -.06], [-.014, -.05], [-.014, .05], [.004, .06]])]);
  S('rear-suspension', 'steel', [[-1.33, .47, .645, -1.24, .42, .42], [-1.45, .485, .635, -1.50, .43, .40], [-1.32, .235, .672, -1.17, .27, .41], [-1.56, .285, .668, -1.64, .285, .42]].flatMap(([a, b, c, d, e, f]) => [rod([a, b, c], [d, e, f], .0125, 18), at(sph(.020, 18, 12), a, b, c), at(cylX(.022, .040, 22), d, e, f)]));
  S('rear-suspension', 'dark', [rod([-1.52, .22, .60], [-1.60, .60, .565], .025, 26), at(cyl(.040, .03, 28), -1.605, .635, .562)]); S('rear-suspension', 'steel', [rod([-1.59, .55, .57], [-1.605, .64, .562], .010)]); S('rear-springs', 'mblue', [at(helix(.055, .23, 5, .0072, 170), -1.40, .375, .485)]); S('rear-suspension', 'rubber', [at(cyl(.058, .016, 32), -1.40, .492, .485), at(cyl(.058, .016, 32), -1.40, .255, .485)]);
  /* strut braces */
  add('strut-braces', 'alu', merge([both(merge([at(cyl(.078, .012, 36), 1.375, .862, .550), rod([1.375, .872, .550], [1.02, .885, .22], .0135, 20), rod([1.40, .872, .540], [1.90, .795, .30], .0125, 20), at(box(.05, .02, .06, .008), 1.02, .885, .21), at(box(.05, .02, .06, .008), 1.90, .795, .29)])), rod([1.36, .874, .53], [1.36, .874, -.53], .0135, 20)]));
  /* cooling pack */
  const fins = (w, h, x, y, z, t = .035) => { const g = [at(box(t, .022, w, .005), x, y + h / 2, z), at(box(t, .022, w, .005), x, y - h / 2, z), at(box(t, h, .024, .005), x, y, z + w / 2), at(box(t, h, .024, .005), x, y, z - w / 2)]; for (let i = 1; i < h / .012; i++) g.push(new THREE.BoxGeometry(t * .8, .0022, w).translate(x, y - h / 2 + i * .012, z)); return g; };
  add('cooling', 'coolant', merge([fins(.62, .40, 2.005, .535, 0, .034), fins(.60, .30, 2.055, .54, 0, .020), both(merge(fins(.17, .20, 1.99, .40, .60, .045))), fins(.52, .10, 2.03, .255, 0, .04)]));
  add('cooling', 'plastic', merge([at(torus(.185, .012, 56, 10), 1.955, .535, 0, 0, Math.PI / 2, 0), at(cylX(.045, .05, 32), 1.945, .535, 0), Array.from({ length: 9 }, (_, i) => { const a = i / 9 * TAU; return at(box(.010, .135, .034, .004), 1.955, .535 + Math.cos(a) * .115, Math.sin(a) * .115, a, .5, 0); })])); add('cooling', 'rubber', merge([hose([[1.99, .70, -.25], [1.88, .73, -.22], [1.76, .62, -.12], [1.70, .50, -.07]], .018), hose([[1.99, .37, .25], [1.88, .33, .24], [1.76, .32, .16], [1.70, .33, .12]], .018)]));
  add('crash-beam.F', 'alu', merge([ribbon([[2.10, .52, -.62], [2.145, .52, -.35], [2.16, .52, 0], [2.145, .52, .35], [2.10, .52, .62]], [1, 0, 0], [[.0, .055], [.0, -.055], [-.045, -.055], [-.045, .055]]), both(at(box(.20, .09, .08, .01), 1.99, .52, .53))])); add('crash-beam.R', 'alu', merge([ribbon([[-2.35, .50, -.60], [-2.385, .50, -.3], [-2.395, .50, 0], [-2.385, .50, .3], [-2.35, .50, .60]], [-1, 0, 0], [[.0, .05], [.0, -.05], [-.04, -.05], [-.04, .05]]), both(at(box(.14, .09, .08, .01), -2.27, .50, .48))]));
  /* fuel tank + battery */
  add('fuel-tank', 'plastic', merge([both(at(box(.40, .23, .42, .06, 4), -.86, .335, .345)), at(box(.32, .08, .34, .03, 3), -.90, .42, 0), tube([[-.95, .44, .52], [-1.10, .60, .70], [-1.40, .78, .80], [-1.62, .84, .87]], .024, { rad: 16, seg: 40 })])); add('fuel-tank', 'dark', merge([at(cyl(.07, .02, 40), -.86, .455, .33), range(-1, 1, 1).map(i => at(box(.42, .004, .028, .002), -.86, .219, .345 + i * .10))]));
  add('battery', 'plastic', at(box(.30, .19, .175, .012), -1.98, .46, .52)); add('battery', 'redbtn', at(cyl(.010, .022, 16), -1.88, .565, .56)); add('battery', 'steel', at(cyl(.010, .022, 16), -2.08, .565, .56));
}
const latheYcup = r => lathe([[.028, -.012], [r, -.004], [r + .004, .006], [r, .010], [.028, .002]], 40);

/* ================= floor + cabin ================= */
function cabin(add) {
  /* floor pan with tunnel, seat pans, firewall, boot floor */
  const nx = 92, nz = 60, g = new THREE.PlaneGeometry(1, 1, nx, nz), P = g.attributes.position; const X0 = .98, X1 = -2.30;
  for (let i = 0; i <= nz; i++) for (let j = 0; j <= nx; j++) { const k = i * (nx + 1) + j, x = lerp(X0, X1, j / nx), z0 = lerp(-1, 1, i / nz); const W = x > -.95 ? .80 : x > -1.85 ? .575 : lerp(.70, .62, clamp((-1.85 - x) / .4)); const z = z0 * W, a = Math.abs(z);
    let y = .185 + .245 * sstep(.165, .105, a) * sstep(.98, .85, x) * sstep(-1.35, -1.05, x) * lerp(1, .72, sstep(.6, -.4, x)); y += .36 * sstep(.74, .97, x) * sstep(.10, .2, a); y += .12 * sstep(-.55, -.66, x) + .07 * sstep(-1.05, -1.30, x) + .03 * sstep(-1.75, -1.95, x) * 0; y += .05 * sstep(.70, .79, a) * sstep(-.95, -.85, x) + .0035 * Math.sin(x * 60) * sstep(.2, .25, a) * sstep(.70, .65, a) * sstep(-.5, -.3, x) * sstep(.75, .6, x);
    if (x < -1.62 && a < .32) y -= .16 * sstep(-1.62, -1.72, x) * sstep(.32, .27, a) * sstep(-2.28, -2.18, x); P.setXYZ(k, x, y, z); }
  g.computeVertexNormals(); add('floor', 'floorpan', g);
  add('floor', 'biw', merge([both(merge([at(box(1.86, .15, .085, .012), -.02, .238, .800), at(box(.60, .10, .075, .012), 1.72, .50, .54), at(box(.62, .10, .07, .012), -1.72, .46, .56), rod([1.05, .52, .56], [1.45, .50, .545], .038, 14)])), at(box(.05, .09, 1.5, .012), .30, .235, 0), at(box(.05, .09, 1.5, .012), -.35, .235, 0), at(box(.05, .12, 1.45, .012), -.98, .34, 0)]));
  { const fw = extrude(rpoly([[-.74, .50, .05], [.74, .50, .05], [.74, .96, .04], [-.74, .96, .04]], .05), .008, { bevel: .001, holes: [rpoly([[-.12, .50], [.12, .50], [.10, .56], [-.10, .56]], .02).reverse()] }); add('floor', 'biw', at(fw, .955, 0, 0, 0, Math.PI / 2, 0)); }
  add('floor', 'biw', merge([at(box(.014, .56, 1.12, .004), -1.33, .72, 0, 0, 0, .22), at(box(.36, .012, 1.18, .004), -1.56, .985, 0), both(at(new THREE.CylinderGeometry(.105, .115, .10, 32, 1, true), 1.375, .80, .555)), both(at(cyl(.105, .006, 32), 1.375, .85, .555))]));
  /* seats */
  const seat = () => {
    const L = [], C = [], A = []; const cush = [], back = [];
    const pad = (w, h, d, r) => box(w, h, d, r, 4);
    L.push(at(pad(.46, .10, .30, .045), .02, .33, 0, 0, 0, .10)); for (const s of [1, -1]) L.push(ribbon([[.26, .375, s * .195], [.10, .395, s * .215], [-.10, .385, s * .222], [-.20, .36, s * .215]], [0, 1, 0], oval(.042, .046, 14)));
    const sp = [[-.20, .36], [-.245, .50], [-.27, .66], [-.30, .82], [-.345, .95]], w = [.15, .165, .185, .165, .115]; const seg = [];
    for (let i = 0; i < 4; i++) { const m = sp[i], n = sp[i + 1], a = Math.atan2(n[0] - m[0], n[1] - m[1]); A.push(at(pad(.075, Math.hypot(n[0] - m[0], n[1] - m[1]) - .012, w[i] + w[i + 1] - .05, .026), (m[0] + n[0]) / 2, (m[1] + n[1]) / 2, 0, 0, 0, -a)); }
    for (const s of [1, -1]) L.push(ribbon(sp.map((p, i) => [p[0] + .040 - (i > 3 ? .02 : 0), p[1], s * (w[i] + .045)]), [1, 0, 0], oval(.062, .040, 14)));
    L.push(at(pad(.085, .17, .235, .038), -.372, 1.035, 0, 0, 0, .22)); // integrated head restraint
    const shell = sp.map((p, i) => [p[0] - .052, p[1], 0]); C.push(ribbon([[.18, .285, 0], [-.10, .275, 0], [-.235, .32, 0], ...shell, [-.42, 1.10, 0]], [[0, -1, 0], [0, -1, 0], [-.7, -.7, 0], ...sp.map(() => [-1, -.2, 0]), [-1, -.2, 0]], [[.012, .215], [.022, .12], [.026, 0], [.022, -.12], [.012, -.215], [-.010, -.215], [-.010, .215]]));
    return { L: merge(L), C: merge(C), A: merge(A), R: merge([both(at(box(.52, .035, .03, .006), .0, .235, .17)), both(at(box(.06, .05, .025, .006), .16, .262, .17)), both(at(box(.06, .05, .025, .006), -.16, .262, .17))]) };
  }, s = seat(), put = g => merge([at(g, -.06, 0, .375), at(g, -.06, 0, -.375)]);
  add('seats', 'leather', put(s.L)); add('seats', 'trim', put(s.C)); add('seats', 'accent', put(s.A)); add('seats', 'dark', put(s.R));
  { const L = [at(box(.46, .15, 1.28, .05, 4), -.80, .385, 0, 0, 0, .10), at(box(.12, .56, 1.24, .05, 4), -1.115, .70, 0, 0, 0, .33)], A = []; for (const z of [.36, -.36]) { A.push(at(box(.40, .03, .40, .014, 3), -.79, .462, z, 0, 0, .10), at(box(.03, .46, .38, .014, 3), -1.052, .715, z, 0, 0, .33)); L.push(at(box(.09, .15, .25, .035, 4), -1.225, 1.02, z, 0, 0, .25)); } add('rear-bench', 'leather', merge(L)); add('rear-bench', 'accent', merge(A)); }
  /* dash, curved display, wheel, console */
  { const sec = [[0, .02], [.02, -.10], [.0, -.20], [-.07, -.26], [-.24, -.30], [-.30, -.16], [-.28, .02], [-.14, .055]]; const pts = range(-.735, .735, .05).map(z => [.585 - .05 * (z / .73) ** 2, .945 - .012 * (z / .73) ** 2, z]); add('dashboard', 'leather', ribbon(pts, [0, 1, 0], sec.map(([a, b]) => [b, a]))); add('dashboard', 'trim', ribbon(pts.map(([x, y, z]) => [x - .008, y - .128, z]), [-1, 0, 0], [[.006, .022], [.010, 0], [.006, -.022], [-.004, -.022], [-.004, .022]])); add('dashboard', 'dark', merge([[-.62, 1], [-.12, 1], [.12, 1], [.62, 1]].map(([z]) => at(box(.02, .055, .12, .01), .578, .762, z)))); }
  const cd = z => { const t = clamp((z + .10) / .32); return .535 - .045 * Math.sin((z + .37 + .02) * 1.9) * 0 + .06 * (z + .16) ** 2 * 1.6; }; const scr = range(-.60, .135, .03).map(z => [cd(z), .965, z]);
  add('display', 'gloss', ribbon(scr, [-1, .18, 0], [[.0, .080], [.0, -.080], [-.014, -.076], [-.014, .076]])); { const B = ribbon(scr.slice(1, -1).map(([x, y, z]) => [x - .0016, y, z]), [-1, .18, 0], [[0, .072], [0, -.072], [-.001, -.072], [-.001, .072]]); const N = scr.length - 3, UV = B.attributes.uv, Q = B.attributes.position; for (let i = 0; i < Q.count; i++) UV.setXY(i, (Q.getZ(i) + .57) / .675, (Q.getY(i) - .895) / .142); add('display', 'screen', B); }
  const sw = [], sl = [], sm = [], R = .182; const place = g => at(g, .335, .905, -.37, 0, 0, 0).clone(); const tilt = g => at(at(g, 0, 0, 0, 0, Math.PI / 2, 0), .335, .905, -.37, 0, 0, -.42);
  sl.push(torus(R, .0165, 72, 18)); sw.push(at(cylZ(.058, .035, 36), 0, 0, -.012), at(box(.13, .085, .03, .02, 3), 0, -.004, -.004), at(box(.30, .034, .016, .006), 0, .010, -.006), at(box(.034, .15, .014, .006), 0, -.095, -.008)); for (const s of [1, -1]) sm.push(at(box(.036, .022, .014, .005), s * .078, .038, .010));
  const pad = [1, -1].map(s => at(extrude(rpoly([[.085, .0], [.135, .055], [.125, .085], [.085, .055]], .008), .006, { bevel: .001 }), 0, 0, -.045, 0, s < 0 ? Math.PI : 0, 0));
  add('steering-wheel', 'leather', tilt(merge(sl))); add('steering-wheel', 'dark', tilt(merge(sw))); add('steering-wheel', 'redbtn', tilt(merge(sm))); add('steering-wheel', 'trim', tilt(merge(pad))); add('steering-wheel', 'roundel', tilt(at(new THREE.CircleGeometry(.020, 32), 0, 0, .0125)));
  add('console', 'black', merge([at(box(.95, .20, .24, .04, 3), .05, .47, 0, 0, 0, .06), at(box(.34, .06, .22, .025, 3), -.22, .605, 0)])); add('console', 'trim', at(box(.42, .006, .185, .003), .27, .592, 0, 0, 0, .10)); add('console', 'leather', at(box(.32, .025, .20, .012, 3), -.22, .643, 0)); add('console', 'steel', merge([at(cyl(.024, .020, 36), .14, .592, .055), at(cyl(.020, .006, 36), .14, .605, .055)])); add('console', 'dark', merge([at(box(.050, .055, .036, .012, 3), .20, .625, -.035, 0, 0, -.15), at(cyl(.036, .012, 32), .40, .610, .042), at(cyl(.036, .012, 32), .40, .610, -.042)])); add('console', 'redbtn', at(box(.030, .010, .022, .003), .09, .600, -.045));
  add('dashboard', 'black', merge([at(box(.09, .13, .06, .01), .74, .37, -.32, 0, 0, .5), at(box(.03, .12, .075, .008), .70, .40, -.42, 0, 0, .5)]));
}

export function buildMech() {
  const out = [], add = (part, mat, geo, o = {}) => out.push({ part, mat, geo, ...o });
  wheels(add); engine(add); driveline(add); exhaust(add); chassis(add); cabin(add); return out;
}
