// Flanks and greenhouse: fenders, doors, quarters' lower edge, sills, glass, roof, mirrors.
import * as THREE from 'three';
import { Grid, Builder, curve, poly, spl, rpoly, lerp, clamp, sstep, TAU, range, merge, at, box, cylZ, latheZ, sph, torus, ribbon, oval, extrude, mirrorZ, above, rightOf } from '../kernel.js';
import { DIM, UE, roof, uOfA, aX, uAtX, S, SN, S0, G0, PA, PX, GX, AY, NH, IN, dRoof, uvG, beltY, DLO, hood, wrap, arcOf } from './shape.js';
import { place, sheet, duct, sensorGeo, mir2, recess, usBetween, aFront, aRear, GAP, NOSE, bfSeam, lampCut, cowlX } from './front.js';
import { O } from './outlines.js';

export const sFD = rightOf([.20, .50, .56, .62, .675, .703, .731, .758, .786, .813, .839, .864, .890, .916, .95], [.752, .757, .7585, .760, .7605, .7600, .7575, .7535, .749, .744, .738, .728, .7125, .688, .640]);
export const sDD = rightOf([.20, .371, .453, .537, .62, .661, .702, .743, .783, .823, .864, .904, .94, .970, 1.02], [-.3095, -.3105, -.3115, -.3095, -.3085, -.3105, -.316, -.325, -.336, -.346, -.355, -.365, -.373, -.377, -.380]);
export const sDQ = rightOf([.30, .330, .366, .420, .478, .540, .605, .670, .738, .806, .874, .942, 1.003, 1.03], [-.86, -.915, -.957, -.998, -1.040, -1.082, -1.126, -1.171, -1.217, -1.264, -1.312, -1.358, -1.396, -1.415]);
export const sillY = curve([-1.10, -.95, -.86, -.65, -.3, .07, .5, .95, 1.08], [.368, .364, .326, .306, .296, .286, .275, .262, .258]);
export const sillB = curve([-1.10, -.9, -.5, 0, .5, 1.08], [.262, .258, .250, .242, .236, .230]);

/* thin dark line drawn on the skin: flaps, covers */
export const groove = (pts, w = .0017, closed = true) => ribbon(pts, pts.map(p => p.n), [[.0005, -w / 2], [.0005, w / 2], [-.003, w / 2], [-.003, -w / 2]], closed);

