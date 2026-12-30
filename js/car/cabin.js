// Cabin: M Carbon buckets, curved display dash, wheel, console, rear bench, door cards and trims.
// Car frame: +x nose, +y up, +z right-hand side. Metres. Left-hand drive.
import * as THREE from 'three';
import { clamp, lerp, sstep, curve, spl, rpoly, poly, TAU, merge, at, both, box, cyl, rod, extrude } from '../kernel.js';

/* ================= mesh kit ================= */
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mad = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
class Mesh {
  constructor(own = false) { this.p = []; this.n = []; this.t = []; this.i = []; this.own = own; } // own: carries its own texture coordinates
  v(x, y, z, a, b, c, s = 0, t = 0) { this.p.push(x, y, z); this.n.push(a, b, c); this.t.push(s, t); return this.p.length / 3 - 1; }
  tri(a, b, c) { this.i.push(a, b, c); }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  add(...ms) {
    for (const m of ms.flat(9)) { if (!m) continue; const o = this.p.length / 3; for (const k of ['p', 'n', 't']) { const d = this[k], s = m[k]; for (let q = 0; q < s.length; q++) d.push(s[q]); } for (let q = 0; q < m.i.length; q++) this.i.push(m.i[q] + o); this.own = this.own || m.own; }
    return this;
  }
  to(M) { // transformed copy
    const r = new Mesh(this.own), e = M.elements, N = new THREE.Matrix3().getNormalMatrix(M).elements, { p, n } = this; r.t = this.t.slice(); r.i = this.i.slice();
    for (let k = 0; k < p.length; k += 3) {
      const x = p[k], y = p[k + 1], z = p[k + 2]; r.p.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
      const a = n[k], b = n[k + 1], c = n[k + 2], u = N[0] * a + N[3] * b + N[6] * c, v = N[1] * a + N[4] * b + N[7] * c, w = N[2] * a + N[5] * b + N[8] * c, l = Math.hypot(u, v, w) || 1; r.n.push(u / l, v / l, w / l);
    }
    return r;
  }
  off(x, y, z) { return this.to(new THREE.Matrix4().makeTranslation(x, y, z)); }
  flip() { // mirrored across the car's centre plane
    const r = new Mesh(this.own); r.p = this.p.slice(); r.n = this.n.slice(); r.t = this.t.slice(); r.i = this.i.slice();
    for (let k = 2; k < r.p.length; k += 3) { r.p[k] = -r.p[k]; r.n[k] = -r.n[k]; } for (let k = 0; k < r.i.length; k += 3) { const q = r.i[k + 1]; r.i[k + 1] = r.i[k + 2]; r.i[k + 2] = q; } return r;
  }
  both() { return new Mesh(this.own).add(this, this.flip()); }
}
const J = (...ms) => new Mesh().add(...ms);
// local frame -> car: X right, Y up the face, Z out of the face
const frame = (o, X, Y) => { X = unit(X); const Z = unit(cross(X, Y)), Q = cross(Z, X); return new THREE.Matrix4().set(X[0], Q[0], Z[0], o[0], X[1], Q[1], Z[1], o[1], X[2], Q[2], Z[2], o[2], 0, 0, 0, 1); };
const MT = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z);

