// How the S58 moves. Every moving part is placed from these relations, so what you see is the linkage and not a loop.
// Planes: x runs along the engine (nose +), y up, z to the right. "a" is the crank angle in degrees since cylinder 1 fired.
import * as THREE from 'three';
import { TAU, lerp, clamp } from '../kernel.js';
const D = Math.PI / 180;
export const ENG = { x0: 1.625, pitch: .091, crankY: .292, throw: .045, rod: .1511, comp: .0299, deck: .2262, bore: .042, order: [1, 5, 3, 6, 2, 4], phase: [0, 240, 120, 120, 240, 0] };
export const cylX0 = i => ENG.x0 - i * ENG.pitch, mainX = i => ENG.x0 + ENG.pitch / 2 - i * ENG.pitch;
export const TOP = ENG.crankY + ENG.deck, XF = cylX0(0) + .062, XB = cylX0(5) - .062;
/** crank angle of cylinder i (0-5) counted from its own firing stroke */
export const own = (a, i) => ((a - ENG.order.indexOf(i + 1) * 120) % 720 + 1440) % 720;

/* ---------- closed loop round pulleys: chain and belt ---------- */
// circles: c = [z, y], r, s = +1 wrapped on the inside of the loop, -1 pressed on from outside, N = teeth
export function loop(circles, pitch = 0) {
  const n = circles.length, nu = [], seg = [], mod = x => (x % TAU + TAU) % TAU;
  for (let i = 0; i < n; i++) { const A = circles[i], B = circles[(i + 1) % n], dx = B.c[0] - A.c[0], dy = B.c[1] - A.c[1]; nu.push(Math.atan2(dy, dx) + Math.acos(clamp((B.s * B.r - A.s * A.r) / Math.hypot(dx, dy), -1, 1))); }
  const pt = (C, v) => [C.c[0] - C.s * C.r * Math.cos(v), C.c[1] - C.s * C.r * Math.sin(v)]; let m = 0;
  for (let i = 0; i < n; i++) {
    const C = circles[i], vi = nu[(i - 1 + n) % n], vo = nu[i], f0 = vi + (C.s > 0 ? Math.PI : 0), df = C.s > 0 ? mod(vo - vi) : -mod(vi - vo), len = C.N ? Math.abs(df) / TAU * C.N * pitch : Math.abs(df) * C.r;
    C.in = m; C.f0 = f0; C.df = df; seg.push({ m, len, C, f0, df }); m += len; const p = pt(C, vo), q = pt(circles[(i + 1) % n], vo), l = Math.hypot(q[0] - p[0], q[1] - p[1]); seg.push({ m, len: l, p, q }); m += l;
  }
  const pos = t => { t = (t % m + m) % m; let i = seg.length - 1; while (i > 0 && seg[i].m > t) i--; const s = seg[i], k = s.len ? (t - s.m) / s.len : 0; if (s.p) return [lerp(s.p[0], s.q[0], k), lerp(s.p[1], s.q[1], k)]; const f = s.f0 + s.df * k; return [s.C.c[0] + s.C.r * Math.cos(f), s.C.c[1] + s.C.r * Math.sin(f)]; };
  return { len: m, seg, pos, circles };
}

