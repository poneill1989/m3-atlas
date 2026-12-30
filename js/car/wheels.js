// Wheels, tyres and brakes: M double-spoke 826 M, traced from photographs.
// Every outline below is in millimetres, measured by rectifying a near face-on photo and averaging its ten mirrored half sectors.
// Wheel frame while building: axis z, outboard +z, z = 0 on the outer face of the rim flange.
import * as THREE from 'three';
import { TAU, lerp, clamp, sstep, curve } from '../kernel.js';
import { DIM } from './body.js';

const D2R = Math.PI / 180, S36 = Math.sin(36 * D2R), C36 = Math.cos(36 * D2R);
const seeded = s => () => (s = Math.imul(s ^ s >>> 15, 1 | s) + 0x6D2B79F5 | 0, ((s ^ s >>> 14) >>> 0) / 4294967296);

/* ================= mesh accumulator ================= */
class Acc {
  constructor() { this.p = []; this.n = []; this.t = []; this.i = []; }
  get count() { return this.p.length / 3; }
  v(p, a, b, c, u = 0, v = 0) { this.p.push(p[0], p[1], p[2]); this.n.push(a, b, c); this.t.push(u, v); return this.p.length / 3 - 1; }
  /** smooth patch through rows[r][i]; `hint` says which way it faces */
  patch(rows, { hint, s0 = null, s1 = null, closed = false, uv = null, map = null, nrm = null } = {}) {
    if (map) rows = rows.map(r => r.map(map));
    const R = rows.length, N = rows[0].length, base = this.count, nn = new Float64Array(R * N * 3); let vote = 0;
    const pick = (a, b) => [b[0] - a[0], b[1] - a[1], b[2] - a[2]], sq = a => a[0] * a[0] + a[1] * a[1] + a[2] * a[2];
    for (let r = 0; r < R; r++) for (let i = 0; i < N; i++) {
      let du = closed ? pick(rows[r][(i - 1 + N) % N], rows[r][(i + 1) % N]) : pick(rows[r][Math.max(0, i - 1)], rows[r][Math.min(N - 1, i + 1)]);
      if (!closed && i === 0 && s0) { const k = Math.sign(du[0] * s0[0] + du[1] * s0[1]) || 1; du = [s0[0] * k, s0[1] * k, 0]; }
      if (!closed && i === N - 1 && s1) { const k = Math.sign(du[0] * s1[0] + du[1] * s1[1]) || 1; du = [s1[0] * k, s1[1] * k, 0]; }
      if (sq(du) < 1e-10) { const q = r > 0 ? r - 1 : r + 1; du = pick(rows[q][Math.max(0, i - 1)], rows[q][Math.min(N - 1, i + 1)]); }
      let dv = pick(rows[Math.max(0, r - 1)][i], rows[Math.min(R - 1, r + 1)][i]); if (sq(dv) < 1e-10) { const j = i > 0 ? i - 1 : i + 1; dv = pick(rows[Math.max(0, r - 1)][j], rows[Math.min(R - 1, r + 1)][j]); }
      let x = du[1] * dv[2] - du[2] * dv[1], y = du[2] * dv[0] - du[0] * dv[2], z = du[0] * dv[1] - du[1] * dv[0]; if (nrm) { const w = nrm(rows[r][i]), g = Math.sign(x * w[0] + y * w[1] + z * w[2]) || 1; x = w[0] * g; y = w[1] * g; z = w[2] * g; } const l = Math.hypot(x, y, z) || 1, k = (r * N + i) * 3;
      nn[k] = x / l; nn[k + 1] = y / l; nn[k + 2] = z / l; const h = typeof hint === 'function' ? hint(rows[r][i]) : hint; vote += (x * h[0] + y * h[1] + z * h[2]) / l;
    }
    const s = vote < 0 ? -1 : 1;
    for (let r = 0; r < R; r++) for (let i = 0; i < N; i++) { const k = (r * N + i) * 3, q = uv ? uv(rows[r][i], r, i) : [0, 0]; this.v(rows[r][i], nn[k] * s, nn[k + 1] * s, nn[k + 2] * s, q[0], q[1]); }
    for (let r = 0; r < R - 1; r++) for (let i = 0; i < (closed ? N : N - 1); i++) { const j = (i + 1) % N, a = base + r * N + i, b = base + r * N + j, c = a + N, d = b + N; if (s > 0) this.i.push(a, b, d, a, d, c); else this.i.push(a, d, b, a, c, d); }
    return this;
  }
  /** one flat-across strip per neighbouring pair of rows, so the edges between them stay crisp */
  strips(rows, o = {}) { for (let r = 0; r < rows.length - 1; r++) this.patch([rows[r], rows[r + 1]], { ...o, uv: o.uv && ((p, k, i) => o.uv(p, r + k, i)) }); return this; }
  /** triangulated flat-ish polygon */
  poly(pts, { hint = [0, 0, 1], holes = [], uv = null, nrm = null, map = null } = {}) {
    const V = a => a.map(p => new THREE.Vector2(p[0], p[1])), T = THREE.ShapeUtils.triangulateShape(V(pts), holes.map(V)); let P = [...pts, ...holes.flat()]; if (map) P = P.map(map);
    const base = this.count, acc = [0, 0, 0], cr = (a, b, c) => { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; };
    for (const [a, b, c] of T) { const k = cr(P[a], P[b], P[c]), s = Math.sign(k[0] * hint[0] + k[1] * hint[1] + k[2] * hint[2]) || 1; acc[0] += k[0] * s; acc[1] += k[1] * s; acc[2] += k[2] * s; if (s > 0) this.i.push(base + a, base + b, base + c); else this.i.push(base + a, base + c, base + b); }
    const l = Math.hypot(...acc) || 1; for (const p of P) { const n = nrm ? nrm(p) : [acc[0] / l, acc[1] / l, acc[2] / l], q = uv ? uv(p) : [0, 0]; this.v(p, n[0], n[1], n[2], q[0], q[1]); } return this;
  }
  /** surface of revolution about an axis parallel to z through (cx, cy); profile corners sharper than `crease` stay crisp */
  rev(prof, seg = 48, { cx = 0, cy = 0, crease = .55, flat = false, ph = 0, uv = null, map = null, a0 = 0, a1 = TAU } = {}) {
    const m = prof.length, dir = []; for (let k = 0; k < m - 1; k++) { const dr = prof[k + 1][0] - prof[k][0], dz = prof[k + 1][1] - prof[k][1], l = Math.hypot(dr, dz) || 1; dir.push([dz / l, -dr / l]); } // left-hand normal: profile runs with the solid on its right
    const row = (p, n) => { const b = this.count; for (let j = 0; j <= seg; j++) { const a = ph + lerp(a0, a1, j / seg), c = Math.cos(a), s = Math.sin(a); let q = [cx + c * p[0], cy + s * p[0], p[1]]; if (map) q = map(q); const t = uv ? uv(p, j / seg, a) : [0, 0]; this.v(q, c * n[0], s * n[0], n[1], t[0], t[1]); } return b; };
    if (flat) { for (let k = 0; k < m - 1; k++) for (let j = 0; j < seg; j++) { const a = ph + j / seg * TAU, b = ph + (j + 1) / seg * TAU, P = (q, w) => { const r = [cx + Math.cos(w) * q[0], cy + Math.sin(w) * q[0], q[1]]; return map ? map(r) : r; }, w = (a + b) / 2, c = Math.cos(w), s = Math.sin(w), n = dir[k]; const i0 = this.v(P(prof[k], a), c * n[0], s * n[0], n[1]), i1 = this.v(P(prof[k], b), c * n[0], s * n[0], n[1]), i2 = this.v(P(prof[k + 1], b), c * n[0], s * n[0], n[1]), i3 = this.v(P(prof[k + 1], a), c * n[0], s * n[0], n[1]); this.i.push(i0, i1, i2, i0, i2, i3); } return this; }
    const mix = (a, b) => { const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; }, sharp = k => dir[k - 1][0] * dir[k][0] + dir[k - 1][1] * dir[k][1] < Math.cos(crease);
    for (let k = 0; k < m - 1; k++) { const n0 = k === 0 || sharp(k) ? dir[k] : mix(dir[k - 1], dir[k]), n1 = k === m - 2 || sharp(k + 1) ? dir[k] : mix(dir[k], dir[k + 1]), a = row(prof[k], n0), b = row(prof[k + 1], n1); for (let j = 0; j < seg; j++) this.i.push(a + j, a + j + 1, b + j + 1, a + j, b + j + 1, b + j); }
    return this;
  }
  /** copy another accumulator through (rotation a about z, optional mirror in y first) */
  copy(o, a = 0, mir = false, uvf = null) {
    const c = Math.cos(a), s = Math.sin(a), k = mir ? -1 : 1, b = this.count, P = o.p, N = o.n, T = o.t, I = o.i;
    for (let i = 0; i < P.length; i += 3) { const y = P[i + 1] * k, m = N[i + 1] * k; this.p.push(c * P[i] - s * y, s * P[i] + c * y, P[i + 2]); this.n.push(c * N[i] - s * m, s * N[i] + c * m, N[i + 2]); }
    for (let i = 0; i < T.length; i += 2) { if (uvf) { const q = uvf(T[i], T[i + 1]); this.t.push(q[0], q[1]); } else this.t.push(T[i], T[i + 1]); }
    for (let i = 0; i < I.length; i += 3) mir ? this.i.push(b + I[i], b + I[i + 2], b + I[i + 1]) : this.i.push(b + I[i], b + I[i + 1], b + I[i + 2]); return this;
  }
  /** append a three.js geometry through a matrix */
  add(g, m) { const b = this.count, P = g.attributes.position, N = g.attributes.normal, v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(m); for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m); this.p.push(v.x, v.y, v.z); v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); this.n.push(v.x, v.y, v.z); this.t.push(0, 0); } if (g.index) for (const k of g.index.array) this.i.push(b + k); else for (let i = 0; i < P.count; i++) this.i.push(b + i); return this; }
  /** mm to m, shifted along the axis */
  geo(dz = 0, turnedFace = false) {
    const g = new THREE.BufferGeometry(); if (turnedFace) { const n = this.count, t = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const x = this.p[i * 3], y = this.p[i * 3 + 1], a = this.n[i * 3], b = this.n[i * 3 + 1], c = this.n[i * 3 + 2], l = Math.hypot(x, y) || 1; let tx = -y / l, ty = x / l; const d = tx * a + ty * b; tx -= d * a; ty -= d * b; const tz = -d * c, m = Math.hypot(tx, ty, tz) || 1; t.set([tx / m, ty / m, tz / m, 1], i * 4); } g.setAttribute('tangent', new THREE.BufferAttribute(t, 4)); } // tangent follows the lathe marks
    const p = new Float32Array(this.p.length); for (let i = 0; i < p.length; i += 3) { p[i] = this.p[i] * .001; p[i + 1] = this.p[i + 1] * .001; p[i + 2] = this.p[i + 2] * .001 + dz; }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(this.n), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.t), 2)); g.setIndex(this.count > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.i), 1) : new THREE.BufferAttribute(new Uint16Array(this.i), 1)); return g;
  }
}
// other side of the car: half turn about y keeps lettering readable; mirror keeps handed parts handed
const remap = (g, sx, sz, flip) => { const h = new THREE.BufferGeometry(); if (g.attributes.tangent) { const b = g.attributes.tangent.array.slice(); for (let i = 0; i < b.length; i += 4) { b[i] *= sx; b[i + 2] *= sz; } h.setAttribute('tangent', new THREE.BufferAttribute(b, 4)); } for (const k of ['position', 'normal']) { const a = g.attributes[k].array, b = new Float32Array(a.length); for (let i = 0; i < a.length; i += 3) { b[i] = a[i] * sx; b[i + 1] = a[i + 1]; b[i + 2] = a[i + 2] * sz; } h.setAttribute(k, new THREE.BufferAttribute(b, 3)); } h.setAttribute('uv', g.attributes.uv); if (flip) { const a = g.index.array, b = new a.constructor(a.length); for (let i = 0; i < a.length; i += 3) { b[i] = a[i]; b[i + 1] = a[i + 2]; b[i + 2] = a[i + 1]; } h.setIndex(new THREE.BufferAttribute(b, 1)); } else h.setIndex(g.index); return h; };
const turned = g => remap(g, -1, -1, false), mirrored = g => remap(g, 1, -1, true);
const flipU = g => { const u = g.attributes.uv.array, b = new Float32Array(u.length); for (let i = 0; i < u.length; i += 2) { b[i] = 1 - u[i]; b[i + 1] = u[i + 1]; } g.setAttribute('uv', new THREE.BufferAttribute(b, 2)); return g; };