/** Surface f(u, v, out) trimmed by region(u, v) > 0. Every cut edge is rolled over by radius r and returned by `rim`. */
function sheet(f, reg, [u0, u1, v0, v1], step, { rim = .006, r = 0, rs = 2, flip = false, uv = null, uvk = 1, sv = step, soft = .55 } = {}) {
  const nu = Math.max(2, Math.ceil((u1 - u0) / step) + 1), nv = Math.max(2, Math.ceil((v1 - v0) / sv) + 1), du = (u1 - u0) / (nu - 1), dv = (v1 - v0) / (nv - 1);
  const R = new Float32Array(nu * nv), id = new Int32Array(nu * nv).fill(-1), m = new Mesh(!!uv), sg = flip ? -1 : 1, e = 8e-4, P = [0, 0, 0], A = [0, 0, 0], B = [0, 0, 0];
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) R[i * nv + j] = reg(u0 + i * du, v0 + j * dv) || 1e-7;
  const mk = (u, v) => {
    f(u, v, P); f(u + e, v, A); f(u, v + e, B); const ax = A[0] - P[0], ay = A[1] - P[1], az = A[2] - P[2], bx = B[0] - P[0], by = B[1] - P[1], bz = B[2] - P[2];
    const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, l = sg / (Math.hypot(x, y, z) || 1), t = uv ? uv(u, v) : null; return m.v(P[0], P[1], P[2], x * l, y * l, z * l, t ? t[0] : 0, t ? t[1] : 0);
  };
  const pu = new Map(), node = k => id[k] < 0 ? (id[k] = mk(u0 + ((k / nv) | 0) * du, v0 + (k % nv) * dv)) : id[k], cuts = new Map(), E = nu * nv;
  const cut = (a, b) => {
    const lo = Math.min(a, b), hi = Math.max(a, b), key = lo * 2 + (hi - lo === 1 ? 1 : 0); let q = cuts.get(key); if (q !== undefined) return q;
    const ua = u0 + ((lo / nv) | 0) * du, va = v0 + (lo % nv) * dv, ub = u0 + ((hi / nv) | 0) * du, vb = v0 + (hi % nv) * dv; let ra = R[lo], rb = R[hi], ta = 0, tb = 1, t = ra / (ra - rb);
    for (let s = 0; s < 2; s++) { const c = reg(lerp(ua, ub, t), lerp(va, vb, t)); if ((c > 0) === (ra > 0)) { ra = c || 1e-9; ta = t; } else { rb = c || -1e-9; tb = t; } t = lerp(ta, tb, ra / (ra - rb)); }
    t = clamp(t, .015, .985); q = mk(lerp(ua, ub, t), lerp(va, vb, t)); cuts.set(key, q); pu.set(q, [lerp(ua, ub, t), lerp(va, vb, t)]); return q;
  };
  const segs = [];
  for (let i = 0; i < nu - 1; i++) for (let j = 0; j < nv - 1; j++) {
    const c0 = i * nv + j, c = [c0, c0 + nv, c0 + nv + 1, c0 + 1], s = [R[c[0]] > 0, R[c[1]] > 0, R[c[2]] > 0, R[c[3]] > 0], n = s[0] + s[1] + s[2] + s[3]; if (!n) continue;
    if (n === 4) { const a = node(c[0]), b = node(c[1]), d = node(c[2]), g = node(c[3]); if (flip) { m.tri(a, d, b); m.tri(a, g, d); } else { m.tri(a, b, d); m.tri(a, d, g); } continue; }
    const pg = [], ty = []; for (let k = 0; k < 4; k++) { const h = (k + 1) % 4; if (s[k]) { pg.push(node(c[k])); ty.push(0); } if (s[k] !== s[h]) { pg.push(cut(c[k], c[h])); ty.push(s[k] ? 1 : 2); } }
    for (let k = 1; k < pg.length - 1; k++) flip ? m.tri(pg[0], pg[k + 1], pg[k]) : m.tri(pg[0], pg[k], pg[k + 1]);
    for (let k = 0; k < pg.length; k++) if (ty[k] === 1) { const h = (k + 1) % pg.length; if (ty[h] === 2) segs.push(pg[k], pg[h]); }
  }
  if (rim > 0 && segs.length) {
    const p = m.p, n = m.n, T = new Map(), U = new Map();
    if (uv) for (let k = 0; k < segs.length; k += 2) { const a = pu.get(segs[k]), b = pu.get(segs[k + 1]); for (const v of [segs[k], segs[k + 1]]) { const t = U.get(v) || [0, 0]; t[0] += b[1] - a[1]; t[1] += a[0] - b[0]; U.set(v, t); } }
    for (let k = 0; k < segs.length; k += 2) { const a = segs[k] * 3, b = segs[k + 1] * 3, d = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]], N = [n[a], n[a + 1], n[a + 2]], o = cross(d, N); for (const v of [segs[k], segs[k + 1]]) { const t = T.get(v) || [0, 0, 0]; t[0] += o[0] * sg; t[1] += o[1] * sg; t[2] += o[2] * sg; T.set(v, t); } }
    const rings = r > 0 ? Array.from({ length: rs + 1 }, (_, k) => { const a = k / rs * TAU / 4; return [r * Math.sin(a), r * (1 - Math.cos(a)), Math.cos(a), Math.sin(a)]; }) : [[0, 0, soft, 1 - soft * .3]]; rings.push([r, Math.max(rim, r + .0005), 0, 1]);
    const M = rings.map(() => new Map()), get = (k, v) => { let q = M[k].get(v); if (q === undefined) { const t = unit(T.get(v)), i = v * 3, [o, d, a, b] = rings[k], N = unit([n[i] * a + t[0] * b, n[i + 1] * a + t[1] * b, n[i + 2] * a + t[2] * b]); const w = U.get(v), wl = w ? (o + d) / (Math.hypot(w[0], w[1]) || 1) * uvk : 0; q = m.v(p[i] + t[0] * o - n[i] * d, p[i + 1] + t[1] * o - n[i + 1] * d, p[i + 2] + t[2] * o - n[i + 2] * d, ...N, m.t[v * 2] + (w ? w[0] * wl : 0), m.t[v * 2 + 1] + (w ? w[1] * wl : 0)); M[k].set(v, q); } return q; };
    for (let k = 0; k < segs.length; k += 2) for (let g = 0; g < rings.length - 1; g++) { const a = get(g, segs[k]), b = get(g, segs[k + 1]), c = get(g + 1, segs[k + 1]), d = get(g + 1, segs[k]); flip ? m.quad(a, b, c, d) : m.quad(a, d, c, b); }
  }
  return m;
}
/** Smooth skin through rows of points. */
function skin(rows, { flip = false, cu = false, cv = false, uv = null } = {}) {
  const nu = rows.length, nv = rows[0].length, m = new Mesh(!!uv), g = (i, j) => rows[cu ? (i + nu) % nu : clamp(i, 0, nu - 1)][cv ? (j + nv) % nv : clamp(j, 0, nv - 1)];
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const N = unit(cross(sub(g(i + 1, j), g(i - 1, j)), sub(g(i, j + 1), g(i, j - 1)))), s = flip ? -1 : 1, t = uv ? uv(i, j) : [0, 0]; m.v(...rows[i][j], N[0] * s, N[1] * s, N[2] * s, ...t); }
  for (let i = 0; i < (cu ? nu : nu - 1); i++) for (let j = 0; j < (cv ? nv : nv - 1); j++) { const a = i * nv + j, b = ((i + 1) % nu) * nv + j, c = ((i + 1) % nu) * nv + (j + 1) % nv, d = i * nv + (j + 1) % nv; flip ? m.quad(a, d, c, b) : m.quad(a, b, c, d); }
  return m;
}
// split a 2D outline into smooth runs: corners sharper than ~40 degrees get two normals. Material lies left of travel.
function runs(pts, closed = true) {
  const n = pts.length, V = [], S = [], nn = (a, b) => { const x = b[1] - a[1], y = a[0] - b[0], l = Math.hypot(x, y) || 1; return [x / l, y / l]; }, first = [], last = [];
  for (let i = 0; i < n; i++) {
    const h = closed || i > 0, k = closed || i < n - 1, a = h ? nn(pts[(i - 1 + n) % n], pts[i]) : null, b = k ? nn(pts[i], pts[(i + 1) % n]) : null;
    if (a && b && a[0] * b[0] + a[1] * b[1] > .76) { const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y); V.push([i, x / l, y / l]); first[i] = last[i] = V.length - 1; }
    else { if (a) { V.push([i, ...a]); first[i] = V.length - 1; } if (b) { V.push([i, ...b]); last[i] = V.length - 1; } }
  }
  for (let i = 0; i < (closed ? n : n - 1); i++) S.push([last[i], first[(i + 1) % n]]); return { V, S };
}
const area = p => { let a = 0; p.forEach((q, i) => { const w = p[(i + 1) % p.length]; a += q[0] * w[1] - w[0] * q[1]; }); return a; };
const ccw = p => area(p) < 0 ? p.slice().reverse() : p;
/** Sweep profile [[along up, along side]] down a path. scale: t -> [a, b] */
function sweep(path, prof, { up = [0, 1, 0], closed = false, caps = true, scale = null, uv = null } = {}) {
  prof = ccw(prof); const m = new Mesh(!!uv), { V, S } = runs(prof), n = path.length, many = Array.isArray(up[0]), base = [], fr = []; let L = 0;
  for (let i = 0; i < n; i++) {
    const a = path[closed ? (i - 1 + n) % n : Math.max(0, i - 1)], b = path[closed ? (i + 1) % n : Math.min(n - 1, i + 1)], T = unit(sub(b, a)), sd = unit(cross(T, many ? up[i] : up)), N = cross(sd, T), k = scale ? scale(i / (n - 1), i) : [1, 1]; fr.push([T, N, sd, k]); if (i) L += Math.hypot(...sub(path[i], path[i - 1])); base.push(m.p.length / 3);
    for (const [q, x, y] of V) { const [g, h] = prof[q], nx = x / (k[0] || 1e-6), ny = y / (k[1] || 1e-6), l = Math.hypot(nx, ny) || 1, o = mad(mad(path[i], N, g * k[0]), sd, h * k[1]), t = uv ? uv(L, q / prof.length, g, h) : [0, 0]; m.v(...o, ...mad(mad([0, 0, 0], N, nx / l), sd, ny / l), ...t); }
  }
  for (let i = 0; i < (closed ? n : n - 1); i++) for (const [a, b] of S) { const p = base[i], q = base[(i + 1) % n]; m.quad(p + a, p + b, q + b, q + a); }
  if (caps && !closed) for (const e of [0, n - 1]) { const [T, N, sd, k] = fr[e], s = e ? 1 : -1, c0 = m.p.length / 3; let cx = 0, cy = 0; for (const q of prof) { cx += q[0] / prof.length; cy += q[1] / prof.length; m.v(...mad(mad(path[e], N, q[0] * k[0]), sd, q[1] * k[1]), T[0] * s, T[1] * s, T[2] * s); } const c = m.v(...mad(mad(path[e], N, cx * k[0]), sd, cy * k[1]), T[0] * s, T[1] * s, T[2] * s); for (let j = 0; j < prof.length; j++) { const a = c0 + j, b = c0 + (j + 1) % prof.length; s > 0 ? m.tri(c, a, b) : m.tri(c, b, a); } }
  return m;
}
const circ = (r, n = 8, b = r) => Array.from({ length: n }, (_, i) => [Math.cos(i / n * TAU) * r, Math.sin(i / n * TAU) * b]);
const rr = (w, h, r, s = 3) => { const o = [], a = w / 2 - r, b = h / 2 - r; for (const [x, y, k] of [[a, b, 0], [-a, b, 1], [-a, -b, 2], [a, -b, 3]]) for (let i = 0; i <= s; i++) { const t = (k + i / s) * TAU / 4; o.push([x + Math.cos(t) * r, y + Math.sin(t) * r]); } return o; }; // rounded rectangle, first axis w
/** Turned part about local Z. prof: [[radius, z]] bottom to top. */
function turn(prof, seg = 32) {
  const m = new Mesh(), { V, S } = runs(prof, false), n = V.length;
  for (let i = 0; i <= seg; i++) { const a = i / seg * TAU, c = Math.cos(a), s = Math.sin(a); for (const [q, x, y] of V) m.v(prof[q][0] * c, prof[q][0] * s, prof[q][1], x * c, x * s, y); }
  for (let i = 0; i < seg; i++) for (const [a, b] of S) m.quad(i * n + a, (i + 1) * n + a, (i + 1) * n + b, i * n + b); return m;
}
/** Flat plate with a rounded top edge, local z 0..h. */
function plate(pts, h, { r = .001, rs = 2, holes = [], base = false } = {}) {
  const m = new Mesh(), V2 = p => p.map(q => new THREE.Vector2(q[0], q[1])), loops = [ccw(pts), ...holes.map(q => ccw(q).slice().reverse())], tops = [];
  for (const L of loops) {
    const { V, S } = runs(L), n = L.length, mi = L.map((c, i) => { const a = L[(i - 1 + n) % n], b = L[(i + 1) % n], u = [c[0] - a[0], c[1] - a[1]], w = [b[0] - c[0], b[1] - c[1]], lu = Math.hypot(...u) || 1, lw = Math.hypot(...w) || 1, x = u[1] / lu + w[1] / lw, y = -u[0] / lu - w[0] / lw, d = Math.max(.35, (x * x + y * y) / 2); return [x / d, y / d]; });
    const ring = (d, z, a, b) => { const o = m.p.length / 3; for (const [q, x, y] of V) m.v(L[q][0] - mi[q][0] * d, L[q][1] - mi[q][1] * d, z, x * b, y * b, a); return o; };
    const R = []; for (let k = 0; k <= rs; k++) { const a = k / rs * TAU / 4; R.push(ring(r * (1 - Math.sin(a)), h - r * (1 - Math.cos(a)), Math.cos(a), Math.sin(a))); } R.push(ring(0, 0, 0, 1));
    for (let k = 0; k < R.length - 1; k++) for (const [a, b] of S) m.quad(R[k] + a, R[k + 1] + a, R[k + 1] + b, R[k] + b);
    tops.push(L.map((c, i) => [c[0] - mi[i][0] * r, c[1] - mi[i][1] * r]));
  }
  const F = THREE.ShapeUtils.triangulateShape(V2(tops[0]), tops.slice(1).map(V2)), all = tops.flat(); for (const [z, s] of base ? [[h, 1], [0, -1]] : [[h, 1]]) { const o = m.p.length / 3; for (const q of all) m.v(q[0], q[1], z, 0, 0, s); for (const [a, b, c] of F) s > 0 ? m.tri(o + a, o + b, o + c) : m.tri(o + a, o + c, o + b); }
  return m;
}
/** Box with truly round edges. */
function rbox(w, h, d, r = .006, s = 2) {
  const H = [w / 2, h / 2, d / 2], m = new Mesh(); r = Math.min(r, ...H); const ax = H.map(q => { const a = []; for (let k = s; k >= 0; k--) a.push(-(q - r + r * Math.tan(k / s * TAU / 8))); return a.concat(a.slice().reverse().map(v => -v)); }), k = 2 * s + 2;
  for (let a = 0; a < 3; a++) for (const sg of [1, -1]) { const b = (a + 1) % 3, c = (a + 2) % 3, o = m.p.length / 3; for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) { const p = []; p[a] = sg * H[a]; p[b] = ax[b][i]; p[c] = ax[c][j]; const q = p.map((v, x) => clamp(v, -(H[x] - r), H[x] - r)), n = unit(sub(p, q)); m.v(...mad(q, n, r), ...n); } for (let i = 0; i < k - 1; i++) for (let j = 0; j < k - 1; j++) { const e = o + i * k + j; sg > 0 ? m.quad(e, e + k, e + k + 1, e + 1) : m.quad(e, e + 1, e + k + 1, e + k); } }
  return m;
}
const trace = (f, pts, flip = false, lift = 0) => { const P = [], N = [], o = [0, 0, 0], e = 1e-3; for (const [u, v] of pts) { f(u, v, o); const p = o.slice(); f(u + e, v, o); const a = sub(o, p); f(u, v + e, o); let n = unit(cross(a, sub(o, p))); if (flip) n = n.map(q => -q); P.push(lift ? mad(p, n, lift) : p); N.push(n); } return { p: P, n: N }; };
const cord = (tr, r, closed = false, seg = 6) => sweep(tr.p, circ(r, seg), { up: tr.n, closed });
/** Thread: one small four-sided stitch per dash. */
function stitch(tr, { len = .0046, gap = .0026, w = .00062, h = .0007, closed = false } = {}) {
  const m = new Mesh(), P = closed ? [...tr.p, tr.p[0]] : tr.p, N = closed ? [...tr.n, tr.n[0]] : tr.n, L = [0]; for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(...sub(P[i], P[i - 1]))); let k = 0;
  const pt = s => { while (k < P.length - 2 && L[k + 1] < s) k++; const t = clamp((s - L[k]) / (L[k + 1] - L[k] || 1)); return [mix3(P[k], P[k + 1], t), unit(mix3(N[k], N[k + 1], t))]; };
  for (let s = gap; s + len < L[L.length - 1]; s += len + gap) { const [A, n] = pt(s), [B] = pt(s + len), d = unit(sub(B, A)), sd = unit(cross(d, n)), c = mix3(A, B, .5), o = m.p.length / 3; m.v(...A, ...unit(mad(n, d, -.6))); m.v(...B, ...unit(mad(n, d, .6))); m.v(...mad(c, sd, w), ...unit(mad(n, sd, .8))); m.v(...mad(c, sd, -w), ...unit(mad(n, sd, -.8))); m.v(...mad(c, n, h), ...n); m.i.push(o, o + 2, o + 4, o + 2, o + 1, o + 4, o + 1, o + 3, o + 4, o + 3, o, o + 4); }
  return m;
}
const line = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return a.map((v, k) => lerp(v, b[k], t)); });
const along = (g, a, b, n) => Array.from({ length: n + 1 }, (_, i) => g(lerp(a, b, i / n)));
/** Side profile given as points in x/y, re-parameterised by true length. dir picks which side the normal points to. */
function rail(pts, dir = 1) {
  const c = spl(pts, 24, false), L = [0]; for (let i = 1; i < c.length; i++) L.push(L[i - 1] + Math.hypot(c[i][0] - c[i - 1][0], c[i][1] - c[i - 1][1])); const len = L[L.length - 1], n = 256, T = new Float64Array((n + 1) * 4); let k = 0;
  for (let i = 0; i <= n; i++) { const s = len * i / n; while (k < c.length - 2 && L[k + 1] < s) k++; const t = (s - L[k]) / (L[k + 1] - L[k]); T[i * 4] = lerp(c[k][0], c[k + 1][0], t); T[i * 4 + 1] = lerp(c[k][1], c[k + 1][1], t); }
  for (let i = 0; i <= n; i++) { const a = Math.max(0, i - 3) * 4, b = Math.min(n, i + 3) * 4, x = T[b] - T[a], y = T[b + 1] - T[a + 1], l = Math.hypot(x, y); T[i * 4 + 2] = -y / l * dir; T[i * 4 + 3] = x / l * dir; }
  const f = (s, h, o) => { const q = clamp(s / len) * n, i = Math.min(n - 1, q | 0), t = q - i, a = i * 4, nx = lerp(T[a + 2], T[a + 6], t), ny = lerp(T[a + 3], T[a + 7], t), e = s < 0 ? s : s > len ? s - len : 0; o[0] = lerp(T[a], T[a + 4], t) + nx * h + ny * dir * e; o[1] = lerp(T[a + 1], T[a + 5], t) + ny * h - nx * dir * e; return o; }; f.len = len; return f;
}
// fast lookup of a smooth 1D curve
const lut = (xs, ys, n = 160) => { const c = curve(xs, ys), a = xs[0], b = xs[xs.length - 1], T = Float64Array.from({ length: n + 1 }, (_, i) => c(lerp(a, b, i / n))); return x => { const q = clamp((x - a) / (b - a)) * n, i = Math.min(n - 1, q | 0); return T[i] + (T[i + 1] - T[i]) * (q - i); }; };
const puff = (d, h, k) => h * (1 - Math.exp(-Math.max(d, -.004) / k)); // upholstery swelling away from a seam
const roll = (e, r) => e >= r ? 0 : r - Math.sqrt(Math.max(0, r * r - (r - Math.max(e, .0012)) ** 2)); // rounding toward an outline
const off2 = (pts, d) => pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y) || 1; return [p[0] - y / l * d, p[1] + x / l * d]; });
const shut = p => [...p, p[0]];
// planar texture coordinates in metres, picked per triangle from its dominant direction
function boxUV(m) {
  const r = new Mesh(true), n = m.p.length / 3, id = new Int32Array(n * 3).fill(-1), { p, n: N } = m;
  for (let k = 0; k < m.i.length; k += 3) { let a = 0, b = 0, c = 0; for (let q = 0; q < 3; q++) { const v = m.i[k + q] * 3; a += N[v]; b += N[v + 1]; c += N[v + 2]; } a = Math.abs(a); b = Math.abs(b); c = Math.abs(c); const x = a >= b && a >= c ? 0 : b >= c ? 1 : 2;
    for (let q = 0; q < 3; q++) { const v = m.i[k + q]; let j = id[v * 3 + x]; if (j < 0) { const w = v * 3, X = p[w], Y = p[w + 1], Z = p[w + 2]; j = id[v * 3 + x] = r.v(X, Y, Z, N[w], N[w + 1], N[w + 2], x === 0 ? Z : X, x === 1 ? Z : Y); } r.i.push(j); } }
  return r;
}
class Bins {
  constructor() { this.m = new Map(); }
  put(part, mat, ...ms) { const k = part + '|' + mat; if (!this.m.has(k)) this.m.set(k, []); this.m.get(k).push(...ms.flat(9).filter(Boolean)); return this; }
  flush(add) {
    for (const [k, L] of this.m) {
      const [part, mat] = k.split('|'), S = L.map(m => m.own ? m : boxUV(m)); let nv = 0, ni = 0; for (const m of S) { nv += m.p.length / 3; ni += m.i.length; }
      const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), T = new Float32Array(nv * 2), I = new Uint32Array(ni); let v = 0, i = 0; for (const m of S) { P.set(m.p, v * 3); N.set(m.n, v * 3); T.set(m.t, v * 2); for (let q = 0; q < m.i.length; q++) I[i + q] = m.i[q] + v; v += m.p.length / 3; i += m.i.length; }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(T, 2)); g.setIndex(new THREE.BufferAttribute(I, 1)); add(part, mat, g);
    }
  }
}
/* ================= materials ================= */
const FONT = '"Barlow Condensed","Helvetica Neue",Arial,sans-serif';
const canvas = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; };
const tex = (c, m = 0, srgb = true) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = m ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; if (m) t.repeat.set(1 / m, 1 / m); t.anisotropy = 8; return t; };
const rng = s => () => (s = Math.imul(s ^ s >>> 15, 1 | s) + 0x6D2B79F5 | 0, ((s ^ s >>> 14) >>> 0) / 4294967296);
// tileable height field -> tangent-space normal map
function normals(n, H, k) {
  return canvas(n, n, g => { const d = g.createImageData(n, n), q = n - 1; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const a = (H[y * n + ((x + 1) & q)] - H[y * n + ((x - 1) & q)]) * k, b = (H[((y - 1) & q) * n + x] - H[((y + 1) & q) * n + x]) * k, l = Math.hypot(a, b, 1), i = (y * n + x) * 4; d.data[i] = 127.5 - a / l * 127; d.data[i + 1] = 127.5 - b / l * 127; d.data[i + 2] = 127.5 + 127 / l; d.data[i + 3] = 255; } g.putImageData(d, 0, 0); });
}
function grain(n, cells, seed, fine) { // pebbled hide: distance to the nearest cell border
  const r = rng(seed), P = Array.from({ length: cells * cells }, () => [r(), r(), .7 + r() * .5]), H = new Float32Array(n * n), s = n / cells;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const cx = x / s | 0, cy = y / s | 0; let a = 9, b = 9, w = 1; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const q = P[((cy + j + cells) % cells) * cells + (cx + i + cells) % cells], dx = cx + i + q[0] - x / s, dy = cy + j + q[1] - y / s, d = dx * dx + dy * dy; if (d < a) { b = a; a = d; w = q[2]; } else if (d < b) b = d; } const e = Math.sqrt(b) - Math.sqrt(a); H[y * n + x] = w * Math.min(1, e * 2.6) + r() * fine; }
  return H;
}
const speck = (n, seed, pass = 1) => { const r = rng(seed); let H = Float32Array.from({ length: n * n }, () => r()); const q = n - 1; for (let k = 0; k < pass; k++) { const G = new Float32Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let s = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) s += H[((y + j) & q) * n + ((x + i) & q)]; G[y * n + x] = s / 9; } H = G; } return H; };
function twill() { // 2x2 twill, 8 x 8 tows: colour + normal
  const n = 256, w = 32, C = canvas(n, n, g => { const d = g.createImageData(n, n), r = rng(5); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const o = (((x / w | 0) + (y / w | 0)) & 3) < 2, t = ((o ? x : y) % w) / w, f = Math.sin(t * Math.PI), v = (o ? 112 : 34) * (.5 + .5 * f) + r() * 8, i = (y * n + x) * 4; d.data[i] = v; d.data[i + 1] = v * 1.01; d.data[i + 2] = v * 1.05; d.data[i + 3] = 255; } g.putImageData(d, 0, 0); });
  const H = new Float32Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const o = (((x / w | 0) + (y / w | 0)) & 3) < 2, t = ((o ? x : y) % w) / w, a = (o ? (y + (x / w | 0) * w) : (x + (y / w | 0) * w)) / w; H[y * n + x] = Math.sqrt(Math.max(0, Math.sin(t * Math.PI))) * .8 + (o ? .22 : 0) + Math.sin(((x + y) * 9 % 32) / 32 * TAU) * .02 + a * 0; }
  return [C, normals(n, H, 1.5)];
}
function holes(n, k, rad, base, seed) { // staggered perforation, k x k holes plus centres
  const H = grain(n, 14, seed, .1), s = n / k, C = canvas(n, n, g => { g.fillStyle = base; g.fillRect(0, 0, n, n); g.fillStyle = '#020202'; for (let y = 0; y <= k; y++) for (let x = 0; x <= k; x++) for (const o of [0, .5]) { g.beginPath(); g.arc((x + o) * s, (y + o) * s, rad, 0, 7); g.fill(); } });
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let d = 1e9; for (const o of [0, .5]) { const a = ((x / s - o + 10.5) % 1 - .5) * s, b = ((y / s - o + 10.5) % 1 - .5) * s; d = Math.min(d, Math.hypot(a, b)); } H[y * n + x] = H[y * n + x] * .35 + 2.2 * sstep(rad * .7, rad * 1.7, d); }
  return [C, normals(n, H, .55)];
}
/* ---- artwork ---- */
const mbars = (g, x, y, h, a = 1) => { ['#5aa9e6', '#1b4fa0', '#e4202c'].forEach((c, i) => { g.globalAlpha = a; g.fillStyle = c; const w = h * .30, s = h * .42, X = x + i * w; g.beginPath(); g.moveTo(X, y + h); g.lineTo(X + s, y); g.lineTo(X + s + w * .93, y); g.lineTo(X + w * .93, y + h); g.fill(); }); g.globalAlpha = 1; };
const bigM = (g, x, y, h, fill, line) => { const w = h * 1.35, s = h * .42, t = h * .36; g.beginPath(); [[0, h], [s, 0], [s + t * 1.05, 0], [s + t * 1.12, h * .52], [w - t * .25, 0], [w + t * .9, 0], [w + t * .9 - s * .98, h], [w + t * .9 - s * .98 - t * .8, h], [w - t * .42, h * .38], [w * .60, h], [w * .60 - t * .62, h], [s + t * .30, h * .38], [t * .85, h]].forEach(([a, b], i) => i ? g.lineTo(x + a, y + b) : g.moveTo(x + a, y + b)); g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } if (line) { g.strokeStyle = line; g.stroke(); } };
function screenArt() { // one pane: cluster on the left, control display on the right. 0.72 x 0.150 m
  return canvas(2400, 500, (g, W, H) => {
    g.fillStyle = '#010203'; g.fillRect(0, 0, W, H); const T = (s, x, y, z, c = '#fff', a = 'left', w = 500) => { g.font = `${w} ${z}px ${FONT}`; g.fillStyle = c; g.textAlign = a; g.textBaseline = 'middle'; g.fillText(s, x, y); };
    /* driver display */
    const X = 190, Y = 62, w = 960, h = 366, cy = Y + h * .44; let q = g.createRadialGradient(X + w / 2, cy, 40, X + w / 2, cy, 520); q.addColorStop(0, '#060b14'); q.addColorStop(1, '#010203'); g.fillStyle = q; g.fillRect(X - 30, Y - 20, w + 60, h + 40); g.lineJoin = 'miter';
    for (const [s, c, c2, dim] of [[1, '#43c8ff', '#1b46c8', '#0c2a86'], [-1, '#ff4256', '#c21528', '#3a0a16']]) {
      const px = x => s > 0 ? X + x : X + w - x, poly2 = (p, f) => { g.beginPath(); p.forEach(([a, b], i) => i ? g.lineTo(px(a), b) : g.moveTo(px(a), b)); if (f) { g.closePath(); g.fill(); } else g.stroke(); };
      q = g.createLinearGradient(px(20), 0, px(120), 0); q.addColorStop(0, c2); q.addColorStop(1, dim); g.fillStyle = q; poly2([[92, Y + 14], [128, Y + 14], [60, cy], [140, Y + h - 28], [104, Y + h - 28], [18, cy]], 1);
      g.shadowColor = c; g.shadowBlur = 16; g.strokeStyle = c; g.lineWidth = 6; poly2([[330, Y + 12], [84, Y + 12], [10, cy], [98, Y + h - 26], [430, Y + h - 26]]); g.lineWidth = 2.5; poly2([[128, Y + 14], [60, cy], [140, Y + h - 28]]); g.shadowBlur = 0;
      for (let i = 0; i < 8; i++) { const t = i / 7, y0 = lerp(Y + h - 40, cy + 50, t); g.strokeStyle = i > 5 && s < 0 ? '#ff4256' : '#8fb7e8'; g.lineWidth = 3; g.beginPath(); g.moveTo(px(lerp(178, 128, t)), y0); g.lineTo(px(lerp(198, 148, t)), y0); g.stroke(); }
    }
    T('km/h', X + 100, Y - 10, 21, '#8fb7e8'); T('1/min x 1000', X + w - 100, Y - 10, 21, '#c98a9a', 'right');
    T('0', X + 268, cy + 6, 118, '#f4f8fb', 'center', 600); T('D1', X + w - 262, cy + 4, 84, '#f4f8fb', 'center', 600); T('SPORT', X + w - 262, cy + 62, 24, '#ff5a68', 'center', 600);
    g.save(); g.translate(X + w / 2 - 118, cy - 52); q = g.createLinearGradient(0, 0, 0, 120); mbars(g, 0, 0, 104); g.lineWidth = 3; bigM(g, 98, 0, 104, null, '#cfe0f2'); g.restore();
    g.fillStyle = '#0f2f7a'; g.fillRect(X + 110, Y + h - 20, 330, 8); g.fillStyle = '#7a1222'; g.fillRect(X + w - 440, Y + h - 20, 330, 8); T('10:52', X + 26, Y + h + 14, 26, '#9cc3f2'); T('618 km', X + 190, Y + h + 14, 26, '#9cc3f2'); T('+20.5 °C', X + w - 26, Y + h + 14, 26, '#9cc3f2', 'right');
    /* control display */
    const x = 1262, y = 34, cw = 1088, ch = 424; q = g.createLinearGradient(x, y, x + cw, y + ch); q.addColorStop(0, '#071a4e'); q.addColorStop(.42, '#0a2a86'); q.addColorStop(.72, '#0b1c4c'); q.addColorStop(1, '#090e22'); g.fillStyle = q; g.fillRect(x, y, cw, ch);
    g.save(); g.beginPath(); g.rect(x, y, cw, ch); g.clip(); for (const [a, b, c] of [[690, 120, '#1c49c0'], [820, 60, '#2a63e6'], [905, 34, '#1a3a96'], [985, 80, '#3a1230']]) { q = g.createLinearGradient(0, y, 0, y + ch); q.addColorStop(0, c); q.addColorStop(1, '#08123000'); g.fillStyle = q; g.beginPath(); g.moveTo(x + a + 170, y); g.lineTo(x + a + 170 + b, y); g.lineTo(x + a + b - 60, y + ch); g.lineTo(x + a - 60, y + ch); g.fill(); } g.restore();
    g.fillStyle = 'rgba(2,6,18,.62)'; g.fillRect(x, y, 128, ch); g.fillRect(x, y, cw, 36); g.fillStyle = 'rgba(2,5,14,.86)'; g.fillRect(x, y + ch - 56, cw, 56);
    T('⌂', x + 64, y + 20, 30, '#fff', 'center'); T('SETUP', x + 150, y + 19, 24, '#e8effa', 'left', 600); T('10:52', x + cw - 22, y + 19, 24, '#fff', 'right', 600); for (let i = 0; i < 6; i++) { g.fillStyle = '#c7d3ea'; g.fillRect(x + cw - 250 + i * 28, y + 12, 13, 13); }
    ['SETUP', 'CONFIG', 'CONFIG'].forEach((s, i) => { const Y2 = y + 78 + i * 102; g.strokeStyle = '#cfdcf5'; g.lineWidth = 3; g.beginPath(); g.arc(x + 64, Y2, 13, 0, 7); g.moveTo(x + 46, Y2 + 16); g.lineTo(x + 82, Y2 - 16); g.stroke(); T(s, x + 64, Y2 + 34, 19, '#d5e0f5', 'center', 600); });
    const rows = [['Engine', 'EFFICIENT', 'SPORT', 'SPORT PLUS'], ['Chassis', 'COMFORT', 'SPORT', 'SPORT PLUS'], ['Steering', 'COMFORT', 'SPORT'], ['Brake', 'COMFORT', 'SPORT'], ['M xDrive', '4WD', '4WD SPORT', '2WD'], ['M Traction Control']];
    rows.forEach((r, i) => { const Y2 = y + 66 + i * 52; if (!i) { q = g.createLinearGradient(x + 140, 0, x + 420, 0); q.addColorStop(0, '#5ec4ff'); q.addColorStop(1, '#1763d8'); g.fillStyle = q; g.beginPath(); g.moveTo(x + 140, Y2 - 24); g.lineTo(x + 420, Y2 - 24); g.lineTo(x + 396, Y2 + 24); g.lineTo(x + 140, Y2 + 24); g.fill(); } g.fillStyle = 'rgba(150,185,240,.35)'; g.fillRect(x + 140, Y2 + 25, 660, 2); g.fillStyle = '#dfe8f8'; g.beginPath(); g.arc(x + 164, Y2, 8, 0, 7); g.fill(); T(r[0], x + 188, Y2 + 2, 33, '#fff', 'left', 600); r.slice(1).forEach((s, k) => T(s, x + 480 + k * 150, Y2 + 2, 25, k ? '#eef3fb' : '#ff4a3c', 'center', 700)); if (i === 5) { g.fillStyle = '#dfe8f8'; g.fillRect(x + 440, Y2, 250, 3); g.fillRect(x + 440, Y2 - 6, 60, 14); T('+0 (OFF)', x + 770, Y2 + 2, 24, '#fff', 'center', 600); } });
    for (const a of [150, 840]) { T('−', x + a - 78, y + ch - 30, 34, '#fff', 'center', 600); T('OFF', x + a, y + ch - 30, 34, '#fff', 'center', 700); T('+', x + a + 78, y + ch - 30, 34, '#fff', 'center', 600); q = g.createLinearGradient(x + a - 90, 0, x + a + 90, 0); q.addColorStop(0, '#2f7bff'); q.addColorStop(1, '#ff3b30'); g.fillStyle = q; g.fillRect(x + a - 90, y + ch - 8, 180, 3); } T('CLIMATE', x + 500, y + ch - 28, 27, '#fff', 'center', 600);
  });
}
// label atlas, 1024 units square. name -> [x, y, w, h]
const UI = { padL: [0, 0, 256, 190], padR: [256, 0, 256, 190], m1: [512, 0, 128, 96], m2: [640, 0, 128, 96], start: [768, 0, 160, 160], gear: [512, 96, 128, 200], badge: [0, 192, 384, 116], mlogo: [384, 300, 256, 90], strip: [0, 392, 640, 84], light: [640, 300, 384, 170], panel: [0, 480, 520, 544], win: [528, 480, 300, 260], warn: [528, 744, 340, 120], lock: [832, 480, 180, 90], stalk: [832, 574, 180, 90], dial: [528, 868, 150, 150], rear: [684, 868, 330, 150], seat: [832, 668, 180, 72] };
function uiArt() {
  return canvas(2048, 2048, g => {
    g.scale(2, 2); g.fillStyle = '#08090a'; g.fillRect(0, 0, 1024, 1024); g.textBaseline = 'middle'; const cell = (k, f) => { const [x, y, w, h] = UI[k]; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); f(w, h); g.restore(); };
    const T = (s, x, y, z, c = '#dfe4e8', w = 600) => { g.font = `${w} ${z}px ${FONT}`; g.fillStyle = c; g.textAlign = 'center'; g.fillText(s, x, y); }, L = (a, c = '#c4cbd1', w = 3) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); a.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); }, C = (x, y, r, c = '#c4cbd1', w = 3, a = 0, b = 7) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(x, y, r, a, b); g.stroke(); };
    const seam = '#33383c', key = (x, y, w, h) => { g.fillStyle = '#101214'; g.beginPath(); g.roundRect(x + 2, y + 2, w - 4, h - 4, 7); g.fill(); g.strokeStyle = seam; g.lineWidth = 1.5; g.stroke(); };
    cell('padL', (w, h) => { key(0, 0, 128, 62); key(128, 0, 128, 62); key(0, 62, 256, 66); key(0, 128, 84, 62); key(84, 128, 86, 62); key(170, 128, 86, 62); T('RESUME', 64, 33, 21, '#c9ced2', 500); T('CANCEL', 192, 33, 21, '#c9ced2', 500); g.fillStyle = '#7e868c'; g.beginPath(); g.roundRect(56, 82, 144, 24, 12); g.fill(); g.fillStyle = '#c9ced2'; g.fillRect(104, 78, 48, 32); T('+', 32, 95, 24); T('−', 226, 95, 24); T('SET', 42, 160, 21, '#c9ced2', 500); C(127, 160, 14); L([[127, 160], [136, 150]]); C(206, 160, 13); T('LIM', 232, 162, 16); });
    cell('padR', (w, h) => { key(0, 0, 128, 62); key(128, 0, 128, 62); key(0, 62, 256, 66); key(0, 128, 84, 62); key(84, 128, 86, 62); key(170, 128, 86, 62); T('−', 64, 33, 28); T('+', 192, 33, 28); g.fillStyle = '#7e868c'; g.beginPath(); g.roundRect(56, 82, 144, 24, 12); g.fill(); g.fillStyle = '#c9ced2'; g.fillRect(104, 78, 48, 32); T('◂', 32, 95, 26); T('▸', 226, 95, 26); C(42, 160, 13, '#c4cbd1', 6, .6, 2.6); for (let i = 0; i < 3; i++) L([[112, 150 + i * 9], [144, 150 + i * 9]]); g.fillStyle = '#c4cbd1'; g.fillRect(208, 146, 10, 18); L([[201, 160], [201, 168], [225, 168], [225, 160]], '#c4cbd1', 2.5); });
    for (const k of ['m1', 'm2']) cell(k, (w, h) => { g.fillStyle = '#c3121c'; g.fillRect(0, 0, w, h); T(k.toUpperCase(), w / 2, h / 2 + 2, 62, '#fff', 700); });
    cell('start', (w, h) => { g.fillStyle = '#c5111b'; g.fillRect(0, 0, w, h); C(80, 80, 66, '#e8636a', 2); T('START', 80, 58, 32, '#fff', 700); T('STOP', 80, 86, 32, '#fff', 700); T('ENGINE', 80, 112, 23, '#fff', 600); });
    cell('gear', (w, h) => { g.fillStyle = '#0a0b0c'; g.fillRect(0, 0, w, h); T('P', 88, 60, 42, '#fff', 700); g.strokeStyle = '#e2343c'; g.lineWidth = 3; g.strokeRect(14, 28, 100, 66); T('≡', 40, 60, 34, '#e9edf0'); T('R', 40, 126, 30, '#9aa4ac'); T('N', 40, 158, 30, '#9aa4ac'); T('D/S', 48, 188, 28, '#ff5a5f'); });
    cell('badge', (w, h) => { g.fillStyle = '#050607'; g.fillRect(0, 0, w, h); mbars(g, 60, 26, 64); bigM(g, 122, 26, 64, '#f4f7fa'); g.font = `italic 700 84px ${FONT}`; g.fillStyle = '#f4f7fa'; g.textAlign = 'left'; g.save(); g.translate(238, 60); g.scale(1.45, 1); g.fillText('3', 0, 0); g.restore(); });
    cell('mlogo', (w, h) => { g.fillStyle = '#0a0b0c'; g.fillRect(0, 0, w, h); mbars(g, 42, 16, 58); bigM(g, 98, 16, 58, '#d9dde0'); });
    cell('strip', (w, h) => { g.fillStyle = '#060708'; g.fillRect(0, 0, w, h); for (const [x, s] of [[190, 'MAX'], [490, 'REAR'], [560, 'A/C']]) T(s, x, 46, 21, '#cfd5da'); C(262, 44, 13); L([[250, 56], [274, 32]]); g.fillStyle = '#ff3a2c'; g.beginPath(); g.moveTo(330, 26); g.lineTo(352, 62); g.lineTo(308, 62); g.fill(); g.fillStyle = '#060708'; g.beginPath(); g.moveTo(330, 38); g.lineTo(341, 57); g.lineTo(319, 57); g.fill(); C(412, 44, 12); });
    cell('light', (w, h) => { g.fillStyle = '#070809'; g.fillRect(0, 0, w, h); T('AUTO', 96, 60, 34, '#46e06a', 700); g.fillStyle = '#46e06a'; g.fillRect(70, 26, 52, 6); T('OFF', 96, 118, 28, '#ff6a45'); C(210, 60, 13, '#ff6a45', 4); for (let i = 0; i < 3; i++) L([[228, 50 + i * 10], [246, 48 + i * 12]], '#ff6a45', 3); C(210, 118, 13, '#ff6a45', 4); L([[180, 118], [160, 118]], '#ff6a45', 3); C(318, 88, 34, '#ff6a45', 5, 2.4, 6.9); });
    cell('panel', (w, h) => { // whole console control panel, seen by the driver: top of the canvas is toward the nose
      g.fillStyle = '#060708'; g.fillRect(0, 0, w, h); g.fillStyle = '#0c0e10'; g.beginPath(); g.roundRect(10, 10, 116, h - 20, 12); g.fill(); ['OFF', 'P≡', 'A OFF', ''].forEach((s, i) => { key(14, 14 + i * 50, 108, 48); if (s) T(s, 68, 40 + i * 50, 19, '#c9ced2', 500); }); ['M MODE', 'SETUP', '', 'AUTO H'].forEach((s, i) => { key(14, 330 + i * 50, 108, 48); if (i === 2) { for (let k = 0; k < 3; k++) { g.fillStyle = ['#5aa9e6', '#1b4fa0', '#e4202c'][k]; g.fillRect(48 + k * 14, 442, 10, 24); } } else T(s, 68, 356 + i * 50, 18, i < 2 ? '#fff' : '#c9ced2', 500); });
      L([[134, 14], [134, h - 14]], '#2b3034', 2); T('R', 196, 250, 20, '#9aa4ac'); T('N', 196, 290, 22, '#ff5a5f'); L([[176, 330], [330, 330]], '#5a6268', 2); T('D/S', 196, 356, 20, '#9aa4ac'); T('−  +', 262, 290, 26, '#9aa4ac'); ['MENU', 'NAV'].forEach((s, i) => T(s, 330 + i * 150, 44, 18, '#c9ced2', 500)); ['MEDIA', 'TEL'].forEach((s, i) => T(s, 300 + i * 186, 90, 0)); T('BACK', 330, 396, 18, '#c9ced2', 500); T('OPTION', 460, 396, 18, '#c9ced2', 500); L([[150, 426], [w - 16, 426]], '#2b3034', 2); key(330, 436, 86, 90); T('(P)', 373, 482, 26, '#ff5a5f', 600); key(422, 436, 86, 90); T('AUTO H', 465, 482, 16); });
    cell('win', (w, h) => { g.fillStyle = '#08090a'; g.fillRect(0, 0, w, h); for (const [x, y] of [[8, 8], [154, 8], [8, 134], [154, 134]]) { g.fillStyle = '#121416'; g.beginPath(); g.roundRect(x, y, 138, 118, 12); g.fill(); g.strokeStyle = '#3a4045'; g.lineWidth = 2; g.stroke(); L([[x + 48, y + 74], [x + 48, y + 50], [x + 62, y + 38], [x + 92, y + 38], [x + 92, y + 74], [x + 48, y + 74]], '#c4cbd1', 3); } });
    cell('lock', (w, h) => { key(4, 6, 84, 78); key(92, 6, 84, 78); g.strokeStyle = '#c4cbd1'; g.lineWidth = 4; for (const x of [46, 134]) { g.strokeRect(x - 13, 42, 26, 20); g.beginPath(); g.arc(x + (x > 90 ? 8 : 0), 42, 9, Math.PI, 0); g.stroke(); } });
    cell('stalk', () => { T('▷ BC', 60, 45, 34); T('≣D', 132, 45, 34); }); cell('seat', () => { T('1    2    SET', 90, 38, 30); });
    cell('warn', (w, h) => { g.fillStyle = '#cfc9ae'; g.fillRect(0, 0, w, h); g.fillStyle = '#e8b514'; g.fillRect(0, 0, w, 34); T('⚠ WARNING', w / 2, 18, 26, '#17181a', 700); g.fillStyle = '#5b584c'; for (let i = 0; i < 6; i++) g.fillRect(96, 46 + i * 12, 226 - (i % 3) * 34, 4); C(48, 76, 26, '#b01620', 5); });
    cell('dial', (w, h) => { g.fillStyle = '#0b0c0d'; g.fillRect(0, 0, w, h); C(75, 75, 60, '#5d656b', 2); for (const a of [0, 1, 2, 3]) { const x = 75 + Math.cos(a * TAU / 4) * 46, y = 75 + Math.sin(a * TAU / 4) * 46; g.fillStyle = '#d6dce0'; g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); } });
    cell('rear', (w, h) => { g.fillStyle = '#060708'; g.fillRect(0, 0, w, h); T('−', 60, 60, 40); T('21.0', 165, 60, 44, '#e9eef2', 600); T('+', 270, 60, 40); T('AUTO', 90, 116, 26); T('OFF', 240, 116, 26); });
  });
}
function roundelArt() {
  return canvas(512, 512, (g, w) => { const c = w / 2, disc = (r, f) => { g.fillStyle = f; g.beginPath(); g.arc(c, c, c * r, 0, 7); g.fill(); }; const q = g.createLinearGradient(0, 0, w, w); q.addColorStop(0, '#e8ebed'); q.addColorStop(1, '#8c9296'); disc(1, q); disc(.955, '#0a0b0d'); disc(.60, q); for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#1a6fc4' : '#f1f3f4'; g.beginPath(); g.moveTo(c, c); g.arc(c, c, c * .555, i * Math.PI / 2, (i + 1) * Math.PI / 2); g.fill(); }
    g.fillStyle = '#eef1f3'; g.font = `600 98px "Helvetica Neue",Arial,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; for (const [s, a] of [['B', -.66], ['M', 0], ['W', .66]]) { g.save(); g.translate(c, c); g.rotate(a); g.fillText(s, 0, -c * .775); g.restore(); } });
}
export function cabinMaterials() {
  const S = o => new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, ...o }), P = o => new THREE.MeshPhysicalMaterial({ side: THREE.DoubleSide, ...o }), V = k => new THREE.Vector2(k, k);
  const hide = tex(normals(256, grain(256, 26, 11, .12), .62), .030, false), skinN = tex(normals(256, grain(256, 20, 23, .1), .75), .034, false), nap = tex(normals(256, speck(256, 3, 1), 1.5), .022, false), pile = tex(normals(128, speck(128, 9, 1), 4), .030, false);
  const [pc, pn] = holes(256, 4, 12, '#414246', 31), [mc, mn] = holes(128, 4, 9.5, '#3c3e41', 37), [cc, cn] = twill(), perfC = tex(pc, .0190), perfN = tex(pn, .0190, false), meshC = tex(mc, .0100), meshN = tex(mn, .0100, false), cC = tex(cc, .0230), cN = tex(cn, .0230, false), ui = tex(uiArt()), scr = tex(screenArt());
  const napC = tex(canvas(128, 128, g => { const d = g.createImageData(128, 128), H = speck(128, 41, 2); for (let i = 0; i < H.length; i++) { const v = 200 + (H[i] - .5) * 190; d.data.set([v, v, v, 255], i * 4); } g.putImageData(d, 0, 0); }), .045);
  const web = tex(canvas(256, 64, (g, w, h) => { g.fillStyle = '#0d0e10'; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 8) { g.fillStyle = x % 16 ? '#17191b' : '#08090a'; g.fillRect(x, 0, 5, h); } g.fillStyle = 'rgba(255,255,255,.05)'; for (let y = 0; y < h; y += 8) g.fillRect(0, y, w, 3); [['#3f8fd0', 22], ['#1d3f9a', 30], ['#c41f2b', 38]].forEach(([c, x]) => { g.fillStyle = c; g.fillRect(x, 0, 6, h); }); })); web.wrapT = THREE.RepeatWrapping; web.repeat.set(1, 1 / .016);
  const set = {
    c_leather: P({ color: '#353638', roughness: .5, normalMap: hide, normalScale: V(.55), specularIntensity: .85 }),
    c_leather2: P({ color: '#606060', roughness: .52, normalMap: hide, normalScale: V(.55), specularIntensity: .85 }),
    c_perf: P({ map: perfC, roughness: .56, normalMap: perfN, normalScale: V(.8), specularIntensity: .8 }),
    c_suede: P({ color: '#434447', map: napC, roughness: 1, normalMap: nap, normalScale: V(.35), specularIntensity: .25, sheen: .5, sheenRoughness: .55, sheenColor: new THREE.Color('#4a4d52') }),
    c_stitch: S({ color: '#8b9196', roughness: .75 }),
    c_stitchblue: S({ color: '#2f6fc4', roughness: .7 }),
    c_stitchred: S({ color: '#c0202b', roughness: .7 }),
    c_carbon: P({ map: cC, roughness: .44, metalness: .45, normalMap: cN, normalScale: V(.95), clearcoat: 1, clearcoatRoughness: .035 }),
    c_soft: S({ color: '#323335', roughness: .63, normalMap: skinN, normalScale: V(.5) }),
    c_plastic: S({ color: '#292a2c', roughness: .56, normalMap: nap, normalScale: V(.22) }),
    c_gloss: P({ color: '#050506', roughness: .16, clearcoat: 1, clearcoatRoughness: .03 }),
    c_silver: S({ color: '#c3c7ca', metalness: 1, roughness: .30 }),
    c_bright: S({ color: '#dfe2e4', metalness: 1, roughness: .13 }),
    c_pedal: S({ color: '#a9adb0', metalness: 1, roughness: .38 }),
    c_carpet: S({ color: '#262729', roughness: 1, normalMap: pile, normalScale: V(1) }),
    c_headliner: S({ color: '#737477', roughness: 1, map: napC, normalMap: nap, normalScale: V(.5) }),
    c_belt: S({ map: web, roughness: .72 }),
    c_mesh: S({ map: meshC, roughness: .5, metalness: .2, normalMap: meshN, normalScale: V(.9) }),
    c_dark: S({ color: '#0a0a0b', roughness: .85 }),
    c_red: P({ color: '#c3101a', roughness: .34, clearcoat: .6, clearcoatRoughness: .15 }),
    c_buckle: S({ color: '#d2231a', roughness: .4, emissive: '#5a0804', emissiveIntensity: .5 }),
    c_ui: P({ map: ui, emissive: '#ffffff', emissiveMap: ui, emissiveIntensity: .42, roughness: .2, clearcoat: 1, clearcoatRoughness: .06, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    c_badge: S({ color: '#000000', emissive: '#ffffff', emissiveMap: ui, emissiveIntensity: 1.25, roughness: .25, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    c_label: S({ map: ui, roughness: .7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    c_roundel: P({ map: tex(roundelArt()), roughness: .22, clearcoat: 1, clearcoatRoughness: .05 }),
    c_screen: P({ color: '#010101', emissive: '#ffffff', emissiveMap: scr, emissiveIntensity: 1.05, roughness: .16, specularIntensity: .45, clearcoat: .35, clearcoatRoughness: .04 }),
    c_ambient: S({ color: '#000000', emissive: '#6fb4ff', emissiveIntensity: .35 }),
    c_mirror: S({ color: '#6d757b', metalness: 1, roughness: .04 }),
  };
  for (const k in set) if (!/ui|badge|screen|ambient|mirror|roundel|label/.test(k)) set[k].onBeforeCompile = deepen;
  return set;
}
/** The studio light has no idea there is a roof: fade indirect light with depth below the windows. */
function deepen(s) {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vDeep;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvDeep = smoothstep(.20, .95, position.y);');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vDeep;').replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
    { float k = mix(.42, 1., vDeep); reflectedLight.indirectDiffuse *= k; reflectedLight.indirectSpecular *= k;
    #ifdef USE_CLEARCOAT
      clearcoatSpecularIndirect *= k;
    #endif
    }`);
}
/** Flat label cut from the atlas; reads correctly when seen from its +z side. */
const decal = (w, h, key, z = .0004) => { const [x, y, a, b] = UI[key], m = new Mesh(true), u0 = (x + 1) / 1024, u1 = (x + a - 1) / 1024, v0 = 1 - (y + b - 1) / 1024, v1 = 1 - (y + 1) / 1024; m.v(-w / 2, -h / 2, z, 0, 0, 1, u0, v0); m.v(w / 2, -h / 2, z, 0, 0, 1, u1, v0); m.v(w / 2, h / 2, z, 0, 0, 1, u1, v1); m.v(-w / 2, h / 2, z, 0, 0, 1, u0, v1); m.quad(0, 1, 2, 3); return m; };
// round label
const disc = (r, key, z = .0004, n = 40) => { const [x, y, a, b] = key ? UI[key] : [0, 0, 1024, 1024], m = new Mesh(true), U = (s, t) => [(x + (s + 1) / 2 * a) / 1024, 1 - (y + (1 - t) / 2 * b) / 1024]; m.v(0, 0, z, 0, 0, 1, ...U(0, 0)); for (let i = 0; i < n; i++) { const c = Math.cos(i / n * TAU), s = Math.sin(i / n * TAU); m.v(c * r, s * r, z, 0, 0, 1, ...U(c * .97, s * .97)); } for (let i = 0; i < n; i++) m.tri(0, 1 + i, 1 + (i + 1) % n); return m; };
/* ================= M Carbon bucket seat ================= */
function bucket(q) {
  const B = {}, put = (m, ...g) => { (B[m] ||= new Mesh()).add(...g); }, G = .0011, st = .0082 / q;
  /* backrest: s runs up the back, w across it */
  const bk = rail([[-.188, .425], [-.214, .525], [-.243, .622], [-.297, .760], [-.363, .893], [-.402, .985], [-.426, 1.075], [-.440, 1.165], [-.452, 1.243]], -1), SL = bk.len;
  const hB = lut([-.06, .02, .10, .20, .30, .38, .46, .53, .60, .68, .78, .90], [.050, .080, .106, .116, .104, .082, .066, .056, .036, .020, .014, .012]);
  const aC = lut([-.06, .20, .36, .46, .54, .60, .66, .90], [.215, .234, .238, .246, .232, .176, .134, .122]), a0 = lut([-.06, .20, .36, .46, .54, .60, .66, .90], [.082, .098, .104, .100, .085, .070, .055, .05]);
  const half = [[.215, -.07], [.236, .02], [.262, .12], [.272, .22], [.270, .32], [.266, .39], [.276, .445], [.280, .485], [.271, .53], [.240, .575], [.192, .612], [.158, .655], [.142, .70], [.136, .76], [.130, .815], [.112, .848], [.070, .861]];
  const out = poly([...spl(half, 5, false), ...spl(half.map(([a, s]) => [-a, s]).reverse(), 5, false)]), edgeL = spl(half.slice(0, 15), 5, false), W = lut(edgeL.map(p => p[1]), edgeL.map(p => p[0]));
  const D = (a, s) => { const h = hB(s), c = aC(s), z = a0(s), lum = .012 * Math.exp(-(((s - .16) / .11) ** 2)) * sstep(.14, .02, a); return lum + h * sstep(z - .02, c, a) * (a < c ? 1 : 1 - Math.min(1, ((a - c) / .06)) ** 2 * .35) - roll(out(a, s), .030); };
  const surf = (pf, lift = 0) => (w, s, o) => { const a = Math.abs(w); bk(s, D(a, s) + (pf ? pf(w, s) : 0) + lift, o); o[2] = w; return o; };
  const hw = lut([-.06, .10, .22, .34, .44, .52], [.092, .085, .080, .086, .094, .094]), gus = lut([-.06, 0, .10, .17, .20], [.158, .150, .122, .092, .074]), band = lut([-.06, .10, .25, .36, .46], [.168, .200, .214, .216, .222]), vee = lut([0, .08, .16, .25, .30], [.318, .326, .368, .432, .452]);
  const slot = poly(rpoly([[.093, .170], [.116, .176], [.131, .235], [.124, .300], [.100, .322], [.091, .290]], .012)), cutP = rpoly([[.058, .535], [.150, .513], [.186, .528], [.158, .562], [.108, .596], [.066, .600]], .010), cut = poly(cutP), padP = rpoly([[-.098, .600, .02], [.098, .600, .02], [.108, .68, .05], [.105, .77, .05], [.092, .838, .03], [-.092, .838, .03], [-.105, .77, .05], [-.108, .68, .05]], .02), pad = poly(padP);
  const R = {
    strip: (w, s) => Math.min(hw(s) - Math.abs(w) - G, s + .05, .506 - s),
    gusset: (w, s) => Math.min(Math.abs(w) - hw(s) - G, gus(s) - Math.abs(w) - G, s + .05),
    suede: (w, s) => { const a = Math.abs(w); return Math.min(a - Math.max(hw(s), gus(s)) - G, band(s) - a - G, (vee(a) - s) * .85 + .01, s + .05, -slot(a, s) - .001); },
    band: (w, s) => { const a = Math.abs(w); return Math.min(a - band(s) - G, out(a, s), (vee(a) - s) * .85 + .01, s + .05); },
    wing: (w, s) => { const a = Math.abs(w); return Math.min(out(a, s), (s - vee(a)) * .85, s < .56 ? a - hw(s) - G : a - .062, W(s) - .034 - a - G * .8, -cut(a, s) - .001, .02 - pad(w, s)); },
    edge: (w, s) => { const a = Math.abs(w); return Math.min(out(a, s), (s - vee(a)) * .85, s < .80 ? a - W(s) + .034 - G * .8 : Math.max(a - .098, s - .826), -cut(a, s) - .001, .02 - pad(w, s)); },
  };
  const uv = (w, s) => [w, s], lo = { rim: .010, r: .0014, rs: 1, flip: true }, bx = [-.29, .29, -.056, .87];
  const pu = (k, h, l) => (w, s) => puff(R[k](w, s), h, l);
  put('c_perf', sheet(surf(pu('strip', .0055, .012)), R.strip, [-.1, .1, -.056, .512], st, { ...lo, uv }));
  put('c_leather', sheet(surf(pu('gusset', .008, .012)), R.gusset, [-.17, .17, -.056, .21], st, lo));
  put('c_suede', sheet(surf(pu('suede', .005, .014)), R.suede, [-.23, .23, -.056, .46], st, lo));
  put('c_leather', sheet(surf(pu('band', .009, .013)), R.band, [-.29, .29, -.056, .47], st, { ...lo, rim: .030 }));
  put('c_leather', sheet(surf(pu('wing', .008, .014), .007), R.wing, [-.29, .29, .315, .87], st, { ...lo, rim: .016 }));
  put('c_leather2', sheet(surf(pu('edge', .008, .012), .007), R.edge, [-.29, .29, .37, .87], st, { ...lo, rim: .046, r: .004, rs: 2 }));
  const padF = surf((w, s) => puff(pad(w, s), .012, .016) + .010 * Math.cos(clamp(Math.abs(w) / .115) * 1.5), .022), padR = (w, s) => pad(w, s) - .0025;
  put('c_perf', sheet(padF, padR, [-.115, .115, .595, .845], st, { rim: .040, r: .003, rs: 2, flip: true, uv }));
  put('c_dark', sheet(surf(null, -.010), (w, s) => { const a = Math.abs(w); return Math.min(out(a, s) - .022, s + .05, -slot(a, s) - .003, -cut(a, s) - .004); }, bx, .024, { rim: 0, flip: true }));
  /* piping between pad, wings and lower back */
  const pipe = (p, r, L = 0) => cord(trace(surf(null, L), p, true), r), bothW = p => [p, p.map(([w, s]) => [-w, s])];
  for (const p of bothW(along(t => { const a = lerp(.090, .262, t); return [a, vee(a)]; }, 0, 1, 22))) put('c_plastic', pipe(p, .0026, .004));
  /* upper openings: satin frame, tunnel wall and the cross-member with the lit badge */
  const shellOff = (a, s) => lerp(D(a, s) * .45 - .060, D(a, s) - .044, sstep(W(s) - .078, W(s) + .004, a));
  const shape = (w, s) => { // pressings in the shell, positive = outward; all wider than the mesh step
    const a = Math.abs(w), z = (d, h, c) => h * sstep(-c, c, d); let h = 0;
    h += z(Math.min(.070 - .016 * sstep(.62, .84, s) - a, s - .634, .822 - s), -.005, .019); h += z(Math.min(.046 - a, .455 - s), .010, .014); h += z(Math.min(a - .165, .375 - s + (a - .165) * .7), .009, .015); h += .010 * Math.exp(-(((s - .478 - (a - .06) * .22) / .020) ** 2)) * sstep(.235, .175, a); return h;
  };
  const back = (w, s, o) => { const a = Math.abs(w); bk(s, shellOff(a, s) - shape(w, s) + roll(out(a, s), .020) * .5, o); o[2] = w; return o; };
  const slotBP = rpoly([[.080, .120], [.134, .120], [.146, .21], [.138, .322], [.090, .340], [.075, .30]], .014), cutBP = rpoly([[.050, .517], [.156, .507], [.190, .526], [.160, .570], [.110, .598], [.056, .604]], .010), slotB = poly(slotBP), cutB = poly(cutBP);
  put('c_carbon', sheet(back, (w, s) => { const a = Math.abs(w); return Math.min(out(a, s) + .003 - .013 * sstep(.38, .46, s), s + .05, -slotB(a, s), -cutB(a, s)); }, [-.29, .29, -.056, .87], .0066 / q, { rim: .018, r: .003, rs: 2, uv }));
  for (const sg of [1, -1]) {
    const loop = (P, k = 1) => P.map(([a, s]) => [a * sg, s]), fl = sg < 0, F = trace(surf(null, .009), loop(cutP), true), K = trace(back, loop(cutBP), false), sink = (p, k) => { const c = p.reduce((o, v) => mad(o, v, 1 / p.length), [0, 0, 0]); return p.map(v => { const m = mix3(v, c, -.02); return [m[0] + k, m[1], m[2]]; }); };
    put('c_plastic', skin([[...F.p, F.p[0]], [...F.p.map((p, i) => mix3(p, K.p[i], .5)), mix3(F.p[0], K.p[0], .5)], [...sink(K.p, .004), sink(K.p, .004)[0]]].map(r => r), { flip: !fl }));
    put('c_gloss', sweep(F.p, rr(.005, .0095, .002, 2), { up: F.n, closed: true }));
    const sp = rpoly([[.093, .170], [.116, .176], [.131, .235], [.124, .300], [.100, .322], [.091, .290]], .012), A = trace(surf(null, -.002), loop(sp), true), C = sink(trace(back, loop(slotBP), false).p, .004); put('c_dark', skin([shut(A.p), shut(C)], { flip: !fl }));
  }
  { const br = (w, s, o) => { bk(s, -.012 + .013 * sstep(.075, .045, Math.abs(w)), o); o[2] = w; return o; }; put('c_plastic', sheet(br, (w, s) => Math.min(.092 - Math.abs(w), s - .496, .612 - s), [-.10, .10, .49, .62], .009, { rim: .034, r: .003, flip: true }));
    const c = trace(br, [[0, .5445]], true), M = frame(mad(c.p[0], c.n[0], .001), [0, 0, -1], cross(c.n[0], [0, 0, -1]));
    const pl = rpoly([[-.050, -.0165], [.050, -.0165], [.043, .0165], [-.043, .0165]], .005); put('c_silver', plate(pl, .007, { r: .002 }).to(M)); put('c_gloss', plate(pl.map(([x, y]) => [x * .92, y * .82]), .0082, { r: .0008 }).to(M)); put('c_badge', decal(.068, .0206, 'badge', .0087).to(M)); }
  /* stitching */
  const SF = surf((w, s) => { const a = Math.abs(w); return a > band(s) ? puff(R.band(w, s), .009, .013) : puff(R.suede(w, s), .005, .014); }, .0002), SW = surf((w, s) => puff(R.wing(w, s), .008, .014), .0072), sew = (f, p, o) => { for (const l of bothW(p)) put('c_stitch', stitch(trace(f, l, true), o)); };
  sew(SF, along(s => [band(s) + .0085, s], .0, .40, 46)); sew(SF, along(s => [band(s) + .0150, s], .0, .405, 46)); sew(SW, along(s => [W(s) - .0415, s], .45, .82, 50)); sew(SW, along(s => [hw(s) + .0065, s], .345, .495, 16)); sew(SW, along(t => { const a = lerp(.100, .245, t); return [a, vee(a) + .0095]; }, 0, 1, 20)); sew(SW, along(s => [W(s) - .0285, s], .46, .79, 46));
  /* cushion: a runs from the back joint over the front lip */
  const cu = rail([[-.215, .432], [-.10, .418], [.01, .428], [.13, .452], [.225, .470], [.285, .466], [.318, .438], [.328, .398], [.320, .350]], 1), CL = cu.len;
  const hC = lut([-.02, .06, .16, .26, .34, .42, .48, .54, .66], [.040, .062, .088, .098, .084, .060, .040, .022, .004]), cc = .212, W2 = lut([-.02, .10, .24, .38, .46, .52, .58, .66], [.228, .247, .259, .260, .256, .249, .240, .226]);
  const ho = [...along(a => [W2(a), a], -.04, .645, 26)], cOut = poly([...ho, ...ho.map(([w, a]) => [-w, a]).reverse()]);
  const E = (a, s) => hC(s) * sstep(.100, cc, a) * (a < cc ? 1 : 1 - Math.min(1, (a - cc) / .06) ** 2 * .3) - roll(Math.max(0, W2(s) - a), .032) - .006 * Math.exp(-(((s - .20) / .12) ** 2)) * sstep(.10, .02, a);
  const seat = (pf, lift = 0) => (w, s, o) => { cu(s, E(Math.abs(w), s) + (pf ? pf(w, s) : 0) + lift, o); o[2] = w; return o; };
  const bn = lut([-.05, .10, .30, .42, .52, .60, .66], [.176, .192, .204, .207, .204, .196, .188]), iw = lut([-.05, .06, .2, .34, .42, .47], [.128, .118, .118, .132, .165, .208]), hump = poly(rpoly([[-.040, .330, .02], [.040, .330, .02], [.052, .56, .02], [-.052, .56, .02]], .02)), portP = rpoly([[.140, .200], [.166, .178], [.180, .205], [.181, .300], [.166, .338], [.146, .318]], .010), port = poly(portP);
  const Q = {
    strip: (w, s) => Math.min(.090 - Math.abs(w) - G, .318 - s, s + .02), thigh: (w, s) => { const a = Math.abs(w); return Math.min(Math.max(a - .090 - G, s - .318 - G), Math.max(iw(s) - a - G, s - .47), (s < .47 ? 9 : bn(s) - a - G), W2(s) - a, s + .02, .64 - s, -hump(w, s) - .001, s > .535 ? .64 - s : 9); },
    suede: (w, s) => { const a = Math.abs(w); return Math.min(a - iw(s) - G, bn(s) - a - G, s + .02, .468 - s, -port(a, s) - .001); }, band: (w, s) => { const a = Math.abs(w); return Math.min(a - bn(s) - G, W2(s) - a, s + .02, .64 - s); },
  }, qu = (k, h, l) => (w, s) => puff(Q[k](w, s), h, l), lc = { rim: .010, r: .0014, rs: 1 };
  put('c_perf', sheet(seat(qu('strip', .006, .012)), Q.strip, [-.1, .1, -.03, .33], st, { ...lc, uv })); put('c_leather', sheet(seat(qu('thigh', .009, .016)), Q.thigh, [-.27, .27, -.03, .65], st, { ...lc, rim: .02 })); put('c_suede', sheet(seat(qu('suede', .005, .014)), Q.suede, [-.22, .22, -.03, .48], st, lc)); put('c_leather', sheet(seat(qu('band', .009, .014)), Q.band, [-.27, .27, -.03, .65], st, { ...lc, rim: .045 }));
  put('c_dark', sheet(seat(null, -.010), (w, s) => { const a = Math.abs(w); return Math.min(W2(s) - a - .02, s + .02, .63 - s, -port(a, s) - .003); }, [-.27, .27, -.03, .65], .026, { rim: 0 }));
  const hf = (k = 0) => (w, s, o) => { cu(s, .013 + .021 * sstep(.33, .42, s) * sstep(.60, .52, s) + puff(hump(w, s), .010, .012) - .4 * w * w + k, o); o[2] = w; return o; }; put('c_leather', sheet(hf(), (w, s) => hump(w, s), [-.056, .056, .32, .57], st, { rim: .035, r: .003 }));
  { const cp = rpoly([[-.021, .372, .006], [.021, .372, .006], [.029, .520, .008], [-.029, .520, .008]], .006), f = poly(cp); put('c_carbon', sheet(hf(.0012), (w, s) => f(w, s), [-.032, .032, .365, .53], .007, { rim: .004, r: .0014, uv })); const t = trace(hf(.0012), cp); put('c_gloss', sweep(t.p, rr(.003, .0042, .0012, 2), { up: t.n, closed: true })); }
  for (const sg of [1, -1]) { const pp = portP.map(([a, s]) => [a * sg, s]), A = trace(seat(null, .003), pp), C = trace(seat(null, -.045), pp.map(([a, s]) => [a, s])); put('c_plastic', sweep(A.p, rr(.004, .007, .0015, 2), { up: A.n, closed: true })); put('c_dark', skin([shut(A.p), shut(C.p)], { flip: sg > 0 })); const m = new Mesh(), o = m.v(...C.p.reduce((s, p) => mad(s, p, 1 / C.p.length), [0, 0, 0]), ...C.n[0]); C.p.forEach(p => m.v(...p, ...C.n[0])); C.p.forEach((_, i) => m.tri(o, 1 + i, 1 + (i + 1) % C.p.length)); put('c_dark', m); }
  const SC = seat((w, s) => puff(Q.band(w, s), .009, .014), .0002), sewC = p => { for (const l of bothW(p)) put('c_stitch', stitch(trace(SC, l))); }; sewC(along(s => [bn(s) + .0085, s], .0, .61, 60)); sewC(along(s => [bn(s) + .0150, s], .0, .61, 60));
  /* pan under the cushion, carbon side blades, base and rails */
  const lp = [...along(a => [-W2(a) + .006, a], .0, .60, 30), ...line([-.18, .645], [.18, .645], 8), ...along(a => [W2(a) - .006, a], .60, .0, 30)], top = trace(seat(null, -.022), lp.map(([w, s]) => [w * .985, s])).p, bot = lp.map(([w, s]) => { const o = [0, 0, 0]; cu(Math.min(s, .56), 0, o); return [lerp(-.03, o[0], .90), .318 + .014 * sstep(.0, .3, o[0]), clamp(w, -.225, .225) * .93]; });
  put('c_plastic', skin([top, top.map((p, i) => mix3(p, bot[i], .5).map((v, k) => k === 2 ? v * 1.01 : v)), bot], {}));
  put('c_plastic', rbox(.46, .085, .43, .02).off(.03, .300, 0)); for (const z of [1, -1]) { put('c_dark', rbox(.60, .026, .045, .006).off(.02, .222, z * .165)); put('c_plastic', rbox(.05, .07, .03, .008).off(.20, .255, z * .165), rbox(.05, .07, .03, .008).off(-.17, .255, z * .165)); }
  { const P = rpoly([[-.175, .012, .02], [.27, .040, .012], [.255, .078, .012], [.04, .062, .03], [-.09, .085, .02], [-.205, .100, .02]], .012), C = rpoly([[.045, .034], [.235, .046], [.226, .066], [.050, .055]], .005);
    for (const s of [1, -1]) { const M = s > 0 ? frame([0, .262, .218], [1, 0, 0], [0, 1, 0]) : frame([0, .262, -.218], [-1, 0, 0], [0, 1, 0]), fx = p => s > 0 ? p : p.map(([x, y]) => [-x, y]); put('c_plastic', plate(fx(P), .020, { r: .006, rs: 3 }).to(M)); put('c_carbon', plate(fx(C), .0225, { r: .0012 }).to(M)); } }
  // recliner covers joining back and base
  for (const s of [1, -1]) { const P = rpoly([[-.265, .330, .03], [-.135, .318, .02], [-.120, .400, .02], [-.180, .505, .03], [-.262, .520, .03]], .02).map(([x, y]) => [x * s, y]); put('c_plastic', plate(P, .018, { r: .006, rs: 3 }).to(s > 0 ? frame([0, 0, .222], [1, 0, 0], [0, 1, 0]) : frame([0, 0, -.222], [-1, 0, 0], [0, 1, 0]))); }
  return B;
}
function seats(b, q) {
  const S = bucket(q); for (const z of [.375, -.375]) for (const m in S) b.put('seats', m, S[m].off(0, 0, z));
  for (const s of [1, -1]) { // outboard switch packs and inboard buckles
    const M = s > 0 ? frame([.0, .262, .613], [1, 0, 0], [0, 1, 0]) : frame([.0, .262, -.613], [-1, 0, 0], [0, 1, 0]), X = x => x * s;
    b.put('seats', 'c_gloss', plate(rr(.125, .034, .012).map(([x, y]) => [x + X(-.075), y + .052]), .0035, { r: .001 }).to(M)); b.put('seats', 'c_silver', plate(rr(.060, .011, .005).map(([x, y]) => [x + X(-.06), y + .047]), .013, { r: .003, rs: 3 }).to(M), plate(rr(.012, .030, .005).map(([x, y]) => [x + X(-.112), y + .055]), .013, { r: .003, rs: 3 }).to(M));
    const z = s * .112; b.put('seats', 'c_plastic', sweep([[-.17, .30, z], [-.155, .38, z], [-.140, .435, z]], rr(.012, .030, .004), { up: [1, 0, 0] }), rbox(.030, .068, .052, .008).to(MT(-.130, .462, z, 0, 0, -.18))); b.put('seats', 'c_buckle', rbox(.026, .010, .040, .003).to(MT(-.1235, .4975, z, 0, 0, -.18)));
  }
}
/* ================= rear bench ================= */
const strap = (tr, w = .046) => sweep(tr.p, rr(.0016, w, .0007, 1), { up: tr.n, uv: (L, j, a, c) => [c / w + .5, L] });
const eyes = [.350, -.350];
function rearBench(b, q) {
  const G = .0011, st = .0105 / q, id = 'rear-bench', bk = rail([[-1.026, .430], [-1.052, .525], [-1.094, .645], [-1.140, .765], [-1.186, .880], [-1.222, .952], [-1.262, .982], [-1.318, .984]], -1), cu = rail([[-1.075, .452], [-.97, .430], [-.86, .434], [-.73, .450], [-.63, .461], [-.578, .450], [-.552, .412], [-.548, .345], [-.560, .270]], 1);
  const C = .350, wb = lut([-.05, .2, .45, .60, .72], [.612, .606, .592, .560, .54]), wc = lut([-.05, .12, .25, .45, .8], [.600, .612, .648, .662, .655]);
  const lobes = (a, h, k) => h * (Math.exp(-(((a - C - k) / .050) ** 2)) + Math.exp(-(((a - C + k) / .046) ** 2)) * .8);
  const Db = (w, s) => { const a = Math.abs(w), f = sstep(-.02, .10, s) * sstep(.58, .40, s); return lobes(a, .046, .200) * f + .022 * sstep(.150, .125, a) * sstep(.55, .47, s) + .012 * Math.exp(-(((s - .18) / .13) ** 2)) * sstep(.16, .04, Math.abs(a - C)) - roll(wb(s) - a, .045); };
  const Dc = (w, s) => { const a = Math.abs(w), f = sstep(-.02, .10, s) * sstep(.62, .42, s); return lobes(a, .030, .205) * f + .014 * sstep(.150, .125, a) * sstep(.60, .46, s) - roll(wc(s) - a, .035); };
  const mk = (R, D) => (pf, L = 0) => (w, s, o) => { R(s, D(w, s) + (pf ? pf(w, s) : 0) + L, o); o[2] = w; return o; }, FB = mk(bk, Db), FC = mk(cu, Dc), uv = (w, s) => [w, s];
  const T = w => Math.abs(Math.abs(w) - C), strip = (hi, e = .004) => (w, s) => Math.min(.056 - T(w) - G, s - .03, hi - s), arm = poly(rr(.232, .43, .022, 4).map(([x, y]) => [x, y + .275]));
  const RB = { strip: strip(.50), mid: (w, s) => Math.min(.140 - Math.abs(w) - G, s + .05, .56 - s, -Math.abs(arm(w, s)) + 9), side: (w, s) => Math.min(Math.abs(w) - .140 - G, wb(s) - Math.abs(w), s + .05, .70 - s, Math.max(T(w) - .056 - G, s - .50 - G, .03 - s)) };
  const RC = { strip: strip(.44), mid: (w, s) => Math.min(.140 - Math.abs(w) - G, s + .02, .50 - s - G), side: (w, s) => Math.min(Math.max(Math.abs(w) - .140 - G, s - .50 - G), wc(s) - Math.abs(w), s + .02, .745 - s, Math.max(T(w) - .056 - G, s - .44 - G)) };
  const lay = (F, R, f, box, o) => sheet(F((w, s) => puff(R[f](w, s), f === 'strip' ? .005 : .010, .016) - (f === 'mid' && R === RB ? .004 * Math.exp(-((arm(w, s) / .005) ** 2)) : 0)), R[f], box, st, { rim: .010, r: .0014, rs: 1, ...o });
  b.put(id, 'c_perf', lay(FB, RB, 'strip', [-.42, .42, .02, .51], { flip: true, uv }), lay(FC, RC, 'strip', [-.42, .42, .02, .45], { uv })); b.put(id, 'c_leather', lay(FB, RB, 'mid', [-.15, .15, -.055, .57], { flip: true }), lay(FB, RB, 'side', [-.62, .62, -.055, .71], { flip: true, rim: .05 }), lay(FC, RC, 'mid', [-.15, .15, -.03, .51]), lay(FC, RC, 'side', [-.67, .67, -.03, .75], { rim: .05 }));
  b.put(id, 'c_dark', sheet(FB(null, -.010), (w, s) => Math.min(wb(s) - .02 - Math.abs(w), .69 - s, s + .05), [-.62, .62, -.055, .70], .03, { rim: 0, flip: true }), sheet(FC(null, -.010), (w, s) => Math.min(wc(s) - .02 - Math.abs(w), .74 - s, s + .02), [-.67, .67, -.03, .75], .03, { rim: 0 }));
  const sB = FB((w, s) => puff(RB.side(w, s), .010, .016), .0002), sC = FC((w, s) => puff(RC.side(w, s), .010, .016), .0002), sM = FB((w, s) => puff(RB.mid(w, s), .010, .016), .0002), sew = (f, p, fl) => { for (const z of [1, -1]) b.put(id, 'c_stitch', stitch(trace(f, p.map(([w, s]) => [w * z, s]), fl))); };
  for (const e of [1, -1]) { sew(sB, along(s => [C + e * .064, s], .04, .50, 24), true); sew(sC, along(s => [C + e * .064, s], .04, .44, 24)); } sew(sB, along(s => [.149, s], .02, .62, 28), true); sew(sC, along(s => [.149, s], .02, .50, 22)); sew(sM, shut(rr(.250, .448, .026, 4)).map(([x, y]) => [x, y + .275]).filter(([x]) => x >= -.001), true);
  b.put(id, 'c_leather', rbox(.115, .575, .105, .034, 4).to(MT(-1.190, .690, .648, 0, 0, .36)).both());
  b.put('floor', 'c_plastic', plate([[-.86, .25], [-.86, .56], [-1.00, .70], [-1.20, .72], [-1.20, .665], [-1.10, .565], [-1.05, .45], [-1.03, .25]].map(([x, y]) => [-x, y]), .004, { r: .001 }).to(frame([0, 0, .731], [-1, 0, 0], [0, 1, 0])).both());
  /* head restraints: low outer pair, small centre one */
  const rest = (w, h, d) => { const m = rbox(w, h, d, .034, 4); for (let i = 0; i < m.p.length; i += 3) { const k = m.p[i] / (w / 2); m.p[i + 2] -= .018 * k * k; m.p[i + 1] -= .012 * k * k * (m.p[i + 1] > 0 ? 1 : .2); } return m; };
  for (const [z, w, h] of [[.350, .288, .120], [-.350, .288, .120], [0, .222, .092]]) { const M = frame([-1.270, .992 + h / 2, z], [0, 0, -1], [-.24, .97, 0]); b.put(id, 'c_leather', rest(w, h, .080).to(M)); for (const s of [1, -1]) b.put(id, 'c_silver', sweep([[-1.262, .97, z + s * w * .24], [-1.272, 1.03, z + s * w * .24]], circ(.0055, 8), { up: [1, 0, 0] })); const e = rr(w - .062, h - .056, .012, 3); b.put(id, 'c_stitch', stitch({ p: e.map(([x, y]) => { const k = x / (w / 2), v = new THREE.Vector3(x, y - .012 * k * k * (y > 0 ? 1 : .2), .0402 - .018 * k * k).applyMatrix4(M); return [v.x, v.y, v.z]; }), n: e.map(() => [.97, .24, 0]) }, { closed: true })); }
  /* belts and buckles */
  for (const [a, c] of [[[.505, .60], [.566, .005]], [[-.505, .60], [-.566, .005]], [[.182, .60], [.176, .005]]]) { const t = trace(FB((w, s) => .008 * sstep(.30, .50, s), .019), line(a, c, 40), true); t.p.unshift([-1.300, 1.0, a[0]]); t.n.unshift([.3, .95, 0]); b.put(id, 'c_belt', strap(t)); b.put(id, 'c_plastic', rbox(.05, .016, .062, .006, 2).off(-1.302, 1.0, a[0])); const k = t.p[31]; b.put(id, 'c_silver', rbox(.006, .030, .054, .002, 1).to(MT(k[0] + .005, k[1], k[2], 0, 0, .36))); b.put(id, 'c_plastic', rbox(.012, .020, .058, .004, 1).to(MT(k[0] + .008, k[1] + .018, k[2], 0, 0, .36))); }
  for (const z of [.205, -.205, .118]) { b.put(id, 'c_plastic', rbox(.034, .060, .046, .008).to(MT(-1.003, .478, z, 0, 0, .55))); b.put(id, 'c_buckle', rbox(.024, .008, .036, .003, 1).to(MT(-1.020, .507, z, 0, 0, .55))); }
  b.put(id, 'c_leather', sweep([[-1.215, .945, -.028], [-1.183, .932, 0], [-1.215, .945, .028]], rr(.003, .016, .001, 1), { up: [.4, .9, 0] })); // pull strap
}

/* ================= dashboard ================= */
const DW = .732, bump = (z, a, b, e) => sstep(a - e, a + e, z) * sstep(b + e, b - e, z);
const cr = (P, t, o) => { const n = P.length - 1, x = clamp(t) * n, i = Math.min(n - 1, x | 0), f = x - i, a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(n, i + 2)], f2 = f * f, f3 = f2 * f; for (let k = 0; k < 2; k++) o[k] = .5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f2 + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f3); return o; };
const xGlass = z => .925 - .262 * Math.pow(Math.min(1, Math.abs(z) / DW), 2.5);
const yStrip = lut([-.74, -.55, -.21, -.10, .06, .150, .205, .40, .60, .74], [.796, .796, .800, .799, .794, .780, .776, .786, .799, .806]), hStrip = lut([-.74, -.21, .06, .15, .21, .35, .74], [.010, .0125, .0125, .0135, .012, .0075, .0045]);
const padPts = z => { const w = (z / DW) ** 2, d = bump(z, -.60, .13, .05), xg = xGlass(z), y = .956 - .030 * w + .012 * bump(z, -.60, -.16, .06), xe = .566 + .020 * d; return [[xg, .912 - .010 * w], [lerp(xg, xe, .38), .934 - .014 * w], [lerp(xg, xe, .74), y - .002], [xe + .018, y], [xe - .010, y - .010], [xe - .024, y - .045], [xe - .022, lerp(y, .846, .62)], [xe - .016, .842]]; };
const padF = (z, t, o) => { cr(padPts(z), t, o); o[2] = z; return o; };
const lowPts = z => { const k = sstep(-.12, -.21, z), y = yStrip(z) - .012; return [[.576, y + .004], [.582 + .006 * k, y - .018], [lerp(.565, .588, k), .716], [lerp(.562, .604, k), .665], [lerp(.582, .632, k), .605], [lerp(.630, .672, k), .560], [.76, .540]]; };
const lowF = (z, t, o) => { cr(lowPts(z), t, o); o[2] = z; return o; };
// find t on a section where height equals y (sections fall steadily past the top edge)
const tAt = (F, z, y, a, c) => { const o = [0, 0, 0]; for (let i = 0; i < 22; i++) { const m = (a + c) / 2; F(z, m, o)[1] > y ? a = m : c = m; } return (a + c) / 2; };
const DRV = [0, 0, 1]; // to the driver's right
const face = (x, y, z, tilt = 0) => frame([x, y, z], DRV, [Math.sin(tilt), Math.cos(tilt), 0]); // fixture frame looking back at the driver
function dashboard(b, q) {
  const id = 'dashboard', D = (m, ...g) => b.put(id, m, ...g);
  const hudP = rpoly([[-.505, .24], [-.235, .24], [-.250, .40], [-.490, .40]], .012), hud = poly(hudP), grP = rpoly([[-.075, .165, .02], [.205, .165, .02], [.235, .375, .02], [-.105, .375, .02]], .02), gr = poly(grP), dP = [1, -1].map(s => rr(.075, .10, .02, 4).map(([z, t]) => [s * .640 + z, t + .40])), dv = dP.map(p => poly(p));
  const st = .016 / q; D('c_soft', sheet(padF, (z, t) => Math.min(DW - Math.abs(z), t + .01, 1.01 - t) > 0 ? Math.min(DW - Math.abs(z), -hud(z, t), -gr(z, t), -dv[0](z, t), -dv[1](z, t)) : -.01, [-DW - .001, DW + .001, 0, 1], st, { sv: .030 / q, rim: .010, r: .0015, rs: 1 }));
  const drop = d => (z, t, o) => { padF(z, t, o); o[1] -= d; return o; };
  D('c_mesh', sheet(drop(.0025), (z, t) => gr(z, t) + .001, [-.12, .25, .14, .39], .03, { sv: .03, rim: 0 }), ...dv.map((f, i) => sheet(drop(.002), (z, t) => f(z, t) + .002, i ? [-.70, -.58, .33, .47] : [.58, .70, .33, .47], .02, { rim: 0 })));
  { const a = trace(padF, hudP), c = a.p.map(p => [p[0], p[1] - .034 - (p[0] - .66) * .10, p[2] * .99]); D('c_plastic', skin([shut(a.p), shut(c)], { flip: true })); const m = new Mesh(), k = c.reduce((s, p) => mad(s, p, 1 / c.length), [0, 0, 0]), o = m.v(...k, 0, 1, 0); c.forEach(p => m.v(...p, 0, 1, 0)); c.forEach((_, i) => m.tri(o, 1 + (i + 1) % c.length, 1 + i)); D('c_gloss', m); D('c_gloss', cord(a, .0016, true)); }
  D('c_gloss', cord(trace(padF, grP), .0014, true)); D('c_dark', sweep(along(z => { const o = [0, 0, 0]; padF(z, .055, o); o[1] += .0006; return o; }, -.60, .60, 48), rr(.002, .014, .0008, 1)));
  for (const t of [.505, .545]) D('c_stitch', stitch(trace((z, s, o) => { padF(z, s, o); o[1] += .0004; return o; }, along(z => [z, t], -.71, .71, 90))));
  /* trim band: carbon above, satin blade below */
  const band = (z, t, o) => { const y0 = .8425, y1 = yStrip(z) + hStrip(z) * .4, xe = .566 + .020 * bump(z, -.60, .13, .05) - .0165; o[0] = lerp(xe, .5545, sstep(0, 1, t)) - .0045 * Math.sin(t * Math.PI); o[1] = lerp(y0, y1, t); o[2] = z; return o; };
  D('c_carbon', sheet(band, (z, t) => Math.min(DW - Math.abs(z), z + .215), [-.23, DW + .001, 0, 1], .02 / q, { sv: .2, rim: 0, uv: (z, t) => [z, -t * .06] })); D('c_soft', sheet(band, z => Math.min(z + DW, -.216 - z), [-DW - .001, -.2, 0, 1], .03 / q, { sv: .25, rim: 0 }));
  { const p = along(z => [.5515, yStrip(z), z], -.212, DW, 76), k = p.map(([, , z]) => hStrip(z)); D('c_silver', sweep(p, [[1, -.010], [1, .003], [.72, .0065], [.1, .0078], [-.6, .0058], [-1, .001], [-1, -.010]], { up: [0, 1, 0], scale: (t, i) => [k[i], 1] })); D('c_ambient', sweep(p.slice(8).map(([x, y, z]) => [x + .0045, y - hStrip(z) - .0008, z]), circ(.0011, 6))); }
  /* lower dash: glovebox, knee panel */
  D('c_leather', sheet(lowF, z => DW - Math.abs(z), [-DW - .001, DW + .001, 0, 1], .022 / q, { sv: .045 / q, rim: 0 }));
  const onLow = P => P.map(([z, y]) => [z, tAt(lowF, z, y, .12, 1)]), gb = onLow(spl(rpoly([[.205, .735, .012], [.690, .745, .012], [.668, .610, .03], [.232, .592, .03]], .02, 3), 2)); D('c_dark', cord(trace(lowF, gb), .0016, true, 5));
  { const o = [0, 0, 0]; lowF(.40, tAt(lowF, .40, .703, .12, 1), o); const M = face(o[0] - .001, .703, .400, .05); D('c_gloss', plate(rr(.098, .020, .0095, 5), .004, { r: .0015, holes: [rr(.086, .010, .0048, 5)] }).to(M)); D('c_dark', plate(rr(.09, .014, .006, 4), .0012, { r: .0002 }).to(M)); }
  /* centre vents */
  const hex = (w, h, c) => [[-w, -h * .1], [-w + c, h], [w - c, h], [w, -h * .1], [w - c * 1.25, -h], [-w + c * 1.25, -h]], cz = -.022;
  { const M = face(.5600, .7415, cz, -.10), o = rpoly(hex(.190, .0445, .040), .006), i = rpoly(hex(.158, .0245, .024), .005), m = rpoly(hex(.170, .0325, .030), .006); D('c_gloss', plate(o, .017, { r: .004, rs: 3, holes: [i] }).to(M));
    D('c_silver', sweep(m.map(([x, y]) => [x, y, .0172]), rpoly([[.0030, -.0044], [.0030, .0044], [-.0045, .0056], [-.0045, -.0056]], .0014, 2), { up: [0, 0, 1], closed: true }).to(M)); const bk = i.map(([x, y]) => [x * .97, y * .8, -.035]); D('c_dark', skin([shut(i.map(([x, y]) => [x, y, .012])), shut(bk)], { flip: true }).to(M), plate(bk.map(p => [p[0], p[1]]), .001, { r: .0002 }).off(0, 0, -.036).to(M));
    for (const s of [1, -1]) { for (const y of [-.0085, .0085]) D('c_plastic', rbox(.118, .0042, .026, .002, 1).to(MT(s * .080, y, .002, .10)).to(M)); D('c_silver', plate(rr(.034, .0115, .003), .008, { r: .002 }).off(s * .082, .0, .013).to(M)); for (let k = 0; k < 7; k++) D('c_plastic', rbox(.0016, .040, .020, .0006, 1).off(s * (.026 + k * .019), 0, -.014).to(M)); D('c_silver', turn([[.0135, -.004], [.0143, -.003], [.0143, .003], [.0135, .004]], 26).to(new THREE.Matrix4().makeRotationY(TAU / 4)).off(s * .0085, 0, .006).to(M)); } D('c_gloss', rbox(.032, .046, .008, .002, 1).off(0, 0, -.004).to(M)); }
  /* control strip under the vents */
  { const M = face(.5560, .6640, cz, .03); D('c_leather', plate(rpoly([[-.200, .040], [.200, .040], [.176, -.034], [-.176, -.034]], .02), .004, { r: .003 }).to(M)); D('c_silver', plate(rr(.334, .0405, .0165, 5), .0065, { r: .0012 }).to(M)); D('c_gloss', plate(rr(.330, .0365, .015, 5), .0075, { r: .001 }).to(M)); D('c_ui', decal(.272, .0350, 'strip', .0079).off(.006, 0, 0).to(M)); D('c_silver', turn([[.0128, .006], [.0128, .018], [.0118, .0195], [.0085, .0195]], 32).off(-.118, 0, 0).to(M)); D('c_gloss', turn([[.0086, .0188], [.001, .0192]], 24).off(-.118, 0, 0).to(M)); D('c_red', plate(rr(.022, .0008, .0003, 1), .0004, { r: .0001 }).off(-.118, -.0165, .0077).to(M)); }
  /* outer vents and light switch */
  for (const s of [1, -1]) { const M = face(.5480, .8235, s * .640, .04), fx = p => p.map(([x, y]) => [x * s, y]), o = fx(rpoly([[-.079, .0405], [.066, .0405], [.0855, -.0405], [-.074, -.0405]], .006)), i = fx(rpoly([[-.0712, .0338], [.0595, .0338], [.0765, -.0328], [-.0672, -.0328]], .005)), I = i.map(([x, y]) => [x * .94, y * .9, -.032]);
    D('c_silver', plate(o, .013, { r: .0022, rs: 3, holes: [i] }).to(M)); D('c_gloss', sweep(i.map(([x, y]) => [x * .985, y * .97, .0095]), rr(.005, .004, .001, 1), { up: [0, 0, 1], closed: true }).to(M)); D('c_dark', skin([shut(i.map(([x, y]) => [x, y, .008])), shut(I)], { flip: true }).to(M), plate(I.map(p => [p[0], p[1]]), .001, { r: .0002 }).off(0, 0, -.033).to(M));
    for (const y of [-.013, .003, .019]) D('c_plastic', rbox(.108, .0040, .024, .0018, 1).to(MT(-s * .002, y, -.002, .10)).to(M)); D('c_silver', plate(rr(.030, .0120, .003), .007, { r: .002 }).off(-s * .008, .003, .009).to(M), turn([[.0115, -.0045], [.0122, -.0035], [.0122, .0035], [.0115, .0045]], 24).to(new THREE.Matrix4().makeRotationY(TAU / 4)).off(s * .0515, 0, .001).to(M)); }
  { const o = [0, 0, 0]; lowF(-.615, tAt(lowF, -.615, .725, .1, 1), o); const M = face(o[0] - .003, .725, -.615, -.06); D('c_gloss', plate(rr(.142, .064, .009, 4), .006, { r: .0015 }).to(M)); D('c_ui', decal(.132, .0584, 'light', .0064).to(M)); }
  /* section ends, seen when a door is open */
  for (const s of [1, -1]) { const P = [], o = [0, 0, 0]; for (let i = 0; i <= 26; i++) { padF(s * DW, i / 26, o); P.push([o[0], o[1]]); } for (let i = 0; i <= 20; i++) { lowF(s * DW, i / 20, o); P.push([o[0], o[1]]); } P.push([.80, .60], [.80, .86]); const Q = s > 0 ? P : P.map(([x, y]) => [-x, y]); D('c_plastic', plate(Q, .002, { r: .0004, rs: 1 }).to(s > 0 ? frame([0, 0, DW - .001], [1, 0, 0], [0, 1, 0]) : frame([0, 0, -DW + .001], [-1, 0, 0], [0, 1, 0]))); }
  D('c_carpet', rbox(.36, .36, .262, .03, 2).off(.735, .490, 0)); // centre stack down to the tunnel
  D('c_dark', rbox(.24, .24, 1.38, .03, 1).off(.755, .735, 0)); // heater box closes the view underneath
  /* pedals */
  const pedal = (w, h, x, y, z, k, n) => { const M = frame([x, y, z], DRV, [Math.sin(k), Math.cos(k), 0]), H = Array.from({ length: n }, (_, i) => rr(w / n * .42, h * .74, w / n * .2, 3).map(([a, c]) => [a + (i - (n - 1) / 2) * w / n * .86, c])); D('c_pedal', plate(rr(w, h, .008, 4), .005, { r: .0015, holes: H }).to(M)); D('c_dark', plate(rr(w * .96, h * .96, .008, 4), .0035, { r: .0008 }).to(M)); };
  pedal(.074, .175, .765, .335, -.580, .75, 3); pedal(.094, .062, .715, .395, -.350, .42, 3); pedal(.050, .160, .730, .330, -.232, .62, 2); D('c_plastic', sweep([[.722, .40, -.350], [.80, .50, -.350], [.83, .62, -.350]], rr(.014, .022, .004), { up: [1, 0, 0] }), rbox(.04, .19, .072, .012).to(MT(.752, .325, -.232, 0, 0, -.62)));
}

