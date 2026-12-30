// Everything that carries heat away: radiators, fan, tanks, pumps, thermostat, hoses. Car frame: +x nose, +y up, +z right-hand side. Metres.
// From BMW's training manual ST1926 (written for the X3 M / X4 M): which parts exist, how they are connected, which side each stands on,
// and the ratings. Placed by estimate: every position and size here, fitted to this car's nose, and the shapes of the housings.
import * as THREE from 'three';
import { TAU, lerp, sstep, range, merge, at, rpoly } from '../kernel.js';
import { sheet } from './front.js';
import { buildDME } from './dme.js';
import * as S58 from './s58.js';
import { detail, cyl, cylX, cylZ, lathe, latheX, latheZ, torus, ext, rb, slab, route, along, seat, on, pipe, hexb, band, ring, quick, neck, clip, bush, core, channel, tank, strap, plug, tee, epump } from './plumbing.js';

const D2 = Math.PI / 180, TANKD = [0, -.80, -.60], tr = (g, M) => g.clone().applyMatrix4(M);
/* where the big parts stand */
export const PACK = {
  rad: { x: 1.996, y: .476, w: .606, rows: 44, p: .0090, D: .034 }, lt: { x: 2.042, y: .524, w: .606, rows: 40, p: .0074, D: .020 },
  fan: { x: 1.934, y: .476, R: .186 }, trans: { x: 2.053, y: .3175, w: .476, rows: 8, p: .0098, D: .030 }, oil: { x: 2.004, y: .2075, w: .500, rows: 16, p: .0096, D: .026, tilt: .06 },
  aux: { x: 1.970, y: .316, z: .518, yaw: 26 * D2, w: .164, rows: 19, p: .0085, D: .040 }, tankE: { x: 1.545, y: .736, z: -.334, r: .080 }, tankC: { x: 1.600, y: .714, z: .302, r: .052 },
};
/** matrix that puts an outer radiator behind its intake: s = +1 right, -1 left. Local +x faces the air. */
export const auxM = s => new THREE.Matrix4().makeRotationY(-s * PACK.aux.yaw).setPosition(PACK.aux.x, PACK.aux.y, s * PACK.aux.z);
export const auxP = (s, x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(auxM(s)).toArray();

export function buildCooling(add, q = 1) {
  detail(q); const low = q < .5, n = k => Math.max(8, Math.round(k * (low ? .55 : q < 1 ? .8 : .86))), C = { add, q, low, n };
  radiators(C); fan(C); tanks(C); pumps(C); oilBlocks(C); hoses(C); buildDME(add, q); detail(1);
}

/* ================= radiators and oil coolers ================= */
function radiators({ add, n, low }) {
  const flat = (part, P, o = {}) => { const c = core(P.w, P.rows, P.p, P.D, o); add(part, 'k_fins', at(c.fins, P.x, P.y, 0)); add(part, 'k_tube', at(c.tubes, P.x, P.y, 0)); return c; };
  /* ---- engine radiator: hot coolant crosses in the upper half and comes back in the lower one ---- */
  { const P = PACK.rad, H = flat('cooling', P).H, z0 = P.w / 2, X = P.x, T = tank(H + .016, .043, .040, { ribs: n(25), tabs: n(44) });
    const al = [at(channel(P.w, P.D, .0085, n(9)), X, P.y + H / 2, 0), at(channel(P.w, P.D, .0085, n(9)), X, P.y - H / 2, 0, Math.PI, 0, 0), at(T.metal, X, P.y, z0 + .002), at(T.metal, X, P.y, -z0 - .002, 0, Math.PI, 0)]; add('cooling', 'k_alu', merge(al));
    const pl = [at(T.plastic, X, P.y, z0 + .002), at(T.plastic, X, P.y, -z0 - .002, 0, Math.PI, 0)], bs = X - .0215;
    // necks on the back of the left-hand tank, one each side of its dividing wall; small ones for the outer radiator and the vent line
    for (const [y, r, l] of [[.628, .0168, .032], [.330, .0168, .032], [.530, .0100, .022], [.415, .0100, .022], [.668, .0044, .016]]) pl.push(at(neck(r, l, n(26)), bs, y, -z0 - .022, 0, Math.PI, 0));
    pl.push(at(slab(.047, .0060, .044), X, P.y + .004, -z0 - .0225)); // dividing wall, seen as a thicker rib
    for (const s of [1, -1]) { const z = s * (z0 + .022); pl.push(at(cyl(.0095, .022, n(18)), X, P.y + H / 2 + .017, z), at(cyl(.0125, .003, n(18)), X, P.y + H / 2 + .0095, z), at(cyl(.0085, .020, n(18)), X, P.y - H / 2 - .017, z), at(rb(.018, .030, .012, .002), X - .012, P.y + .085, s * (z0 + .045)), at(rb(.018, .030, .012, .002), X - .012, P.y - .120, s * (z0 + .045))); for (const y of [.165, .02, -.06, -.17]) pl.push(at(cylX(.0052, .048, n(12)), X, P.y + y, s * (z0 + .046))); }
    pl.push(at(cylZ(.0085, .014, n(20)), X, .292, z0 + .048), at(cylZ(.0055, .010, 6), X, .292, z0 + .058)); // drain
    add('cooling', 'k_poly', merge(pl)); add('cooling', 'k_rubber', merge([1, -1].flatMap(s => [at(cyl(.0145, .012, n(20)), X, P.y + H / 2 + .022, s * (z0 + .022)), at(cyl(.0135, .012, n(20)), X, P.y - H / 2 - .021, s * (z0 + .022))]))); }

  /* ---- low-temperature radiator for the charge air, right in front of it ---- */
  { const P = PACK.lt, H = flat('lt-radiator', P, { t: .0016, bead: .0010 }).H, z0 = P.w / 2, X = P.x, T = tank(H + .012, .026, .029, { ribs: n(21), tabs: n(40), rib: .0018 });
    add('lt-radiator', 'k_alu', merge([at(channel(P.w, P.D, .0070, n(11)), X, P.y + H / 2, 0), at(channel(P.w, P.D, .0070, n(11)), X, P.y - H / 2, 0, Math.PI, 0, 0), at(T.metal, X, P.y, z0 + .002), at(T.metal, X, P.y, -z0 - .002, 0, Math.PI, 0)]));
    const pl = [at(T.plastic, X, P.y, z0 + .002), at(T.plastic, X, P.y, -z0 - .002, 0, Math.PI, 0)]; for (const [y, r] of [[.640, .0118], [.418, .0118]]) pl.push(at(neck(r, .026, n(24)), X, y, z0 + .029, 0, -Math.PI / 2, 0)); pl.push(at(slab(.030, .0055, .033), X, P.y + .006, z0 + .0165));
    for (const s of [1, -1]) for (const y of [.125, -.125]) pl.push(at(rb(.022, .016, .016, .002), X - .014, P.y + y, s * (z0 + .029)), at(slab(.018, .0030, .024), X - .024, P.y + y, s * (z0 + .032)));
    add('lt-radiator', 'k_poly', merge(pl)); }

  /* ---- transmission-oil cooler: fewer, thicker tubes and welded end tanks ---- */
  { const P = PACK.trans, c = flat('trans-cooler', P, { t: .0032, bead: .0016 }), H = c.H, z0 = P.w / 2, X = P.x, g = [at(channel(P.w, P.D, .0050), X, P.y + H / 2, 0), at(channel(P.w, P.D, .0050), X, P.y - H / 2, 0, Math.PI, 0, 0)];
    for (const s of [1, -1]) { g.push(at(latheYcap(.0165, H + .014, n(30)), X, P.y, s * (z0 + .0145)), at(rb(P.D + .004, H + .008, .010, .002), X, P.y, s * (z0 + .003))); g.push(at(rb(.004, .026, .022, .002), X + .010, P.y + .014, s * (z0 + .038)), at(cylX(.0075, .008, n(18)), X + .010, P.y + .014, s * (z0 + .044))); }
    for (const [y, x] of [[.018, .005], [-.018, -.009]]) g.push(at(rb(.022, .021, .012, .003), X + x, P.y + y, -z0 - .0290), at(cylZ(.0098, .010, n(20)), X + x, P.y + y, -z0 - .0380)); add('trans-cooler', 'k_alu', merge(g)); add('trans-cooler', 'k_steel', merge([1, -1].map(s => at(hexb(.0045, .004, n(14)), X + .014, P.y + .014, s * (z0 + .044))))); }

  /* ---- engine-oil cooler, lying flat under the pack ---- */
  { const P = PACK.oil, c = core(P.w, P.rows, P.p, P.D, { t: .0030, bead: .0015 }), M = new THREE.Matrix4().makeRotationZ(P.tilt).setPosition(P.x, P.y, 0), lie = g => tr(at(g, 0, 0, 0, 0, 0, Math.PI / 2), M), H = c.H, z0 = P.w / 2; // core turned so the air runs up through it
    add('oil-cooler', 'k_fins', lie(c.fins)); add('oil-cooler', 'k_tube', lie(c.tubes)); const g = [], R = [], S = [];
    for (const s of [1, -1]) {
      g.push(at(latheYcap(.0150, H + .012, n(30)), 0, 0, s * (z0 + .013)), at(rb(P.D + .003, H + .006, .010, .002), 0, 0, s * (z0 + .003)));
      g.push(at(channel(P.w, P.D, .0055), 0, s * H / 2, 0, s > 0 ? 0 : Math.PI, 0, 0));
      for (const y of s > 0 ? [.030, -.040] : [-.002]) { g.push(at(rb(.004, .026, .030, .002), 0, y, s * (z0 + .040)), at(rb(.010, .020, .012, .002), 0, y, s * (z0 + .028))); const b = bush(.0125); R.push(at(b.rubber, 0, y, s * (z0 + .046))); S.push(at(b.steel, 0, y, s * (z0 + .046))); }
      g.push(at(rb(.024, .022, .022, .003), .004, H / 2 + .003, s * (z0 + .012)), at(cylX(.0098, .010, 6), .020, H / 2 + .003, s * (z0 + .012))); // ports face up at the back corners
    }
    const back = g => lie(at(g, 0, 0, 0)); add('oil-cooler', 'k_alu', back(merge(g))); add('oil-cooler', 'k_rubber', back(merge(R))); add('oil-cooler', 'k_steel', back(merge(S))); }

  /* ---- outer radiators: one per lower intake, tubes upright, tanks above and below ---- */
  for (const [s, id] of [[1, 'lt-outer'], [-1, 'aux-radiator']]) {
    const P = PACK.aux, c = core(P.w, P.rows, P.p, P.D), M = auxM(s), W = c.H, h0 = P.w / 2, up = g => tr(at(g, 0, 0, 0, Math.PI / 2, 0, 0), M), T = tank(W + .010, .048, .027, { ribs: n(10), tabs: n(16) }), put = (m, g) => add(id, m, tr(merge(g), M));
    add(id, 'k_fins', up(c.fins)); add(id, 'k_tube', up(c.tubes)); const top = g => at(g, 0, h0 + .002, 0, -Math.PI / 2, 0, 0), bot = g => at(g, 0, -h0 - .002, 0, Math.PI / 2, 0, 0);
    put('k_alu', [top(T.metal), bot(T.metal), ...[1, -1].map(k => at(channel(P.w, P.D, .0060, 3), 0, 0, k * W / 2, k * Math.PI / 2, 0, 0))]);
    const pl = [top(T.plastic), bot(T.plastic)], R = [], S = []; // the two ports point back and a little inboard
    for (const y of [h0 + .015, -h0 - .015]) pl.push(at(neck(.0100, .022, n(22)), -.023, y, -s * .046, 0, Math.PI, 0));
    for (const k of [1, -1]) for (const y of [1, -1]) { const zz = k * (W / 2 - .010), yy = y * (h0 + .036), b = bush(.0110); pl.push(at(cyl(.0065, .018, n(16)), .006, yy, zz), at(rb(.022, .004, .024, .001), .006, y * (h0 + .030), zz)); R.push(at(b.rubber, .006, y * (h0 + .044), zz, 0, 0, y * Math.PI / 2)); S.push(at(b.steel, .006, y * (h0 + .044), zz, 0, 0, y * Math.PI / 2)); }
    // stone guard in front of the fins
    const gx = P.D / 2 + .009; for (const y of range(-h0 + .012, h0 - .012, .0315)) pl.push(at(rb(.0050, .0028, W + .004, .0008), gx, y, 0)); for (const z of [-1, -.34, .34, 1]) pl.push(at(rb(.0060, P.w - .004, .0034, .0008), gx - .001, 0, z * (W / 2 - .001))); for (const k of [1, -1]) for (const y of [.06, -.06]) pl.push(at(rb(.014, .010, .006, .001), gx - .008, y, k * (W / 2 + .005)));
    put('k_poly', pl); put('k_rubber', R); put('k_steel', S);
  }

  /* ---- frame that ties the pack together: side rails, slotted lower rail, rubber feet and top mounts ---- */
  { const g = [], r = [], st = [], X = 2.018, zr = .3615, yl = PACK.lt.y - PACK.lt.rows * PACK.lt.p / 2 - .010;
    /* side guides: a moulded panel with a lattice of ribs, windows between them and clips that hold the hoses and the wiring */
    const X0 = X - .036, X1 = X + .036, Y0 = .270, Y1 = .686, wins = []; for (let i = 0; i < 7; i++) { const y = lerp(Y0 + .034, Y1 - .034, i / 6), h = .018, b = i % 2 ? .021 : .017; wins.push(rpoly([[X - b, y - h], [X + b, y - h], [X + b, y + h], [X - b, y + h]], .006, 3)); }
    for (const s of [1, -1]) {
      g.push(at(ext(rpoly([[X0, Y0], [X1, Y0], [X1, Y1], [X0, Y1]], .006, 3), .0030, { holes: wins, bevel: .0005 }), 0, 0, s * (zr + .0045))); for (const x of [X0, X1]) g.push(at(rb(.0036, Y1 - Y0, .012, .001), x, (Y0 + Y1) / 2, s * (zr + .0005)));
      for (let i = 0; i <= 7; i++) { const y = lerp(Y0 + .004, Y1 - .004, i / 7); g.push(at(rb(.070, .0030, .011, .0008), X, y, s * (zr + .0008))); } for (let i = 0; i < 7; i++) { const y = lerp(Y0 + .034, Y1 - .034, i / 6), b = i % 2 ? .021 : .017; for (const k of [1, -1]) g.push(at(rb(.0028, .046, .0085, .0008), X + k * (b + .0042), y, s * (zr + .0008))); }
      for (const y of [.345, .470, .600]) g.push(at(rb(.012, .016, .0075, .0015), X0 + .009, y, s * (zr + .0095)), at(rb(.0030, .022, .0030, .0006), X0 + .009, y, s * (zr + .0140)));
      g.push(at(rb(.060, .010, .044, .002), X, .2620, s * (zr - .014)), at(rb(.060, .008, .040, .002), X - .006, .6935, s * (zr - .012)), at(rb(.012, .016, .036, .001), X - .024, .6900, s * (zr - .012)), at(rb(.012, .016, .036, .001), X + .012, .6900, s * (zr - .012)));
      r.push(at(cyl(.016, .012, n(22)), X - .022, .251, s * (zr - .018)), at(cyl(.011, .010, n(20)), X - .022, .242, s * (zr - .018))); st.push(at(hexb(.0050, .005, n(16)), X + .012, .6975, s * (zr - .010), 0, 0, Math.PI / 2)); }
    // slotted rail between the two front coolers, leaning forward like a shelf
    const a = [2.024, yl - .001], b = [2.076, yl - .016], w = .600, rail = (t, k) => at(rb(.0042, k, w, .001), lerp(a[0], b[0], t), lerp(a[1], b[1], t), 0, 0, 0, -.28); g.push(rail(0, .010), rail(1, .012), at(rb(.056, .0022, w, .0006), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - .004, 0, 0, 0, -.28)); for (let i = 0; i <= (low ? 14 : 30); i++) g.push(at(slab(.054, .0085, .0024), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + .001, lerp(-w / 2, w / 2, i / (low ? 14 : 30)), 0, 0, -.28));
    for (const s of [1, -1]) { g.push(at(rb(.0040, .030, .078, .001), 2.0585, .3315, s * .3210), at(rb(.014, .030, .0040, .001), 2.0520, .3315, s * .3585), at(rb(.012, .0030, .070, .0008), 2.0530, .3470, s * .3240), at(rb(.012, .0030, .070, .0008), 2.0530, .3160, s * .3240)); r.push(at(latheX([[.0050, -.0045], [.0100, -.0045], [.0100, -.0015], [.0076, -.0008], [.0076, .0008], [.0100, .0015], [.0100, .0045], [.0050, .0045]], n(20)), 2.0600, .3315, s * .2825)); }
    add('rad-frame', 'k_polyg', merge(g)); add('rad-frame', 'k_rubber', merge(r)); add('rad-frame', 'k_steel', merge(st)); }
}
/* round header tube along y with domed ends */
const latheYcap = (r, h, seg) => lathe([[0, h / 2 + r * .28], [r * .55, h / 2 + r * .20], [r * .92, h / 2 - r * .06], [r, h / 2 - r * .30], [r, -h / 2 + r * .30], [r * .92, -h / 2 + r * .06], [r * .55, -h / 2 - r * .20], [0, -h / 2 - r * .28]], seg);

/* ================= electric fan ================= */
function fan({ add, n, low }) {
  const { x, y, R } = PACK.fan, P = PACK.rad, W = .640, H = .400, m = low ? 40 : n(96), front = P.x - P.D / 2 - .004, S = [];
  const rect = a => { const c = Math.cos(a), s = Math.sin(a), k = 9; const r = Math.pow(Math.pow(Math.abs(c) / (W / 2), k) + Math.pow(Math.abs(s) / (H / 2), k), -1 / k); return [c * r, s * r]; };
  /* shroud: a flat funnel from the radiator's outline to a rolled ring round the blades */
  const prof = [[1, 0, 0], [1, .0085, 0], [.86, .0125, 0], [.55, .0185, 0], [.24, .0265, 0], [.08, .0330, 0], [.012, .0400, 0], [0, .0480, 0], [0, .0640, 0], [.020, .0660, 0]], rows = prof.map(([t, d]) => Array.from({ length: m }, (_, i) => { const a = i / m * TAU, o = rect(a), c = [Math.cos(a) * (R + .004), Math.sin(a) * (R + .004)]; return [front - d, y + lerp(c[1], o[1], t), lerp(c[0], o[0], t)]; }));
  S.push(sheet(rows, { closed: true, flip: true }), at(torus(R + .0055, .0032, m, 8), front - .0640, y, 0, 0, Math.PI / 2, 0));
  for (let i = 0; i < 28; i++) { const a = (i + .5) / 28 * TAU, o = rect(a), l = Math.hypot(...o), r0 = R + .010, r1 = Math.min(l - .012, R + .115); if (r1 - r0 < .014) continue; S.push(at(rb(.0165, r1 - r0, .0024, .0008), front - .0265 + (r1 - r0) * .05, y + Math.sin(a) * (r0 + r1) / 2, Math.cos(a) * (r0 + r1) / 2, -(a - Math.PI / 2), 0, 0)); }
  for (const s of [1, -1]) { for (const yy of [.165, -.165]) S.push(at(rb(.020, .022, .026, .003), front - .012, y + yy, s * (W / 2 - .010)), at(cylX(.0070, .018, n(16)), front - .016, y + yy, s * (W / 2 - .010))); }
  /* seven swept stays carry the motor */
  const hub = .062; for (let i = 0; i < 7; i++) { const a0 = i / 7 * TAU + .22, L = 7, up = [], g = Array.from({ length: L + 1 }, (_, k) => { const t = k / L, r = lerp(hub - .004, R + .005, t), a = a0 + .30 * t * t; return [r, a]; }); const rowsS = [[-.0085, -.0030], [.0085, -.0015], [.0085, .0015], [-.0085, .0030], [-.0085, -.0030]].map(([dx, dt]) => g.map(([r, a]) => [front - .0585 + dx, y + Math.sin(a) * r + Math.cos(a) * dt, Math.cos(a) * r - Math.sin(a) * dt])); S.push(sheet(rowsS, {})); }
  S.push(at(latheX([[hub - .012, -.0100], [hub, -.0100], [hub + .002, -.0070], [hub + .002, .0070], [hub, .0095], [hub - .012, .0095]], n(56)), front - .0585, y, 0)); add('fan', 'k_poly', merge(S));
  /* flaps that blow open at speed so the shroud does not choke the air */
  { const f = [], h = []; for (const s of [1, -1]) for (const yy of [.128, -.128]) { f.push(at(rb(.0022, .070, .050, .0008), front - .0125, y + yy, s * .262)); h.push(at(cylZ(.0022, .056, 10), front - .0140, y + yy + .036, s * .262)); for (const k of [-.022, 0, .022]) h.push(at(rb(.0030, .064, .0022, .0006), front - .0145, y + yy, s * .262 + k)); } add('fan', 'k_rubber', merge(f)); add('fan', 'k_polyg', merge(h)); }
  /* blades: nine, unevenly spaced so the noise spreads over many tones */
  const bl = [], ph = [0, 38.2, 81.5, 119, 162.4, 199.8, 242.6, 281.3, 321.2]; const sec = [[0, .5], [.08, 1], [.35, 1.15], [.75, .75], [1, .18], [.75, -.35], [.35, -.35], [.08, -.5]];
  for (const p of ph) { const st = low ? 4 : 10, rowsB = sec.concat([sec[0]]).map(([c, th]) => Array.from({ length: st + 1 }, (_, k) => { const t = k / st, r = lerp(.050, R - .006, t), ch = lerp(.052, .078, sstep(0, .75, t)), pit = lerp(38, 17, Math.pow(t, .8)) * D2, sw = p * D2 - .10 + .30 * t * t, u = (c - .42) * ch, cam = .0035 * Math.sin(c * Math.PI), w = th * .0016 * lerp(1.5, .9, t) + cam, a = sw + (u * Math.cos(pit) - w * Math.sin(pit)) / r, d = u * Math.sin(pit) + w * Math.cos(pit); return [-d, Math.sin(a) * r, Math.cos(a) * r]; })); bl.push(sheet(rowsB, {})); }
  bl.push(latheX([[R - .0075, -.0110], [R - .0050, -.0110], [R - .0045, .0090], [R - .0010, .0125], [R - .0030, .0135], [R - .0075, .0100], [R - .0075, -.0110]], n(80)), latheX([[.052, -.0140], [.0545, -.0120], [.0545, .0080], [.0500, .0140], [.0380, .0165], [0, .0170]], n(56)), ...Array.from({ length: 9 }, (_, i) => { const a = i / 9 * TAU; return at(rb(.0025, .030, .0028, .0008), .0165, Math.sin(a) * .030, Math.cos(a) * .030, -(a - Math.PI / 2), 0, 0); }));
  add('fan', 'k_tank', merge(bl), { node: 'fan', pos: [front - .0290, y, 0] });
  /* brushless motor: finned can at the back, its electronics and plug on top */
  const mx = front - .0660, g = [latheX([[0, 0], [.0440, 0], [.0500, -.0020], [.0520, -.0060], [.0520, -.0250], [.0490, -.0300], [.0300, -.0320], [.0280, -.0350], [0, -.0350]], n(56))]; for (let i = 0; i < n(28); i++) { const a = i / n(28) * TAU; g.push(at(slab(.0200, .0065, .0024), -.0150, Math.sin(a) * .0535, Math.cos(a) * .0535, -(a - Math.PI / 2), 0, 0)); } for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + .5; g.push(at(cylX(.0062, .010, n(16)), -.0020, Math.sin(a) * .0560, Math.cos(a) * .0560)); } add('fan', 'k_cast', at(merge(g), mx, y, 0));
  add('fan', 'k_steel', merge([0, 1, 2].map(i => { const a = i / 3 * TAU + .5; return at(hexb(.0038, .0036, n(14)), mx - .0070, y + Math.sin(a) * .0560, Math.cos(a) * .0560, 0, Math.PI, 0); })));
  add('fan', 'k_polyg', merge([at(rb(.020, .034, .030, .003), mx - .0120, y + .066, -.012), at(rb(.018, .018, .022, .002), mx - .0125, y + .090, -.012), at(rb(.004, .012, .016, .001), mx - .0225, y + .088, -.012)])); const w = route([[mx - .012, y + .098, -.012], [mx - .010, y + .135, -.020], [front - .046, y + .176, -.060], [front - .030, y + .196, -.150]], .02); add('fan', 'k_loom', pipe(w, .0050, { rad: n(10), uv: 380 }));
}