/* ---------- valve gear, one side. [out, up]: distance outboard of the engine centreline, height over the deck ---------- */
export const VX = .0175, VA = .21, VU = [Math.sin(VA), Math.cos(VA)], VV = [Math.cos(VA), -Math.sin(VA)];
const add2 = (p, a, q, b = 0, r = [0, 0]) => [p[0] + a * q[0] + b * r[0], p[1] + a * q[1] + b * r[1]], sub = (a, b) => [a[0] - b[0], a[1] - b[1]], ang = v => Math.atan2(v[1], v[0]), len = v => Math.hypot(v[0], v[1]);
const seat = [.0185, .0035], tip = add2(seat, .104, VU);
export const VG = { seat, tip, len: .104, spring: add2(seat, .058, VU), springH: .040, arm: .018, reach: .036, rR: .0085, Rb: .0165, F: add2(tip, .018, VV, .0045, VU), H: add2(tip, .036, VV) };
VG.camE = add2(VG.F, VG.Rb + VG.rR, VU);
// VALVETRONIC: an intermediate lever hangs between the intake cam and the finger follower. P = its top roller, set by the eccentric shaft
export const VT = { D: .0670, mu0: .175, Rp: .0670 - .0085, rP: .006, rL: .0075, arm: .0201, E: [.0255, .1725], swing: .25, rise: .00495, dead: .012 };
const Pmu = mu => add2(VG.F, VT.D, [-Math.sin(mu), Math.cos(mu)]), P0 = Pmu(VT.mu0), M0 = [P0[0] + .0022, P0[1] - .0200];
VT.camI = add2(M0, VG.Rb + VT.rL, [.985, -.1726]); VT.m0 = sub(M0, P0); VT.g0 = ang(sub(VG.F, P0));
const lever = (P, lift) => { const c = sub(VT.camI, P), d = len(c), r = len(VT.m0), t = VG.Rb + VT.rL + lift, b = ang(c) - Math.acos(clamp((d * d + r * r - t * t) / (2 * d * r), -1, 1)) - ang(VT.m0); return { P, b, g: ang(sub(VG.F, P)) - b }; };
{ // eccentric travel: full lift starts right at the ramp, minimum lift never quite reaches it
  let lo = .02, hi = .33; const base = mu => lever(Pmu(mu), 0).g; VT.muFull = VT.mu0 - .052; VT.g1 = base(VT.muFull) + VT.dead;
  for (let k = 0; k < 50; k++) { const q = (lo + hi) / 2; base(q) > VT.g1 - VT.dead - .222 ? lo = q : hi = q; } VT.muMin = lo;
  let a = .001, b = .012; for (let k = 0; k < 50; k++) { const q = (a + b) / 2; lever(Pmu(VT.muFull), q).g - VT.g1 < VT.swing ? a = q : b = q; } VT.camLift = a;
}
export const ramp = g => { const t = Math.max(0, (g - VT.g1) / VT.swing); return VT.rise * t * t * (1.5 - .5 * Math.min(t, 1.2)); };
export const vtP = q => Pmu(lerp(VT.muMin, VT.muFull, clamp(q)));
const bump = (x, w) => { const u = Math.abs(x) / w; return u < 1 ? Math.cos(u * Math.PI / 2) ** 2 : 0; };
export const CAM = { E: 247, I: 480, wE: 134, wI: 170, liftE: .00485, range: 60 };
export const camLiftE = d => CAM.liftE * bump(d, CAM.wE), camLiftI = d => VT.camLift * bump(d, CAM.wI);
export const TUNE = { vt: 1, vi: .5, ve: .5 };              // VALVETRONIC 0..1, intake and exhaust VANOS 0 parked .. 1 fully shifted
export const advI = t => t.vi * CAM.range, retE = t => t.ve * CAM.range * .7;
const near = d => ((d + 360) % 720 + 720) % 720 - 360;
export function exhaustAt(c, t = TUNE) { const h = camLiftE(near(c - CAM.E - retE(t) + 21)), f = Math.asin(h / VG.arm); return { h, f, lift: VG.reach * Math.sin(f) }; }
export function intakeAt(c, t = TUNE) { const L = lever(vtP(t.vt), camLiftI(near(c - CAM.I + advI(t) - 30))), h = ramp(L.g), f = Math.asin(h / VG.arm); return { ...L, h, f, lift: VG.reach * Math.sin(f) }; }
export const pistonAt = (a, i) => { const t = (-ENG.phase[i] - a) * D, s = Math.sin(t); return { y: ENG.throw * Math.cos(t) + Math.sqrt(ENG.rod ** 2 - (ENG.throw * s) ** 2), rx: -Math.asin(ENG.throw * s / ENG.rod) }; };