/* ================= curved display ================= */
function display(b, q) {
  const Z0 = -.587, Z1 = .137, Y0 = .834, YH = .150, cx = z => .5440 - .150 * (z + .42) ** 2, F = d => (z, y, o) => { o[0] = cx(z) + (y - .909) * .19 + d; o[1] = y; o[2] = z; return o; }, R = (g, r) => poly(rr(Z1 - Z0 - g * 2, YH - g * 2, r, 4).map(([a, c]) => [a + (Z0 + Z1) / 2, c + Y0 + YH / 2]));
  const f = R(.0012, .006), h = R(.0, .007), bx = [Z0 - .002, Z1 + .002, Y0 - .002, Y0 + YH + .002]; // z x y points to -x, back at the driver
  b.put('display', 'c_screen', sheet(F(0), (z, y) => f(z, y), bx, .012 / q, { sv: .05, rim: .004, r: .001, uvk: 0, uv: (z, y) => [clamp((z - Z0) / (Z1 - Z0)), clamp((y - Y0) / YH)] }));
  b.put('display', 'c_silver', sheet(F(.003), (z, y) => h(z, y), bx, .02 / q, { sv: .05, rim: .005, r: .001 }));
  b.put('display', 'c_plastic', sheet((z, y, o) => { F(.0075)(z, y, o); o[0] += .016 * sstep(0, .03, h(z, y)); return o; }, (z, y) => h(z, y) - .003, bx, .02 / q, { sv: .012, rim: .010, flip: true }), rbox(.05, .05, .34, .01).off(.572, .850, -.30));
}