/* ================= expansion tanks ================= */
const capGeo = (r, n) => ({ body: merge([lathe([[r * .84, -.012], [r * .92, -.012], [r * .96, -.002], [r, 0], [r, .0140], [r * .95, .0178], [r * .82, .0190], [0, .0190]], n(48)), ...Array.from({ length: n(12) }, (_, i) => { const a = i / n(12) * TAU; return at(cyl(r * .115, .0150, 8), Math.sin(a) * r * .985, .0072, Math.cos(a) * r * .985); }), at(slab(r * 1.36, .0060, r * .20), 0, .0212, 0)]), label: at(new THREE.CircleGeometry(r * .80, n(40)).rotateX(-Math.PI / 2).rotateY(-Math.PI / 2), 0, .0192, 0) });
function tanks({ add, n, low }) {
  { /* engine: a black ball in two halves, welded at the belt */
    const T = PACK.tankE, r = T.r, a = range(4, 86, low ? 11 : 7).map(t => t * D2), top = a.map(t => [Math.sin(t) * r, Math.cos(t) * r * .97 + .003]).filter(p => p[0] > .030), bot = a.slice().reverse().map(t => [Math.sin(t) * r, -Math.cos(t) * r * .97 - .003]);
    const g = [lathe([[.0255, r * .97 + .012], [.0285, r * .97 + .012], [.0290, r * .97 - .004], ...top, [r + .0060, .0042], [r + .0066, .0030], [r + .0066, -.0030], [r + .0060, -.0042], ...bot, [0, -r * .97 - .003]].map(p => p), n(72))]; for (let i = 0; i < n(20); i++) { const t = i / n(20) * TAU; g.push(at(rb(.0090, .0150, .0026, .0008), Math.cos(t) * (r + .0006), -.0110, -Math.sin(t) * (r + .0006), 0, t, 0)); }
    for (const t of [40, 160, 280]) g.push(at(rb(.0040, .046, .0030, .001), Math.cos(t * D2) * r * .70, r * .70, -Math.sin(t * D2) * r * .70, 0, t * D2, .80));
    // outlet at the bottom, vent spigot high on the front, level float with its plug
    g.push(seat(neck(.0105, .034, n(24)), [0, -r * .80, -r * .42], TANKD), at(neck(.0044, .020, n(16)), r * .72, r * .62, .012, 0, 0, .35), at(rb(.026, .018, .022, .003), .022, -r * .84, .018), at(rb(.018, .014, .016, .002), .040, -r * .82, .018));
    for (const [t, l] of [[148, .030], [32, .030]]) g.push(at(rb(l, .006, .026, .002), Math.cos(t * D2) * (r + .012), .0, -Math.sin(t * D2) * (r + .012), 0, t * D2, 0));
    add('tank-engine', 'k_tank', at(merge(g), T.x, T.y, T.z)); const c = capGeo(.0290, n); add('tank-engine', 'k_polyg', at(c.body, T.x, T.y + r * .97 + .013, T.z)); add('tank-engine', 'k_caplabel', at(c.label, T.x, T.y + r * .97 + .013, T.z));
    const R = [], St = []; for (const t of [148, 32]) { const b = bush(.0095), p = [T.x + Math.cos(t * D2) * (r + .020), T.y, T.z - Math.sin(t * D2) * (r + .020)]; R.push(at(b.rubber, ...p, 0, 0, Math.PI / 2)); St.push(at(b.steel, ...p, 0, 0, Math.PI / 2)); } add('tank-engine', 'k_rubber', merge(R)); 
    const lv = new THREE.SphereGeometry(r + .0010, 14, 10, 0, .52, 1.05, .46).scale(1, .97, 1).rotateY(-Math.PI / 2 - .26).translate(0, .003, 0); add('tank-engine', 'k_levlabel', at(lv, T.x, T.y, T.z));
    // pressed brackets: two arms to the inner fender, one to the engine side
    const arm = (t, pts, w = .022) => { const px = Math.cos(t * D2) * (r + .020), pz = -Math.sin(t * D2) * (r + .020); return strap([[px * .92, -.0080, pz * .92], [px, -.0080, pz], ...pts.map(([a, b, c]) => [px + a, b, pz + c])], w, [1, 0, 0]); };
    St.push(at(merge([arm(148, [[0, -.0080, -.016], [0, -.078, -.024], [0, -.080, -.062]]), arm(32, [[0, -.0080, -.016], [0, -.078, -.024], [0, -.080, -.062]])]), T.x, T.y, T.z), at(rb(.194, .0022, .016, .0006), T.x, T.y - .0790, T.z - .107)); for (const t of [148, 32]) St.push(at(hexb(.0050, .005, n(16)), T.x + Math.cos(t * D2) * (r + .020), T.y - .0785, T.z - Math.sin(t * D2) * (r + .020) - .054, 0, 0, Math.PI / 2)); add('tank-engine', 'k_zinc', merge(St)); }
  { /* charge air: smaller, taller, narrowing to its outlet */
    const T = PACK.tankC, r = T.r, g = [lathe([[.0205, .064], [.0230, .064], [.0235, .050], [.0262, .0484], [.0325, .0461], [r * .76, .0418], [r * .87, .0352], [r * .95, .0260], [r * .99, .0160], [r, .0062], [r + .0055, .0052], [r + .0055, -.0012], [r, -.0022], [r * .990, -.0170], [r * .950, -.0300], [r * .870, -.0420], [r * .745, -.0530], [r * .570, -.0615], [r * .36, -.0668], [0, -.0690]], n(60))]; for (let i = 0; i < n(16); i++) { const t = i / n(16) * TAU; g.push(at(rb(.0075, .0130, .0024, .0008), Math.cos(t) * (r + .0002), -.0085, -Math.sin(t) * (r + .0002), 0, t, 0)); }
    g.push(at(neck(.0092, .026, n(22)), .004, -.0655, -.006, 0, 0, -Math.PI / 2), at(neck(.0044, .018, n(16)), r * .82, .0300, 0, 0, 0, .15), at(rb(.022, .032, .008, .002), -.004, .000, r + .006), at(rb(.034, .006, .014, .002), 0, .018, r + .009)); add('tank-charge', 'k_tank', at(merge(g), T.x, T.y, T.z));
    const c = capGeo(.0240, n); add('tank-charge', 'k_polyg', at(c.body, T.x, T.y + .062, T.z)); add('tank-charge', 'k_caplabel', at(c.label, T.x, T.y + .062, T.z));
    add('tank-charge', 'k_zinc', at(merge([strap([[-.002, .024, r + .0130], [-.002, -.052, r + .0130], [-.002, -.062, r + .0130], [-.002, -.066, r + .040]], .030, [1, 0, 0]), ...[.008, -.012].map(x => at(hexb(.0042, .0045, n(14)), x, .008, r + .0135, 0, -Math.PI / 2, 0)), at(hexb(.0045, .005, n(14)), -.002, -.0645, r + .030, 0, 0, Math.PI / 2)]), T.x, T.y, T.z)); }
}

