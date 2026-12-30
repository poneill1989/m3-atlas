// Everything under the skin. Car frame: +x nose, +y up, +z right-hand side. Metres.
import { buildWheels } from './wheels.js';
import { buildCabin } from './cabin.js';
import { buildS58, TURBO } from './s58.js';
import { ENG, cylX0 } from './s58kin.js';
import * as THREE from 'three';
import { TAU, lerp, clamp, sstep, merge, at, both, mirrorZ, box, cyl, cylX, cylZ, lathe, latheX, latheZ, sph, torus, tube, rod, helix, extrude, ribbon, oval, rpoly, spl, range } from '../kernel.js';
import { DIM } from './body.js';

export { ENG, cylX0 };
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
  const Y = ENG.crankY, z1 = .115, z2 = .195, t1 = [TURBO[0][0] - .074, TURBO[0][1], TURBO[0][2]], t2 = [TURBO[1][0] - .074, TURBO[1][1], TURBO[1][2]];
  add('downpipes', 'exhaust', merge([tube([t1, [t1[0] - .05, Y + .115, .262], [t1[0] - .16, Y + .03, .305], [1.10, .235, .285], [.92, .185, z2 + .02], [.70, .165, z2]], .031, { rad: 20, seg: 80 }), tube([t2, [t2[0] - .05, Y + .11, .24], [t2[0] - .13, Y + .01, .225], [.92, .19, z1 + .025], [.70, .165, z1]], .031, { rad: 20, seg: 70 }), at(cylX(.050, .13, 36), 1.045, .213, .258, 0, .15, .12), at(cylX(.050, .13, 36), 1.02, .225, .170, 0, .30, .20)]));
  add('exhaust', 'exhaust', merge([tube([[.70, .165, z1], [.3, .155, z1], [.05, .155, z1 - .01]], .031, { rad: 20 }), tube([[.70, .165, z2], [.3, .155, z2], [.05, .155, z2 - .01]], .031, { rad: 20 }), at(box(.44, .11, .24, .045, 4), -.15, .158, .148), tube([[-.36, .155, z1], [-.7, .155, z1 - .02], [-1.0, .175, .10], [-1.25, .19, .13], [-1.62, .20, .16], [-1.82, .235, .16]], .031, { rad: 20, seg: 80 }), tube([[-.36, .155, z2], [-.7, .155, z2], [-1.0, .175, .19], [-1.25, .19, .24], [-1.62, .20, .27], [-1.82, .235, .27]], .031, { rad: 20, seg: 80 })]));
  const muff = extrude(rpoly([[-.105, -.085, .06], [.105, -.085, .06], [.115, .0, .06], [.105, .085, .06], [-.105, .085, .06], [-.115, 0, .06]], .06, 6), .92, { bevel: .014 }); add('muffler', 'exhaust', merge([at(muff, -2.02, .270, 0), [-.30, -.1, .1, .30].map(z => at(box(.225, .175, .008, .06, 2), -2.02, .270, z))]));
  add('muffler', 'exhaust', merge([-1, 1].flatMap(s => [.285, .405].map(z => tube([[-2.11, .262, s * z], [-2.25, .262, s * z], [-2.34, .262, s * z]], .033, { rad: 20 }))))); add('muffler', 'dark', merge([-1, 1].map(s => at(cyl(.020, .05, 20), -2.19, .325, s * .345))));
  const tip = latheX([[.0405, -2.20], [.0465, -2.30], [.0478, -2.444], [.0474, -2.4515], [.0462, -2.4545], [.0446, -2.4535], [.0432, -2.4480]], 72), bore = latheX([[.0432, -2.4480], [.0422, -2.40], [.0400, -2.33], [.0360, -2.30], [.0005, -2.30]], 56), four = g => merge([-1, 1].flatMap(s => [.257, .363].map(z => at(g, 0, .300, s * z)))); add('muffler', 'tip', four(tip)); add('muffler', 'tipbore', four(bore));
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
  /* cooling pack */
  const fins = (w, h, x, y, z, t = .035) => { const g = [at(box(t, .022, w, .005), x, y + h / 2, z), at(box(t, .022, w, .005), x, y - h / 2, z), at(box(t, h, .024, .005), x, y, z + w / 2), at(box(t, h, .024, .005), x, y, z - w / 2)]; for (let i = 1; i < h / .012; i++) g.push(new THREE.BoxGeometry(t * .8, .0022, w).translate(x, y - h / 2 + i * .012, z)); return g; };
  add('cooling', 'coolant', merge([fins(.62, .40, 2.005, .535, 0, .034), fins(.60, .30, 2.055, .54, 0, .020), both(merge(fins(.17, .20, 1.99, .40, .60, .045))), fins(.52, .10, 2.03, .255, 0, .04)]));
  add('cooling', 'plastic', merge([at(torus(.185, .012, 56, 10), 1.955, .535, 0, 0, Math.PI / 2, 0), at(cylX(.045, .05, 32), 1.945, .535, 0), Array.from({ length: 9 }, (_, i) => { const a = i / 9 * TAU; return at(box(.010, .135, .034, .004), 1.955, .535 + Math.cos(a) * .115, Math.sin(a) * .115, a, .5, 0); })])); add('cooling', 'rubber', merge([hose([[1.99, .70, -.25], [1.88, .73, -.22], [1.76, .62, -.12], [1.70, .50, -.07]], .018), hose([[1.99, .37, .25], [1.88, .33, .24], [1.76, .32, .16], [1.70, .33, .12]], .018)]));
  add('crash-beam.F', 'alu', merge([ribbon([[2.10, .52, -.62], [2.145, .52, -.35], [2.16, .52, 0], [2.145, .52, .35], [2.10, .52, .62]], [1, 0, 0], [[.0, .055], [.0, -.055], [-.045, -.055], [-.045, .055]]), both(at(box(.20, .09, .08, .01), 1.99, .52, .53))])); add('crash-beam.R', 'alu', merge([ribbon([[-2.35, .50, -.60], [-2.385, .50, -.3], [-2.395, .50, 0], [-2.385, .50, .3], [-2.35, .50, .60]], [-1, 0, 0], [[.0, .05], [.0, -.05], [-.04, -.05], [-.04, .05]]), both(at(box(.14, .09, .08, .01), -2.27, .50, .48))]));
  /* fuel tank + battery */
  add('fuel-tank', 'plastic', merge([both(at(box(.40, .23, .42, .06, 4), -.86, .335, .345)), at(box(.32, .08, .34, .03, 3), -.90, .42, 0), tube([[-.95, .44, .52], [-1.10, .60, .70], [-1.36, .76, .76], [-1.575, .845, .785]], .024, { rad: 16, seg: 40 })])); add('fuel-tank', 'dark', merge([at(cyl(.07, .02, 40), -.86, .455, .33), range(-1, 1, 1).map(i => at(box(.42, .004, .028, .002), -.86, .219, .345 + i * .10))]));
  add('battery', 'plastic', at(box(.30, .19, .175, .012), -1.98, .46, .52)); add('battery', 'redbtn', at(cyl(.010, .022, 16), -1.88, .565, .56)); add('battery', 'steel', at(cyl(.010, .022, 16), -2.08, .565, .56));
}
const latheYcup = r => lathe([[.028, -.012], [r, -.004], [r + .004, .006], [r, .010], [.028, .002]], 40);

export function buildMech(q = 1) {
  const out = [], add = (part, mat, geo, o = {}) => out.push({ part, mat, geo, ...o });
  buildWheels(add, q); buildS58(add, q); driveline(add); exhaust(add); chassis(add); buildCabin(add, q); return out;
}