/* ---------- timing drive ---------- */
export const N1 = 22, N2 = 44, XC = 1.0985; const pitchR = (n, p) => p / 2 / Math.sin(Math.PI / n);
const rail = (p, q, side, bow, r) => { const m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], d = Math.hypot(q[0] - p[0], q[1] - p[1]), n = [Math.abs(q[1] - p[1]) / d * side, 0]; n[1] = -(q[0] - p[0]) / (q[1] - p[1]) * n[0]; return { c: [m[0] + n[0] * (r - bow), m[1] + n[1] * (r - bow)], r, s: -1 }; };
export const TD = (() => {
  const cE = [VG.camE[0], ENG.deck + VG.camE[1]], cI = [-VT.camI[0], ENG.deck + VT.camI[1]];
  const make = p => { const R1 = pitchR(N1, p), R2 = pitchR(N2, p); return { R1, R2, ...loop([{ c: [0, 0], r: R1, s: 1, N: N1 }, rail([R1, 0], [cE[0] + R2, cE[1]], 1, .0095, .85), { c: cE, r: R2, s: 1, N: N2 }, { c: cI, r: R2, s: 1, N: N2 }, rail([cI[0] - R2, cI[1]], [-R1, 0], -1, .0030, 1.1)], p) }; };
  // a chain is only made in whole, even numbers of links: find the pitch near 8 mm that closes this loop exactly
  const n = 2 * Math.round(make(.008).len / .008 / 2); let lo = .0076, hi = .0084; for (let k = 0; k < 60; k++) { const p = (lo + hi) / 2; make(p).len > n * p ? lo = p : hi = p; }
  return { ...make(lo), pitch: lo, n, cE, cI };
})(), PITCH = TD.pitch;
/** angle of a tooth gap on a sprocket when the engine is at a = 0 */
export const gapAngle = C => C.f0 - C.in / PITCH / C.N * TAU;

/* ---------- accessory belt at the nose ---------- */
export const XP = XF + .036, BELT = loop([
  { id: 'crankF', c: [0, 0], r: .072, s: 1 }, { id: 'pulT', c: [.104, .012], r: .024, s: -1 }, { id: 'pulW', c: [.112, .098], r: .046, s: 1 }, { id: 'pulI', c: [-.022, .158], r: .026, s: -1 }, { id: 'pulA', c: [-.142, .146], r: .031, s: 1 }, { id: 'pulC', c: [-.150, .022], r: .050, s: 1 }]);
export const OIL = { n1: 30, n2: 38, m: .0024, r1: .036, r2: .0456, z: .0336, x: 1.1077 }; OIL.y = -Math.sqrt((OIL.r1 + OIL.r2) ** 2 - OIL.z ** 2);