/* ================= pumps, thermostats, sensor, heater ================= */
/* pumps: matrix that puts a pump built along +x into the car: at p, inlet pointing along d */
const seatM = (p, d, up = [0, 1, 0]) => { const X = new THREE.Vector3(...d).normalize(), Z = new THREE.Vector3().crossVectors(X, new THREE.Vector3(...up)).normalize(), Y = new THREE.Vector3().crossVectors(Z, X); return new THREE.Matrix4().makeBasis(X, Y, Z).setPosition(...p); };
export const PUMPS = {
  'pump-charge': { p: [1.722, .352, -.330], d: [1, 0, 0], r: .0300, l: .058, o: { ri: .0118, ro: .0118, li: .024, lo: .024, roll: 1.02, fins: 24 } },
  'pump-turbo': { p: [1.758, .372, .256], d: [0, 0, -1], up: [0, 1, 0], r: .0215, l: .040, o: { ri: .0086, ro: .0080, li: .020, lo: .020, roll: -1.35, fins: 18 } },
  'pump-heater': { p: [1.052, .398, -.332], d: [1, 0, 0], r: .0200, l: .036, o: { ri: .0092, ro: .0092, li: .020, lo: .020, roll: 2.4, fins: 0 } },
};
for (const k in PUMPS) { const P = PUMPS[k]; P.M = seatM(P.p, P.d, P.up); P.g = epump(P.r, P.l, { ...P.o, seg: 42 }); P.in = new THREE.Vector3(...P.g.inlet).applyMatrix4(P.M).toArray(); P.out = new THREE.Vector3(...P.g.outlet.p).applyMatrix4(P.M).toArray(); P.dir = new THREE.Vector3(...P.g.outlet.d).transformDirection(P.M).toArray(); }
const off = (p, d, k) => p.map((v, i) => v + d[i] * k);