/* ================= 2D helpers ================= */
const line = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => [lerp(a[0], b[0], i / n), lerp(a[1], b[1], i / n)]);
// rounded corner at c between directions to a and b
function arc3(a, c, b, r, n) {
  let ux = a[0] - c[0], uy = a[1] - c[1], vx = b[0] - c[0], vy = b[1] - c[1]; const lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy); ux /= lu; uy /= lu; vx /= lv; vy /= lv;
  const h = Math.acos(clamp(ux * vx + uy * vy, -1, 1)) / 2, t = Math.min(r / Math.tan(h), lu * .95, lv * .95), rr = t * Math.tan(h), mx = ux + vx, my = uy + vy, ml = Math.hypot(mx, my), k = rr / Math.sin(h), ox = c[0] + mx / ml * k, oy = c[1] + my / ml * k;
  const A = Math.atan2(c[1] + uy * t - oy, c[0] + ux * t - ox); let B = Math.atan2(c[1] + vy * t - oy, c[0] + vx * t - ox); while (B - A > Math.PI) B -= TAU; while (B - A < -Math.PI) B += TAU;
  return Array.from({ length: n + 1 }, (_, i) => { const q = lerp(A, B, i / n); return [ox + Math.cos(q) * rr, oy + Math.sin(q) * rr]; });
}
const join = (...l) => { const o = []; for (const a of l) for (const p of a) { const q = o[o.length - 1]; if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-4) o.push(p); } return o; };
// where the line p->q crosses radius r, and a rounded corner from that line on to the circle (dir: which way round)
const meet = (p, q, r) => { const dx = q[0] - p[0], dy = q[1] - p[1], a = dx * dx + dy * dy, b = p[0] * dx + p[1] * dy, t = (-b + Math.sqrt(b * b - a * (p[0] * p[0] + p[1] * p[1] - r * r))) / a; return [p[0] + dx * t, p[1] + dy * t]; };
const ontoRing = (p, q, r, dir, rr, n) => { const c = meet(p, q, r); return arc3(p, c, [c[0] + dir * c[1] / r * 30, c[1] - dir * c[0] / r * 30], rr, n); };
const ringArc = (r, a, b, n) => Array.from({ length: n + 1 }, (_, i) => { const q = lerp(a, b, i / n) * D2R; return [Math.cos(q) * r, Math.sin(q) * r]; });
// left-hand normals of a polyline
const normals = (P, s0, s1) => P.map((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)]; let x = -(b[1] - a[1]), y = b[0] - a[0]; const l = Math.hypot(x, y) || 1; x /= l; y /= l; const s = i === 0 ? s0 : i === P.length - 1 ? s1 : null; if (s) { const k = x * s[0] + y * s[1]; x -= k * s[0]; y -= k * s[1]; const m = Math.hypot(x, y) || 1; x /= m; y /= m; } return [x, y]; });
const rad = p => Math.hypot(p[0], p[1]);
const toH = ([a, b]) => [a * C36 + b * S36, a * S36 - b * C36]; // hairpin frame -> Y frame (b >= 0 leans toward the Y spoke)

/* ================= rim ================= */
const DY = curve([28, 43, 56, 69, 81, 94, 107, 113, 119, 124, 130, 140, 160, 200, 240, 272], [87, 76.5, 63.5, 51, 39.5, 27.5, 16, 12, 9.4, 7.4, 6, 4.9, 3.8, 2.9, 2.5, 2.2]);
const DH = curve([60, 70, 79, 86, 92, 105, 120, 140, 160, 180, 200, 220, 240, 272], [66, 58, 51, 45.5, 40.5, 32.5, 26.5, 20.5, 15.8, 11.6, 8, 5.4, 3.6, 2.2]);
const BACK = curve([60, 88, 95, 105, 118, 130, 145, 165, 200, 235, 270], [112, 95, 86, 70, 54, 45, 39.5, 36, 33, 31, 28]);
const FLANK = curve([80, 86.4, 89, 93, 100, 112, 130, 150, 180, 200, 208, 218, 270], [2.5, 3, 5, 9, 13, 13, 11.8, 10.4, 8.4, 6.6, 4.4, 1.8, 1.2]);
const YOUT = curve([25, 45, 70, 90, 108, 125, 145, 200, 270], [2.5, 4.5, 7.5, 9.5, 8, 5.6, 4.6, 3.6, 2]);