/* ================= steering wheel ================= */
function wheel(b, q) {
  const id = 'steering-wheel', k = .40, M = frame([.335, .905, -.370], [0, 0, 1], [Math.sin(k), Math.cos(k), 0]), W = (m, ...g) => b.put(id, m, ...g.flat(9).filter(Boolean).map(x => x.to(M))), R = .1712, n = Math.round(112 * q), A = i => i / n * TAU, pol = (r, a, z = 0) => [Math.cos(a) * r, Math.sin(a) * r, z];
  const grip = a => { const d = c => Math.exp(-((Math.atan2(Math.sin(a - c), Math.cos(a - c)) / .20) ** 2)); return 1.09 + .13 * (d(.52) + d(Math.PI - .52)) - .03 * d(-TAU / 4); };
  W('c_leather', sweep(Array.from({ length: n }, (_, i) => pol(R, A(i))), spl([[.0158, 0], [.0125, .0118], [0, .0168], [-.0130, .0120], [-.0165, 0], [-.0130, -.0120], [0, -.0165], [.0125, -.0118]], 2), { up: [0, 0, 1], closed: true, scale: (t, i) => { const g = grip(A(i)); return [g * .98, g]; } }));
  for (const a of [1.02, Math.PI - 1.02, -.86, Math.PI + .86]) { const c = pol(R, a), g = grip(a), rd = pol(1, a); W('c_dark', sweep(Array.from({ length: 26 }, (_, i) => { const t = i / 26 * TAU; return mad([c[0], c[1], Math.cos(t) * .0162 * g], rd, Math.sin(t) * .0167 * g); }), circ(.0007, 5), { up: pol(1, a + TAU / 4), closed: true })); }
  for (const [a0, a1] of [[.16, Math.PI - .16], [Math.PI + .42, Math.PI + 1.24], [-1.24, -.42]]) for (const [mat, o] of [['c_stitchblue', 0], ['c_stitchred', .5]]) { const L = Math.abs(a1 - a0) * .154, N = Math.round(L / .0092), m = new Mesh(); for (let i = 0; i < N; i++) { const a = lerp(a0, a1, (i + o) / N), g = grip(a), d = .012; for (const s of [1, -1]) m.add(stitch({ p: [pol(R - .0172 * g, a, 0), pol(R - .0158 * g, a + d, s * .0052)], n: [pol(-1, a), pol(-1, a + d)] }, { len: .0052, gap: .0002, w: .00055 })); } W(mat, m); }
  /* airbag cover: soft dome with a sewn ring */
  const hR = a => { const c = Math.cos(a), t = Math.sin(a), w = .0715, h = t > 0 ? .0640 : .0700, e = t > 0 ? 2.9 : 2.25; return Math.pow(Math.pow(Math.abs(c) / w, e) + Math.pow(Math.abs(t) / h, e), -1 / e); };
  const dome = (a, t) => { const rr0 = hR(a), d = rr0 * t, e = rr0 - d; return [Math.cos(a) * d, Math.sin(a) * d, -.0055 - 1.35 * d * d - roll(e, .013) - .0013 * Math.exp(-(((e - .0100) / .0014) ** 2)) - .0025 * sstep(.029, .0225, d)]; }, tt = [...along(t => t, .02, .78, 12), ...along(t => t, .80, .995, 17)], na = Math.round(72 * q);
  const hub = Array.from({ length: na }, (_, i) => { const a = i / na * TAU; return [...tt.map(t => dome(a, t)), [Math.cos(a) * hR(a), Math.sin(a) * hR(a), -.034], [Math.cos(a) * hR(a) * .99, Math.sin(a) * hR(a) * .99, -.050]]; }); W('c_leather', skin(hub, { cu: true, flip: true }));
  { const N = 96, p = [], n = []; for (let i = 0; i < N; i++) { const a = i / N * TAU, t = 1 - .0128 / hR(a), P = dome(a, t); P[2] += .0002; p.push(P); n.push([Math.cos(a) * .22, Math.sin(a) * .22, .95]); } W('c_stitch', stitch({ p, n }, { closed: true, len: .0034, gap: .0018, w: .0004, h: .0004 })); }
  { const z = dome(0, .0225 / hR(0))[2] - .0006; W('c_bright', turn([[.0222, z - .003], [.0226, z + .0012], [.0216, z + .0024], [.0208, z + .002]], 48)); W('c_roundel', disc(.0211, null, z + .0021, 48)); }
  /* spokes */
  const fx = (P, s) => P.map(([x, y]) => [x * s, y]), slab = (P, z, h, r = .002) => plate(P, h, { r, rs: 3 }).off(0, 0, z);
  for (const s of [1, -1]) {
    W('c_plastic', slab(fx(rpoly([[.040, .040, .01], [.082, .036, .01], [.166, .014, .006], [.170, -.040, .006], [.150, -.070, .012], [.045, -.058, .01]], .01), s), -.048, .022, .008));
    W('c_carbon', slab(fx(rpoly([[.058, .040, .006], [.082, .034, .006], [.159, .010, .008], [.1605, -.034, .008], [.143, -.0635, .012], [.066, -.050, .01]], .008), s), -.030, .0085, .003));
    const P = rpoly([[.074, .0035], [.150, .0005], [.1515, -.030], [.138, -.0555], [.080, -.0445]], .006); W('c_silver', slab(fx(P.map(([x, y]) => [(x - .112) * 1.035 + .112, (y + .024) * 1.05 - .024]), s), -.0215, .0012, .0004)); W('c_gloss', slab(fx(P, s), -.0215, .0022, .0008));
    W('c_ui', decal(.0655, .0486, s > 0 ? 'padR' : 'padL', 0).off(s * .1125, -.0262, -.0189)); W('c_silver', rbox(.026, .0065, .006, .0028, 2).off(s * .1125, -.0262, -.0178));
    const rb = new THREE.Matrix4().makeRotationZ(-s * .30).setPosition(s * .0885, .0330, -.022); W('c_red', plate(rpoly([[-.0175, -.0075, .003], [.0165, -.0085, .003], [.0185, .0065, .005], [-.0150, .0095, .005]].map(([x, y]) => [x * s, y]), .003), .0095, { r: .003, rs: 3 }).to(rb)); W('c_label', decal(.0150, .0112, s > 0 ? 'm2' : 'm1', .0098).to(rb));
    const pd = fx(rpoly([[.074, .030, .005], [.100, .055, .004], [.124, .057, .005], [.150, .020, .016], [.157, -.015, .02], [.146, -.074, .01], [.128, -.080, .008], [.122, -.030, .02], [.078, .010, .008]], .01), s); W('c_carbon', plate(pd, .0042, { r: .0012, base: true }).to(MT(0, 0, -.071, 0, s * .06, 0))); W('c_red', sweep((s > 0 ? ccw(pd) : ccw(pd).slice().reverse()).filter(([x, y]) => Math.abs(x) > .118 && y < .046).map(([x, y]) => [x, y, -.0695 - Math.abs(x) * .06]), circ(.0011, 6), { up: [0, 0, 1] }));
    /* stalks */
    W('c_plastic', sweep([[s * .045, .010, -.105], [s * .120, .016, -.100], [s * .172, .019, -.092]], rr(.013, .017, .005, 2), { up: [0, 1, 0] }), rbox(.036, .024, .017, .006).off(s * .186, .020, -.090)); W('c_silver', rbox(.003, .0245, .0175, .001, 1).off(s * .167, .0195, -.092)); W('c_ui', decal(.030, .015, 'stalk', 0).off(s * .186, .020, -.0812));
  }
  const low = [[-.052, -.046], [.052, -.046], [.0425, -.085], [.0405, -.120], [.050, -.166], [.030, -.176], [-.030, -.176], [-.050, -.166], [-.0405, -.120], [-.0425, -.085]]; W('c_plastic', slab(spl(low, 4), -.036, .022, .007)); W('c_carbon', slab(rpoly([[-.0185, -.0665], [.0185, -.0665], [.0150, -.1460], [-.0150, -.1460]], .003), -.016, .0028, .001));
  W('c_silver', sweep(rpoly([[-.0085, -.0790], [.0085, -.0790], [.0070, -.1360], [-.0070, -.1360]], .003).map(([x, y]) => [x, y, -.0134]), rr(.0016, .0014, .0005, 1), { up: [0, 0, 1], closed: true })); W('c_dark', slab(rpoly([[-.0082, -.0793], [.0082, -.0793], [.0067, -.1357], [-.0067, -.1357]], .003), -.0134, .0008, .0002)); W('c_gloss', slab(rr(.013, .011, .003).map(([x, y]) => [x, y - .0720]), -.0135, .003, .001)); W('c_ui', decal(.0270, .0095, 'mlogo', 0).off(0, -.1530, -.0125));
  /* column shroud */
  const sh = [[0, .008, -.055], [0, .004, -.105], [0, -.010, -.155], [0, -.050, -.215], [0, -.095, -.262]]; W('c_plastic', sweep(sh, rr(.092, .110, .026, 4), { up: [0, 1, 0], scale: t => [lerp(.92, 1.15, t), lerp(.94, 1.35, t)] }));
}