/* ---------- put everything where it belongs at crank angle a ---------- */
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E3 = new THREE.Euler(), T3 = new THREE.Vector3(), S3 = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1);
const put = (L, i, x, y, z, rx = 0, sy = 1) => { M4.compose(T3.set(x, y, z), Q.setFromEuler(E3.set(rx, 0, 0)), sy === 1 ? ONE : S3.set(1, sy, 1)); for (const m of L) m.setMatrixAt(i, M4); };
export function poseEngine(car, a, t = TUNE) {
  const N = car.nodes, I = car.inst, r = a * D, Y = ENG.crankY; if (!I.piston) return; const turn = (k, v) => { if (N[k]) N[k].rotation.x = v; };
  for (const k of ['crank', 'crankF', 'crankR']) turn(k, -r); for (const k of ['sprE', 'sprI', 'covE', 'covI']) turn(k, -r / 2); for (const k of ['camE', 'rotE']) turn(k, -r / 2 + (retE(t) - 21) * D / 2); for (const k of ['camI', 'rotI']) turn(k, -r / 2 - (advI(t) - 30) * D / 2); turn('oilA', r * OIL.r1 / OIL.r2); turn('oilB', -r * OIL.r1 / OIL.r2);
  turn('ecc', eccTurn(t.vt)); if (N.worm) N.worm.rotation.z = eccTurn(t.vt) * 40;
  for (let i = 0; i < 6; i++) {
    const p = pistonAt(a, i), c = own(a, i), e = exhaustAt(c, t), n = intakeAt(c, t), x = cylX0(i); put(I.piston, i, x, Y + p.y, 0); put(I.rod, i, x, Y + p.y, 0, p.rx);
    for (let k = 0; k < 2; k++) {
      const j = i * 2 + k, X = x + (k ? -VX : VX); put(I.vE, j, X, TOP - e.lift * VU[1], -e.lift * VU[0]); put(I.vI, j, X, TOP - n.lift * VU[1], n.lift * VU[0]);
      put(I.sE, j, X, TOP + VG.spring[1], VG.spring[0], VA, 1 - e.lift / VG.springH); put(I.sI, j, X, TOP + VG.spring[1], -VG.spring[0], -VA, 1 - n.lift / VG.springH);
      put(I.fE, j, X, TOP + VG.H[1], VG.H[0], -e.f); put(I.fI, j, X, TOP + VG.H[1], -VG.H[0], n.f); put(I.lever, j, X, TOP + n.P[1], -n.P[0], n.b);
    }
  }
  const v = a / 360 * N1 * PITCH; let p = TD.pos(v), o = 0, q = 0; for (let k = 0; k < TD.n; k++) { const w = TD.pos((k + 1) * PITCH + v), dz = w[0] - p[0], dy = w[1] - p[1]; put(k % 2 ? I.linkO : I.linkI, k % 2 ? o++ : q++, XC, Y + (p[1] + w[1]) / 2, (p[0] + w[0]) / 2, -Math.atan2(dy, dz)); p = w; }
  if (I.mark) { const m = v, u = TD.pos(m), w = TD.pos(m + PITCH); put(I.mark, 0, XC, Y + (u[1] + w[1]) / 2, (u[0] + w[0]) / 2, -Math.atan2(w[1] - u[1], w[0] - u[0])); }
  const b = r * BELT.circles[0].r; for (const C of BELT.circles) if (C.id !== 'crankF') turn(C.id, -C.s * b / C.r); const nb = I.beltmark?.[0].count || 0; for (let k = 0; k < nb; k++) { const s = b + k / nb * BELT.len, u = BELT.pos(s - .004), w = BELT.pos(s + .004); put(I.beltmark, k, XP, Y + (u[1] + w[1]) / 2, (u[0] + w[0]) / 2, -Math.atan2(w[1] - u[1], w[0] - u[0])); }
  for (const L of Object.values(I)) for (const m of L) m.instanceMatrix.needsUpdate = true;
}
/** eccentric shaft: a spiral cam whose radius sets how far out the lever's top roller sits */
export const eccR = q => len(sub(vtP(q), VT.E)) - VT.rP, eccTurn = q => (1 - clamp(q)) * 165 * D;

/* ---------- simple gas model for the pressure trace: polytropic strokes plus a Wiebe burn. bar, absolute ---------- */
const vol = c => { const t = c * D, l = ENG.throw / ENG.rod; return 1 / 8.3 + .5 * (1 - Math.cos(t) + (1 - Math.sqrt(1 - (l * Math.sin(t)) ** 2)) / l); };
export function pressureTrace(map = 2.2) {
  const P = new Float32Array(721), out = 1.25; let p = map; for (let c = 360; c < 720; c++) { if (c > 560) { p *= (vol(c - 1) / vol(c)) ** 1.32; } P[c] = c < 540 ? map : p; }
  let q = p; const burn = c => { const u = clamp((c + 8) / 58); return 1 - Math.exp(-5 * u ** 2.6); }; const Q = map * 26;
  for (let c = 0; c <= 180; c++) { if (c) q *= (vol(c - 1) / vol(c)) ** 1.28; q += Q * (burn(c) - burn(c - 1)) / vol(c) * .40; P[c] = q; } for (let c = 181; c < 360; c++) { q = lerp(q, out, .055); P[c] = q; } P[720] = P[0]; return P;
}