function rim(front, q) {
  const kr = (259.4 - 60) / (270.2 - 60), dk = front ? .9 : 1;
  const mr = r => front && r > 60 ? 60 + (r - 60) * kr : r, mz = z => front ? (z > -84 ? z * dk : z > -120 ? lerp(-84 * dk, -104.4, (-84 - z) / 36) : -104.4 + (z + 120) * (148.6 / 159)) : z;
  const map = p => { const r = rad(p), k = r > 1e-6 ? mr(r) / r : 1; return [p[0] * k, p[1] * k, mz(p[2])]; };
  const F = new Acc(), G = new Acc(), n = k => Math.max(2, Math.round(k * q)), YS = [0, 1], HS = [-S36, C36]; // symmetry-plane normals
  const uvF = p => [Math.atan2(p[1], p[0]) / TAU, rad(p) / 60], ao = (...k) => (p, r) => [k[Math.min(r, k.length - 1)], .5];
  const lift = (P, f, d = 0) => P.map((p, i) => [p[0], p[1], -(typeof f === 'function' ? f(rad(p)) : f[i]) - (typeof d === 'function' ? d(p, i) : d)]);
  const off = (P, N, o, z) => P.map((p, i) => [p[0] + N[i][0] * (typeof o === 'function' ? o(p) : o), p[1] + N[i][1] * (typeof o === 'function' ? o(p) : o), z(p, i)]);
  const up = [0, 0, 1], fo = { hint: up, uv: uvF, map };

  /* ---- Y spoke: stem rail, yoke, arm, rim sector (half, y >= 0) ---- */
  const k0 = [37, 0], kc1 = [37, 6], kc2 = [112.3, 11.4], b0 = [31.3, 0], bc = [31.3, 10.7], bv = [113.8, 18.7], w0 = [125, 0], wc = [125, 15.2], wr = [243.6, 85.4];
  const Karc = arc3(k0, kc1, kc2, 1.6, n(5)), Barc = arc3(b0, bc, bv, 2.8, n(5)), Kc2 = arc3(kc1, kc2, [112.3, 0], 2.4, n(5)), Bv = arc3(bc, bv, [187, 60], 48, n(8));
  const nr = n(12), Krail = join(line(k0, Karc[0], 2), Karc, line(Karc[Karc.length - 1], Kc2[0], nr)), Brail = join(line(b0, Barc[0], 2), Barc, line(Barc[Barc.length - 1], Bv[0], nr));
  const Wc = arc3(w0, wc, wr, 3.4, n(6)), zY = r => DY(r), wedge = p => 1.1 * sstep(124, 142, rad(p));
  const F3 = (a, b, da = 0, db = 0) => F.patch([lift(a, zY, da), lift(b, zY, db)], fo);
  F.patch([lift(Krail, zY), lift(Brail, zY)], { ...fo, s0: YS });
  F3(line([112.3, 0], Kc2[Kc2.length - 1], 2), line(w0, Wc[0], 2));
  F.poly(lift(join(Kc2.slice().reverse(), Bv, Wc.slice().reverse()), zY), { ...fo, nrm: p => { const r = rad(p), e = (mz(-DY(r + 1)) - mz(-DY(r - 1))) / 2, l = Math.hypot(1, e); return [-e * p[0] / r / l, -e * p[1] / r / l, 1 / l]; } });
  const We = Wc[Wc.length - 1], Be = Bv[Bv.length - 1], W1 = [178, 46.6], W2 = [192.5, 55.2], B1 = [187, 60], B2 = [203, 80.2];
  const ringIn = 257.4, ringMid = 263.4, gY = 22.22, B3 = [249.5, 101.9], Bm = ringArc(ringMid, gY - .05, 40, 1)[0], zW = r => lerp(-DY(r) - .2, -1.35, sstep(222, 263.3, r)); // Bm: arm edge where the ring's inner cone starts
  const Wcr = ontoRing(W2, [240.5, 83.5], ringIn, 1, 4.2, n(7)), Wca = Wcr[0];
  const na = n(9), thinW = line(We, W1, na), thinB = line(Be, B1, na), kinkB = arc3(B1, [189.2, 62.2], B2, 5, 2), wideW = line(W2, Wca, n(6)), wideB = join(arc3([190, 63.7], B2, B3, 4, n(4)));
  F3(thinW, thinB, 0, p => wedge(p));
  const zBf = p => -DY(rad(p)) - lerp(1.1, .2, sstep(195, 217, rad(p))), facB = join([B1], kinkB, [wideB[0]]), facW = line(W1, W2, facB.length - 1); F.patch([lift(facW, zY), facB.map(p => [p[0], p[1], zBf(p)])], fo);
  const wb = join(wideB, line(wideB[wideB.length - 1], Bm, n(6))), ww = line(W2, Wca, wb.length - 1); F.patch([lift(ww, zY), wb.map(p => [p[0], p[1], zW(rad(p))])], fo);
  // ring sector: inner cone, bead, outer lip
  const nR = n(12), inA = join(ringArc(ringIn, 0, Math.atan2(Wcr[Wcr.length - 1][1], Wcr[Wcr.length - 1][0]) / D2R, nR), Wcr.slice().reverse()), mid = ringArc(ringMid, 0, gY - .05, inA.length - 1);
  const ringZ = r => r < ringMid ? lerp(2.7, 1.35, (r - ringIn) / (ringMid - ringIn)) : 0;
  const zRing = p => rad(p) > ringIn - .05 ? -2.7 : -2.5;
  const cone = (acc, A, B, o) => acc.patch([A.map(p => [p[0], p[1], zRing(p)]), B.map(p => [p[0], p[1], -1.35])], { ...o, nrm: p => { const r = rad(p); return [-.23 * p[0] / r, -.23 * p[1] / r, 1]; } }); cone(F, inA, mid, { ...fo, s0: YS });
  const at_ = (r, a0, a1, k, z) => ringArc(r, a0, a1, k).map(p => [p[0], p[1], z]), lip = (a0, a1, k, o) => { F.patch([at_(ringMid, a0, a1, k, -1.35), at_(ringMid + .55, a0, a1, k, -.35)], { ...fo, ...o }); F.patch([at_(ringMid + .55, a0, a1, k, -.35), at_(268.6, a0, a1, k, 0)], { ...fo, ...o }); F.patch([at_(268.6, a0, a1, k, 0), at_(269.6, a0, a1, k, -.35), at_(270.2, a0, a1, k, -1.4), at_(270.2, a0, a1, k, -8.6)], { hint: p => [p[0], p[1], 60], uv: uvF, map, ...o }); };
  lip(0, gY, n(12), { s0: YS });

  /* ---- hairpin (half), traced in its own frame ---- */
  const hW = [[93.8, 0], [93.8, 11.9], [251.6, 49.4]], hB = [[86.3, 0], [86.3, 16.45], [262.8, 59.5]], nose = n(6), leg = n(16);
  const hc1 = arc3(hW[0], hW[1], hW[2], 4.6, nose), hc2 = ontoRing(hW[1], hW[2], ringIn, 1, 4.2, n(7)), hb1 = arc3(hB[0], hB[1], hB[2], 5.4, nose), gH = 36 - 12.75, hbm = toH(ringArc(ringMid, gH + .03, 40, 1)[0]), zHr = r => lerp(-DH(r) - .15, -1.35, sstep(232, 263.3, r));
  const HW = join(line(hW[0], hc1[0], 2), hc1, line(hc1[nose], hc2[0], leg)).map(toH), HBf = join(line(hB[0], hb1[0], 2), hb1, line(hb1[nose], hbm, leg)).map(toH), HB = join(HBf, [toH([262.8, 59.5])]);
  const zH = r => DH(r); F.patch([lift(HW, zH), HBf.map(p => [p[0], p[1], zHr(rad(p))])], { ...fo, s0: HS });
  const hIn = join(hc2.map(toH), ringArc(ringIn, 36 - Math.atan2(hc2[hc2.length - 1][1], hc2[hc2.length - 1][0]) / D2R, 36, n(7))), hMid = ringArc(ringMid, gH + .03, 36, hIn.length - 1); cone(F, hIn, hMid, { ...fo, s1: HS }); lip(gH, 36, n(8), { s1: HS });

  /* ---- walls: a hairline black chamfer, then drafted flanks ---- */
  const wall = (P, z0, sgn, spec, o = {}) => { const N = normals(P, o.s0, o.s1).map(v => [v[0] * sgn, v[1] * sgn]), hint = p => { let b = 0, d = 1e9; for (let i = 0; i < P.length; i += 2) { const e = (P[i][0] * 1 - o.un(p)[0]) ** 2 + (P[i][1] - o.un(p)[1]) ** 2; if (e < d) { d = e; b = i; } } return [N[b][0], N[b][1], .25]; };
    const rows = [P.map((p, i) => [p[0], p[1], z0(p, i)]), off(P, N, .4, (p, i) => z0(p, i) - .4)]; G.patch(rows, { hint, map, s0: o.s0, s1: o.s1, uv: ao(1, .95) });
    G.patch([rows[1], ...spec.map(([f, z]) => off(P, N, f, z))], { hint, map, s0: o.s0, s1: o.s1, uv: ao(.95, ...spec.map(s => s[2])) }); return N; };
  const un = p => { const r = rad(p); if (!front || r <= 60) return p; const k = (60 + (r - 60) / kr) / r; return [p[0] * k, p[1] * k]; }, bk = p => -BACK(rad(p));
  const top = f => p => -f(rad(p));
  const ez = (p, k) => lerp(k, .6, sstep(251, 257.3, rad(p)));
  // Y window
  const Win = join(line(w0, Wc[0], 2), Wc, thinW, facW, ww, Wcr), WN = wall(Win, p => rad(p) > 252 ? zRing(p) : -zY(rad(p)), 1, [[p => ez(p, 1.1), p => lerp(-zY(rad(p)), bk(p), .35), .7], [p => ez(p, 2.4), p => bk(p) + 3, .38], [p => ez(p, 1.2), bk, .3]], { s0: YS, un });
  // outside of the Y: stem and arm, down to the slit
  const Bout = join(Brail, Bv, thinB, facB, wb, line(Bm, B3, 2)), zB = p => rad(p) > 263.5 ? 0 - .35 : rad(p) > 216 ? zW(rad(p)) : -zY(rad(p)) - lerp(wedge(p), .2, sstep(195, 217, rad(p)));
  const BN = wall(Bout, zB, -(-1), [[p => YOUT(rad(p)) * .18 + .4, p => lerp(zB(p), bk(p), .16), .85], [p => YOUT(rad(p)) * .5 + .4, p => lerp(zB(p), bk(p), .45), .55], [p => YOUT(rad(p)) + .4, p => bk(p) + 3, .32], [p => YOUT(rad(p)) - .8, bk, .3]], { s0: YS, un });
  // hairpin window and its sloping outer flank
  wall(HW.concat(hc2.map(toH).slice(1)), p => rad(p) > 252 ? zRing(p) : -zH(rad(p)), 1, [[p => ez(p, 1.1), p => lerp(-zH(rad(p)), bk(p), .35), .7], [p => ez(p, 2.4), p => bk(p) + 3, .38], [p => ez(p, 1.2), bk, .3]], { s0: HS, un });
  const fl = p => FLANK(rad(p)), zHB = p => rad(p) > 263.5 ? -.35 : zHr(rad(p));
  wall(HB, zHB, -1, [[p => fl(p) * .14 + .5, p => zHB(p) - .7 - fl(p) * .1, .95], [p => fl(p) * .45 + .4, p => zHB(p) - 1.2 - fl(p) * .42, .85], [p => fl(p) * .8 + .4, p => zHB(p) - 2 - fl(p) * .95, .68], [p => fl(p) + .4, p => zHB(p) - 3 - fl(p) * 1.5, .5], [p => fl(p) + 1.4, p => bk(p) + 2.5, .3], [p => fl(p) * .9, bk, .3]], { s0: HS, un });
  // backs
  const off2 = (P, N, o) => P.map((p, i) => { const k = typeof o === 'function' ? o(p) : o; return [p[0] + N[i][0] * k, p[1] + N[i][1] * k]; }), resample = (P, m) => { const L = [0]; for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); let k = 0; return Array.from({ length: m + 1 }, (_, i) => { const t = L[L.length - 1] * i / m; while (k < L.length - 2 && L[k + 1] < t) k++; const f = (t - L[k]) / (L[k + 1] - L[k] || 1); return [lerp(P[k][0], P[k + 1][0], f), lerp(P[k][1], P[k + 1][1], f)]; }); };
  const wbk = off2(Win, WN, 1.2), bbk = off2(Bout, BN, p => YOUT(rad(p)) - .8), iB = bbk.findIndex(p => p[0] > 106), i0 = bbk.findIndex(p => p[0] > 86), down = { hint: [0, 0, -1], map, uv: ao(.35) }, zb = P => P.map(p => [p[0], p[1], bk(p)]);
  G.patch([zb(resample(wbk, n(20))), zb(resample(bbk.slice(iB), n(20)))], down); G.patch([zb(line([bbk[i0][0], 0], wbk[0], 4)), zb(resample(bbk.slice(i0, iB + 1), 4))], down);
  { const a = HW, b = HB.slice(0, HW.length), NA = normals(a, HS), NB = normals(b, HS); G.patch([zb(off2(a, NA, 1.2)), zb(off2(b, NB, p => -fl(p) * .9))], down); }

  for (const [a, b, o] of [[0, Math.atan2(Wcr[Wcr.length - 1][1], Wcr[Wcr.length - 1][0]) / D2R, { s0: YS }], [36 - Math.atan2(hc2[hc2.length - 1][1], hc2[hc2.length - 1][0]) / D2R, 36, { s1: HS }]]) { const A = z => at_(ringIn, a, b, n(9), z), B_ = z => at_(ringIn - .4, a, b, n(9), z), C_ = z => at_(ringIn - .9, a, b, n(9), z), h = p => [-p[0], -p[1], 40]; G.patch([A(-2.7), B_(-3.1)], { hint: h, map, uv: ao(1, .95), ...o }); G.patch([B_(-3.1), C_(-9)], { hint: p => [-p[0], -p[1], 0], map, uv: ao(.95, .7), ...o }); }

  /* ---- channel that runs from the end of the slit out through the lip ---- */
  { const rs = [208, 211, 216, 224, 236, 248, 258, 262], on = (P, r) => { for (let i = P.length - 1; i > 0; i--) { const a = rad(P[i - 1]), b = rad(P[i]); if (a <= r && b >= r) { const t = (r - a) / (b - a); return [lerp(P[i - 1][0], P[i][0], t), lerp(P[i - 1][1], P[i][1], t)]; } } return P[P.length - 1]; };
    const fz = curve([205, 212, 225, 250, 262], [17, 13, 10.5, 9, 8.2]), rows = [0, .2, .5, .8, 1].map(t => rs.map((r, i) => { const bow = i < 2 ? (1 - (2 * t - 1) ** 2) * (i ? 1.5 : 4) : 0, a = on(Bout, r + bow), b = on(HB, r + bow); return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), -fz(r) - 1.6 * (1 - (2 * t - 1) ** 2)]; }));
    G.patch(rows, { hint: up, map, uv: (p, r, i) => [lerp(.22, .7, i / 7), .5] }); const e = rows.map(r => r[0]); G.patch([e, e.map(p => [p[0], p[1], bk(p)])], { hint: p => [-p[0], -p[1], 0], map, uv: ao(.22, .15) }); }

  /* ---- slot in the stem ---- */
  { const Kall = join(Krail, Kc2, line(Kc2[Kc2.length - 1], [112.3, 0], 2)), dep = p => 11.5 + 3 * sstep(90, 50, p[0]), hint = p => [-(p[0] - 75) * (p[0] < 45 || p[0] > 104 ? 1 : 0), -p[1] * 3, 2], zt = p => -zY(rad(p));
    const row = (side, inner, outer, z) => Kall.map(p => [p[0] + inner * sstep(39, 37, p[0]) - outer * sstep(108.5, 112.3, p[0]), p[1] * (1 - side / (5.5 + (p[0] - 37) * .072)), zt(p) - z(p)]), r0 = row(0, 0, 0, () => 0), r1 = row(.35, .35, .35, () => .35), r2 = row(1, .8, 2, p => dep(p) * .55), r3 = row(1.7, 1.3, 4.6, p => dep(p) - .9), r4 = row(2.7, 2.2, 6.4, dep);
    G.patch([r0, r1], { hint, map, s0: YS, s1: YS, uv: ao(1, .9) }); G.patch([r1, r2, r3, r4], { hint, map, s0: YS, s1: YS, uv: ao(.9, .6, .45, .5) }); G.patch([r4, r4.map(p => [p[0], 0, p[2] - .25])], { hint: up, map, uv: ao(.5, .55) }); }

  /* ---- hub between the stems, with the bolt pocket ---- */
  const HX = 56 * C36, HY = 56 * S36, RP = 14.3; // bolt centre in the Y frame
  { const HB0 = curve([20, 30, 42, 56, 68, 78, 86, 98], [92, 91.5, 90, 85.5, 75.5, 64, 54, 45]), nosePts = HB.filter(p => rad(p) < 112), RO = 97.5;
    const hub = (x, y) => { const r = Math.hypot(x, y), a = Math.abs(Math.atan2(y, x)) / D2R, side = sstep(31, 14, a) * sstep(56, 84, r), base = 10.7 + .0966 * (x - 31.3) + YOUT(r) * .62; let d = 1e9; for (let i = 1; i < nosePts.length; i++) { const p = nosePts[i - 1], q = nosePts[i], ex = q[0] - p[0], ey = q[1] - p[1], t = clamp(((x - p[0]) * ex + (y - p[1]) * ey) / (ex * ex + ey * ey)); d = Math.min(d, Math.hypot(p[0] + ex * t - x, p[1] + ey * t - y)); } const g = (v, w) => v > 0 ? Math.exp(-v * v / (w * w)) : 1; return -(HB0(r) + 7 * side) + 5 * g(y - base, 6.5) + 4 * g(d - FLANK(clamp(r, 88, 100)) * .7, 6); };
    const nt = n(40), T = [0, .03, .07, .13, .2, .28, .37, .46, .55, .64, .73, .82, .91, 1], rows = T.map(() => []), ends = [];
    for (let j = 0; j <= nt; j++) { const t = (36 - 180 * j / nt) * D2R, c = Math.cos(t), s = Math.sin(t), B = HX * c + HY * s, C = 56 * 56, th = t - 36 * D2R; let far = -B + Math.sqrt(B * B - (C - RO * RO)); { const i = B * B - (C - 27 * 27); if (i > 0 && -B - Math.sqrt(i) > 0) far = Math.min(far, -B - Math.sqrt(i)); if (s < -1e-6) far = Math.min(far, (2 - HY) / s); if (Math.cos(th) > .1 && Math.abs(Math.tan(th)) * 34 < 15.5) far = Math.min(far, 34 / Math.cos(th)); }
      T.forEach((k, m) => { const rr = m === 0 ? RP : m === 1 ? RP + .35 : m === 2 ? RP + 1.3 : lerp(RP + 1.3, far, (k - .07) / .93), x = HX + c * rr, y = HY + s * rr, e = sstep(RO - 4, RO, Math.hypot(x, y)); rows[m].push([x, y, hub(x, y) - 3 * e * e - (m === 0 ? 1.4 : m === 1 ? .55 : 0)]); }); }
    const uvH = p => [lerp(.5, .85, sstep(40, 84, rad(p))), .5]; G.patch(rows.slice(0, 3), { hint: up, map, s0: HS, s1: HS, uv: uvH });
    G.patch(rows.slice(2), { hint: up, map, uv: uvH, nrm: m => { const [x, y] = un(m), f = (a, b) => hub(a, b) - 3 * sstep(RO - 4, RO, Math.hypot(a, b)) ** 2, e = .5; let nx = -(f(x + e, y) - f(x - e, y)) / (2 * e) * dk, ny = -(f(x, y + e) - f(x, y - e)) / (2 * e) * dk; if (Math.abs(x * S36 - y * C36) < .05) { const k = nx * HS[0] + ny * HS[1]; nx -= k * HS[0]; ny -= k * HS[1]; } return [nx, ny, 1]; } });
    { const e = rows[T.length - 1].filter(p => Math.abs(rad(p) - RO) < .2); if (e.length > 1) G.patch([e, e.map(p => [p[0] * 1.004, p[1] * 1.004, p[2] - 5]), e.map(p => [p[0] * .985, p[1] * .985, -92])], { hint: p => [p[0], p[1], 5], map, uv: ao(.75, .5, .3) }); }
    const w = rows[0]; G.patch([w, w.map(p => [p[0], p[1], Math.min(p[2] - 2, -99)]), w.map(p => [HX + (p[0] - HX) * .93, HY + (p[1] - HY) * .93, -106])], { hint: p => [HX - p[0], HY - p[1], 0], map, s0: HS, s1: HS, uv: ao(.7, .3, .25) });
    const fl_ = w.map(p => [HX + (p[0] - HX) * .93, HY + (p[1] - HY) * .93, -106]); G.patch([fl_, fl_.map(() => [HX, HY, -106])], { hint: up, map, uv: ao(.25) }); }

  /* ---- ten copies ---- */
  const face = new Acc(), dark = new Acc(), P0 = 90 * D2R; for (let k = 0; k < 5; k++) for (const m of [false, true]) { face.copy(F, P0 + k * 72 * D2R, m, (u, v) => [(m ? -u : u) + k / 5, v]); dark.copy(G, P0 + k * 72 * D2R, m); }

  /* ---- barrel, hub core ---- */
  const bar = [[256.8, -8.4], [255.2, -14], [251.5, -17.5], [246.5, -19.5], [244.6, -22], [243, -31], [236, -45], [231, -54], [229.4, -61], [229.4, -92], [236, -105], [241.5, -118], [243.5, -160], [243.5, -236], [246, -250], [254, -261], [257, -273], [264, -279.6], [268.6, -280], [270.2, -278], [270.2, -273], [262, -268], [254.6, -262], [250, -200], [248.5, -122], [234, -96], [233.4, -60], [248, -37], [254.6, -25], [262, -14.5], [268, -12.6], [270.2, -10.6], [270.2, -8.4], [269.6, -7.8], [257.6, -7.8], [256.8, -8.4]];
  const aoB = curve([-281, -262, -236, -118, -92, -61, -45, -20, -8, 0], [.7, .5, .36, .32, .34, .4, .55, .75, .85, .85]); dark.rev(bar.slice().reverse(), n(110), { map, crease: .42, uv: p => [aoB(p[1]), .5] });
  dark.rev([[90.2, -48], [90.2, -92], [78, -106], [73, -118.5], [34, -119], [33, -112], [.01, -112]].reverse(), n(48), { map, uv: () => [.35, .5] });

  for (let i = 0; i < dark.count; i++) dark.t[i * 2] *= lerp(.55, 1, sstep(.1, .95, Math.abs(dark.n[i * 3 + 2])));

  /* ---- centre cap, bolts, valve, balance weights ---- */
  const weights = new Acc(), cz = -84, cap = new Acc(), steel = new Acc(), alu = new Acc(), bolt = new Acc();
  dark.rev([[29.5, -92], [28.3, cz - 1.2]], n(48), { map, uv: () => [.6, .5] }); steel.rev([[28.3, cz - 1.4], [28.1, cz - .3], [27.5, cz], [26.9, cz - .15], [26.7, cz - .6]], n(56), { map, crease: 1.2 });
  cap.rev([[26.8, cz - .55], [22, cz + .15], [17.2, cz + .55], [9, cz + .95], [.001, cz + 1.05]], n(48), { map, crease: 2, uv: (p, t, a) => [.5 + Math.cos(a) * p[0] / 53.6, .5 + Math.sin(a) * p[0] / 53.6] });
  for (let k = 0; k < 5; k++) { const a = P0 + (36 + 72 * k) * D2R, cx = Math.cos(a) * 56, cy = Math.sin(a) * 56, o = { cx, cy, map }, ph = k * 1.3; bolt.rev([[13.2, -106], [12.9, -103.6], [11.4, -102.6], [10.4, -102.4]], n(24), o); bolt.rev([[9.9, -103], [9.9, -91.2], [9, -90]], 6, { ...o, flat: true, ph }); bolt.rev([[9, -90], [6.6, -89.6], [5.9, -90.4], [5.3, -93.5], [.01, -93.8]], n(18), { ...o, ph }); }
  { const a = P0 + 36 * D2R, r0 = 236.5, z0 = -41, X = new THREE.Matrix4(), dir = new THREE.Vector3(-Math.cos(a) * .62, -Math.sin(a) * .62, .785).normalize(), o = map([Math.cos(a) * r0, Math.sin(a) * r0, z0]), qn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir), put = (acc, prof, seg, flat) => { const t = new Acc().rev(prof, seg, { flat, crease: .5 }), g = t.geo(); g.scale(1000, 1000, 1000); acc.add(g, X.compose(new THREE.Vector3(...o), qn, new THREE.Vector3(1, 1, 1))); };
    put(dark, [[9, -4], [8.8, 1], [7.6, 2.4], [.1, 2.4]], n(20)); put(steel, [[7.1, 2], [7.1, 6.4], [6.4, 7.2], [.1, 7.2]], 6, true); put(steel, [[3.7, 7], [3.7, 15], [.1, 15]], n(14)); put(alu, [[4.6, 13.5], [4.7, 14.2], [4.7, 23.4], [4, 24.6], [.1, 24.8]], n(16)); }
  { const a0 = -43 * D2R; for (let k = 0; k < 10; k++) { const a = a0 + k * 3.1 * D2R, c = map([0, 243, 0])[1] - 1.8, b = new THREE.BoxGeometry(3, c * 2.8 * D2R, 15), z = mz(-140); weights.add(b, new THREE.Matrix4().makeRotationZ(a).setPosition(Math.cos(a) * c, Math.sin(a) * c, z)); } }
  { // one stem carries a bar and a small M badge in its slot
    const M = (x, y, z) => map([x, y, z]), zt = x => -DY(x), t = new Acc(), tf = new Acc(), bar_ = (x0, x1, h) => { const hy = 6.4; tf.patch([[M(x0, -hy, zt(x0) - h), M(x0, hy, zt(x0) - h)], [M(x1, -hy, zt(x1) - h), M(x1, hy, zt(x1) - h)]], { hint: up, uv: uvF }); t.patch([[M(x1, -hy, zt(x1) - h), M(x1, hy, zt(x1) - h)], [M(x1 + .8, -hy, zt(x1) - 12), M(x1 + .8, hy, zt(x1) - 12)]], { hint: [1, 0, 0], uv: ao(.9, .5) }); }; bar_(46, 49, .1);
    face.copy(tf, P0, false); dark.copy(t, P0, false); const b = new Acc(); b.patch([[M(37.2, 5.8, zt(37.2) - 2.6), M(46.2, 6.5, zt(46.2) - 2.6)], [M(37.2, -5.8, zt(37.2) - 2.6), M(46.2, -6.5, zt(46.2) - 2.6)]], { hint: up, uv: (p, r, i) => [r, i] }); b.t = b.t.map((v, i) => v); cap.badge = new Acc().copy(b, P0); }
  return { face, dark, cap, badge: cap.badge, steel, alu, bolt, weights };
}