/* ================= centre console ================= */
const cw = lut([-.38, -.02, .05, .24, .42, .56], [.0935, .0955, .1040, .1080, .1200, .1300]), ct = lut([-.38, .0, .06, .25, .33, .44, .56], [.606, .604, .582, .588, .594, .608, .624]);
function centreConsole(b, q) {
  const id = 'console', C = (m, ...g) => b.put(id, m, ...g), xs = along(x => x, -.372, .575, Math.round(40 * q));
  const sec = x => { const w = cw(x), y = ct(x), P = [[w + .012, clamp(floorY(x, w + .012) + .006, .19, .31)], [w + .010, .32], [w + .006, .46], [w + .002, y - .055], [w, y - .022], [w - .003, y - .010], [w - .011, y - .003], [w - .022, y - .001]]; return [...P, [0, y - .001], ...P.map(([a, c]) => [-a, c]).reverse()].map(([z, h]) => [x, h, z]); };
  C('c_leather', skin(xs.map(sec), { flip: false })); { const e = sec(-.372), m = new Mesh(), o = m.v(-.372, .42, 0, -1, 0, 0); e.forEach(p => m.v(...p, -1, 0, 0)); for (let i = 0; i < e.length; i++) m.tri(o, 1 + i, 1 + (i + 1) % e.length); C('c_plastic', m); }
  for (const s of [1, -1]) for (const d of [.030, .037]) C('c_stitch', stitch({ p: along(x => [x, ct(x) - d, s * (cw(x) + .0026)], -.01, .50, 50), n: Array(51).fill([0, 0, s]) }));
  /* carbon deck, sliding lid, satin rails */
  const deck = (d, k = 0) => (z, x, o) => { o[0] = x; o[1] = ct(x) + d - k * z * z; o[2] = z; return o; }, uv = (z, x) => [z, x]; // z x x points up
  C('c_carbon', sheet(deck(.0025), (z, x) => Math.min(cw(x) - .008 - Math.abs(z), x - .004, .310 - x), [-.13, .13, .0, .32], .016 / q, { rim: .004, r: .001, uv }), sheet(deck(.0055, .25), (z, x) => Math.min(cw(x) - .018 - Math.abs(z), x - .314, .548 - x), [-.13, .13, .305, .56], .016 / q, { rim: .006, r: .002, uv }));
  C('c_silver', sweep([[.3125, ct(.3125) + .0045, -.092], [.3110, ct(.3125) + .0068, 0], [.3125, ct(.3125) + .0045, .092]], rr(.005, .006, .002, 2)));
  for (const s of [1, -1]) { const p = along(x => [x, ct(x) + .0035 + .008 * sstep(.28, .52, x), s * (cw(x) - .005 - .006 * sstep(.25, .48, x))], .560, .004, 40); C('c_silver', sweep(p, rpoly([[.0030, .0072], [-.0010, .0100], [-.0060, .0100], [-.0060, -.0100], [-.0010, -.0100], [.0030, -.0072]], .0012, 2), { up: [.1, 1, s * .32], scale: (t, i) => [lerp(.8, 1.2, sstep(.25, .5, p[i][0])), lerp(.45, 1.25, sstep(.18, .50, p[i][0]))] })); }
  /* control panel */
  const px = .1560, slope = Math.atan((ct(.24) - ct(.08)) / .16), PM = frame([px, ct(px) + .0046, 0], DRV, [Math.cos(slope), Math.sin(slope), 0]), P = (m, ...g) => C(m, ...g.flat(9).map(x => x.to(PM))), po = rpoly([[-.060, .094], [.058, .094], [.081, .066], [.081, -.074], [.066, -.092], [-.066, -.092], [-.081, -.074], [-.081, .066]], .008);
  P('c_silver', plate(po, .0050, { r: .0015 })); P('c_gloss', plate(po.map(([x, y]) => [x * .958, y * .962]), .0056, { r: .0008 })); { const w = .1440, h = .1506, c = .012, [ax, ay, aw, ah] = UI.panel, m = new Mesh(true), V = (x, y) => m.v(x, y, .0061, 0, 0, 1, (ax + 1 + (x / w + .5) * (aw - 2)) / 1024, 1 - (ay + 1 + (.5 - y / h) * (ah - 2)) / 1024), X = w / 2, Y = h / 2, o = V(0, 0), n = [[X, -Y + c], [X, Y - c], [X - c, Y], [-X + c, Y], [-X, Y - c], [-X, -Y + c], [-X + c, -Y], [X - c, -Y]].map(([x, y]) => V(x, y)); n.forEach((k, i) => m.tri(o, k, n[(i + 1) % 8])); P('c_ui', m); }
  P('c_silver', turn([[.0152, .005], [.0152, .0085], [.0142, .0094], [.0130, .0094]], 36).off(-.0532, .0005, 0)); P('c_red', turn([[.0131, .005], [.0131, .0102], [.0122, .0108], [.001, .0110]], 32).off(-.0532, .0005, 0)); P('c_label', disc(.0119, 'start', .0113).off(-.0532, .0005, 0));
  { const N = 84, ring = Array.from({ length: N }, (_, i) => pol2(.0262 - (i % 2) * .0007, i / N * TAU)); P('c_gloss', turn([[.0300, .005], [.0300, .0072], [.0285, .0085], [.02, .0085]], 40).off(.040, .0142, 0)); P('c_silver', plate(ring, .017, { r: .0022, rs: 2 }).off(.040, .0142, .0080)); P('c_gloss', turn([[.0228, .0246], [.0228, .0258], [.0215, .0264], [.001, .0258]], 40).off(.040, .0142, 0)); P('c_ui', disc(.0205, 'dial', .0266).off(.040, .0142, 0)); }
  /* gear selector */
  { const row = (y, z, w, d, k = 2.6) => Array.from({ length: 26 }, (_, i) => { const a = i / 26 * TAU, c = Math.cos(a), s = Math.sin(a), f = Math.pow(Math.abs(c) ** k + Math.abs(s) ** k, -1 / k); return [c * f * w, y + s * f * d, z]; }), S = new THREE.Matrix4().makeRotationX(.24).setPosition(-.004, .034, .004); const base = [row(0, 0, .0170, .0235), row(-.001, .008, .0142, .0195), row(-.003, .022, .0122, .0160), row(-.004, .034, .0136, .0168), row(-.005, .044, .0160, .0184)], head = [row(-.005, .0435, .0160, .0184), row(-.006, .054, .0190, .0208, 2.8), row(-.006, .068, .0218, .0232, 3), row(-.005, .083, .0228, .0240, 3), row(-.003, .096, .0218, .0226, 2.8), row(-.001, .1035, .0178, .0186, 2.5), row(0, .1078, .0105, .0112, 2.2), row(0, .1088, .001, .001, 2)];
    P('c_silver', skin(base, { cv: true, flip: true }).to(S)); P('c_leather', skin(head, { cv: true, flip: true }).to(S)); P('c_gloss', plate(rr(.052, .066, .012, 4), .0010, { r: .0003 }).off(-.004, .034, .0055)); const F = frame([0, -.0222, .0330], [1, 0, 0], [0, -.10, 1]); P('c_ui', decal(.0165, .0258, 'gear', .0).to(F).to(S)); P('c_stitch', stitch({ p: row(-.006, .0600, .0206, .0222, 3).filter((_, i) => i > 13 || i < 1), n: row(0, 0, 1, 1).filter((_, i) => i > 13 || i < 1).map(unit) }, { closed: false }).to(S)); }
  /* armrest */
  const ax = -.178, ar = poly(rr(.186, .370, .024, 5).map(([z, x]) => [z, x + ax])), top = (z, x, o) => { o[0] = x; o[1] = .662 - .9 * z * z + .006 * sstep(-.1, -.3, x) - roll(ar(z, x), .017) - .0014 * Math.exp(-(((Math.abs(z) - .076) / .0022) ** 2)); o[2] = z; return o; };
  C('c_leather', sheet(top, ar, [-.096, .096, ax - .19, ax + .19], .0085 / q, { rim: .036 })); for (const s of [1, -1]) for (const d of [.0725, .0795]) C('c_stitch', stitch(trace((z, x, o) => { top(z, x, o); o[1] += .0003; return o; }, along(x => [s * d, x], ax - .17, ax + .170, 30)))); C('c_plastic', rbox(.362, .024, .176, .006).off(ax, .612, 0));
  /* rear face: vents and climate for the back seats */
  { const M = frame([-.3725, .47, 0], [0, 0, 1], [0, 1, 0]), K = (m, ...g) => C(m, ...g.map(x => x.to(M))); K('c_gloss', plate(rpoly([[-.086, .118, .02], [.086, .118, .02], [.080, -.105, .02], [-.080, -.105, .02]], .02), .010, { r: .004, rs: 3 })); for (const s of [1, -1]) { K('c_silver', plate(rr(.066, .056, .008).map(([x, y]) => [x + s * .039, y + .066]), .0125, { r: .001, holes: [rr(.061, .051, .006).map(([x, y]) => [x + s * .039, y + .066])] })); K('c_dark', plate(rr(.061, .051, .006).map(([x, y]) => [x + s * .039, y + .066]), .0108, { r: .0003 })); for (let i = 0; i < 4; i++) K('c_plastic', rbox(.059, .0032, .010, .001, 1).off(s * .039, .048 + i * .0125, .0115)); } K('c_ui', decal(.128, .058, 'rear', .0104).off(0, -.006, 0)); K('c_silver', rbox(.13, .003, .004, .001, 1).off(0, -.042, .010)); }
}
const pol2 = (r, a) => [Math.cos(a) * r, Math.sin(a) * r];

