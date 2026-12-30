// How the S58 moves. Every moving part is placed from these relations, so what you see is the linkage and not a loop.
// Planes: x runs along the engine (nose +), y up, z to the right. "a" is the crank angle in degrees since cylinder 1 fired.
import * as THREE from 'three';
import { TAU, lerp, clamp } from '../kernel.js';
const D = Math.PI / 180;
export const ENG = { x0: 1.625, pitch: .091, crankY: .352, throw: .045, rod: .1511, comp: .0299, deck: .2262, bore: .042, order: [1, 5, 3, 6, 2, 4], phase: [0, 240, 120, 120, 240, 0] };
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
export const VX = .0175, VA = .28, VU = [Math.sin(VA), Math.cos(VA)], VV = [Math.cos(VA), -Math.sin(VA)];
const add2 = (p, a, q, b = 0, r = [0, 0]) => [p[0] + a * q[0] + b * r[0], p[1] + a * q[1] + b * r[1]], sub = (a, b) => [a[0] - b[0], a[1] - b[1]], ang = v => Math.atan2(v[1], v[0]), len = v => Math.hypot(v[0], v[1]), wrap = x => Math.atan2(Math.sin(x), Math.cos(x));
const seat = [.0185, .0050], tip = add2(seat, .104, VU);
export const VG = { seat, tip, len: .104, spring: add2(seat, .0385, VU), springH: .0580, arm: .018, reach: .036, rR: .0085, Rb: .0165, F: add2(tip, .018, VV, .0045, VU), H: add2(tip, .036, VV) };
VG.camE = add2(VG.F, VG.Rb + VG.rR, VU);
const bump = (x, w) => { const u = Math.abs(x) / w; return u < 1 ? Math.cos(u * Math.PI / 2) ** 2 : 0; }, bis = (f, a, b, n = 60) => { const s = f(a) > 0; for (let k = 0; k < n; k++) { const q = (a + b) / 2; f(q) > 0 === s ? a = q : b = q; } return (a + b) / 2; };
/** BMW's timing figures, crank degrees after firing top dead centre: peak lift parked at 240 (exhaust) and 489.5 (intake), adjusters move them 60 later and 70 earlier */
export const CAM = { E: 360 - 120, I: 360 + 129.5, rE: 60, rI: 70, openE: 262.3, openI: 273.5, maxE: .0097, maxI: .0099 };
CAM.wE = CAM.openE / 2;
/* VALVETRONIC: a lever hangs between the intake cam and the finger follower. Its top roller P runs in a gate curved about the closed follower roller F, so sliding it
   never opens the valve by itself; the eccentric shaft, outboard and lower, decides where on the gate it sits. M rolls on the cam, the shaped foot rolls on the follower. */
export const VT = { D: .0713, rP: .0060, rL: .0070, arm: .0310, rise: .0054, swing: .185, q0: .00012, muFull: .650, least: .0003, camI: add2(VG.F, .0105, [1, 0], .0485, [0, 1]), E: add2(VG.F, .0500, [1, 0], .0300, [0, 1]) };
const Pmu = mu => add2(VG.F, VT.D, [Math.sin(mu), Math.cos(mu)]), armAng = (P, l) => { const c = sub(VT.camI, P), d = len(c), t = VG.Rb + VT.rL + l; return ang(c) + Math.acos(clamp((d * d + VT.arm ** 2 - t * t) / (2 * d * VT.arm), -1, 1)); };
VT.P0 = Pmu(VT.muFull); VT.a0 = armAng(VT.P0, 0); VT.m0 = [VT.arm * Math.cos(VT.a0), VT.arm * Math.sin(VT.a0)];
const lever = (P, l) => { const b = wrap(armAng(P, l) - VT.a0); return { P, b, g: ang(sub(VG.F, P)) - b }; };
VT.g0 = ang(sub(VG.F, VT.P0)); VT.g1 = lever(VT.P0, VT.q0).g;
/** foot of the lever: how far the follower roller's centre is pushed beyond the resting arc, by angle in the lever's own frame */
export const ramp = g => { const t = Math.max(0, wrap(VT.g1 - g) / VT.swing); return VT.rise * t * t * (1.5 - .5 * Math.min(t, 1.35)); };
const HF = sub(VG.F, VG.H), rollAt = f => { const c = Math.cos(f), s = Math.sin(f); return [VG.H[0] + HF[0] * c - HF[1] * s, VG.H[1] + HF[0] * s + HF[1] * c]; };
/* follower angle at which its roller just touches the lever's foot: a true contact, solved, not a scaled curve */
const follow = L => { if (ramp(L.g) <= 0) return 0; const e = f => { const v = sub(rollAt(f), L.P); return len(v) - VT.D - ramp(ang(v) - L.b); }; let a = 0, b = .42, fa = e(a), fb = e(b), f = 0; for (let k = 0; k < 40; k++) { f = k % 3 === 2 ? (a + b) / 2 : a - fa * (b - a) / (fb - fa); const v = e(f); if (Math.abs(v) < 1e-9) break; v < 0 ? (a = f, fa = v) : (b = f, fb = v); } return f; };
const top = (mu, l) => VG.reach * Math.sin(follow(lever(Pmu(mu), l)));
VT.camLift = bis(l => top(VT.muFull, l) - CAM.maxI, .001, .0090); CAM.wI = CAM.openI / 2 / (Math.acos(Math.sqrt(VT.q0 / VT.camLift)) * 2 / Math.PI); VT.muMin = bis(m => top(m, VT.camLift) - VT.least, VT.muFull, .85);
/* torsion springs: S is the coil's axis, its long arm rests on the end of the cam roller's pin */
VT.S = add2(VG.F, .0665, [1, 0], .0590, [0, 1]); VT.s0 = ang(sub(add2(VT.P0, VT.arm, [Math.cos(VT.a0), Math.sin(VT.a0)]), VT.S));
export const vtP = q => Pmu(lerp(VT.muMin, VT.muFull, clamp(q)));
/* Each lobe is cut by the path its own roller takes round the shaft, in the shaft's frame: [angle, distance] every half crank degree, angle measured from peak lift.
   dir: which way the angle runs as the engine turns, seen as [outboard, up]. */