/* ================= tyre ================= */
const PITCH = 60;
function tyre(front, q) {
  const R = front ? 338.5 : 339.5, rf = front ? 259.4 : 270.2, half = front ? 127.7 : 140.5, zc = -half, T = new Acc(), S = new Acc();
  const kr = (R - rf) / 69.3, rr = r => rf + (r - 270.2) * kr; // sidewall drawn for the rear, stretched for the front
  // outboard sidewall: bead, rim protector, lettering band, shoulder line
  const side = [[258, -18], [266, -11], [270.6, -9], [272.6, -5.6], [274.6, -2], [277.4, .6], [281, 1.9], [284.6, 2.2], [286.8, 1.7], [287.7, .5], [288.8, .15], [292, .9], [299, 2.1], [307, 2.5], [314, 1.7], [319.2, .1], [320.6, -.35], [321.1, -1], [322, -1.15], [322.6, -1.2], [322.5, -2.6], [323.8, -7.5]].map(([r, z]) => [rr(r), z]);
  const lo = rr(270.6), hi = rr(322.6), seg = Math.round(132 * q), row0 = front ? 0 : .5;
  const uvS = (p, f) => [-f * 2, row0 + .5 * clamp((p[0] - lo) / (hi - lo), .004, .996)], plain = p => [.0, row0 + .5 * .004];
  S.rev(side.slice().reverse(), seg, { crease: .62, uv: uvS }); S.rev(side.map(([r, z]) => [r, 2 * zc - z]), seg, { crease: .62, uv: plain });
  S.rev([[side[0][0], 2 * zc - side[0][1]], [side[0][0], side[0][1]]].reverse(), Math.round(48 * q), { uv: plain });
  // tread: one pitch in (u, w, depth) space, then 60 slightly irregular copies
  const wk = half / 140.5, W = w => w * wk, crown = curve([0, 40, 80, 100, 112, 121, 128, 133.5, 137, 139.2], [0, -.25, -1.1, -2.2, -3.7, -6, -9.4, -13.4, -16.9 * 1, -(R - hi)]), end = 139.2;
  const top = w => R + crown(Math.abs(w) / wk), quads = []; // each patch: {us, ws, d(u,w), k: which way a wall faces}
  const skew = w => { const a = Math.abs(w) / wk; return w > 0 ? .16 * sstep(80, 140, a) ** 1 - .05 : -.12 * sstep(80, 140, a) + .05; };
  const gr = [[73, 8.4], [25, 12.6], [-25, 12.6], [-74, 10.6]].map(([c, w]) => [W(c), W(w) / 2]), G = 6.6, dr = .9;
  const patch = (us, ws, d, k = 0) => quads.push({ us, ws, d, k });
  // shoulders, cut by a lateral groove once per pitch
  for (const s of [1, -1]) { const g = s > 0 ? gr[0] : gr[3], w0 = Math.abs(g[0]) + g[1], ws = [w0 - .25, w0 + .35, W(88), W(98), W(107), W(114.5), W(121), W(126), W(130), W(133.5), W(136.6), W(end)].map(w => w * s), gw = s > 0 ? .052 : .06, dep = w => { const a = Math.abs(w) / wk; return s > 0 ? 5.4 * sstep(83, 90, a) * sstep(137.4, 126, a) : 5.6 * sstep(137.4, 126, a); };
    const sk = w => Math.abs(w) < w0 ? .55 : 0; patch([gw, .27, .5, .73, 1 - gw], ws, (u, w) => sk(w)); patch([1 - gw, 1 - gw * .5], ws, (u, w) => Math.max(sk(w), dep(w) * (u > 1 - gw * .75 ? 1 : 0)), 'u+'); patch([-gw * .5, gw * .5], ws, (u, w) => Math.max(sk(w), dep(w)), 2); patch([gw * .5, gw], ws, (u, w) => Math.max(sk(w), dep(w) * (u < gw * .75 ? 1 : 0)), 'u-'); }
  const us = [0, .5, 1]; for (const [c, h] of gr) { patch(us, [c + h, c + h - dr], (u, w) => w > c + h - dr / 2 ? 0 : G, 'w-'); patch(us, [c + h - dr, c - h + dr], () => G, 2); patch(us, [c - h + dr, c - h], (u, w) => w < c - h + dr / 2 ? 0 : G, 'w+'); }
  for (let i = 0; i < 3; i++) { const a = gr[i][0] - gr[i][1], b = gr[i + 1][0] + gr[i + 1][1]; patch(us, [a, lerp(a, b, .03), lerp(a, b, .5), lerp(a, b, .97), b], (u, w) => (Math.abs(w - a) < 1e-6 || Math.abs(w - b) < 1e-6) ? .5 : 0); }
  const rn = seeded(11), wd = Array.from({ length: PITCH }, () => [.9, 1, 1.12][rn() * 3 | 0]), tot = wd.reduce((a, b) => a + b); let acc = 0;
  for (let k = 0; k < PITCH; k++) { const a0 = acc / tot * TAU, da = wd[k] / tot * TAU, m = TAU / PITCH, E = .06, U = u => u <= E ? u * m : u >= 1 - E ? da - (1 - u) * m : lerp(E * m, da - E * m, (u - E) / (1 - 2 * E)); acc += wd[k];
    for (const { us, ws, d, k: kind } of quads) { const rows = ws.map(w => us.map(u => { const a = -(a0 + U(u) + skew(w) * m), r = top(w) - d(u, w); return [Math.cos(a) * r, Math.sin(a) * r, w + zc]; }));
      T.patch(rows, { hint: kind === 'u+' ? p => [p[1], -p[0], 0] : kind === 'u-' ? p => [-p[1], p[0], 0] : kind === 'w+' ? [0, 0, 1] : kind === 'w-' ? [0, 0, -1] : p => [p[0], p[1], 0], uv: (p, r, i) => [(us[i] + (k % 4)) * .25, .5 + ws[r] / wk / 280] }); } }
  return { tread: T, side: S };
}