/* thermostat: where its necks end and which way they point */
export const TH = { c: [1.727, .5440, .150], hot: [1, 0, 0], cold: [.30, -.45, .84] };
TH.hotP = off(TH.c, TH.hot, .052); { const l = Math.hypot(...TH.cold); TH.cold = TH.cold.map(v => v / l); } TH.coldP = off(TH.c, TH.cold, .050);

function pumps({ add, n, low }) {
  for (const [k, P] of Object.entries(PUMPS)) { const g = low ? epump(P.r, P.l, { ...P.o, seg: 20, fins: Math.round(P.o.fins * .5) }) : P.g, M = P.M; add(k, 'k_poly', tr(merge([g.pl, g.sock]), M)); add(k, k === 'pump-heater' ? 'k_polyg' : 'k_cast', tr(g.me, M)); add(k, 'k_steel', tr(g.st, M)); const at0 = at(g.plug.body, g.plugAt[0], g.plugAt[1] + P.r * .06, 0), lk = at(g.plug.lock, g.plugAt[0], g.plugAt[1] + P.r * .06, 0); add(k, 'k_polyg', tr(at0, M)); add(k, 'k_key', tr(lk, M)); }
  /* brackets: rubber-lined saddle and a pressed foot */
  { const P = PUMPS['pump-charge'], x = P.p[0] - .044, r = P.r * .90; const s = merge([at(latheX([[r + .001, -.010], [r + .0045, -.010], [r + .0045, .010], [r + .001, .010], [r + .001, -.010]], n(36)), x, P.p[1], P.p[2])]); add('pump-charge', 'k_rubber', s); add('pump-charge', 'k_zinc', merge([at(latheX([[r + .0046, -.007], [r + .0062, -.007], [r + .0062, .007], [r + .0046, .007]], n(36)), x, P.p[1], P.p[2]), strap([[x, P.p[1] - r - .0055, P.p[2] + .008], [x, P.p[1] - r - .022, P.p[2] - .004], [x, P.p[1] - r - .024, P.p[2] - .060]], .018, [1, 0, 0]), at(hexb(.0045, .005, 14), x, P.p[1] - r - .0210, P.p[2] - .050, 0, 0, Math.PI / 2)])); }
  { const P = PUMPS['pump-turbo'], z = P.p[2] + .030, r = P.r * .90; add('pump-turbo', 'k_rubber', at(latheZ([[r + .001, -.008], [r + .0038, -.008], [r + .0038, .008], [r + .001, .008], [r + .001, -.008]], n(32)), P.p[0], P.p[1], z)); add('pump-turbo', 'k_zinc', merge([at(latheZ([[r + .0039, -.006], [r + .0054, -.006], [r + .0054, .006], [r + .0039, .006]], n(32)), P.p[0], P.p[1], z), strap([[P.p[0] - .002, P.p[1] - r - .005, z], [P.p[0] - .020, P.p[1] - r - .018, z], [P.p[0] - .075, P.p[1] - r - .018, z - .010]], .015, [0, 0, 1]), at(hexb(.0042, .0045, 14), P.p[0] - .064, P.p[1] - r - .0165, z - .008, 0, 0, Math.PI / 2)])); }

  /* ---- data-map thermostat: housing with four necks, heating element's plug, bolted to the engine ---- */
  { const c = TH.c, g = [], S = []; const R = .0290;
    g.push(at(latheX([[0, .0285], [.0215, .0285], [.0245, .0260], [.0262, .0180], [R, .0140], [R, -.0040], [R + .0035, -.0050], [R + .0035, -.0110], [R, -.0120], [R - .001, -.0250], [0, -.0250]], n(48)), ...c)); // body split at the flange
    for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + .78, y = Math.sin(a) * (R + .0065), z = Math.cos(a) * (R + .0065); g.push(at(cylX(.0062, .017, n(18)), c[0] - .0100, c[1] + y, c[2] + z), at(rb(.017, .010, .009, .001), c[0] - .0100, c[1] + y * .86, c[2] + z * .86)); S.push(at(hexb(.0040, .0045, n(14)), c[0] - .0010, c[1] + y, c[2] + z)); }
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; g.push(at(slab(.022, .0070, .0022), c[0] + .0130, c[1] + Math.sin(a) * .0262, c[2] + Math.cos(a) * .0262, -(a - Math.PI / 2), 0, 0)); }
    g.push(seat(latheX([[.0300, .004], [.0250, .014], [.0205, .022], [.0190, .026], [.0190, .0420], [.0203, .0455], [.0203, .0470], [.0185, .0520], [.0150, .0520], [.0150, .036]], n(36)), c, TH.hot)); g.push(seat(latheX([[.0240, .010], [.0205, .022], [.0190, .026], [.0190, .0420], [.0203, .0455], [.0203, .0470], [.0185, .0520], [.0150, .0520], [.0150, .036]], n(36)), c, TH.cold));
    g.push(seat(neck(.0088, .036, n(22)), off(c, [0, -.2, -.98], .022), [.35, -.25, -.90]), seat(neck(.0052, .024, n(18)), off(c, [.4, .55, .72], .020), [.55, .28, .78]));
    g.push(at(rb(.022, .020, .022, .002), c[0] - .0140, c[1] + .001, c[2] + .037), at(rb(.040, .030, .030, .004), c[0] - .0330, c[1] - .030, c[2] - .030)); add('thermostat', 'k_polyg', merge(g)); add('thermostat', 'k_steel', merge(S)); const pg = plug(.015, .012, .024), pm = seatM([c[0] - .012, c[1] + .002, c[2] + .046], [0, -.15, -1]); add('thermostat', 'k_poly', tr(pg.body, pm)); add('thermostat', 'k_key', tr(pg.lock, pm));
    add('thermostat', 'k_rubber', merge([at(latheX([[R - .003, -.0265], [R + .001, -.0275], [R + .001, -.0250], [R - .003, -.0245]], n(40)), ...c)]));
    /* what is inside: wax cartridge with its electric heater, valve plate, two springs, bypass plate. The moving group slides towards the engine to open. */
    const T0 = { node: 'thermo', pos: c }; add('thermostat-core', 'k_wax', latheX([[0, .0125], [.0040, .0125], [.0040, .0060], [.0072, .0050], [.0072, -.0090], [.0060, -.0105], [.0026, -.0110], [.0026, -.0190], [0, -.0190]], n(30)), T0);
    add('thermostat-core', 'k_zinc', merge([latheX([[.0074, .0035], [.0195, .0010], [.0212, .0016], [.0212, .0032], [.0190, .0030], [.0074, .0055]], n(44)), latheX([[.0026, -.0175], [.0128, -.0180], [.0134, -.0172], [.0128, -.0160], [.0026, -.0157]], n(30))]), T0);
    const v = [at(latheX([[.0196, .0040], [.0222, .0040], [.0226, .0052], [.0210, .0060], [.0196, .0052]], n(44)), ...c), at(latheX([[0, .0205], [.0050, .0205], [.0058, .0190], [.0058, .0165], [0, .0165]], n(24)), ...c)]; // seat ring and the pin's holder, joined by a bridge
    v.push(at(strap([[.0045, .0212, 0], [.0204, .0186, 0], [.0204, -.0186, 0], [.0045, -.0212, 0]], .0092, [0, 0, 1], { t: .0014, R: .0060, bead: .0009 }), ...c)); for (const a of [0, Math.PI]) v.push(at(rb(.0190, .0014, .0060, .0004), c[0] - .0060, c[1], c[2] + Math.cos(a) * .0212, Math.PI / 2, 0, 0)); v.push(at(latheX([[.0150, -.0162], [.0214, -.0162], [.0214, -.0150], [.0150, -.0150]], n(36)), ...c)); add('thermostat-core', 'k_alu', merge(v));
    const coil = (r, x0, x1, t, w) => { const p = [], N = low ? 40 : 84; for (let i = 0; i <= N; i++) { const a = i / N * TAU * t; p.push([lerp(x0, x1, i / N), Math.sin(a) * r, Math.cos(a) * r]); } return at(pipe(route(p, 0), w, { rad: low ? 4 : 7 }), ...c); }; add('thermostat-core', 'k_steel', merge([coil(.0165, .0002, -.0145, 4.2, .00095), coil(.0058, .0060, .0150, 3.2, .0006)])); }

  /* ---- coolant temperature sensor, screwed into the outlet ---- */
  { const p = [TH.c[0] + .008, TH.c[1] + .017, TH.c[2] - .022], d = [-.05, .42, -.90], M = seatM(p, d); add('temp-sensor', 'k_pin', tr(merge([latheX([[0, -.022], [.0018, -.022], [.0024, -.020], [.0024, -.008], [.0036, -.007], [.0036, 0]], n(18)), at(cylX(.0072, .0055, 6), .0030, 0, 0), at(cylX(.0082, .0010, n(22)), .0000, 0, 0)]), M)); const pg = plug(.0125, .0105, .021); add('temp-sensor', 'k_poly', tr(merge([latheX([[0, .005], [.0056, .005], [.0056, .0125], [.0044, .0135], [0, .0135]], n(20)), at(pg.body.clone().rotateY(Math.PI), .0125, 0, 0)]), M)); add('temp-sensor', 'k_blue', tr(at(pg.lock.clone().rotateY(Math.PI), .0125, 0, 0), M)); }

  /* ---- cabin heater: a small core behind the centre of the dashboard ---- */
  { const P = HEAT, c = core(P.w, P.rows, P.p, P.D, { t: .0016 }), M = new THREE.Matrix4().makeRotationZ(P.tilt).setPosition(P.x, P.y, P.z), T = tank(c.H + .008, .036, .020, { ribs: n(9), tabs: n(14) }), put = (m, g) => add('heater-matrix', m, tr(merge(g), M)); put('k_fins', [c.fins]); add('heater-matrix', 'k_tube', tr(c.tubes, M)); put('k_alu', [at(T.metal, 0, 0, P.w / 2 + .002), at(T.metal, 0, 0, -P.w / 2 - .002, 0, Math.PI, 0), at(channel(P.w, P.D, .0055, 4), 0, c.H / 2, 0), at(channel(P.w, P.D, .0055, 4), 0, -c.H / 2, 0, Math.PI, 0, 0)]); const z = -P.w / 2 - .012; put('k_poly', [at(T.plastic, 0, 0, P.w / 2 + .002), at(T.plastic, 0, 0, -P.w / 2 - .002, 0, Math.PI, 0), ...[.034, -.034].map(y => at(latheX([[.0125, .014], [.0125, .026], [.0105, .028], [.0086, .028]], n(22)), 0, y, z))]); put('k_rubber', [at(rb(.040, .010, P.w * .92, .002), 0, c.H / 2 + .012, 0), at(rb(.040, .010, P.w * .92, .002), 0, -c.H / 2 - .012, 0)]); }
}
export const HEAT = { x: .800, y: .585, z: .010, w: .176, rows: 15, p: .0088, D: .030, tilt: .16 }, heatP = (y, x = .026) => new THREE.Vector3(x, y, -HEAT.w / 2 - .012).applyMatrix4(new THREE.Matrix4().makeRotationZ(HEAT.tilt).setPosition(HEAT.x, HEAT.y, HEAT.z)).toArray();