/* ================= door cards (drawn for the right side, mirrored for the left) ================= */
function doorCard(b, q, rear) {
  const L = new Map(), D = (m, ...g) => { if (!L.has(m)) L.set(m, new Mesh()); L.get(m).add(...g); }, st = .0125 / q, IN = [-1, 0, 0];
  const x0 = rear ? -.336 : .664, X1 = rear ? lut([.28, .45, .56, .66, .74, .82, .92, 1.03], [-.880, -.915, -.985, -1.075, -1.200, -1.310, -1.345, -1.350]) : lut([.28, .76, .86, 1.0], [-.252, -.252, -.312, -.312]), belt = rear ? lut([-1.40, -1.20, -1.09, -.79, -.488, -.25], [1.022, 1.008, 1.002, .991, .979, .971]) : lut([-.22, .2, .512, .67], [.969, .951, .937, .926]);
  const crest = rear ? lut([-1.1, -.80, -.55, -.38, -.26], [.700, .694, .697, .722, .752]) : lut([-.21, .10, .26, .40, .52, .665], [.690, .686, .692, .722, .765, .812]), amp = rear ? lut([-1.1, -.90, -.62, -.48, -.40, -.26], [.030, .052, .058, .034, .010, .005]) : lut([-.21, -.05, .16, .30, .46, .665], [.052, .064, .066, .056, .028, .010]);
  const pock = rear ? [-.575, .20] : [.150, .30], base = x => .7380 - (rear ? .012 * sstep(-.80, -1.04, x) + .026 * sstep(-1.04, -1.36, x) : 0);
  const H = (x, y) => { const t = y - crest(x), a = amp(x), u = belt(x) - y; return .017 * sstep(.094, .074, u) + a * (t > 0 ? Math.exp(-((t / .034) ** 2)) : Math.exp(-((t / .026) ** 2)) * .72 + .28 * sstep(-.12, -.02, t)) + .024 * sstep(.52, .47, y) * sstep(pock[1] + .06, pock[1] - .02, Math.abs(x - pock[0])) * sstep(.28, .34, y) + .004; };
  const F = (pf, lift = 0) => (x, y, o) => { o[0] = x; o[1] = y; o[2] = base(x) - H(x, y) - (pf ? pf(x, y) : 0) - lift + roll(belt(x) - y, .040); return o; };
  const edge = (x, y) => Math.min(x0 - x, x - X1(y), belt(x) - y, y - .322), blade = x => crest(x) - .021, spk = poly(rpoly(rear ? [[-.348, .705], [-.348, .565], [-.55, .545], [-.595, .660], [-.45, .676]] : [[.645, .772], [.650, .560], [.330, .520], [.262, .660], [.40, .690], [.52, .733]], .014)), slotP = rpoly(rear ? [[-.41, .445], [-.75, .445], [-.73, .400], [-.43, .400]] : [[.415, .450], [-.110, .450], [-.090, .395], [.390, .395]], .02), slot = poly(slotP), G = .0012;
  const R = { top: (x, y) => Math.min(edge(x, y), y - belt(x) + .086 - G), mid: (x, y) => Math.min(edge(x, y), belt(x) - .086 - y - G, y - blade(x)), low: (x, y) => Math.min(edge(x, y), blade(x) - y - G, -spk(x, y) - .001, -slot(x, y)) }, bx = [rear ? -1.355 : -.318, x0 + .004, .28, 1.03], o = { flip: true, rim: .006, r: .0012, rs: 1 };
  D('c_soft', sheet(F((x, y) => puff(R.top(x, y), .005, .012)), R.top, [bx[0], bx[1], .82, 1.03], st, { ...o, rim: .02 })); D('c_leather', sheet(F((x, y) => puff(R.mid(x, y), .006, .014)), R.mid, [bx[0], bx[1], .63, .95], st, o)); D('c_plastic', sheet(F(), R.low, [bx[0], bx[1], .28, .81], st * 1.3, { ...o, rim: .02 })); D('c_mesh', sheet(F(null, -.001), (x, y) => spk(x, y) + .001, [bx[0], bx[1], .5, .79], .02, { flip: true, rim: 0 })); D('c_gloss', cord(trace(F(), rpoly(rear ? [[-.348, .705], [-.348, .565], [-.55, .545], [-.595, .660], [-.45, .676]] : [[.645, .772], [.650, .560], [.330, .520], [.262, .660], [.40, .690], [.52, .733]], .014), true), .0016, true));
  /* belt seal closes the gap up to the glass */
  { const X = rear ? along(x => x, x0, -1.352, 46) : along(x => x, x0, -.310, 42), g = rear ? lut([-1.40, -1.29, -1.19, -1.09, -.79, -.45], [.728, .738, .748, .755, .769, .780]) : x => .787; D('c_soft', skin(X.map(x => { const y = belt(x), z = base(x) + .012; return [[x, y - .014, z - .004], [x, y - .001, z + .003], [x, y + .0025, lerp(z, g(x), .4)], [x, y + .0025, g(x) - .004], [x, y - .001, g(x)], [x, y - .030, g(x)]]; }))); }
  /* map pocket */
  { const A = trace(F(), slotP, true).p, C = A.map(p => [p[0], p[1] - .02, .746]); D('c_dark', skin([shut(A), shut(C)], {})); const m = new Mesh(), k = C.reduce((s, p) => mad(s, p, 1 / C.length), [0, 0, 0]), i0 = m.v(...k, 0, 0, -1); C.forEach(p => m.v(...p, 0, 0, -1)); C.forEach((_, i) => m.tri(i0, 1 + i, 1 + (i + 1) % C.length)); D('c_dark', m); }
  /* satin blade with a light line above it */
  const bxs = rear ? along(x => x, -.346, -1.02, 50) : along(x => x, .652, -.244, 58), bw = rear ? lut([-1.02, -.6, -.42, -.27], [.36, .85, 1.35, .85]) : lut([-.21, .10, .30, .42, .56, .66], [.42, .80, 1.25, 1.5, 1.2, .7]), tr = trace(F(null, .0015), bxs.map(x => [x, blade(x)]), true), up = tr.n.map(n => unit([n[0], .62, n[2]]));
  D('c_silver', sweep(tr.p, spl([[.0055, 0], [.0035, .0088], [-.006, .0100], [-.006, -.0100], [.0035, -.0088]], 2), { up, scale: (t, i) => { const g = bw(bxs[i]); return [clamp(g, .6, 1), g]; } })); D('c_ambient', sweep(trace(F(null, .0045), bxs.map(x => [x, blade(x) + .0105 * bw(x) + .0012]), true).p, circ(.0010, 5), { up }));
  for (const d of [.0935, .1000]) D('c_stitch', stitch(trace(F((x, y) => puff(R.mid(x, y), .006, .014), .0002), bxs.filter(x => belt(x) - d > blade(x) + .03).map(x => [x, belt(x) - d]), true)));
  D('c_stitch', stitch(trace(F((x, y) => puff(R.top(x, y), .005, .012), .0002), bxs.map(x => [x, belt(x) - .0785]), true)));
  /* release handle */
  { const hx = rear ? -.500 : .428, hy = rear ? .815 : .8125, z = F(() => .004)(hx, hy, [0, 0, 0])[2], M = frame([hx, hy, z + .004], IN, [0, 1, 0]).multiply(new THREE.Matrix4().makeScale(1.22, 1.22, 1.1)), K = (m, ...g) => D(m, ...g.map(x => x.to(M))), e = rpoly([[-.068, .012, .012], [-.050, .027, .012], [.052, .027, .012], [.070, .008, .012], [.054, -.026, .014], [-.048, -.026, .014]], .012), i = rpoly([[-.052, .010], [-.038, .019], [.030, .019], [.034, -.019], [-.036, -.019]], .008);
    K('c_gloss', plate(e, .0100, { r: .0030, rs: 3, holes: [i] })); K('c_dark', plate(e.map(([x, y]) => [x * .94, y * .9]), .0022, { r: .0004 })); K('c_silver', sweep(e.map(([x, y]) => [x * .985, y * .97, .0092]), rr(.0018, .0016, .0005, 1), { up: [0, 0, 1], closed: true })); K('c_bright', sweep([[-.044, .001, .004], [-.030, .000, .0125], [-.006, -.001, .0155], [.020, -.001, .0130], [.030, -.001, .0085]], rr(.0045, .021, .002, 2), { up: [0, 0, 1], scale: t => [1, lerp(.62, 1, sstep(0, .5, t))] })); K('c_silver', plate(rr(.017, .034, .003).map(([x, y]) => [x + .047, y]), .0112, { r: .001 })); }
  const pt = (x, dy, k = .006) => { const y = crest(x) + dy, o = F(() => k)(x, y, [0, 0, 0]); return o; };
  for (const [m, g] of L) for (const s of [1, -1]) b.put((rear ? 'door-rear.' : 'door-front.') + (s > 0 ? 'R' : 'L'), m, s > 0 ? g : g.flip());
  /* window switches live on the armrest: four for the driver, one elsewhere */
  for (const s of [1, -1]) { const drv = !rear && s < 0, sx = rear ? -.560 : .185, p = pt(sx, .020), id = (rear ? 'door-rear.' : 'door-front.') + (s > 0 ? 'R' : 'L'), M = frame([sx, p[1] + .0025, s * (p[2] + .002)], [0, 0, 1], [1, 0, 0]).multiply(new THREE.Matrix4().makeRotationY(-s * .42)), w = drv ? .058 : .030, h = drv ? .086 : .050; b.put(id, 'c_gloss', plate(rr(w, h, .008, 4), .006, { r: .0018 }).to(M)); b.put(id, 'c_silver', plate(rr(w + .0036, h + .0036, .0096, 4), .0048, { r: .0008 }).to(M)); if (drv) b.put(id, 'c_ui', decal(.052, .0451, 'win', .0064).off(0, -.012, 0).to(M)); for (const [a, c] of drv ? [[-.013, .001], [.013, .001], [-.013, -.024], [.013, -.024]] : [[0, 0]]) b.put(id, 'c_plastic', rbox(.017, .0135, .006, .0024, 1).off(a, c, .0070).to(M)); if (drv) b.put(id, 'c_silver', turn([[.0105, .005], [.0105, .0115], [.009, .0125], [.001, .0125]], 26).off(0, .0285, 0).to(M)); }
}