/* ================= disc ================= */
function disc(front, q) {
  const R = front ? 190 : 185, r0 = front ? 116 : 119, t = front ? 18 : 14, pl = front ? 9.5 : 8.2, n = k => Math.max(3, Math.round(k * q)), A = new Acc(), V = new Acc(), H = new Acc(), P = new Acc();
  const sw = r => -.0058 * (r - r0), SEC = 8, da = TAU / SEC, hr = 3.4, hs = n(12), rows = [[128, 142.5, 157, 171.5], [121.5, 135.5, 150, 164.5]].map(l => l.map(r => r0 + 4.5 + (r - 121.5) * (R - 9 - r0 - 4.5) / 50.5));
  const cen = []; for (let k = 0; k < 2; k++) for (const r of rows[k]) { const a = (k + .5) * da / 2 + sw(r); cen.push([Math.cos(-a) * r, Math.sin(-a) * r]); } // spiral pattern: 16 rows, alternating radii
  const pol = (r, a) => [Math.cos(-a - sw(r)) * r, Math.sin(-a - sw(r)) * r], no = n(12), out = [], C = .9; for (let i = 0; i <= no; i++) out.push(pol(r0 + C, da * i / no)); for (let i = 1; i < 9; i++) out.push(pol(lerp(r0 + C, R - C, i / 9), da)); for (let i = no; i >= 0; i--) out.push(pol(R - C, da * i / no)); for (let i = 8; i > 0; i--) out.push(pol(lerp(r0 + C, R - C, i / 9), 0));
  const circ = (c, r) => Array.from({ length: hs }, (_, i) => [c[0] + Math.cos(-i / hs * TAU) * r, c[1] + Math.sin(-i / hs * TAU) * r]);
  const S = new Acc(), W = new Acc(); for (const s of [1, -1]) { const z = p => [p[0], p[1], s * t];
    S.poly(out.map(z), { hint: [0, 0, s], holes: cen.map(c => circ(c, hr + .7).map(z)) });
    for (const c of cen) { const a = circ(c, hr + .7), b = circ(c, hr); S.patch([a.map(z), b.map(p => [p[0], p[1], s * (t - .7)])], { closed: true, hint: p => [c[0] - p[0], c[1] - p[1], s * 3] }); W.patch([b.map(p => [p[0], p[1], s * (t - .7)]), b.map(p => [p[0], p[1], s * (t - pl)])], { closed: true, hint: p => [c[0] - p[0], c[1] - p[1], 0] }); } }
  for (let k = 0; k < SEC; k++) { A.copy(S, k * da); V.copy(W, k * da); }
  const se = n(112); A.rev([[R - C, -t], [R, -t + C], [R, -t + pl - .8], [R - .8, -t + pl]].reverse(), se, { crease: .4 }); A.rev([[R - .8, t - pl], [R, t - pl + .8], [R, t - C], [R - C, t]].reverse(), se, { crease: .4 });
  V.rev([[r0 + 1, t - pl], [R - .8, t - pl]].reverse(), se); V.rev([[r0 + 1, -t + pl], [R - .8, -t + pl]], se); A.rev([[r0 + C, -t], [r0, -t + C], [r0, t - C], [r0 + C, t]], n(72), { crease: .4 });
  for (let i = 0; i < 48; i++) { const a = i / 48 * TAU, L = [0, .25, .5, .75, 1].map(k => { const r = lerp(r0 + 3, R - 3.5, k), th = -a + .30 * k * k + .1 * k; return [r, th]; }), sideOf = o => [-1, 1].map(s => L.map(([r, th]) => [Math.cos(th + o / r) * r, Math.sin(th + o / r) * r, s * (t - pl)])); V.patch(sideOf(2.2), { hint: p => [-p[1], p[0], 0] }); V.patch(sideOf(-2.2), { hint: p => [p[1], -p[0], 0] }); const e = L[4]; V.patch([-1, 1].map(s => [-2.2, 2.2].map(o => [Math.cos(e[1] + o / e[0]) * e[0], Math.sin(e[1] + o / e[0]) * e[0], s * (t - pl)])), { hint: p => [p[0], p[1], 0] }); }
  // aluminium hat with ten lobes riveted to the ring
  const hz = front ? 40.5 : 38.4, rh = front ? 90 : 94; H.rev([[rh + 3, t - 3], [rh + 1.4, t + 3], ...(front ? [[rh, t + 6.5], [rh, t + 9], [79.6, hz - 1.1], [78, hz]] : [[rh, t + 8], [rh, hz - 5], [rh - 1.6, hz - 1.4], [rh - 5, hz]]), [40, hz]], n(72), { crease: front ? .4 : .7 }); H.rev([[40, hz - 7], [rh - (front ? 13 : 8), hz - 7], [rh - 7, t - 4], [rh + 3, t - 4]], n(48)); if (!front) H.rev([[rh, hz - 14], [rh + 1.1, hz - 14.6], [rh + 1.1, hz - 17], [rh, hz - 17.6]].reverse(), n(72));
  { const N = 10, m = n(160), lob = a => { const c = Math.cos(a * N); return lerp(rh + 5, r0 + 8.5, sstep(-.25, .55, c)); }, o = Array.from({ length: m }, (_, i) => { const a = i / m * TAU, r = lob(a); return [Math.cos(a) * r, Math.sin(a) * r]; }), inn = Array.from({ length: m }, (_, i) => { const a = i / m * TAU; return [Math.cos(a) * (rh + .5), Math.sin(a) * (rh + .5)]; }), zz = (l, z, k = 1) => l.map(p => [p[0] * k, p[1] * k, z]); H.patch([zz(inn, t + 3.4), zz(o, t + 3.4, .992)], { closed: true, hint: [0, 0, 1] }); H.patch([zz(o, t + 3.4, .992), zz(o, t + 2.6), zz(o, t - 5)], { closed: true, hint: p => [p[0], p[1], 0] });
    for (let i = 0; i < N; i++) { const a = i / N * TAU, cx = Math.cos(a) * (r0 + 2.2), cy = Math.sin(a) * (r0 + 2.2); P.rev([[5.6, t + 3.2], [5.6, t + 4.6], [4.8, t + 5.3], [3.2, t + 5.3], [2.8, t + 4.4], [.01, t + 4.4]].slice(), n(14), { cx, cy }); } }
  return { ring: A, vent: V, hat: H, pin: P };
}