/* ================= hoses =================
   Every line is a list of corner points with bend radii. The lessons run their flow through the same centre lines. */
export const TO = [PACK.tankE.x, PACK.tankE.y - PACK.tankE.r * .80, PACK.tankE.z - PACK.tankE.r * .42], TC = PACK.tankC;
const AY = PACK.aux.w / 2 + .015, A = (s, y) => auxP(s, -.044, y, -s * .046), Ad = s => { const v = new THREE.Vector3(-1, 0, 0).transformDirection(auxM(s)).toArray(); return v; };
const PC = PUMPS['pump-charge'], PT = PUMPS['pump-turbo'], PH = PUMPS['pump-heater'];
/* ends on the engine, read off s58.js: change these if the engine moves */
export const PORT = { coolIn: [1.097, .517, -.237], coolOut: [1.097, .569, -.293], coolDir: [-1, 0, 0], turbo: [[1.544, .477], [1.271, .477]], turboZ: .196 };
const line = (part, r, pts, o = {}) => { const c = route(pts, o.R || .032, 1); return { part, r, pts0: pts, c, ...o }; };
export const lineAt = (L, s) => along(L.c, s).p;
const E = 'hoses-engine', X = 'hoses-charge', T = 'hoses-turbo', H = 'hoses-heater';
export const LINES = {
  /* hot circuit */
  hot: line(E, .0190, [TH.hotP.map((v, i) => i ? v : v - .024), [1.814, .5440, .150], [1.828, .5450, -.215], [1.862, .628, -.325], [1.944, .628, -.325]], { R: .050, a: 'band', b: 'quick' }),
  cold: line(E, .0190, [[1.944, .330, -.325], [1.866, .330, -.325], [1.826, .330, -.225], [1.826, .330, .110], [1.800, .420, .235], off(TH.coldP, TH.cold, .030), off(TH.coldP, TH.cold, -.024)], { R: .048, a: 'quick', b: 'band' }),
  auxHot: line(E, .0108, [[1.956, .530, -.325], [1.916, .530, -.325], [1.900, .470, -.400], off(A(-1, AY), Ad(-1), .040), off(A(-1, AY), Ad(-1), .002)], { a: 'quick', b: 'quick', R: .026 }),
  auxCold: line(E, .0108, [off(A(-1, -AY), Ad(-1), .002), off(A(-1, -AY), Ad(-1), .044), [1.892, .290, -.402], [1.902, .415, -.336], [1.956, .415, -.325]], { a: 'quick', b: 'quick', R: .026 }),
  tankDown: line(E, .0120, [off(TO, TANKD, .012), off(TO, TANKD, .060), [1.560, .534, -.404], [1.640, .476, -.420], [1.836, .444, -.384], [1.884, .346, -.328]], { a: 'band', b: 'none', R: .050 }),
  vent: line(E, .0050, [[1.962, .668, -.325], [1.905, .678, -.322], [1.700, .706, -.330], [1.660, .796, -.322], [1.6135, .7900, -.322]], { a: 'ring', b: 'ring', R: .022, mat: 'k_rubber' }),
  /* charge-air circuit */
  ltCold: line(X, .0130, [[2.042, .418, .345], [2.042, .418, .394], [1.965, .414, .394], [1.892, .392, .384], [1.866, .290, .300], [1.864, .286, -.215], [1.820, .290, -.318], [1.795, PC.in[1], PC.in[2]], off(PC.in, PC.d, -.012)], { a: 'quick', b: 'band', R: .042 }),
  ltFeed: line(X, .0130, [off(PC.out, PC.dir, -.012), off(PC.out, PC.dir, .034), [1.660, .518, -.338], [1.150, .518, -.328], [1.064, .517, -.312], off(PORT.coolIn, PORT.coolDir, .032), off(PORT.coolIn, PORT.coolDir, .004)], { a: 'band', b: 'quick', R: .042 }),
  ltHot: line(X, .0130, [off(PORT.coolOut, PORT.coolDir, .004), off(PORT.coolOut, PORT.coolDir, .036), [1.066, .576, -.342], [1.160, .584, -.343], [1.690, .590, -.342], [1.762, .632, -.322], [1.800, .688, -.262], [1.868, .691, -.190], [1.868, .691, .290], [1.905, .646, .384], [1.965, .640, .394], [2.042, .640, .394], [2.042, .640, .345]], { a: 'quick', b: 'quick', R: .052 }),
  outHot: line(X, .0108, [[1.944, .640, .394], [1.922, .560, .420], off(A(1, AY), Ad(1), .040), off(A(1, AY), Ad(1), .002)], { a: 'none', b: 'quick', R: .026 }),
  outCold: line(X, .0108, [off(A(1, -AY), Ad(1), .002), off(A(1, -AY), Ad(1), .044), [1.900, .270, .410], [1.905, .398, .386]], { a: 'quick', b: 'none', R: .026 }),
  tankLT: line(X, .0106, [[1.604, .642, .296], [1.604, .628, .297], [1.655, .625, .262], [1.740, .580, .262], [1.830, .480, .340], [1.905, .400, .388]], { a: 'band', b: 'none', R: .055 }),
  ventLT: line(X, .0050, [[1.650, .7450, .302], [1.690, .748, .300], [1.730, .702, .270], [1.868, .691, .210]], { a: 'ring', b: 'none', R: .018, mat: 'k_rubber' }),
  /* turbo circuit */
  tcIn: line(T, .0098, [[1.694, .432, .163], [1.728, .398, .170], [1.758, .372, .186], off(PT.in, PT.d, -.010)], { a: 'ring', b: 'ring', R: .020 }),
  tcFeed: line(T, .0088, [off(PT.out, PT.dir, -.010), off(PT.out, PT.dir, .024), [1.712, .424, .214], [1.644, .424, .212], [1.584, .462, .1702], [1.500, .462, .1692], [1.300, .462, .163], [1.271, .462, .163], [1.271, .4675, .200]], { a: 'ring', b: 'none', R: .020, metal: [.13, 9] }),
  tcFeed1: line(T, .0070, [[1.544, .462, .169], [1.544, .4675, .200]], { a: 'none', b: 'none', metal: [0, 9] }),
  tcBack: line(T, .0088, [[1.271, .4865, .200], [1.271, .494, .162], [1.300, .494, .160], [1.588, .494, .172], [1.634, .494, .186], [1.690, .494, .192], [1.722, .465, .188], [1.734, .391, .171]], { a: 'none', b: 'none', R: .020, metal: [0, .47] }),
  tcBack1: line(T, .0070, [[1.544, .4865, .200], [1.544, .494, .169]], { a: 'none', b: 'none', metal: [0, 9] }),
  /* cabin heater */
  heatFeed: line(H, .0102, [[1.824, .5447, -.104], [1.829, .490, -.150], [1.810, .420, -.330], [1.730, .408, -.388], [1.180, .408, -.388], [1.120, PH.in[1], PH.in[2]], off(PH.in, PH.d, -.010)], { a: 'none', b: 'ring', R: .045 }),
  heatIn: line(H, .0102, [off(PH.out, PH.dir, -.010), off(PH.out, PH.dir, .022), [.960, .400, -.300], [.905, .440, -.250], [.875, .600, -.150], off(heatP(.034), [.98, .16, 0], .030), heatP(.034)], { a: 'ring', b: 'none', R: .036, metal: [.10, 9] }),
  heatBack: line(H, .0102, [heatP(-.034), off(heatP(-.034), [.98, .16, 0], .026), [.890, .420, -.225], [.960, .372, -.290], [1.120, .378, -.380], [1.180, .378, -.388], [1.790, .378, -.388], [1.842, .338, -.290]], { a: 'none', b: 'none', R: .045, metal: [0, .34] }),
};