/* ================= pillars, headliner, mirror, visors, belts ================= */
const roofC = lut([-1.30, -1.20, -.85, -.5, -.16, .08, .15], [1.292, 1.318, 1.372, 1.388, 1.374, 1.342, 1.325]), roofZ = lut([-1.30, -.9, -.45, -.1, .15], [.520, .555, .572, .572, .545]), roofE = lut([-1.30, -1.1, -.8, -.45, -.1, .08, .15], [1.272, 1.302, 1.332, 1.342, 1.330, 1.298, 1.280]);
function trims(b, q) {
  const id = 'shell', T = (m, ...g) => b.put(id, m, ...g), X = along(x => x, .116, -1.262, Math.round(36 * q)), hl = (x, k) => { const a = Math.abs(k), z = k * roofZ(x), y = lerp(roofC(x), roofE(x), a * a * (.45 + .55 * a * a)); return [x, y, z]; };
  const gy = lut([-1.262, -1.188, -1.09, -.988, -.888, -.69, -.511, -.311, -.112, 0, .116], [1.236, 1.258, 1.283, 1.302, 1.317, 1.334, 1.341, 1.335, 1.312, 1.296, 1.272]), gz = lut([-1.262, -1.09, -.888, -.5, -.112, 0, .116], [.627, .609, .599, .599, .608, .596, .560]);
  T('c_headliner', skin(X.map(x => { const r = along(k => hl(x, k), -1, 1, 32), e = r[0], g = r[32], y = gy(x), z = gz(x); return [[x, y, -z], [x, lerp(e[1], y, .45) + .001, -lerp(-e[2], z, .55)], ...r, [x, lerp(g[1], y, .45) + .001, lerp(g[2], z, .55)], [x, y, z]]; })));
  T('c_plastic', J(sweep(X.filter(x => x < -.06).map(x => [x, gy(x) - .001, gz(x) - .001]), circ(.0045, 8), { up: [0, 1, 0] })).both());
  T('c_headliner', sweep(along(k => { const p = hl(.116, k); return [p[0] + .003, p[1] - .008, p[2] * .985]; }, -1, 1, 28), rr(.014, .024, .006, 2)), sweep(along(k => { const p = hl(-1.262, k); return [p[0] - .003, p[1] - .004, p[2]]; }, -1, 1, 28), rr(.014, .020, .006, 2)));
  const P = new Mesh();
  const panel = (A, B, bulge, n = 6) => { const a = spl(A, n, false), c = spl(B, n, false); return skin(a.map((p, i) => along(t => { const o = mix3(p, c[i], t), k = Math.sin(t * Math.PI) ** .7 * bulge; return [o[0], o[1] - k * .55, o[2] - k * .83]; }, 0, 1, 10))); };
  P.add(panel([[.722, .925, .704], [.700, .945, .700], [.632, .981, .686], [.550, 1.031, .667], [.471, 1.081, .648], [.391, 1.131, .628], [.312, 1.181, .609], [.231, 1.230, .589], [.138, 1.278, .565], [.092, 1.296, .550]], [[.655, .922, .778], [.600, .940, .772], [.545, .972, .757], [.478, 1.008, .737], [.378, 1.068, .705], [.279, 1.128, .678], [.178, 1.187, .654], [.078, 1.239, .632], [-.022, 1.282, .616], [-.110, 1.309, .607]], .013));
  { const p = spl([[-.314, .270, .708], [-.316, .60, .709], [-.324, .900, .704], [-.342, 1.00, .685], [-.382, 1.12, .652], [-.428, 1.24, .608], [-.462, 1.325, .574], [-.474, 1.362, .558]], 5, false), w = lut([.25, .60, .90, 1.02, 1.33], [1.06, 1.05, 1.04, .98, .86]); P.add(sweep(p, spl([[.011, 0], [.010, .040], [.003, .062], [-.012, .068], [-.012, -.068], [.003, -.062], [.010, -.040]], 2), { up: [0, -.1, -1], scale: (t, i) => [1, w(p[i][1])] })); }
  P.add(panel([[-1.350, .990, .726], [-1.372, 1.026, .730], [-1.420, 1.038, .722], [-1.452, 1.060, .712], [-1.466, 1.092, .698], [-1.446, 1.140, .676], [-1.395, 1.175, .659], [-1.289, 1.224, .634], [-1.188, 1.259, .620], [-1.090, 1.283, .610]], [[-1.868, 1.000, .590], [-1.868, 1.020, .592], [-1.868, 1.046, .594], [-1.810, 1.076, .589], [-1.757, 1.101, .584], [-1.668, 1.141, .575], [-1.576, 1.181, .565], [-1.476, 1.221, .553], [-1.370, 1.259, .541], [-1.262, 1.290, .527]], .010));
  T('c_headliner', P.both());
  /* sill covers and lower C-pillar */
  T('c_plastic', J(rbox(1.68, .075, .082, .016).off(-.13, .282, .736)).both());
  b.put('floor', 'c_plastic', rbox(1.868, .154, .091, .014, 3).off(-.02, .239, .800).both()); // sill covers over the bare metal
  T('c_carpet', J(plate([[.60, .22], [.93, .22], [.93, .80], [.66, .86], [.60, .60]], .004, { r: .001 }).to(frame([0, 0, .7445], [-1, 0, 0], [0, 1, 0]).multiply(new THREE.Matrix4().makeScale(-1, 1, -1)))).both());
  /* visors, overhead pod, mirror */
  for (const s of [1, -1]) { const N = [-.20, -1, 0], M = frame([.022, 1.3085, s * .305], [0, 0, 1], [-1, .18, 0]); T('c_headliner', plate(rr(.375, .150, .020, 5), .013, { r: .006, rs: 3, base: true }).off(0, 0, -.004).to(M)); if (s > 0) T('c_label', decal(.110, .0388, 'warn', .0094).off(.06, .035, 0).to(M)); T('c_plastic', sweep([[.080, 1.322, s * .10], [.080, 1.318, s * .13]], circ(.006, 8), { up: [1, 0, 0] })); }
  { const pod = (m, ...g) => T(m, ...g.map(x => x.to(frame([.006, 1.338, 0], [0, 0, 1], [-1, .10, 0])))); pod('c_plastic', plate(rpoly([[-.088, .085, .03], [.088, .085, .03], [.075, -.095, .03], [-.075, -.095, .03]], .03), .034, { r: .012, rs: 4 })); pod('c_gloss', plate(rr(.110, .072, .014, 4).map(([x, y]) => [x, y + .022]), .0365, { r: .002 })); for (const s of [1, -1]) pod('c_mesh', plate(rr(.040, .022, .008, 3).map(([x, y]) => [x + s * .030, y - .045]), .0350, { r: .0004 })); }
  { T('c_plastic', sweep([[.130, 1.330, 0], [.168, 1.316, 0], [.178, 1.285, 0]], rr(.026, .034, .010, 3), { up: [1, .2, 0] }), rbox(.070, .034, .062, .014, 3).off(.150, 1.322, 0)); const M = frame([.158, 1.262, -.004], [.13, 0, 1], [.06, 1, 0]), o = rr(.248, .062, .026, 7).map(([x, y]) => [x, y + .004 * (1 - (x / .124) ** 2)]); T('c_gloss', plate(o, .020, { r: .003, rs: 3, base: true }).off(0, 0, -.006).to(M)); T('c_mirror', plate(o.map(([x, y]) => [x * .985, y * .95]), .0005, { r: .0001, rs: 1 }).off(0, 0, .0139).to(M)); }
  /* grab handles */
  { const g = new Mesh(); for (const x of [-.06, -.80]) { const y = roofE(x) - .004, z = roofZ(x) - .010; g.add(sweep(spl([[x + .105, y + .006, z], [x + .092, y - .018, z - .020], [x, y - .024, z - .025], [x - .092, y - .018, z - .020], [x - .105, y + .006, z]], 5, false), rr(.012, .016, .005, 2), { up: [0, .64, -.77] })); } T('c_plastic', g.flip(), g); }
  /* front belts: loop on the B-pillar, webbing down to the sill */
  for (const s of [1, -1]) { const z = v => s * v, p = [[-.392, 1.122, z(.629)], [-.398, 1.095, z(.630)], [-.397, .98, z(.650)], [-.396, .80, z(.668)], [-.388, .60, z(.676)], [-.378, .42, z(.680)], [-.370, .30, z(.682)]], c = spl(p, 5, false); T('c_belt', strap({ p: c, n: c.map(() => [.25, 0, -s]) })); T('c_plastic', rbox(.074, .034, .018, .008).to(MT(-.394, 1.118, z(.636), s * .3, 0, 0)), rbox(.060, .055, .030, .012).off(-.392, 1.150, z(.634))); T('c_silver', rbox(.052, .030, .006, .002, 1).off(-.391, .665, z(.669))); T('c_plastic', rbox(.056, .022, .012, .004, 1).off(-.392, .690, z(.668))); }
}