const rollE = d => { const v = sub(rollAt(Math.asin(CAM.maxE * bump(d, CAM.wE) / VG.reach)), VG.camE); return [ang(v), len(v)]; }, psiI = (P, l) => { const a = armAng(P, l); return ang(sub(add2(P, VT.arm, [Math.cos(a), Math.sin(a)]), VT.camI)); }, lawI = d => VT.camLift * bump(d, CAM.wI);
const path = (dir, f) => { const o = [], z = f(0)[0]; for (let d = -360; d < 360; d += .5) { const [a, r] = f(d); o.push([wrap(a - z) + dir * d * D / 2, r]); } return { dir, psi: z, pts: o }; };
export const LOBE = { E: path(-1, rollE), I: path(1, d => [psiI(VT.P0, lawI(d)), VG.Rb + VT.rL + lawI(d)]) };
const camI = x => { const T = LOBE.I.pts; let lo = 0, hi = T.length - 1; x = x < T[0][0] ? x + TAU : x > T[hi][0] ? x - TAU : x; if (x <= T[0][0] || x >= T[hi][0]) return 0; while (hi - lo > 1) { const m = lo + hi >> 1; T[m][0] <= x ? lo = m : hi = m; } return lerp(T[lo][1], T[hi][1], (x - T[lo][0]) / (T[hi][0] - T[lo][0])) - VG.Rb - VT.rL; };
/* lift the intake lobe gives its roller when the lever hangs from P: the roller swings round the cam a little as it rises, so solve for both together */
const pushI = (P, d) => { let l = 0; for (let k = 0; k < 14; k++) { const n = camI(wrap(psiI(P, l) - LOBE.I.psi) + d * D / 2); if (Math.abs(n - l) < 1e-9) { l = n; break; } l = n; } return l; };
// VALVETRONIC 0..1, intake and exhaust VANOS 0 parked .. 1 fully shifted, oil pump delivery 0..1, piston cooling on, boost in the intake
export const TUNE = { vt: 1, vi: .5, ve: .5, oil: 1, jets: 1, boost: 0 };
export const advI = t => t.vi * CAM.rI, retE = t => t.ve * CAM.rE;
const near = d => ((d + 360) % 720 + 720) % 720 - 360;
export function exhaustAt(c, t = TUNE) { const lift = CAM.maxE * bump(near(c - CAM.E - retE(t)), CAM.wE); return { lift, f: Math.asin(lift / VG.reach) }; }
export function intakeAt(c, t = TUNE) { const P = vtP(t.vt), L = lever(P, pushI(P, near(c - CAM.I + advI(t)))), f = follow(L); return { ...L, f, lift: VG.reach * Math.sin(f) }; }
export const pistonAt = (a, i) => { const t = (-ENG.phase[i] - a) * D, s = Math.sin(t); return { y: ENG.throw * Math.cos(t) + Math.sqrt(ENG.rod ** 2 - (ENG.throw * s) ** 2), rx: -Math.asin(ENG.throw * s / ENG.rod) }; };
/* two three-lobed cams on the exhaust shaft, turned 60 cam degrees apart, so one pump or the other delivers every 60 degrees of camshaft */
export const FUELX = [mainX(3), mainX(5)], HP = { r: .0172, k: .0024, rR: .0070, tilt: .85, seat: .0045, springH: .0150 }; export const pumpLift = (a, k, t = TUNE) => HP.k * Math.cos(3 * ((a / 2 - retE(t) / 2) * D + k * Math.PI / 3));