function hoses({ add, n, low }) {
  const B = {}, put = (part, mat, g) => ((B[part] ||= {})[mat] ||= []).push(g), C = {};
  const crimp = r => latheX(low ? [[r, -.0100], [r * 1.22, -.0095], [r * 1.22, .0065], [r * .9, .0085]] : [[r, -.0100], [r * 1.22, -.0095], [r * 1.22, -.0062], [r * 1.12, -.0052], [r * 1.12, -.0040], [r * 1.22, -.0030], [r * 1.22, .0000], [r * 1.12, .0010], [r * 1.12, .0022], [r * 1.22, .0032], [r * 1.22, .0065], [r * .9, .0085]], n(22)), nut = r => merge([at(cylX(r * 1.62, .0100, 6), .0050, 0, 0), at(cylX(r * 1.75, .0022, n(20)), .0110, 0, 0), latheX([[r, .012], [r * 1.25, .012], [r * 1.15, .020], [r, .021]], n(20))]);
  for (const [k, L] of Object.entries(LINES)) {
    const c = C[k] = L.cl = low ? route(L.pts0, L.R || .032, .4) : L.c, r = L.r, len = c.len, P = L.part, rub = L.mat || 'k_hose', rad = low ? r > .015 ? 11 : r > .009 ? 8 : 6 : n(r > .015 ? 22 : r > .009 ? 16 : 11), prof = [[0, r]], m = L.metal, oil = /^lines/.test(P); L.rad = rad; // the lessons paint their flow on exactly this skin
    if (L.a === 'band' || L.a === 'ring') prof.splice(0, 1, [0, r * 1.09], [.020, r * 1.09], [.027, r]); if (L.b === 'band' || L.b === 'ring') prof.push([len - .027, r], [len - .020, r * 1.09], [len, r * 1.09]); else prof.push([len, r]);
    if (m) { const a = Math.max(0, m[0]), b = m[1] < 0 ? len + m[1] : Math.min(len, m[1]), cut = (u, v) => { const pts = [along(c, u).p]; c.S.forEach((s, i) => { if (s > u + .001 && s < v - .001) pts.push(c.P[i]); }); pts.push(along(c, v).p); return route(pts.map(p => p.toArray()), .004, .4); }, j = (s, f) => put(P, 'k_steel', on(f ? crimp(r * 1.02).rotateY(Math.PI) : crimp(r * 1.02), c, s));
      put(P, 'k_tube', pipe(cut(a, b), r * .84, { rad })); if (a > .01) { put(P, rub, pipe(cut(0, a + .008), r * 1.02, { rad, cap: true })); j(a, 0); } if (b < len - .01) { put(P, rub, pipe(cut(b - .008, len), r * 1.02, { rad, cap: true })); j(b, 1); } }
    else put(P, rub, pipe(c, prof, { rad, cap: true, uv: 1 }));
    for (const [e, s] of [[L.a, 0], [L.b, 1]]) { const d = s ? len : 0, dir = s ? -1 : 1, q = x => d + dir * x; if (e === 'band') put(P, 'k_steel', on(band(r * 1.09, r > .015 ? .0100 : .0080, n(34)), c, q(.0105), s ? 2.2 : .8)); else if (e === 'ring') put(P, 'k_steel', on(ring(r * 1.09, .0055, n(24)), c, q(.0085), 1.2)); else if (e === 'nut') { const a = along(c, d), t = s ? a.t.clone().negate() : a.t; put(P, 'k_alu', seat(nut(r), a.p, t)); }
      else if (e === 'quick') { const a = along(c, q(.001)), l = r > .015 ? .036 : .029, Q = quick(r, l, n(28)), t = s ? a.t.clone().negate() : a.t, o = t.clone().multiplyScalar(l * .83).toArray(), k = t.clone().negate(); put(P, 'k_polyg', seat(Q.body, a.p, k).translate(...o)); put(P, 'k_steel', seat(Q.wire, a.p, k).translate(...o)); } }
  }
  /* moulded branches where one line joins another */
  for (const [host, guest, end] of JOINS) { const h = C[host], g = C[guest], e = along(g, end ? g.len : 0), a = along(g, end ? g.len - .03 : .03); let s = 0, bd = 9; for (let t = 0; t <= h.len; t += .002) { const d = along(h, t).p.distanceTo(e.p); if (d < bd) { bd = d; s = t; } } const t = tee(h, s, LINES[host].r * 1.03, a.p.clone().sub(along(h, s).p).toArray(), LINES[guest].r * 1.02, .012); put(LINES[guest].part, LINES[guest].metal && !(LINES[host].metal?.[0] > s) ? 'k_tube' : 'k_polyg', t.g); }
  /* holders: a ring round each line and a web between neighbours */
  for (const [part, names, x, foot] of HOLD) { const w = .0085, mat = 'k_polyg', Q = names.map(k => { const c = C[k]; let s = 0, bd = 9; for (let i = 0; i < c.S.length - 1; i++) { const a = c.P[i].x, b = c.P[i + 1].x; if ((a - x) * (b - x) <= 0 && Math.abs(a - b) > .004) { s = c.S[i] + (c.S[i + 1] - c.S[i]) * (x - a) / (b - a); bd = 0; } } return bd ? null : { ...along(c, s), r: LINES[k].r * (LINES[k].metal ? .86 : 1) }; }).filter(Boolean);
    Q.forEach((q, i) => { put(part, mat, seat(latheX([[q.r, -w / 2], [q.r + .0026, -w / 2], [q.r + .0026, w / 2], [q.r, w / 2], [q.r, -w / 2]], n(24)), q.p, q.t)); const nx = Q[i + 1]; if (nx) { const d = nx.p.clone().sub(q.p), l = d.length() - q.r - nx.r - .003, m = q.p.clone().add(d.clone().normalize().multiplyScalar(q.r + .0015 + l / 2)); if (l > .001) put(part, mat, merge([rb(l, .0030, w * .9, .0008), rb(l, .0085, .0024, .0008)]).applyMatrix4(seatM(m.toArray(), d.toArray(), q.t.toArray()))); } });
    if (foot && Q.length) { const q = Q[Q.length - 1], f = new THREE.Vector3(...foot), d = f.clone().normalize(), a = q.p.clone().addScaledVector(d, q.r + .001), b = q.p.clone().add(f), wd = Math.abs(q.t.x) > .7 ? [1, 0, 0] : [0, 0, 1]; put(part, 'k_zinc', strap([a.toArray(), b.toArray(), [b.x, b.y - .004, b.z + (f.z < 0 ? -.022 : .022)]], .013, wd, { bead: .001 })); put(part, 'k_steel', at(hexb(.0038, .004, n(12)), b.x, b.y, b.z + (f.z < 0 ? -.014 : .014), 0, 0, Math.PI / 2)); } }
  for (const [p, o] of Object.entries(B)) for (const [m, g] of Object.entries(o)) add(p, m, merge(g));
}
const JOINS = [['cold', 'heatBack', 1], ['cold', 'tankDown', 1], ['hot', 'heatFeed', 0], ['ltCold', 'tankLT', 1], ['ltCold', 'outCold', 1], ['ltHot', 'outHot', 0], ['ltHot', 'ventLT', 1], ['tcIn', 'tcBack', 1], ['tcFeed', 'tcFeed1', 0], ['tcBack', 'tcBack1', 1]];
/* [part, lines from top to bottom, at x, foot from the last one] */
const HOLD = [['hoses-charge', ['ltHot', 'ltFeed'], 1.600, null], ['hoses-charge', ['ltHot', 'ltFeed'], 1.240, null], ['hoses-heater', ['heatFeed', 'heatBack'], 1.600, [0, -.030, -.012]], ['hoses-heater', ['heatFeed', 'heatBack'], 1.260, [0, -.030, -.012]], ['hoses-turbo', ['tcBack', 'tcFeed'], 1.600, null], ['hoses-turbo', ['tcBack', 'tcFeed'], 1.400, [0, -.020, -.006]], ['hoses-turbo', ['tcBack', 'tcFeed'], 1.320, null],
  ['lines-trans', ['transA', 'transB'], 1.660, [0, -.026, -.010]], ['lines-trans', ['transA', 'transB'], 1.250, [0, -.026, -.010]], ['lines-oil', ['oilL', 'oilR'], 1.760, null]];