/* ================= floor, body-in-white seen from inside, carpets ================= */
function floorY(x, a, z0) {
  let y = .185 + .245 * sstep(.165, .105, a) * sstep(1.12, .99, x) * sstep(-1.35, -1.05, x) * lerp(1, .72, sstep(.6, -.4, x)) * lerp(1, .34, sstep(-.46, -.62, x)); y += .36 * sstep(.74, .97, x) * sstep(.10, .2, a); y += .12 * sstep(-.55, -.66, x) + .07 * sstep(-1.05, -1.30, x); return y + .05 * sstep(.70, .79, a) * sstep(-.95, -.85, x) + .024 * sstep(-1.74, -1.82, x) * sstep(.60, .55, a)
    + .066 * sstep(.275, .235, a) * sstep(.12, .165, a) * sstep(.42, .52, x) * sstep(.86, .74, x) + lerp(.045, .068, sstep(.90, .96, x)) * sstep(.172, .118, a) * sstep(.20, .36, x) * sstep(1.12, .99, x); // room for the gearbox; the tunnel also widens at the front to clear the underfloor catalysts
}
function floorPan(b, add, q) {
  const nx = 92, nz = 60, g = new THREE.PlaneGeometry(1, 1, nx, nz), P = g.attributes.position; const X0 = .98, X1 = -2.30;
  for (let i = 0; i <= nz; i++) for (let j = 0; j <= nx; j++) { const k = i * (nx + 1) + j, x = lerp(X0, X1, j / nx), W = x > -.95 ? .80 : x > -1.85 ? .575 : lerp(.70, .62, clamp((-1.85 - x) / .4)), z = lerp(-1, 1, i / nz) * W, a = Math.abs(z); let y = floorY(x, a) + .0035 * Math.sin(x * 60) * sstep(.2, .25, a) * sstep(.70, .65, a) * sstep(-.5, -.3, x) * sstep(.75, .6, x); P.setXYZ(k, x, y, z); }
  g.computeVertexNormals(); add('floor', 'floorpan', g);
  add('floor', 'biw', merge([both(merge([at(box(1.86, .15, .085, .012), -.02, .238, .800), at(box(.60, .10, .075, .012), 1.72, .50, .54), at(box(.62, .10, .07, .012), -1.72, .46, .56), rod([1.05, .52, .56], [1.45, .50, .545], .038, 14)])), [.30, -.35].flatMap(x => [-1, 1].map(s => at(box(.05, .06, .56, .012), x, .175, s * .47))), at(box(.05, .10, 1.26, .012), -.98, .30, 0)]));
  add('floor', 'biw', merge([at(box(.014, .52, 1.12, .004), -1.345, .70, 0, 0, 0, .22), at(box(.36, .012, 1.18, .004), -1.58, .962, 0)]));
  /* carpet over the visible floor, mats, parcel shelf */
  const F = (z, x, o) => { o[0] = x; o[1] = Math.max(floorY(x, Math.abs(z)), .20 * sstep(.8, .6, x)) + .016 + .0; o[2] = z; return o; }, fl = (m, ...s) => b.put('floor', m, ...s);
  fl('c_carpet', sheet(F, (z, x) => Math.min(.742 - Math.abs(z), .935 - x, Math.max(x + .64, Math.min(Math.abs(z) - .47, x + .955))), [-.745, .745, -.96, .94], .028 / q, { rim: 0 }));
  fl('c_carpet', skin([along(z => [.934, clamp(floorY(.934, Math.abs(z)) + .004, .19, .499), z], -.744, .744, 60), along(z => [.934, .50, z], -.744, .744, 60), along(z => [.940, .80, z], -.744, .744, 60)]));
  for (const s of [1, -1]) { for (const [xa, xb, z] of [[.70, .15, s * .415], [-.40, -.555, s * .40]]) { const p = rr(.46, xa - xb, .035, 4).map(([a, c]) => [a + z, c + (xa + xb) / 2]), f = poly(p); fl('c_carpet', sheet((w, x, o) => { F(w, x, o); o[1] += .009; return o; }, f, [z - .235, z + .235, xb - .01, xa + .01], .035 / q, { rim: .008, r: .002 })); fl('c_leather', cord(trace((w, x, o) => { F(w, x, o); o[1] += .0085; return o; }, p), .0032, true)); } }
  { const S = (z, x, o) => { o[0] = x; o[1] = .984 + .058 * sstep(-1.77, -1.885, x) ** 1.2; o[2] = z; return o; }, sw = lut([-1.88, -1.60, -1.46, -1.29], [.598, .655, .705, .716]), gr = [1, -1].map(s => poly(rr(.24, .13, .03, 4).map(([a, c]) => [a + s * .37, c - 1.56]))); fl('c_headliner', sheet(S, (z, x) => Math.min(sw(x) - Math.abs(z), -1.300 - x, x + 1.876, -gr[0](z, x), -gr[1](z, x)), [-.73, .73, -1.88, -1.29], .03 / q, { rim: .010, r: .002 })); for (const g of gr) fl('c_mesh', sheet((z, x, o) => { S(z, x, o); o[1] -= .001; return o; }, (z, x) => g(z, x) + .002, g === gr[0] ? [.24, .50, -1.64, -1.48] : [-.50, -.24, -1.64, -1.48], .03, { rim: 0 })); fl('c_gloss', rbox(.034, .022, .20, .006).off(-1.780, .998, 0)); }
}

/** Drop-in replacement for the old cabin(add). q scales tessellation (1 = full detail). */
export function buildCabin(add, q = 1) {
  const b = new Bins(); q = clamp(q, .5, 1.4);
  floorPan(b, add, q); seats(b, q); rearBench(b, q); dashboard(b, q); display(b, q); wheel(b, q); centreConsole(b, q); doorCard(b, q, false); doorCard(b, q, true); trims(b, q); b.flush(add);
}