/* ---------- timing drive: BMW gives 154 links for the cams and 58 for the oil pump. Pitch and teeth are read off proportions, so they are estimates ---------- */
export const N1 = 24, N2 = 48, NO1 = 26, NO2 = 25, PITCH = .008, XC = 1.0985, XO = 1.0850; const pitchR = (n, p) => p / 2 / Math.sin(Math.PI / n);
const rail = (p, q, side, bow, r, k = .5) => { const m = [lerp(p[0], q[0], k), lerp(p[1], q[1], k)], d = Math.hypot(q[0] - p[0], q[1] - p[1]), n = [Math.abs(q[1] - p[1]) / d * side, 0]; n[1] = -(q[0] - p[0]) / (q[1] - p[1]) * n[0]; return { c: [m[0] + n[0] * (r - bow), m[1] + n[1] * (r - bow)], r, s: -1 }; };
export const TD = (() => {
  const cE = [VG.camE[0], ENG.deck + VG.camE[1]], cI = [-VT.camI[0], ENG.deck + VT.camI[1]], R1 = pitchR(N1, PITCH), R2 = pitchR(N2, PITCH), n = 154;
  const make = b => loop([{ c: [0, 0], r: R1, s: 1, N: N1 }, rail([R1, 0], [cE[0] + R2, cE[1]], 1, b, .22, .43), { c: cE, r: R2, s: 1, N: N2 }, { c: cI, r: R2, s: 1, N: N2 }, rail([cI[0] - R2, cI[1]], [-R1, 0], -1, .031, .42, .56)], PITCH);
  const bow = bis(b => make(b).len - n * PITCH, .004, .075); return { ...make(bow), bow, pitch: PITCH, n, cE, cI, R1, R2 };      // the tensioner takes up exactly what 154 links leave over
})();
export const OD = (() => { const R1 = pitchR(NO1, PITCH), R2 = pitchR(NO2, PITCH), n = 58, make = c => loop([{ c: [0, 0], r: R1, s: 1, N: NO1 }, { c: [0, -c], r: R2, s: 1, N: NO2 }], PITCH), c = bis(c => make(c).len - n * PITCH, .09, .18); return { ...make(c), n, c, R1, R2 }; })();
/** oil unit under the back of the crank. m: tooth size of the pressure gears, zd and zi: return-pump drive gear and impellers, slide: travel of the loose gear, wheel: teeth on the VALVETRONIC wheel */
export const OP = { y: -OD.c, z: 11, m: .0030, zd: 12, zi: 12, mr: .0026, slide: .0150, ecc: .0070, wheel: 36 };
/** angle of a tooth gap on a sprocket when the engine is at a = 0 */
export const gapAngle = C => C.f0 - C.in / PITCH / C.N * TAU;

/* ---------- accessory belt at the nose. The coolant pump, the tensioner and the extra roller all run on the belt's smooth back ---------- */
export const XP = XF + .036, BELT = loop([
  { id: 'crankF', c: [0, 0], r: .064, s: 1 }, { id: 'pulW', c: [-.056, .119], r: .049, s: -1 }, { id: 'pulT', c: [-.1275, .122], r: .021, s: -1 }, { id: 'pulA', c: [-.176, .150], r: .029, s: 1 }, { id: 'pulC', c: [-.180, .030], r: .0575, s: 1 }, { id: 'pulI', c: [-.105, -.065], r: .030, s: -1 }]);