/* ================= calipers (local: axis z on the rotor mid-plane, centred on angle a0) ================= */
const rrect = (r0, r1, z0, z1, c, k = 4) => { const o = [], K = [[r1, z1, 1, 1, c[0], 0], [r0, z1, -1, 1, c[1], 1], [r0, z0, -1, -1, c[2], 2], [r1, z0, 1, -1, c[3], 3]]; for (const [r, z, sr, sz, q, i] of K) for (let j = 0; j <= k; j++) { const a = (i + j / k) * Math.PI / 2; o.push([r - sr * q + Math.cos(a) * q, z - sz * q + Math.sin(a) * q]); } return o; };
// loft a closed (r, z) section along the arc, with rounded ends
function arcLoft(acc, a0, as, sec, hintOut = true) {
  const rows = [], mid = l => { let r = 0, z = 0; for (const p of l) { r += p[0]; z += p[1]; } return [r / l.length, z / l.length]; }, put = (l, a) => l.map(([r, z]) => [Math.cos(a0 + a) * r, Math.sin(a0 + a) * r, z]), sh = (l, k) => { const c = mid(l); return l.map(p => { const d = Math.min(Math.hypot(p[0] - c[0], p[1] - c[1]), k), m = Math.hypot(p[0] - c[0], p[1] - c[1]) || 1; return [p[0] - (p[0] - c[0]) / m * d, p[1] - (p[1] - c[1]) / m * d]; }); };
  const n = as.length - 1, e = 2.6, f = sec(as[0]), g = sec(as[n]), rm = mid(f)[0]; rows.push(put(sh(f, e), as[0]), put(sh(f, e * .3), as[0] + Math.sign(as[n] - as[0]) * e * .3 / rm), put(f, as[0] + Math.sign(as[n] - as[0]) * e / rm)); for (let i = 1; i < n; i++) rows.push(put(sec(as[i]), as[i])); rows.push(put(g, as[n] - Math.sign(as[n] - as[0]) * e / rm), put(sh(g, e * .3), as[n] - Math.sign(as[n] - as[0]) * e * .3 / rm), put(sh(g, e), as[n]));
  const cs = rows.map(r => { let x = 0, y = 0, z = 0; for (const p of r) { x += p[0]; y += p[1]; z += p[2]; } return [x / r.length, y / r.length, z / r.length]; });
  acc.patch(rows, { closed: true, hint: p => { let b = 0, d = 1e9; cs.forEach((c, i) => { const q = (c[0] - p[0]) ** 2 + (c[1] - p[1]) ** 2; if (q < d) { d = q; b = i; } }); return [p[0] - cs[b][0], p[1] - cs[b][1], p[2] - cs[b][2]]; } });
  for (const k of [0, rows.length - 1]) { const c = cs[k], d = cs[k ? k - 1 : 1], nn = [c[0] - d[0], c[1] - d[1], 0], l = Math.hypot(nn[0], nn[1]), b = acc.count; acc.v(c, nn[0] / l, nn[1] / l, 0); rows[k].forEach(p => acc.v(p, nn[0] / l, nn[1] / l, 0)); const m = rows[k].length; for (let i = 0; i < m; i++) { const j = (i + 1) % m, A = rows[k][i], B = rows[k][j], cr = [(A[1] - c[1]) * (B[2] - c[2]) - (A[2] - c[2]) * (B[1] - c[1]), (A[2] - c[2]) * (B[0] - c[0]) - (A[0] - c[0]) * (B[2] - c[2])]; if (cr[0] * nn[0] + cr[1] * nn[1] > 0) acc.i.push(b, b + 1 + i, b + 1 + j); else acc.i.push(b, b + 1 + j, b + 1 + i); } }
}
const span = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => lerp(a, b, i / n));
const cylAlong = (acc, from, to, r, seg = 16, r2 = r) => { const A = new THREE.Vector3(...from), B = new THREE.Vector3(...to), d = B.clone().sub(A), g = new THREE.CylinderGeometry(r2, r, d.length(), seg); acc.add(g, new THREE.Matrix4().compose(A.clone().add(B).multiplyScalar(.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1))); };
const wire = (acc, pts, r, seg = 40) => acc.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), seg, r, 8), new THREE.Matrix4());