export function buildSides(ctx) {
  const { add, side, q, gF, gM, gR, trim, pan, step, badges: BD } = ctx, HS = p => NOSE.hoodSeam(p.a, p.y);
  /* ---- fender + side gill ---- */
  const gillP = rpoly(AY('gill').map(p => [p[0], p[1]]), .008, 4), gill = poly(gillP), gx = O.gill;
  const fender = p => Math.min(sFD(p.x, p.y) - GAP, -HS(p) - GAP, -aFront(p), p.x > 1.54 ? (p.x < 1.90 ? bfSeam(p.x, p.y) - GAP : -1) : 9, -lampCut(p.a, p.y), p.y - (p.x > 1.03 && p.x < 1.09 ? sillY(p.x) + GAP : p.x < 1.09 ? sillY(p.x) + GAP : 0));
  side('fender', 'paint', pan(new Builder(), [gF, gM], p => Math.min(fender(p), -gill(p.a, p.y)), { flange: .024 }).geo());
  { const ay = (x, y) => [aX(x), y]; side('gill', 'gloss', duct(gillP, -.0012, .030, { surf: (a, y) => PA(a, y) }));
    side('gill', 'black', trim(recess(usBetween(1.90, 2.15, .01), range(1, 12, .2), .028), p => gill(p.a, p.y) + .003, { flange: 0, K: 2 }).geo());
    const gM2 = new Grid(usBetween(1.90, 2.15, .004), wrap.sampleV(12, .004, 3, 10.4), (u, v, o) => wrap.eval(u, v, o), { flip: true, arc: arcOf });
    side('gill', 'gloss', trim(gM2, p => { const d = gill(p.a, p.y); return Math.min(d + .0010, .0052 - d); }, { offset: .0036, flange: .012, round: 1.2 }).geo());   // raised rim
    for (const k of ['finA', 'finB']) { const [p0, p1] = O[k], pts = []; for (let i = 0; i <= 12; i++) { const t = lerp(-.02, 1.0, i / 12), p = PA(lerp(p0[0], p1[0], t), lerp(p0[1], p1[1], t), -.0005 + .0050 * Math.sin(clamp(t) * Math.PI)); pts.push(p); } side('gill', 'satin', ribbon(pts, pts.map(p => p.n), [[.0010, -.0036], [.0022, -.0010], [.0014, .0030], [-.004, .0052], [-.028, .0052], [-.028, -.0036]])); }
    const c = O.gillLogo[0], s = PA(c[0], c[1] - .001, -.0085), bk = BD.letters(.034, .0155, .002, 4); add('gill.R', 'badgeM', place(bk, s, s.n)); add('gill.L', 'badgeM', place(bk.clone(), [s[0], s[1], -s[2]], [s.n[0], s.n[1], -s.n[2]])); }

  /* ---- doors ---- */
  const up = p => beltY(p.x) - .002 - p.y, HF = [-.176, .8400, .108, .0480, -.045], HR = [-1.130, .8890, .108, .0480, -.045]; // handle: x, y, bowl radii, slope
  const bowl = ([hx, hy, rx, ry, k]) => p => { const X = (p.x - hx) / rx, Y = (p.y - hy - (p.x - hx) * k) / ry; const d = Math.abs(X) ** 2.3 + Math.abs(Y) ** 2.3; return (1 - d ** (1 / 2.3)) * ry; };
  const bF = bowl(HF), bR = bowl(HR), low = p => p.y - sillY(p.x) - GAP;
  const dF = p => Math.min(-sFD(p.x, p.y) - GAP, sDD(p.x, p.y) - GAP, low(p), up(p)), dR = p => Math.min(-sDD(p.x, p.y) - GAP, sDQ(p.x, p.y) - GAP, low(p), up(p));
  side('door-front', 'paint', pan(new Builder(), [gM], p => Math.min(dF(p), -bF(p)), { flange: .024 }).geo()); side('door-rear', 'paint', pan(new Builder(), [gM], p => Math.min(dR(p), -bR(p), -aRear(p) - GAP), { flange: .024 }).geo());
  const inn = recess(usBetween(aX(.80), aX(-1.45), .03), range(1.2, 12, .4), .078); side('door-front', 'black', trim(inn, p => Math.min(dF(p) - .010), { flange: 0, K: 2 }).geo()); side('door-rear', 'black', trim(inn, p => Math.min(dR(p) - .010, -aRear(p) - .01), { flange: 0, K: 2 }).geo());
  for (const [part, H] of [['door-front', HF], ['door-rear', HR]]) { // scooped pocket with a floating pull bar
    const [hx, hy, rx, ry, k] = H, rows = [], N = 72; for (let i = 0; i <= 12; i++) { const r = 1 - i / 12, dep = .0245 * (1 - r ** 3.2); rows.push(Array.from({ length: N }, (_, j) => { const t = j / N * TAU, C = Math.cos(t), D = Math.sin(t), X = Math.sign(C) * Math.abs(C) ** .87 * rx * Math.max(r, .001), Y = Math.sign(D) * Math.abs(D) ** .87 * ry * Math.max(r, .001) + X * k, p = PX(hx + X, hy + Y); return [p[0] - p.n[0] * dep, p[1] - p.n[1] * dep, p[2] - p.n[2] * dep]; })); }
    side(part, 'paint', sheet(rows, { closed: true, flip: true }));
    const pts = [], M = 28; for (let i = 0; i <= M; i++) { const t = i / M * 2 - 1, X = t * (rx + .004), p = PX(hx + X, hy + X * k - .001, .0125 * (1 - Math.abs(t) ** 4) + .0008); pts.push(p); }
    const W = pts.map((p, i) => { const t = Math.abs(i / M * 2 - 1); return .0155 * (1 - .28 * t ** 3); }), prof = [[.0020, -1], [.0058, -.72], [.0072, 0], [.0062, .70], [.0024, 1], [-.0040, .92], [-.0075, 0], [-.0040, -.92]];
    const strip = prof.map(([n, b]) => pts.map((p, i) => { const h = n * (1 - .25 * Math.abs(i / M * 2 - 1) ** 4); return [p[0] + p.n[0] * h, p[1] + p.n[1] * h + b * W[i], p[2] + p.n[2] * h - b * W[i] * p.n[1]]; })); strip.push(strip[0]); side(part, 'paint', sheet(strip, { flip: true }));
    const kp = PX(hx + rx * .62, hy + rx * .62 * k, .0205); if (part === 'door-front') add('door-front.L', 'chrome', place(latheZ([[0, .0004], [.0052, .0004], [.0058, -.0006]], 28), [kp[0], kp[1], -kp[2]], [kp.n[0], kp.n[1], -kp.n[2]]));
  }

  /* ---- sill and sculpted skirt ---- */
  side('shell', 'paint', pan(new Builder(), [gM, gF], p => Math.min(sillY(p.x) - GAP - p.y, p.y - sillB(p.x), -aFront(p), -aRear(p), p.x + 1.30, 1.2 - p.x), { flange: .016 }).geo());
  { const X = range(1.052, -1.052, .02), zb = curve([-1.1, -.9, -.5, .4, .9, 1.1], [.900, .892, .884, .886, .892, .905]), o = curve([-1.06, -.98, -.85, -.5, 0, .6, .95, 1.06], [-.012, .012, .024, .022, .015, .010, .006, -.006]), yt = x => sillB(x) + .002, yb = curve([-1.06, -.9, -.5, .3, 1.06], [.166, .160, .158, .162, .172]);
    const L = (k, d) => X.map(x => [x, lerp(yt(x), yb(x), k), zb(x) + (typeof d === 'function' ? d(x) : d)]);
    side('skirt', 'gloss', merge([sheet([L(-.02, -.030), L(.10, -.034), L(.34, -.030), L(.52, x => -.022)], {}), sheet([L(.52, x => -.022), L(.66, x => -.010 + o(x) * .55), L(.80, x => o(x) * .96)], {}), sheet([L(.80, x => o(x) * .96), L(.86, x => o(x) + .001), L(.95, x => o(x)), L(1.0, x => o(x) - .004)], {}), sheet([L(1.0, x => o(x) - .004), L(1.03, -.06), L(1.0, -.22)], {})]));
    side('skirt', 'black', sheet([X.map(x => [x, sillB(x) + .010, zb(x) - .026]), X.map(x => [x, .185, zb(x) - .050]), X.map(x => [x, .170, zb(x) - .20])], {}));
    for (const x of [1.052, -1.052]) { const p = [[-.02, -.030], [.34, -.030], [.52, -.022], [.80, o(x) * .96], [.95, o(x)], [1, o(x) - .004], [1.0, -.2], [-.02, -.2]].map(([k, d]) => [-(zb(x) + d), lerp(yt(x), yb(x), k)]); const s = new THREE.ShapeGeometry(new THREE.Shape(p.map(c => new THREE.Vector2(...c)))); side('skirt', 'gloss', at(s.rotateY(Math.PI / 2), x, 0, 0)); } }

  /* ---- wheel-arch liners ---- */
  for (const [cx, cy, R] of [[DIM.xf, DIM.rf, DIM.arcF], [DIM.xr, DIM.rr, DIM.arcR]]) { const P = [.945, .900, .82, .56].map((z, i) => Array.from({ length: 49 }, (_, k) => { const t = lerp(-.36, Math.PI + .36, k / 48), r = R + [.004, .020, .026, .030][i]; return [cx + Math.cos(t) * r, Math.max(.205, cy + Math.sin(t) * r), Math.min(z, 9)]; })); side('shell', 'liner', sheet([P[1], P[2], P[3]], { flip: true }));
    /* inner wall behind the tyre, open in the middle for the hub and suspension arms */
    const W = [[R + .030, .600], [R + .012, .588], [R - .05, .584], [.235, .584], [.215, .570]].map(([r, z]) => Array.from({ length: 49 }, (_, k) => { const t = lerp(-.30, Math.PI + .30, k / 48); return [cx + Math.cos(t) * r, Math.max(.205, cy + Math.sin(t) * r), z]; })); side('shell', 'liner', sheet(W, { flip: true }));
    if (cx > 0) side('shell', 'liner', sheet([[R + .028, .659], [.352, .659], [.335, .652], [.330, .600]].map(([r, z]) => Array.from({ length: 33 }, (_, k) => { const t = lerp(.55, Math.PI - .55, k / 32); return [cx + Math.cos(t) * r, cy + Math.sin(t) * r, z]; })), { flip: true })); } // housing in front of the strut

  /* ================= greenhouse ================= */
  const gu = roof.sampleU(4.5, .0075 / q), gv = roof.sampleV(5, .0060 / q), gG = new Grid(gu, gv, (u, v, o) => roof.eval(u, v, o), { flip: true, mv1: true, sx: true }).displace(dRoof), M = .30, sym = (r, o) => trim(gG, r, o).mirror().geo();
  const vb = f => { const A = f.map(uvG).sort((a, b) => a[0] - b[0]); return curve(A.map(a => a[0]), A.map(a => a[1])); };
  const wsv = vb([[.686, .971, .707], [.586, 1.032, .684], [.484, 1.095, .660], [.379, 1.159, .634], [.271, 1.225, .608], [.161, 1.292, .581], [.106, 1.326, .568]]), rwv = vb([[-1.265, 1.326, .542], [-1.351, 1.292, .553], [-1.515, 1.225, .571], [-1.668, 1.159, .588], [-1.813, 1.095, .603], [-1.882, 1.065, .610]]);
  const uw = uvG([.106, 1.326, .568])[0], uw0 = uvG([.172, 1.347, 0])[0], ur = uvG([-1.262, 1.327, .540])[0], ur0 = uvG([-1.21, 1.345, 0])[0], ub = uvG([-1.888, 1.063, .614])[0], ub0 = uvG([-1.905, 1.062, 0])[0];
  const bow = (a, b) => p => lerp(b, a, clamp((8 - p.v) / 3) ** 2), eW = bow(uw, uw0), eR = bow(ur, ur0), eB = bow(ub, ub0), Mv = p => .115;
  const ws = p => Math.min((p.v - wsv(p.u)) * .13, (eW(p) - p.u) * M, p.x - cowlX(p.z) + .055 > 0 && p.u < 1.2 ? cowlX(p.z) + .055 - p.x : 9), rw = p => Math.min((p.v - rwv(Math.min(p.u, ub))) * .13, (p.u - eR(p)) * M, (eB(p) + .11 - p.u) * M), dv = 4.93;
  const rf = p => Math.min((p.v - dv) * .12, (p.u - eW(p)) * M - .004, (eR(p) - p.u) * M - .004);
  add('windshield', 'glass', sym(p => ws(p) - .003, { offset: -.0030, flange: .004 })); add('windshield', 'frit', sym(p => { const d = ws(p); return Math.min(d - .003, .022 + .035 * sstep(.75, .1, p.u) - d + (p.u > uw - .5 && Math.abs(p.z) < .10 ? .050 * sstep(.10, .07, Math.abs(p.z)) : 0)); }, { offset: -.0078, K: 2, flange: 0 }));
  add('windshield', 'rubber', sym(p => { const d = ws(p); return Math.min(d + .004, .0045 - d); }, { offset: -.0030, K: 2, flange: .006 }));
  add('rear-window', 'glassdark', sym(p => rw(p) - .003, { offset: -.0025, flange: .004 })); add('rear-window', 'frit', sym(p => { const d = rw(p); return Math.min(d - .003, .024 - d); }, { offset: -.0070, K: 2, flange: 0 })); add('rear-window', 'rubber', sym(p => { const d = rw(p); return Math.min(d + .004, .0045 - d); }, { offset: -.0030, K: 2, flange: .006 }));
  { const L = []; for (let i = 0; i < 13; i++) { const u = lerp(ur + .35, ub - .35, i / 12), pts = []; for (let v = 5.45; v <= 10.551; v += .15) { const V = v > 8 ? 16 - v : v, p = G0(u, V); pts.push([p[0] + .004, p[1] - .006, v > 8 ? -p[2] : p[2]]); } L.push(ribbon(pts, [-.35, .9, 0], [[0, -.0006], [0, .0006], [-.0004, .0006], [-.0004, -.0006]])); } add('rear-window', 'frit', merge(L)); }
  add('roof', 'carbon', sym(p => rf(p) - .0015, { flange: .012 }));
  add('roof', 'black', sym(p => Math.min(.006 - Math.abs((p.v - dv) * .12 + .0045), p.u - eW(p) + .01, eR(p) - p.u + .01), { offset: -.0075, flange: 0 }));
  { // shark-fin aerial: blunt tail, swept ridge, hollow flanks, on a rubber foot
    const x0 = -1.226, x1 = -1.034, top = x => { let b = 1e9, y = 0; for (let u = 6; u < 7.6; u += .02) { const p = G0(u, 8), d = Math.abs(p[0] - x); if (d < b) { b = d; y = p[1]; } } return y; }, yR = curve([x0 - .02, x0 + .05, x0 + .1, x0 + .15, x1 + .02], [top(x0 - .02), top(x0 + .05), top(x0 + .1), top(x0 + .15), top(x1 + .02)]);
    const hw = curve([0, .06, .2, .45, .7, .88, .97, 1], [.0165, .0215, .0245, .0225, .0165, .0092, .0040, .0008]), ht = curve([0, .05, .10, .22, .45, .7, .9, 1], [.012, .050, .0605, .0615, .052, .0325, .0120, .0020]), T = [...range(0, .12, .01), ...range(.135, 1, .022)], N = 22;
    const loft = (k, dy, h1) => { const rows = T.map(t => { const x = lerp(x0, x1, t) + (k - 1) * .02 * (t - .5), w = hw(t) * k, h = h1 ?? ht(t), y = yR(x) - .003 + dy; return Array.from({ length: 2 * N + 1 }, (_, i) => { const s = i / N - 1, a = Math.abs(s), e = 1 - a, sh = t < .1 ? (.1 - t) * .16 * e : 0; return [x + sh * (h1 ? 0 : 1), y + h * (e < .12 ? e / .12 * .16 : .16 + .84 * Math.sin((e - .12) / .88 * Math.PI / 2) ** .92), Math.sign(s) * (e < .12 ? w : lerp(.0022, w, (1 - (e - .12) / .88) ** 1.55))]; }); }); const cap = rows[0].map(p => [p[0] + .0005, lerp(p[1], rows[0][0][1], .98), p[2]]); return sheet([cap, ...rows], {}); };
    add('roof', 'gloss', loft(1, .0024)); add('roof', 'rubber', loft(1.05, 0, .0035)); }

  /* side glass, frames, body-colour pillars */
  const dl = poly(spl(DLO.slice(0, -1).concat([[-1.395, 1.004]]), 5, false)), belt = p => p.y - beltY(p.x), dlo = p => Math.min(dl(p.x, p.y), p.v < 4.8 ? 9 : -1);
  const bpR = rightOf([.95, .982, 1.16, 1.339, 1.40], [-.424, -.422, -.426, -.446, -.455]), bpF = rightOf([.95, .985, 1.164, 1.34, 1.40], [-.262, -.263, -.321, -.395, -.420]), qd = rightOf([.95, 1.008, 1.149, 1.29, 1.36], [-1.020, -1.035, -1.062, -1.106, -1.128]);
  const T = p => .0135 + .030 * sstep(-1.12, -1.45, p.x) * sstep(1.25, 1.10, p.y) + .006 * sstep(.05, .0, belt(p)), win = p => dlo(p) - T(p);
  side('shell', 'paint', trim(gG, p => Math.min(-dlo(p) - .0012, -(p.v - (p.x > -.2 ? wsv(p.u) : 9)) * .13 - .0045, p.u < eW(p) ? 9 : (dv - p.v) * .12 - .0105, p.u > eR(p) ? (rwv(p.u) - p.v) * .13 - .0045 : 9, p.x > .1 ? Math.max(p.y - lerp(.965, .93, sstep(.70, .64, p.x)), -1) : 9, p.x < -1.36 ? Math.min((p.v - vh(p.u)) * .1 + .0006, (9.46 - p.u) * .3) : 9, p.x < -1.36 ? 9 : p.y - beltY(p.x) + (p.x > -1.335 && p.x < .60 ? -.03 : .01), p.y - .90), { flange: .010 }).geo());
  side('door-front', 'glassdark2', trim(gG, p => Math.min(win(p) - .001, bpF(p.x, p.y) - .010, p.x < .52 ? 9 : .56 - p.x), { offset: -.0065, flange: .004 }).geo());
  side('door-rear', 'glassdark', trim(gG, p => Math.min(win(p) - .001, -bpR(p.x, p.y) - .010, qd(p.x, p.y) - .012), { offset: -.0065, flange: .004 }).geo()); side('door-rear', 'glassdark', trim(gG, p => Math.min(win(p) - .001, -qd(p.x, p.y) - .012), { offset: -.0065, flange: .004 }).geo());
  const frame = p => Math.min(dlo(p) - .0006, -win(p)), onF = p => p.x - (-.378 + .02 * (p.y - .97)), kF = p => p.x > -.6 ? onF(p) : -1;
  side('door-front', 'trimblack', trim(gG, p => Math.min(frame(p), onF(p) - .001), { offset: .0008, flange: .012 }).geo()); side('door-rear', 'trimblack', trim(gG, p => Math.min(frame(p), -onF(p) - .001), { offset: .0008, flange: .012 }).geo());
  side('door-front', 'gloss', trim(gG, p => Math.min(win(p) + .001, -bpF(p.x, p.y) + .010, onF(p) - .001), { offset: -.0006, flange: .010 }).geo()); side('door-rear', 'gloss', trim(gG, p => Math.min(win(p) + .001, bpR(p.x, p.y) + .010, -onF(p) - .001), { offset: -.0006, flange: .010 }).geo());
  side('door-rear', 'gloss', trim(gG, p => Math.min(win(p) + .001, .0125 - Math.abs(qd(p.x, p.y))), { offset: -.0012, flange: .010 }).geo()); side('door-front', 'gloss', trim(gG, p => Math.min(win(p) + .001, p.x - .545), { offset: -.0010, flange: .010 }).geo());
  /* belt moulding: a raised strip that swings with the doors */
  const mould = (x0, x1) => { const pts = []; for (let i = 0; i <= 40; i++) { const x = lerp(x0, x1, i / 40), p = PX(x, beltY(x) - .010), tk = .0075 * (sstep(.028, 0, x0 - x) * (x0 > 0) + sstep(.022, 0, x - x1) * (x1 < -1)); pts.push(Object.assign([p[0], beltY(x) + .0035, p[2] + .0035 - .002 - tk], { n: [0, .35, 1] })); } return ribbon(pts, pts.map(p => p.n), [[.0010, -.0085], [.0030, -.0055], [.0034, .0040], [.0008, .0078], [-.016, .0078], [-.016, -.0085]]); };
  side('door-front', 'trimblack', mould(.655, -.3755)); side('door-rear', 'trimblack', mould(-.3795, -1.392));
  /* pillars behind the glass */
  side('shell', 'black', ribbon([[-.345, .27, .765], [-.345, .6, .775], [-.350, .95, .762], [-.375, 1.10, .712], [-.400, 1.25, .648], [-.420, 1.345, .590]], [0, .1, 1], [[-.03, -.055], [-.03, .055], [.004, .042], [.004, -.042]]));
  { const P = []; for (let i = 0; i <= 30; i++) { const z = lerp(-.650, .650, i / 30), x = cowlX(Math.abs(z)); P.push([x, z]); } add('shell', 'black', sheet([P.map(([x, z]) => [x - .012, hood(x, Math.abs(z)) - .020, z]), P.map(([x, z]) => [x - .045, hood(x, Math.abs(z)) - .014, z]), P.map(([x, z]) => [x - .080, hood(x, Math.abs(z)) - .004, z]), P.map(([x, z]) => [x - .11, hood(x, Math.abs(z)) + .003, z])], { flip: true }));
    for (const [z0, z1, xo] of [[-.56, .02, .004], [.08, .58, .012]]) { const w = []; for (let i = 0; i <= 16; i++) { const t = i / 16, z = lerp(z0, z1, t), x = cowlX(Math.abs(z)) - .028 - xo * (1 - .5 * t), uv = uvG([x, .985, Math.abs(z)]), p = G0(uv[0], uv[1]); w.push([p[0] - .001, p[1] + .004, z]); } add('windshield', 'black', ribbon(w, [.5, .85, 0], [[.0035, -.002], [.004, .0015], [-.003, .0035], [-.003, -.0035]])); } } // wipers

  /* ---- mirrors: outlines traced from the front photograph, given depth and rolled edges ---- */
  { const xb = .474, xf = (z, y) => .588 - (z - .866) * .33 - 1.1 * (y - 1.045) ** 2, prof = [[0, .0045], [.015, .001], [.05, 0], [.55, 0], [.70, .0012], [.82, .0042], [.90, .0088], [.955, .0155], [.985, .0235], [1, .036]], dep = curve(prof.slice(2).map(p => p[1] + p[0] * 1e-4), prof.slice(2).map(p => p[0]));
    const cap = spl([[1.046, 1.0955], [1.042, 1.1065], [1.029, 1.1160], [1.007, 1.1206], [.964, 1.1218], [.925, 1.1186], [.897, 1.1092], [.8795, 1.0898], [.8665, 1.0650], [.8680, 1.0510], [.880, 1.0470], [.922, 1.0590], [.983, 1.0745], [1.028, 1.0880]], 6), body = spl([[1.0440, 1.0980], [1.0495, 1.0700], [1.0455, 1.0330], [1.0330, 1.0060], [1.0080, .9890], [.971, .9775], [.924, .9780], [.8950, .9880], [.8880, 1.010], [.8860, 1.0460], [.8900, 1.0680], [.930, 1.095], [.990, 1.106]], 6);
    /* rolled lip as rows along the outline, the face as a height field above the same distance function, so nothing pinches */
    const pil = (P, dx = 0, R0 = .021) => { const f = poly(P), n = P.length, nr = P.map((p, i) => { const a = P[(i - 1 + n) % n], b = P[(i + 1) % n], x = b[1] - a[1], y = a[0] - b[0], l = Math.hypot(x, y) || 1, s = f(p[0] + x / l * .002, p[1] + y / l * .002) > 0 ? 1 : -1; return [s * x / l, s * y / l]; }), roll = d => { const k = 1 - clamp(d / R0); return -.030 * (1 - Math.sqrt(Math.max(0, 1 - k ** 2.6))); }, X = (z, y, d) => xf(z, y) + dx + roll(d);
      const at2 = (d, x) => P.map((p, i) => { const z = p[0] + nr[i][0] * d, y = p[1] + nr[i][1] * d; return [x === null ? X(z, y, d) : x, y, z]; }), rows = [at2(.004, xb), at2(.0008, xb + .001), at2(0, xb + .004), P.map(p => [lerp(xb, X(p[0], p[1], 0), .6), p[1], p[0]])]; for (const d of [0, .0004, .0012, .0024, .0040, .0060, .0080]) rows.push(at2(d, null));
      const zs = P.map(p => p[0]), ys = P.map(p => p[1]), g = new Grid(range(Math.min(...zs), Math.max(...zs), .003), range(Math.min(...ys), Math.max(...ys), .003), (z, y, o) => { o[0] = X(z, y, Math.max(0, f(z, y))); o[1] = y; o[2] = z; }, { flip: false }); if (g.N[((g.nu >> 1) * g.nv + (g.nv >> 1)) * 3] < 0) { g.flip = true; g.normals(); }
      return merge([sheet(rows, { closed: true }), new Builder().trim(g, p => f(p.z, p.y) - .0078, { flange: 0 }).geo()]); };
    side('mirror', 'gloss', pil(body)); side('mirror', 'gloss', pil(cap, .0045, .013));
    const bs = poly(body), on = (z, y, h = 0) => { const k = 1 - clamp(bs(z, y) / .021); return [xf(z, y) - .030 * (1 - Math.sqrt(Math.max(0, 1 - k ** 2.6))) + h, y, z]; }, strip = (P, h) => { const n = 26, o = []; for (let i = 0; i <= n; i++) { const t = i / n * (P.length - 1), k = Math.min(P.length - 2, t | 0), f = t - k; o.push(on(lerp(P[k][0], P[k + 1][0], f), lerp(P[k][1], P[k + 1][1], f), h)); } return o; };
    const sl = spl([[1.0470, 1.0670], [1.030, 1.0570], [1.0100, 1.0475], [.987, 1.0385], [.963, 1.0310]], 6, false); side('mirror', 'mirrorlens', ribbon(strip(sl, .0004), [1, 0, .35], [[.0006, -.0042], [.0014, -.0020], [.0014, .0020], [.0006, .0042], [-.004, .0042], [-.004, -.0042]])); side('mirror', 'void', ribbon(strip([[1.0400, 1.0235], [1.012, 1.0085], [.990, 1.001], [.95, .9905], [.915, .9850]], .0002), [1, 0, .35], [[.0003, -.0006], [.0003, .0006], [-.003, .0006], [-.003, -.0006]]));
    const gl = new THREE.Shape(rpoly([[1.036, 1.098], [1.041, 1.040], [1.020, 1.004], [.975, .989], [.915, .991], [.899, 1.012], [.900, 1.070], [.935, 1.098], [.985, 1.106]], .012, 5).map(p => new THREE.Vector2(p[0], p[1]))), gg = new THREE.ShapeGeometry(gl).rotateY(-Math.PI / 2); side('mirror', 'mirrorglass', at(gg, xb - .0008, 0, 0)); side('mirror', 'black', at(extrude(body.map(p => [lerp(.967, p[0], .955), lerp(1.045, p[1], .955)]), .004, { bevel: .0006 }).rotateY(-Math.PI / 2), xb + .003, 0, 0));
    /* foot: one bladed stalk out of the sail panel, crisp upper edge, tucked under the housing */
    const Z = range(.770, .985, .012), f = k => curve([.770, .83, .88, .93, .985], k), xc = f([.572, .570, .560, .544, .528]), hw = f([.042, .045, .043, .040, .034]), yc = f([.9560, .9610, .9665, .9730, .9790]), hh = f([.0125, .0110, .0095, .0080, .0060]);
    side('mirror', 'gloss', sheet(Z.map(z => Array.from({ length: 33 }, (_, i) => { const t = i / 32 * TAU, c = Math.cos(t), s = Math.sin(t), e = v => Math.sign(v) * Math.abs(v) ** .62; return [xc(z) + e(c) * hw(z), yc(z) + e(s) * hh(z) + e(c) * hw(z) * .06, z]; })), {})); }
}
/* parameter curve where the C-pillar hands over to the quarter panel */
export const vh = curve([7.2, 7.6, 7.9, 8.2, 8.6, 9.0, 9.3, 9.46, 10], [1.0, 1.35, 1.75, 2.35, 3.25, 4.05, 4.52, 4.74, 5.0]);