/* ---------- put everything where it belongs at crank angle a ---------- */
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E3 = new THREE.Euler(), T3 = new THREE.Vector3(), S3 = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1);
const put = (L, i, x, y, z, rx = 0, sy = 1) => { M4.compose(T3.set(x, y, z), Q.setFromEuler(E3.set(rx, 0, 0)), sy === 1 ? ONE : S3.set(1, sy, 1)); for (const m of L) m.setMatrixAt(i, M4); };
export function poseEngine(car, a, t = TUNE) {
  const N = car.nodes, I = car.inst, r = a * D, Y = ENG.crankY; if (!I.piston) return; const turn = (k, v) => { if (N[k]) N[k].rotation.x = v; }, slide = (k, x = 0, y = 0, z = 0) => { const n = N[k]; if (n) { const h = n.userData.home; n.position.set(h.x + x, h.y + y, h.z + z); } };
  for (const k of ['crank', 'crankF', 'crankR']) turn(k, -r); for (const k of ['sprE', 'sprI', 'covE', 'covI']) turn(k, -r / 2); for (const k of ['camE', 'rotE']) turn(k, -r / 2 + retE(t) * D / 2); for (const k of ['camI', 'rotI']) turn(k, -r / 2 - advI(t) * D / 2);
  /* oil unit: the shaft follows its own chain, the loose gear slides along it, the return gears and the vacuum vane go round with it */
  const w = r * NO1 / NO2, off = OP.slide * (1 - clamp(t.oil ?? 1)); turn('oilA', -w); turn('oilS', -w); turn('oilB', w); slide('oilB', off); slide('oilC', off); slide('oilD', off); turn('retA', w * OP.zd / OP.zi); turn('retB', w * OP.zd / OP.zi); if (N.vane) { const e = OP.ecc * Math.cos(w); turn('vane', -w); slide('vane', 0, e * Math.cos(w), -e * Math.sin(w)); }
  const j = clamp(t.jets ?? 1), v = clamp(t.boost ?? 0); slide('relay', 0, 0, .0075 * j); slide('sole', 0, 0, .0020 * (1 - j)); slide('pcv', 0, .0042 * v, 0); slide('pball', .0030 * (1 - .5 * v), 0, 0);
  const tn = eccTurn(t.vt); turn('ecc', tn); if (N.worm) N.worm.rotation.z = tn * OP.wheel;
  for (let i = 0; i < 6; i++) {
    const p = pistonAt(a, i), c = own(a, i), e = exhaustAt(c, t), n = intakeAt(c, t), x = cylX0(i), m = [n.P[0] + VT.arm * Math.cos(VT.a0 + n.b), n.P[1] + VT.arm * Math.sin(VT.a0 + n.b)], sp = ang(sub(m, VT.S)) - VT.s0; put(I.piston, i, x, Y + p.y, 0); put(I.rod, i, x, Y + p.y, 0, p.rx);
    for (let k = 0; k < 2; k++) {
      const j = i * 2 + k, X = x + (k ? -VX : VX); put(I.vE, j, X, TOP - e.lift * VU[1], -e.lift * VU[0]); put(I.vI, j, X, TOP - n.lift * VU[1], n.lift * VU[0]);
      put(I.sE, j, X, TOP + VG.spring[1], VG.spring[0], VA, 1 - e.lift / VG.springH); put(I.sI, j, X, TOP + VG.spring[1], -VG.spring[0], -VA, 1 - n.lift / VG.springH);
      put(I.fE, j, X, TOP + VG.H[1], VG.H[0], -e.f); put(I.fI, j, X, TOP + VG.H[1], -VG.H[0], n.f);
      /* levers come in handed pairs: the second of each pair is turned end for end by a mirrored geometry */
      put(I[k ? 'leverB' : 'leverA'], i, X, TOP + n.P[1], -n.P[0], n.b); put(I[k ? 'tspB' : 'tspA'], i, X, TOP + VT.S[1], -VT.S[0], sp);
    }
  }
  if (I.tap) for (let k = 0; k < 2; k++) { const h = pumpLift(a, k, t), d = HP.r + HP.rR + h, s = Math.sin(HP.tilt), c = Math.cos(HP.tilt); put(I.tap, k, FUELX[k], TOP + VG.camE[1] + c * d, VG.camE[0] + s * d, HP.tilt); const d0 = HP.r + HP.rR + HP.seat + HP.springH; put(I.tapS, k, FUELX[k], TOP + VG.camE[1] + c * d0, VG.camE[0] + s * d0, HP.tilt, 1 - h / HP.springH); }
  let o = 0, q = 0; const links = (T, x, N1, A, B) => { if (!A) return; o = q = 0; const v = a / 360 * N1 * PITCH; let p = T.pos(v); for (let k = 0; k < T.n; k++) { const w = T.pos((k + 1) * PITCH + v), dz = w[0] - p[0], dy = w[1] - p[1]; put(k % 2 ? B : A, k % 2 ? o++ : q++, x, Y + (p[1] + w[1]) / 2, (p[0] + w[0]) / 2, -Math.atan2(dy, dz)); p = w; } }; links(TD, XC, N1, I.linkI, I.linkO); links(OD, XO, NO1, I.olinkI, I.olinkO);
  if (I.mark) { const m = a / 360 * N1 * PITCH, u = TD.pos(m), w = TD.pos(m + PITCH); put(I.mark, 0, XC, Y + (u[1] + w[1]) / 2, (u[0] + w[0]) / 2, -Math.atan2(w[1] - u[1], w[0] - u[0])); }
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