function caliperFront(q) {
  const a0 = Math.PI + .26, EX = 25, B = new Acc(), D = new Acc(), S = new Acc(), I = new Acc(), L = new Acc(), RB = new Acc(), R = 190, n = k => Math.max(4, Math.round(k * q)), at = (r, a, z) => [Math.cos(a0 + a) * r, Math.sin(a0 + a) * r, z];
  const pl = (x, a, b, w) => sstep(a - w, a + w, x) * (1 - sstep(b - w, b + w, x)), SP = .70, lobes = a => { const x = Math.abs(a); return Math.max(pl(x, -1, .21, .022), pl(x, .285, .59, .024)); };
  for (const s of [1, -1]) arcLoft(B, a0, span(-SP, SP, n(72)), a => { const x = Math.abs(a), l = lobes(a), tp = sstep(SP, .57, x), ce = pl(x, -1, .21, .022), r0 = 121 / Math.cos(a) + 5 * (1 - tp) - 2.5 * l, r1 = lerp(204, 212.5, tp) - 1.2 * (1 - l), z1 = lerp(46 + (s > 0 ? 9 : 0), 58 + (s > 0 ? EX : 0), tp) + (s > 0 ? 7.2 : 5) * l - (s > 0 ? 1.2 * ce : 0), sec = rrect(r0, r1, 34, z1, [lerp(9, 13, l), lerp(9, 15, l), 2.5, 3], n(5)); return s > 0 ? sec : sec.map(([r, z]) => [r, -z]); });
  for (const [a, b] of [[-.66, -.38], [.38, .66], [-.05, .05]]) arcLoft(B, a0, span(a, b, n(8)), x => rrect(R + 5, R + (Math.abs(x) < .1 ? 18 : 21.5), -44, 44, [6, 2, 2, 6], 3));
  for (const s of [1, -1]) { const P = (r0, r1, z0, z1, a, m) => arcLoft(m, a0, span(-a, a, n(14)), () => { const e = rrect(r0, r1, z0, z1, [1, 1, 1, 1], 1); return s > 0 ? e : e.map(([r, z]) => [r, -z]); }); P(121, 188, 18.6, 28.5, .36, D); P(118, 193.5, 28.6, 33.8, .374, I); for (const e of [1, -1]) cylAlong(I, at(196, e * .345, s * 28.8), at(196, e * .345, s * 33.4), 6, n(12)); }
  for (const e of [1, -1]) { cylAlong(S, at(201.5, e * .215, -47), at(201.5, e * .215, 47), 3, n(12)); cylAlong(S, at(201.5, e * .215, 46), at(201.5, e * .215, 50), 5, n(12)); }
  arcLoft(S, a0, span(-.285, -.07, 6), () => rrect(197, 198.2, -31, 31, [.4, .4, .4, .4], 1)); arcLoft(S, a0, span(.07, .285, 6), () => rrect(197, 198.2, -31, 31, [.4, .4, .4, .4], 1));
  for (const z of [48, -46]) { cylAlong(S, at(208, -.58, z), at(217, -.58, z), 5.2, 6); cylAlong(S, at(216, -.58, z), at(222, -.58, z), 3.1, n(12)); cylAlong(RB, at(221, -.58, z), at(226, -.58, z), 4.4, n(12), 3.6); }
  for (const e of [1, -1]) { arcLoft(B, a0, span(e * .46, e * .68, 6), () => rrect(128, 160, -92, -50, [5, 5, 5, 5], 3)); cylAlong(S, at(144, e * .57, -97), at(144, e * .57, -91), 9.5, 6); }
  wire(RB, [at(176, .3, -60), at(172, .28, -78), at(150, .3, -100), at(112, .4, -118)], 5.4, 30); cylAlong(S, at(178, .3, -58), at(174, .29, -70), 7, 6);
  // logo lies on the flat middle lobe; reads upward, tops outboard of the hub
  const zl = 58 + EX + 7.2 - 1.2 + .3, r0 = 142, r1 = 158.5, da = .134; L.patch([r0, r1].map(r => span(da, -da, 12).map(a => at(r, a, zl))), { hint: [0, 0, 1], uv: (p, r, i) => [i / 12, r] });
  return { body: B, pad: D, steel: S, iron: I, rubber: RB, logo: L };
}
function caliperRear(q) {
  const a0 = 0, B = new Acc(), D = new Acc(), S = new Acc(), I = new Acc(), L = new Acc(), RB = new Acc(), R = 185, n = k => Math.max(4, Math.round(k * q)), at = (r, a, z) => [Math.cos(a0 + a) * r, Math.sin(a0 + a) * r, z];
  // outboard: two fingers joined by a bridge
  for (const e of [1, -1]) arcLoft(B, a0, span(e * .055, e * .37, n(22)), a => { const x = Math.abs(a), t = sstep(.37, .27, x) * sstep(.05, .10, x); return rrect(lerp(142, 131, t), 207 - 3 * (1 - t), 27, lerp(41, 47, t), [lerp(7, 11, t), lerp(6, 10, t), 2, 3], n(4)); });
  arcLoft(B, a0, span(-.35, .35, n(28)), a => { const x = Math.abs(a), w = 1 - sstep(.05, .1, x); return rrect(R + 5.5, 206.5 - 3 * w, -58, 38, [7, 2, 2, 7], n(4)); }); arcLoft(B, a0, span(-.07, .07, 6), () => rrect(170, 200, 28, 40, [4, 4, 2, 2], 3));
  arcLoft(B, a0, span(-.33, .33, n(24)), a => { const t = sstep(.33, .2, Math.abs(a)); return rrect(lerp(150, 118, t), 206, lerp(-52, -66, t), -30, [3, 3, 10, 10], n(4)); });
  B.rev([[33, -62], [33, -78], [30, -83], [.1, -83]].map(([r, z]) => [r, z]).reverse().map(p => p), n(32), { cx: 156, cy: 0 }); // piston housing
  D.rev([[24, -82], [24, -116], [20, -121], [.1, -121]].reverse(), n(28), { cx: 156, cy: 0 }); D.add(new THREE.BoxGeometry(30, 62, 26), new THREE.Matrix4().makeTranslation(150, -36, -102)); // parking-brake actuator
  for (const s of [1, -1]) { const P = (r0, r1, z0, z1, a, m) => arcLoft(m, a0, span(-a, a, n(12)), () => { const e = rrect(r0, r1, z0, z1, [1, 1, 1, 1], 1); return s > 0 ? e : e.map(([r, z]) => [r, -z]); }); P(124, 183, 14.6, 22.5, .33, D); P(122, 187, 22.6, 26.6, .345, I); }
  // carrier
  for (const e of [1, -1]) { arcLoft(I, a0, span(e * .395, e * .485, 5), () => rrect(134, 203, -40, 36, [5, 5, 5, 5], 3)); for (const z of [-41]) { cylAlong(RB, at(188, e * .44, z), at(188, e * .44, z - 9), 9.5, n(16)); cylAlong(RB, at(188, e * .44, z - 9), at(188, e * .44, z - 19), 8, n(16)); cylAlong(S, at(188, e * .44, z - 19), at(188, e * .44, z - 27), 8.4, 6); } }
  arcLoft(I, a0, span(-.485, .485, n(20)), () => rrect(126, 141, 25, 36.5, [4, 4, 3, 3], 3)); arcLoft(I, a0, span(-.485, .485, n(20)), () => rrect(120, 140, -46, -30, [4, 4, 4, 4], 3));
  // pressed clip between the fingers, abutment clips, bleed nipple, hose
  arcLoft(S, a0, span(-.045, .045, 4), () => rrect(150, 168, 28, 33, [1, 1, 1, 1], 1));
  for (const e of [1, -1]) arcLoft(S, a0, span(e * .385, e * .41, 3), () => rrect(150, 176, 34, 38.6, [1, 1, 1, 1], 1));
  cylAlong(S, at(196, .26, -60), at(207, .27, -72), 5, 6); cylAlong(RB, at(206, .27, -71), at(213, .275, -79), 4.2, n(12), 3.4); wire(RB, [at(150, -.16, -66), at(140, -.2, -92), at(118, -.3, -112), at(90, -.5, -124)], 5.2, 26);
  return { body: B, pad: D, steel: S, iron: I, rubber: RB, logo: L };
}

/* ================= assembly ================= */
export function buildWheels(add, q = 1) {
  for (const front of [true, false]) {
    const x = front ? DIM.xf : DIM.xr, tz = front ? DIM.tf : DIM.tr, dz = (front ? .9407 : .9314) - tz, zd = front ? -.0163 : -.030, r = rim(front, q), t = tyre(front, q), d = disc(front, q), c = front ? caliperFront(q) : caliperRear(q);
    const spin = [['tire', 'w_tread', t.tread, dz], ['tire', 'w_sidewall', t.side, dz], ['rim', 'w_rimgloss', r.dark, dz], ['rim', 'w_rimface', r.face, dz], ['rim', 'w_roundel', r.cap, dz], ['rim', 'w_mbadge', r.badge, dz], ['rim', 'steel', r.steel, dz], ['rim', 'alu', r.alu, dz], ['rim', 'dark', r.bolt, dz], ['rim', 'iron', r.weights, dz]].map(([a, m, g, z]) => [a, m, g.geo(z, m === 'w_rimface')]);
    const ring = [['disc', 'disc', d.ring], ['disc', 'w_vent', d.vent], ['disc', 'alu', d.hat], ['disc', 'steel', d.pin]].map(([a, m, g]) => [a, m, g.geo(zd)]), cal = [['caliper', c.body], ['dark', c.pad], ['steel', c.steel], ['iron', c.iron], ['rubber', c.rubber], ['w_mlogo', c.logo]].filter(e => e[1].i.length).map(([m, g]) => [m, g.geo(zd)]);
    for (const s of [1, -1]) { const k = (x > 0 ? 'F' : 'R') + (s > 0 ? 'R' : 'L'), w = { wheel: k, spin: true };
      for (const [a, m, g] of spin) add(a + '.' + k, m, s > 0 ? g : turned(g), { ...w }); for (const [a, m, g] of ring) add(a + '.' + k, m, s > 0 ? g : mirrored(g), { ...w });
      for (const [m, g] of cal) add('caliper.' + k, m, s > 0 ? g : m === 'w_mlogo' ? flipU(mirrored(g)) : mirrored(g), { wheel: k }); }
  }
}