/* ================= oil side: thermostat blocks ================= */
/* The filter module of s58.js says where the oil leaves the engine; without it the block sits at the front corner. */
const FM = S58.FILTER, FP = FM && [[FM.x + .0423, FM.y - .0265, FM.z - .0830], [FM.x + .0709, FM.y - .0005, FM.z - .0830]];
export const OT = { c: FM ? [FM.x + .0566, FM.y - .0135, FM.z - .0930] : [1.640, .418, -.224], core: FM && [FM.x + .0560, FM.y - .0140, FM.z - .0240] }, TT = { c: [1.055, .372, -.215] };
/** the oil filter: which part it belongs to and a point on it */
export const FILT = FM ? { id: 'oil-filter', p: [FM.x, FM.y + FM.dir[1] * FM.len, FM.z + FM.dir[2] * FM.len] } : { id: 'oil-pump', p: [1.632, .392, -.165] };
function oilBlocks({ add, n, low }) {
  if (FM) { /* connector block bolted over the two ports of the filter module, wax element inside the module's own bore */
    const c = OT.c, t = Math.atan2(FP[1][1] - FP[0][1], FP[1][0] - FP[0][0]), L = Math.hypot(FP[1][1] - FP[0][1], FP[1][0] - FP[0][0]), g = [at(rb(L + .030, .0300, .0150, .005), 0, 0, 0), at(rb(L + .012, .0130, .0050, .002), 0, 0, -.0090)]; for (const s of [1, -1]) g.push(at(cylZ(.0128, .0060, n(28)), s * L / 2, 0, -.0095), at(cylZ(.0062, .0190, n(18)), 0, s * .0185, .0010), at(rb(.0100, .0110, .0120, .002), 0, s * .0130, .0005));
    add('oil-thermostat', 'k_cast', at(at(merge(g), 0, 0, 0, 0, 0, t), ...c)); add('oil-thermostat', 'k_steel', at(at(merge([1, -1].map(s => at(hexb(.0046, .0050, n(16)), 0, s * .0185, -.0085, 0, Math.PI / 2, 0))), 0, 0, 0, 0, 0, t), ...c));
    add('oil-thermostat', 'k_wax', at(latheX([[0, .0200], [.0042, .0200], [.0042, .0120], [.0074, .0110], [.0074, -.0080], [.0032, -.0090], [.0032, -.0200], [0, -.0200]], n(28)), ...OT.core));
  } else { const c = OT.c, g = [at(rb(.052, .056, .036, .006), 0, 0, 0), at(rb(.060, .040, .012, .003), 0, .004, .020), at(latheX([[0, .044], [.0100, .044], [.0118, .041], [.0118, .026], [.0140, .025], [.0140, .020]], n(30)), 0, .012, -.002, 0, 0, 0)]; for (const x of [-.022, .022]) g.push(at(cylX(.0075, .010, n(18)), x, .019, .012, 0, Math.PI / 2, 0)); for (const y of [-.016, -.004, .008]) g.push(at(rb(.046, .0024, .0060, .0005), 0, y, -.0190)); for (const x of [-.013, .013]) g.push(at(cyl(.0115, .016, n(24)), x, -.032, -.002), at(cyl(.0095, .022, n(24)), x, -.036, -.002));
    add('oil-thermostat', 'k_cast', at(merge(g), ...c)); add('oil-thermostat', 'k_steel', at(merge([at(hexb(.0090, .005, n(18)), .043, .012, -.002), ...[-.022, .022].map(x => at(hexb(.0042, .005, n(14)), x, .019, .004, 0, Math.PI / 2, 0))]), ...c));
    const cut = []; cut.push(at(latheX([[0, .018], [.0040, .018], [.0040, .010], [.0068, .009], [.0068, -.008], [.0030, -.009], [.0030, -.020], [0, -.020]], n(24)), c[0], c[1] + .012, c[2] - .002)); add('oil-thermostat', 'k_wax', merge(cut)); }
  { const c = TT.c, g = [at(rb(.052, .044, .030, .005), 0, 0, 0), at(latheX([[0, .038], [.0095, .038], [.0112, .035], [.0112, .024]], n(28)), 0, .008, 0, 0, Math.PI, 0)]; for (const y of [.009, -.009]) g.push(at(cylX(.0095, .012, n(22)), .030, y, -.001)); for (const x of [-.016, .016]) g.push(at(rb(.012, .062, .010, .002), x, 0, .012)); const st = [.009, -.009].map(y => seat(latheX([[.0100, 0], [.0100, .010], [.0070, .011], [.0070, .062], [.0098, .063], [.0098, .072]], n(20)), [-.012 + y * .6, y, .012], [0, 0, 1])); add('trans-thermostat', 'k_tube', at(merge(st), ...c)); for (const z of [-.0155]) for (const y of range(-.014, .0141, .007)) g.push(at(rb(.044, .0022, .0030, .0005), 0, y, z)); add('trans-thermostat', 'k_cast', at(merge(g), ...c)); add('trans-thermostat', 'k_steel', at(merge([...[-.016, .016].flatMap(x => [.026, -.026].map(y => at(hexb(.0038, .004, n(12)), x, y, .006, 0, Math.PI / 2, 0))), at(hexb(.0080, .0045, n(16)), -.037, .008, 0, 0, Math.PI, 0)]), ...c)); }
}
Object.assign(LINES, {
  ...(FM ? {
    oilL: line('lines-oil', .0088, [[1.9235, .243, -.262], [1.9235, .2595, -.262, .012], [1.880, .2595, -.258], [1.780, .2620, -.251], [1.706, .2910, -.270], [1.365, .2910, -.270], [1.332, .2920, -.238], [FP[1][0], .3080, -.238], [FP[1][0], FP[1][1], -.238], [FP[1][0], FP[1][1], FP[1][2] - .0225]], { a: 'nut', b: 'nut', R: .020, metal: [.17, -.055] }),
    oilR: line('lines-oil', .0088, [[1.9235, .243, .262], [1.9235, .2595, .262, .012], [1.892, .2595, .235], [1.888, .2595, -.150], [1.780, .2580, -.212], [1.690, .2690, -.262], [1.345, .2690, -.262], [1.305, .2720, -.236], [FP[0][0], .2900, -.236], [FP[0][0], FP[0][1], -.236], [FP[0][0], FP[0][1], FP[0][2] - .0225]], { a: 'nut', b: 'nut', R: .020, metal: [.17, -.055] }),
  } : {
    oilL: line('lines-oil', .0088, [[1.9235, .243, -.262], [1.9235, .2595, -.262, .012], [1.880, .2595, -.258], [1.780, .2600, -.248], [1.650, .2640, -.248], [1.627, .296, -.238], [1.627, .388, -.226]], { a: 'nut', b: 'nut', R: .026, metal: [.17, -.055] }),
    oilR: line('lines-oil', .0088, [[1.9235, .243, .262], [1.9235, .2595, .262, .012], [1.892, .2595, .235], [1.888, .2595, -.150], [1.780, .2600, -.224], [1.680, .2640, -.224], [1.653, .300, -.226], [1.653, .388, -.226]], { a: 'nut', b: 'nut', R: .026, metal: [.17, -.055] }),
  }),
  transA: line('lines-trans', .0074, [[2.058, .3355, -.280], [2.058, .3355, -.306], [2.056, .2500, -.308], [1.940, .2480, -.306], [1.850, .2460, -.292], [1.800, .2500, -.286], [1.735, .3260, -.266], [1.180, .3310, -.258], [1.120, .3810, -.217], [1.086, .3810, -.216]], { a: 'nut', b: 'nut', R: .030, metal: [.17, -.075] }),
  transB: line('lines-trans', .0074, [[2.044, .2995, -.280], [2.044, .2995, -.288], [2.040, .2480, -.286], [1.930, .2450, -.284], [1.850, .2420, -.272], [1.790, .2450, -.269], [1.725, .3090, -.264], [1.180, .3140, -.258], [1.120, .3630, -.217], [1.086, .3630, -.216]], { a: 'nut', b: 'nut', R: .030, metal: [.17, -.075] }),
});