/* ================= materials ================= */
const canvas = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d', { willReadFrequently: true }), w, h); return c; };
const tex = (c, { srgb = true, an = 8 } = {}) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = an; return t; };
// grey-scale height canvas -> tangent-space normal map
function normalTex(c, k, an = 8) {
  const w = c.width, h = c.height, s = c.getContext('2d').getImageData(0, 0, w, h).data, H = new Float32Array(w * h), o = new Uint8Array(w * h * 4); for (let i = 0; i < w * h; i++) H[i] = s[i * 4] / 255;
  for (let y = 0; y < h; y++) { const u = (y ? y - 1 : 0) * w, m = y * w, d = (y < h - 1 ? y + 1 : y) * w, q = (h - 1 - y) * w; for (let x = 0; x < w; x++) { const l = x ? x - 1 : w - 1, r = x < w - 1 ? x + 1 : 0, dx = (H[m + r] * 2 + H[u + r] + H[d + r] - H[m + l] * 2 - H[u + l] - H[d + l]) * k, dy = (H[u + x] * 2 + H[u + l] + H[u + r] - H[d + x] * 2 - H[d + l] - H[d + r]) * k, z = 127 / Math.sqrt(1 + dx * dx + dy * dy), j = (q + x) * 4; o[j] = 128 - dx * z; o[j + 1] = 128 - dy * z; o[j + 2] = 128 + z; o[j + 3] = 255; } }
  const t = new THREE.DataTexture(o, w, h); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = an; t.needsUpdate = true; return t;
}
const SANS = '"Helvetica Neue",Helvetica,Arial,sans-serif';
function sidewall(q) {
  const W = q < .8 ? 2048 : 4096, k = W / 4096, H = 1024 * k, draw = (g, ink) => { // two rows: rear size on the canvas top, front size below
    ['285/30 ZR20', '275/35 ZR19'].forEach((size, row) => { g.save(); g.scale(k, k); g.translate(0, row * 512); g.beginPath(); g.rect(0, 0, 4096, 512); g.clip(); ink(g, size, row); g.restore(); }); };
  const type = (g, s, x, y, px, wd = 1, st = '700', sp = 0, it = false) => { g.save(); g.translate(x, y); g.scale(wd, 1); g.font = `${it ? 'italic ' : ''}${st} ${px}px ${SANS}`; g.letterSpacing = sp + 'px'; g.textBaseline = 'middle'; g.fillText(s, 0, 0); g.restore(); };
  const marks = (g, size, row, on, off) => {
    g.fillStyle = on; type(g, size, 330, 212, 172, 1.3, '800', 10, true); type(g, row ? '(100Y)' : '(99Y)', 1790, 212, 84, 1.25, '700', 4);
    type(g, 'RADIAL TUBELESS', 2290, 176, 44, 1.2, '700', 5); type(g, 'OUTSIDE', 2290, 246, 58, 1.35, '800', 10); type(g, 'TREADWEAR 300  TRACTION AA  TEMPERATURE A', 3000, 168, 32, 1.12, '600', 3); type(g, 'MAX LOAD 775 KG (1709 LBS)  MAX PRESS 340 KPA (50 PSI)', 3000, 216, 28, 1.06, '600', 2); type(g, 'TREAD 5 PLIES   SIDEWALL 2 PLIES', 3000, 260, 28, 1.06, '600', 2);
    // chequer flash and direction chevrons either side of the size
    for (let i = 0; i < 9; i++) { g.beginPath(); const x = 64 + i * 25; g.moveTo(x, 285); g.lineTo(x + 13, 285); g.lineTo(x + 68, 140); g.lineTo(x + 55, 140); g.fill(); } for (let i = 0; i < 7; i++) { g.beginPath(); const x = 2790 + i * 25; g.moveTo(x, 285); g.lineTo(x + 13, 285); g.lineTo(x + 68, 140); g.lineTo(x + 55, 140); g.fill(); }
  };
  const height = canvas(W, H, g => { g.fillStyle = '#606060'; g.fillRect(0, 0, W, H); draw(g, (g, size, row) => {
    g.fillStyle = '#4c4c4c'; g.fillRect(0, 116, 4096, 196); g.fillStyle = '#606060'; g.fillRect(0, 120, 4096, 188); // very shallow lettering band
    for (const [y, h, c] of [[26, 7, '#8a8a8a'], [40, 3, '#454545'], [58, 3, '#7a7a7a'], [98, 4, '#7c7c7c'], [326, 4, '#7c7c7c'], [360, 3, '#474747']]) { g.fillStyle = c; g.fillRect(0, y, 4096, h); }
    g.fillStyle = '#727272'; for (let x = 0; x < 4096; x += 16) g.fillRect(x, 64, 7, 30); // fine knurl below the shoulder
    g.fillStyle = '#3c3c3c'; for (let i = 0; i < 26; i++) g.fillRect(i * 157.54 + 40, 398, 5, 92); // mould vents on the rim protector
    marks(g, size, row, '#c2c2c2'); }); });
  const rn = seeded(5), col = canvas(W / 2, H / 2, (g, w, h) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { const v = 205 + rn() * 50 | 0; g.fillStyle = `rgba(${v},${v},${v - 4},.16)`; g.beginPath(); g.ellipse(rn() * w, rn() * h, 20 + rn() * 120, 3 + rn() * 14, 0, 0, 7); g.fill(); } g.save(); g.scale(.5, .5); draw(g, (g, size, row) => { g.fillStyle = 'rgba(120,120,122,.28)'; g.fillRect(0, 398, 4096, 114); g.fillStyle = 'rgba(70,70,72,.35)'; g.fillRect(0, 40, 4096, 3); marks(g, size, row, 'rgba(120,120,124,.75)'); }); g.restore(); });
  return { n: normalTex(height, q < .8 ? .5 : .62), c: tex(col) };
}
function treadTex() { // one tile = four pitches around, full width across
  const W = 1024, H = 1024, P = W / 4, Y = w => H / 2 - w / 280 * H, sipes = (g, wd) => { g.lineWidth = wd; g.lineCap = 'round'; for (let k = -1; k < 5; k++) { const x = k * P, l = (u0, w0, u1, w1, b = 0) => { g.beginPath(); g.moveTo(x + u0 * P, Y(w0)); g.quadraticCurveTo(x + (u0 + u1) / 2 * P + b * P, Y((w0 + w1) / 2), x + u1 * P, Y(w1)); g.stroke(); };
    l(.5, 137.6, .5, 108, 0); l(.46, 98, .5, 82, 0); // outboard shoulder
    l(.18, 66, .42, 44, .03); l(.70, 56, .92, 34, .03); l(.25, 16, .02, -4, 0); l(.62, 6, .86, -16, 0); l(.10, -36, .36, -58, -.03); l(.58, -33, .84, -64, -.03);
    l(.5, -84, .5, -137, 0); } };
  const height = canvas(W, H, g => { const r = seeded(3), d = g.createImageData(W, H); for (let i = 0; i < W * H; i++) { const v = 196 + r() * 9; d.data.set([v, v, v, 255], i * 4); } g.putImageData(d, 0, 0); g.strokeStyle = '#282828'; sipes(g, 7.5); g.strokeStyle = '#000'; sipes(g, 4); });
  const col = canvas(W, H, g => { g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.strokeStyle = '#141414'; sipes(g, 5.5); for (const [c, w] of [[73, 8.4], [25, 12.6], [-25, 12.6], [-74, 10.6]]) { const y0 = Y(c + w / 2 - .5), y1 = Y(c - w / 2 + .5), q = g.createLinearGradient(0, y0, 0, y1); [[0, '#777'], [.12, '#1c1c1c'], [.88, '#1c1c1c'], [1, '#777']].forEach(e => q.addColorStop(...e)); g.fillStyle = q; g.fillRect(0, y0, W, y1 - y0); } for (let k = 0; k < 5; k++) for (const [w0, w1, gw] of [[137, 87.5, .045], [-79.5, -137, .052]]) { const x = k * P, q = g.createLinearGradient(x - gw * P, 0, x + gw * P, 0); [[0, 'rgba(20,20,20,.4)'], [.25, '#181818'], [.75, '#181818'], [1, 'rgba(20,20,20,.4)']].forEach(e => q.addColorStop(...e)); g.fillStyle = q; g.fillRect(x - gw * P, Y(w0), 2 * gw * P, Y(w1) - Y(w0)); } }); return { n: normalTex(height, .55, 16), c: tex(col, { an: 16 }) };
}
const mark = (g, x, y, h, bars = ['#6fb7e9', '#16417f', '#e02330'], m = '#dfe2e4') => { // slanted bars and M; about 2.35 h wide
  const s = h * .22, b = h * .30, P = l => { g.beginPath(); l.forEach(([u, v], i) => g[i ? 'lineTo' : 'moveTo'](u, y + h * v)); g.fill(); }; bars.forEach((c, i) => { g.fillStyle = c; const q = x + i * b * 1.06; P([[q, 1], [q + b, 1], [q + b + s, 0], [q + s, 0]]); });
  g.fillStyle = m; const X = x + 3 * b * 1.06 + h * .05, w = h * 1.12, T = (u, v) => [X + w * u + s * (1 - v), v]; P([T(0, 1), T(0, 0), T(.26, 0), T(.47, .56), T(.72, 0), T(1, 0), T(1, 1), T(.77, 1), T(.77, .40), T(.54, 1), T(.40, 1), T(.23, .42), T(.23, 1)]); };
function capTex() {
  return tex(canvas(512, 512, (g, w) => { const c = w / 2; g.fillStyle = '#101113'; g.fillRect(0, 0, w, w); g.fillStyle = '#c4c7ca'; g.beginPath(); g.arc(c, c, c * .655, 0, 7); g.fill();
    for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#2a7fc9' : '#eef0f0'; g.beginPath(); g.moveTo(c, c); g.arc(c, c, c * .615, i * Math.PI / 2 - Math.PI / 2, (i + 1) * Math.PI / 2 - Math.PI / 2); g.fill(); }
    g.strokeStyle = '#c4c7ca'; g.lineWidth = 5; g.beginPath(); g.moveTo(c - c * .63, c); g.lineTo(c + c * .63, c); g.moveTo(c, c - c * .63); g.lineTo(c, c + c * .63); g.stroke();
    g.fillStyle = '#d3d6d8'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 84px ${SANS}`; [['B', -47], ['M', 0], ['W', 47]].forEach(([s, a]) => { g.save(); g.translate(c, c); g.rotate(a * D2R); g.fillText(s, 0, -c * .81); g.restore(); }); }), { an: 16 });
}
export function wheelMaterials(q = 1) {
  const P = o => new THREE.MeshPhysicalMaterial(o), S = o => new THREE.MeshStandardMaterial(o), sw = sidewall(q), tr = treadTex(), r = seeded(9);
  const ramp = new THREE.DataTexture(new Uint8Array(Array.from({ length: 256 }, (_, i) => { const v = 235 * Math.pow(i / 255, 1.05) | 0; return [v, v, v, 255]; }).flat()), 256, 1); ramp.magFilter = ramp.minFilter = THREE.LinearFilter; ramp.needsUpdate = true; // baked occlusion: u is the occlusion value
  const lines = canvas(8, 512, g => { for (let y = 0; y < 512; y++) { const v = 128 + 60 * Math.sin(y * TAU / 4) * (.6 + .4 * r()) + r() * 40 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(0, y, 8, 1); } });
  const logo = tex(canvas(512, 240, g => { g.clearRect(0, 0, 512, 240); mark(g, 8, 14, 210); }), { an: 16 }), badge = tex(canvas(128, 96, (g, w, h) => { g.fillStyle = '#17191c'; g.fillRect(0, 0, w, h); mark(g, 12, 26, 44); }));
  return {
    w_tread: S({ color: '#303031', map: tr.c, normalMap: tr.n, normalScale: new THREE.Vector2(.9, .9), roughness: .84 }),
    w_sidewall: S({ color: '#323233', map: sw.c, normalMap: sw.n, normalScale: new THREE.Vector2(1, 1), roughness: .66 }),
    w_rimface: P({ color: '#c2c5c8', metalness: 1, roughness: .36, anisotropy: .7, anisotropyRotation: Math.PI / 2, normalMap: normalTex(lines, .35, 16), normalScale: new THREE.Vector2(.12, .12), clearcoat: .55, clearcoatRoughness: .08 }),
    w_rimgloss: P({ color: '#2d2c2c', metalness: 0, roughness: .45, specularIntensity: .35, clearcoat: 1, clearcoatRoughness: .1, aoMap: ramp, aoMapIntensity: 1 }),
    w_vent: S({ color: '#1b1a19', metalness: .4, roughness: .8, side: THREE.DoubleSide }),
    w_roundel: P({ map: capTex(), roughness: .3, clearcoat: 1, clearcoatRoughness: .03 }),
    w_mbadge: P({ map: badge, roughness: .35, clearcoat: 1 }),
    w_mlogo: P({ map: logo, transparent: true, roughness: .35, clearcoat: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
  };
}
