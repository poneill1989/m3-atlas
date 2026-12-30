// Geometry kernel: B-spline control nets, trimmed panels with thickness, fill patches, sweeps.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const TAU = Math.PI * 2;

/* ---------- 1D helpers ---------- */
// monotone-ish cubic through (xs, ys)
export function curve(xs, ys) {
  const n = xs.length, m = new Array(n);
  const d = []; for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]);
  const up = xs[n - 1] > xs[0];
  return x => {
    let i = 0;
    if (up) { while (i < n - 2 && x > xs[i + 1]) i++; } else { while (i < n - 2 && x < xs[i + 1]) i++; }
    const h = xs[i + 1] - xs[i], t = clamp((x - xs[i]) / h), t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
  };
}

/* ---------- 2D signed distance shapes: positive inside ---------- */
export function poly(pts, r = 0) {
  const n = pts.length; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const f = (x, y) => {
    const ox = Math.max(x0 - x, x - x1, 0), oy = Math.max(y0 - y, y - y1, 0);
    if (ox > .06 || oy > .06) return -Math.hypot(ox, oy) - .0001;
    let d = 1e9, s = 1;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const ax = pts[i][0], ay = pts[i][1], bx = pts[j][0], by = pts[j][1];
      const ex = bx - ax, ey = by - ay, wx = x - ax, wy = y - ay;
      const t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey || 1e-12));
      const dx = wx - ex * t, dy = wy - ey * t; d = Math.min(d, dx * dx + dy * dy);
      const c1 = y >= ay, c2 = y < by, c3 = ex * wy > ey * wx;
      if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
    }
    return -s * Math.sqrt(d) + r;
  };
  f.pts = pts; return f;
}
// signed distance to an open polyline: positive on its left-hand side
export function side2(pts) {
  const n = pts.length; return (x, y) => { let d = 1e9, s = 1; for (let i = 0; i < n - 1; i++) { const ax = pts[i][0], ay = pts[i][1], ex = pts[i + 1][0] - ax, ey = pts[i + 1][1] - ay, wx = x - ax, wy = y - ay; let t = (wx * ex + wy * ey) / (ex * ex + ey * ey); if (i > 0 || t > 0) t = Math.max(0, t); if (i < n - 2 || t < 1) t = Math.min(1, t); const dx = wx - ex * t, dy = wy - ey * t, l = dx * dx + dy * dy; if (l < d) { d = l; s = ex * wy - ey * wx >= 0 ? 1 : -1; } } return s * Math.sqrt(d); };
}
// distance to an open polyline
export const seg2 = pts => (x, y) => { let d = 1e9; for (let i = 0; i < pts.length - 1; i++) { const ax = pts[i][0], ay = pts[i][1], ex = pts[i + 1][0] - ax, ey = pts[i + 1][1] - ay, wx = x - ax, wy = y - ay, t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey || 1e-12)), dx = wx - ex * t, dy = wy - ey * t; d = Math.min(d, dx * dx + dy * dy); } return Math.sqrt(d); };
// smooth closed/open curve through points (Catmull-Rom) -> dense polygon
export function spl(pts, per = 10, closed = true) {
  const n = pts.length, out = [], g = i => closed ? pts[(i + n) % n] : pts[clamp(i, 0, n - 1)];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2);
    for (let k = 0; k < per; k++) {
      const t = k / per, t2 = t * t, t3 = t2 * t;
      out.push(b.map((_, q) => .5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t2 + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t3)));
    }
  }
  if (!closed) out.push(pts[n - 1].slice()); return out;
}
// polygon with rounded corners: each point may carry its own radius [x,y,r]
export function rpoly(pts, r = .01, seg = 5) {
  const n = pts.length, out = [];
  for (let i = 0; i < n; i++) {
    const p = pts[(i - 1 + n) % n], c = pts[i], q = pts[(i + 1) % n], rr = c[2] ?? r;
    let ax = p[0] - c[0], ay = p[1] - c[1], bx = q[0] - c[0], by = q[1] - c[1];
    const la = Math.hypot(ax, ay), lb = Math.hypot(bx, by), t = Math.min(rr * 1.6, la * .48, lb * .48);
    ax /= la; ay /= la; bx /= lb; by /= lb;
    const A = [c[0] + ax * t, c[1] + ay * t], B = [c[0] + bx * t, c[1] + by * t];
    for (let k = 0; k <= seg; k++) { const s = k / seg, u = 1 - s; out.push([u * u * A[0] + 2 * u * s * c[0] + s * s * B[0], u * u * A[1] + 2 * u * s * c[1] + s * s * B[1]]); }
  }
  return out;
}
export const and = (...f) => p => { let m = 1e9; for (const g of f) { const v = g(p); if (v < m) m = v; if (m < -.05) return m; } return m; };
export const or = (...f) => p => { let m = -1e9; for (const g of f) { const v = g(p); if (v > m) m = v; } return m; };
export const not = f => p => -f(p);
export const grow = (f, k) => p => f(p) + k;
// signed side of a polyline read as x = f(y): positive toward +x
export const rightOf = (ys, xs) => { const c = curve(ys, xs); return (x, y) => x - c(y); };
export const above = (xs, ys) => { const c = curve(xs, ys); return (x, y) => y - c(x); };

/* ---------- B-spline surface ---------- */
export class Net {
  constructor(cols, { u0 = 'free', u1 = 'free', v0 = 'free', v1 = 'free' } = {}) {
    const nc = this.nc = cols.length, nr = this.nr = cols[0].length;
    const mir = p => [p[0], p[1], -p[2]], ext = (a, b) => a.map((v, i) => 2 * v - b[i]);
    const C = cols.map(c => {
      const lo = v0 === 'mirror' ? mir(c[1]) : ext(c[0], c[1]), hi = v1 === 'mirror' ? mir(c[nr - 2]) : ext(c[nr - 1], c[nr - 2]);
      return [lo, ...c, hi];
    });
    const first = u0 === 'mirror' ? C[1].map(mir) : C[0].map((p, i) => ext(p, C[1][i]));
    const last = u1 === 'mirror' ? C[nc - 2].map(mir) : C[nc - 1].map((p, i) => ext(p, C[nc - 2][i]));
    const all = [first, ...C, last], w = nr + 2;
    this.w = w; this.D = new Float64Array((nc + 2) * w * 3);
    all.forEach((c, i) => c.forEach((p, j) => this.D.set(p, (i * w + j) * 3)));
  }
  static basis(t) { const a = 1 - t, t2 = t * t, t3 = t2 * t; return [a * a * a / 6, (3 * t3 - 6 * t2 + 4) / 6, (-3 * t3 + 3 * t2 + 3 * t + 1) / 6, t3 / 6]; }
  eval(u, v, o = [0, 0, 0]) {
    const i = clamp(Math.floor(u), 0, this.nc - 2), j = clamp(Math.floor(v), 0, this.nr - 2);
    const bu = Net.basis(u - i), bv = Net.basis(v - j), D = this.D, w = this.w; let x = 0, y = 0, z = 0;
    for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) {
      const k = ((i + a) * w + j + b) * 3, q = bu[a] * bv[b]; x += D[k] * q; y += D[k + 1] * q; z += D[k + 2] * q;
    }
    o[0] = x; o[1] = y; o[2] = z; return o;
  }
  // parameter samples with uniform spacing along the surface
  sampleU(v, step, a = 0, b = this.nc - 1) { return sampleBy(t => this.eval(t, v), a, b, step); }
  sampleV(u, step, a = 0, b = this.nr - 1) { return sampleBy(t => this.eval(u, t), a, b, step); }
}
function sampleBy(f, a, b, step) {
  const N = 1200, L = [0]; let p = f(a).slice();
  for (let i = 1; i <= N; i++) { const q = f(a + (b - a) * i / N).slice(); L.push(L[i - 1] + Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2])); p = q; }
  const n = Math.max(2, Math.round(L[N] / step)), out = []; let k = 0;
  for (let i = 0; i <= n; i++) { const t = L[N] * i / n; while (k < N - 1 && L[k + 1] < t) k++; out.push(a + (b - a) * (k + clamp((t - L[k]) / (L[k + 1] - L[k] || 1))) / N); }
  out.len = L[N]; return out;
}

/* ---------- sampled surface ---------- */
export class Grid {
  // fn(u, v, out) ; arc(u) optional running length used as a drawing coordinate `a`
  constructor(us, vs, fn, { flip = false, arc = null, mu0 = false, mu1 = false, mv1 = false, sx = false } = {}) {
    this.sx = sx; const nu = us.length, nv = vs.length; Object.assign(this, { us, vs, nu, nv, mu0, mu1, mv1 });
    const P = this.P = new Float32Array(nu * nv * 3), N = this.N = new Float32Array(nu * nv * 3);
    this.A = us.map(u => arc ? arc(u) : u); const o = [0, 0, 0];
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { fn(us[i], vs[j], o); P[(i * nv + j) * 3] = o[0]; P[(i * nv + j) * 3 + 1] = o[1]; P[(i * nv + j) * 3 + 2] = o[2]; if (o[3] !== undefined) (this.AV ||= new Float32Array(nu * nv))[i * nv + j] = o[3]; }
    this.flip = flip; this.normals();
  }
  normals() {
    const { nu, nv, P, N, mu0, mu1, mv1, flip } = this;
    const s = flip ? -1 : 1, at = (i, j, c) => {
      let m = 1; if (i < 0) { i = mu0 ? 1 : 0; if (mu0) m = -1; } if (i >= nu) { i = mu1 ? nu - 2 : nu - 1; if (mu1) m = -1; }
      if (j < 0) j = 0; if (j >= nv) { j = mv1 ? nv - 2 : nv - 1; if (mv1) m = -1; }
      return P[(i * nv + j) * 3 + c] * (c === 2 ? m : 1);
    };
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const ux = at(i + 1, j, 0) - at(i - 1, j, 0), uy = at(i + 1, j, 1) - at(i - 1, j, 1), uz = at(i + 1, j, 2) - at(i - 1, j, 2);
      const vx = at(i, j + 1, 0) - at(i, j - 1, 0), vy = at(i, j + 1, 1) - at(i, j - 1, 1), vz = at(i, j + 1, 2) - at(i, j - 1, 2);
      let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.hypot(x, y, z) || 1;
      N.set([s * x / l, s * y / l, s * z / l], (i * nv + j) * 3);
    }
    return this;
  }
  /** push the surface along its own normal by fn(point) and rebuild the normals */
  displace(fn) {
    const { nu, nv, P, N, A, AV, us, vs } = this, q = {};
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const k = (i * nv + j) * 3; q.x = P[k]; q.y = P[k + 1]; q.z = P[k + 2]; q.u = us[i]; q.v = vs[j]; q.a = AV ? AV[k / 3] : A[i]; q.ny = N[k + 1]; const h = fn(q); if (h) { P[k] += N[k] * h; P[k + 1] += N[k + 1] * h; P[k + 2] += N[k + 2] * h; } }
    return this.normals();
  }
}

export class Builder {
  constructor() { this.p = []; this.n = []; this.t = []; this.i = []; }
  v(x, y, z, a, b, c, s = 0, t = 0) { this.p.push(x, y, z); this.n.push(a, b, c); this.t.push(s, t); return this.p.length / 3 - 1; }
  tri(a, b, c) { this.i.push(a, b, c); }
  /** Trim `g` by `region` (positive = keep), add thickness around every cut edge. Cells touched by the outline are split K x K so edges and corners stay crisp. */
  trim(g, region, { offset = 0, lift = null, flange = .012, border = [0, 0, 0, 0], round = 1, inner = 0, K = 4, bare = null } = {}) {
    const { nu, nv, P, N, A, AV, us, vs, flip } = g, aAt = (i, j, s, t) => { if (!AV) return A[i] + (A[i + 1] - A[i]) * s; const k = i * nv + j; return (AV[k] * (1 - s) + AV[k + nv] * s) * (1 - t) + (AV[k + 1] * (1 - s) + AV[k + nv + 1] * s) * t; }, G = new Float32Array(nu * nv), q = {}; let any = false;
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const k = i * nv + j; q.x = P[k * 3]; q.y = P[k * 3 + 1]; q.z = P[k * 3 + 2]; q.u = us[i]; q.v = vs[j]; q.a = AV ? AV[k] : A[i]; q.ny = N[k * 3 + 1];
      let r = region(q); if (Math.abs(r) < 1e-6) r = 1e-6; G[k] = r; if (r > 0) any = true;
    }
    if (!any) return this;
    const fv = (nv - 1) * K + 1, FN = ((nu - 1) * K + 1) * fv, ref = new Uint8Array((nu - 1) * (nv - 1)), id = new Map(), val = new Map(), segs = [], S = new Float64Array(6);
    const samp = (fi, fj) => { // bilinear point inside a coarse cell; edges stay straight so neighbours never crack
      const i = Math.min(nu - 2, (fi / K) | 0), j = Math.min(nv - 2, (fj / K) | 0), s = fi / K - i, t = fj / K - j, a = (i * nv + j) * 3, b = a + nv * 3, w0 = (1 - s) * (1 - t), w1 = s * (1 - t), w2 = (1 - s) * t, w3 = s * t;
      for (let c = 0; c < 3; c++) { S[c] = P[a + c] * w0 + P[b + c] * w1 + P[a + 3 + c] * w2 + P[b + 3 + c] * w3; S[c + 3] = N[a + c] * w0 + N[b + c] * w1 + N[a + 3 + c] * w2 + N[b + 3 + c] * w3; }
      S.i = i; S.j = j; S.s = s; S.t = t; return S;
    };
    const reg = (fi, fj) => {
      if (fi % K === 0 && fj % K === 0) return G[fi / K * nv + fj / K]; const k = fi * fv + fj; let r = val.get(k); if (r !== undefined) return r;
      samp(fi, fj); const { i, j, s, t } = S; q.x = S[0]; q.y = S[1]; q.z = S[2]; q.ny = S[4]; q.u = us[i] + (us[i + 1] - us[i]) * s; q.v = vs[j] + (vs[j + 1] - vs[j]) * t; q.a = aAt(i, j, s, t);
      r = region(q); if (Math.abs(r) < 1e-7) r = 1e-7; val.set(k, r); return r;
    };
    const put = (x, y, z, a, b, c, s) => { const l = Math.hypot(a, b, c) || 1; a /= l; b /= l; c /= l; const h = offset + (lift ? lift(x, y, z) : 0); return this.v(x + a * h, y + b * h, z + c * h, a, b, c, g.sx ? x : s, y - z); };
    const vert = (fi, fj) => { const k = fi * fv + fj; let r = id.get(k); if (r === undefined) { samp(fi, fj); r = put(S[0], S[1], S[2], S[3], S[4], S[5], aAt(S.i, S.j, S.s, S.t)); id.set(k, r); } return r; };
    const cut = (a, b) => {
      let lo = a, hi = b; if (a[0] > b[0] || a[1] > b[1]) { lo = b; hi = a; } const key = FN + (lo[0] * fv + lo[1]) * 2 + (lo[0] === hi[0] ? 1 : 0); let r = id.get(key); if (r !== undefined) return r;
      const g0 = reg(...lo), g1 = reg(...hi), t = g0 / (g0 - g1); samp(...lo); const p = [...S], s0 = aAt(S.i, S.j, S.s, S.t); samp(...hi); const m = c => p[c] + (S[c] - p[c]) * t;
      r = put(m(0), m(1), m(2), m(3), m(4), m(5), s0); id.set(key, r); return r;
    };
    const fan = pg => { for (let k = 1; k < pg.length - 1; k++) flip ? this.tri(pg[0], pg[k + 1], pg[k]) : this.tri(pg[0], pg[k], pg[k + 1]); };
    const eU = (nu - 1) * K, eV = (nv - 1) * K;
    const march = (fi, fj, d) => {
      const c = [[fi, fj], [fi + d, fj], [fi + d, fj + d], [fi, fj + d]], s = c.map(k => reg(k[0], k[1]) > 0), cnt = s[0] + s[1] + s[2] + s[3]; if (!cnt) return;
      const pg = [], isCut = []; for (let e = 0; e < 4; e++) { const f = (e + 1) % 4; if (s[e]) { pg.push(vert(...c[e])); isCut.push(0); } if (s[e] !== s[f]) { pg.push(cut(c[e], c[f])); isCut.push(s[e] ? 1 : 2); } }
      fan(pg); if (cnt < 4) for (let k = 0; k < pg.length; k++) if (isCut[k] === 1) { const m = (k + 1) % pg.length; if (isCut[m] === 2) segs.push([pg[k], pg[m]]); }
      const B = [[0, 1, border[2] && fj === 0], [1, 2, border[1] && fi + d === eU], [2, 3, border[3] && fj + d === eV], [3, 0, border[0] && fi === 0]];
      for (const [e, f, on] of B) if (on) { const a = s[e] ? vert(...c[e]) : s[f] ? cut(c[e], c[f]) : -1, b = s[f] ? vert(...c[f]) : s[e] ? cut(c[e], c[f]) : -1; if (a >= 0 && b >= 0) segs.push([a, b]); }
    };
    for (let i = 0; i < nu - 1; i++) for (let j = 0; j < nv - 1; j++) {
      const a = i * nv + j, b = a + nv, g0 = G[a], g1 = G[b], g2 = G[a + 1], g3 = G[b + 1], lo = Math.min(g0, g1, g2, g3), hi = Math.max(g0, g1, g2, g3); if (hi < -.03) continue;
      const cs = Math.max(Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]), Math.hypot(P[a * 3] - P[a * 3 + 3], P[a * 3 + 1] - P[a * 3 + 4], P[a * 3 + 2] - P[a * 3 + 5]));
      if ((lo < 0 && hi > 0) || (lo > 0 ? lo : -hi) < cs * .75) ref[i * (nv - 1) + j] = 1;
    }
    /* a cell that only sits near the outline, without being crossed by it, does not need the fine split */
    const mv = nv - 1; for (let i = 0; i < nu - 1; i++) for (let j = 0; j < mv; j++) { if (!ref[i * mv + j]) continue; const s0 = G[i * nv + j] > 0; let same = true; for (let s = 0; same && s <= K; s++) for (let t = 0; t <= K; t++) if (reg(i * K + s, j * K + t) > 0 !== s0) { same = false; break; } if (same) ref[i * mv + j] = 0; }
    const isRef = (i, j) => i >= 0 && j >= 0 && i < nu - 1 && j < nv - 1 && ref[i * (nv - 1) + j];
    /* split each crossed cell only where the outline runs; `fk` lists every fine point in use so neighbouring pieces share it */
    const fk = new Set(), fine = [], mark = (x, y, d) => { fk.add(x * fv + y); fk.add((x + d) * fv + y); fk.add(x * fv + y + d); fk.add((x + d) * fv + y + d); };
    const divide = (x, y, d) => { const s0 = reg(x, y) > 0; let same = true; for (let s = 0; same && s <= d; s++) for (let t = 0; t <= d; t++) if (reg(x + s, y + t) > 0 !== s0) { same = false; break; } if (same) { if (s0) { mark(x, y, d); fine.push(x, y, d, 0); } } else if (d === 1) { mark(x, y, 1); fine.push(x, y, 1, 1); } else if (d % 2) { for (let s = 0; s < d; s++) for (let t = 0; t < d; t++) divide(x + s, y + t, 1); } else { const h = d / 2; divide(x, y, h); divide(x + h, y, h); divide(x, y + h, h); divide(x + h, y + h, h); } };
    const edged = (i, j) => (border[2] && j === 0) || (border[3] && j === nv - 2) || (border[0] && i === 0) || (border[1] && i === nu - 2);
    for (let i = 0; i < nu - 1; i++) for (let j = 0; j < mv; j++) if (ref[i * mv + j]) { if (edged(i, j)) { for (let s = 0; s < K; s++) for (let t = 0; t < K; t++) { mark(i * K + s, j * K + t, 1); fine.push(i * K + s, j * K + t, 1, 1); } } else divide(i * K, j * K, K); }
    const ringOf = (x, y, d) => { const r = [], P4 = [[x, y, 1, 0], [x + d, y, 0, 1], [x + d, y + d, -1, 0], [x, y + d, 0, -1]]; for (const [a, b, da, db] of P4) for (let k = 0; k < d; k++) if (k === 0 || fk.has((a + da * k) * fv + b + db * k)) r.push(vert(a + da * k, b + db * k)); return r; };
    const web = (x, y, d, r) => { if (r.length === 4) { fan(r); return; } if (d % 2) { fan(r); return; } const m = vert(x + d / 2, y + d / 2); for (let k = 0; k < r.length; k++) { const n = (k + 1) % r.length; flip ? this.tri(m, r[n], r[k]) : this.tri(m, r[k], r[n]); } };
    for (let k = 0; k < fine.length; k += 4) { const x = fine[k], y = fine[k + 1], d = fine[k + 2]; if (d === 1) march(x, y, 1); else web(x, y, d, ringOf(x, y, d)); }
    /* merge runs of cells wherever a coarse fan reproduces the surface and its normals: same picture, far fewer triangles */
    const plain = new Uint8Array((nu - 1) * mv), done = new Uint8Array((nu - 1) * mv), keep = new Uint8Array(nu * nv), blocks = [];
    for (let i = 0; i < nu - 1; i++) for (let j = 0; j < mv; j++) plain[i * mv + j] = !ref[i * mv + j] && G[i * nv + j] > 0 && !isRef(i, j - 1) && !isRef(i + 1, j) && !isRef(i, j + 1) && !isRef(i - 1, j) && !(border[2] && j === 0) && !(border[3] && j === nv - 2) && !(border[0] && i === 0) && !(border[1] && i === nu - 2) ? 1 : 0;
    const flat = (i, j, d) => {
      const h = d / 2, c = (i + h) * nv + j + h, k00 = i * nv + j, k10 = k00 + d * nv, k01 = k00 + d, k11 = k10 + d;
      for (let x = 0; x <= d; x++) for (let y = 0; y <= d; y++) { const s = x / h - 1, t = y / h - 1, as = Math.abs(s), at = Math.abs(t), m = Math.max(as, at); if (m === 0) continue; let A1, B1, w; if (as >= at) { A1 = s > 0 ? k11 : k01; B1 = s > 0 ? k10 : k00; w = (m + t) / 2; } else { A1 = t > 0 ? k11 : k10; B1 = t > 0 ? k01 : k00; w = (m + s) / 2; }
        const k = ((i + x) * nv + j + y) * 3; let dn = 0, dp = 0; for (let q = 0; q < 3; q++) { const e = N[c * 3 + q] * (1 - m) + N[A1 * 3 + q] * w + N[B1 * 3 + q] * (m - w) - N[k + q]; dn += e * e; dp += (P[c * 3 + q] * (1 - m) + P[A1 * 3 + q] * w + P[B1 * 3 + q] * (m - w) - P[k + q]) * N[k + q]; } if (dn > 2.5e-5 || Math.abs(dp) > 4e-5) return false; }
      return true;
    };
    for (const d of [8, 4, 2]) for (let i = 0; i + d <= nu - 1; i += d) for (let j = 0; j + d <= mv; j += d) { let ok = true; for (let x = 0; ok && x < d; x++) for (let y = 0; y < d; y++) { const c = (i + x) * mv + j + y; if (!plain[c] || done[c]) { ok = false; break; } } if (!ok || !flat(i, j, d)) continue; for (let x = 0; x < d; x++) for (let y = 0; y < d; y++) done[(i + x) * mv + j + y] = 1; blocks.push(i, j, d); }
    for (let i = 0; i < nu - 1; i++) for (let j = 0; j < mv; j++) if (!done[i * mv + j]) { const k = i * nv + j; keep[k] = keep[k + 1] = keep[k + nv] = keep[k + nv + 1] = 1; }
    for (let b = 0; b < blocks.length; b += 3) { const k = blocks[b] * nv + blocks[b + 1], d = blocks[b + 2]; keep[k] = keep[k + d] = keep[k + d * nv] = keep[k + d * nv + d] = 1; }
    for (let b = 0; b < blocks.length; b += 3) { const i = blocks[b], j = blocks[b + 1], d = blocks[b + 2], ring = [], on = (x, y) => keep[x * nv + y] || x === 0 || y === 0 || x === nu - 1 || y === nv - 1;
      for (let x = 0; x < d; x++) if (on(i + x, j)) ring.push(vert((i + x) * K, j * K)); for (let y = 0; y < d; y++) if (on(i + d, j + y)) ring.push(vert((i + d) * K, (j + y) * K)); for (let x = d; x > 0; x--) if (on(i + x, j + d)) ring.push(vert((i + x) * K, (j + d) * K)); for (let y = d; y > 0; y--) if (on(i, j + y)) ring.push(vert(i * K, (j + y) * K));
      const m = vert((i + d / 2) * K, (j + d / 2) * K); for (let k = 0; k < ring.length; k++) { const n = (k + 1) % ring.length; flip ? this.tri(m, ring[n], ring[k]) : this.tri(m, ring[k], ring[n]); } }
    for (let i = 0; i < nu - 1; i++) for (let j = 0; j < nv - 1; j++) {
      if (done[i * mv + j]) continue;
      if (isRef(i, j)) continue;
      if (G[i * nv + j] <= 0) continue; const e = [isRef(i, j - 1), isRef(i + 1, j), isRef(i, j + 1), isRef(i - 1, j)];
      if (!(e[0] || e[1] || e[2] || e[3])) { march(i * K, j * K, K); continue; }
      const c = [[0, 0], [K, 0], [K, K], [0, K]]; web(i * K, j * K, K, ringOf(i * K, j * K, K));
      const B = [border[2] && j === 0, border[1] && i === nu - 2, border[3] && j === nv - 2, border[0] && i === 0]; for (let k = 0; k < 4; k++) if (B[k]) { const [x, y] = c[k], [x1, y1] = c[(k + 1) % 4]; segs.push([vert(i * K + x, j * K + y), vert(i * K + x1, j * K + y1)]); }
    }
    if (flange > 0) {
      const p = this.p, n = this.n, T = new Map();
      for (const s of segs) {
        const [a, b] = s, dx = p[b * 3] - p[a * 3], dy = p[b * 3 + 1] - p[a * 3 + 1], dz = p[b * 3 + 2] - p[a * 3 + 2];
        const nx = n[a * 3], ny = n[a * 3 + 1], nz = n[a * 3 + 2], k = flip ? -1 : 1; // outward = dir x normal
        const o = [k * (dy * nz - dz * ny), k * (dz * nx - dx * nz), k * (dx * ny - dy * nx)];
        for (const v of s) { const t = T.get(v) || [0, 0, 0]; t[0] += o[0]; t[1] += o[1]; t[2] += o[2]; T.set(v, t); }
      }
      const ring = (v, depth, blend) => {
        const t = T.get(v), l = Math.hypot(...t) || 1, i = v * 3; let a = t[0] / l + n[i] * blend, b = t[1] / l + n[i + 1] * blend, c = t[2] / l + n[i + 2] * blend; const m = Math.hypot(a, b, c);
        const y = inner * depth / flange;
        return this.v(p[i] - n[i] * depth - t[0] / l * y, p[i + 1] - n[i + 1] * depth - t[1] / l * y, p[i + 2] - n[i + 2] * depth - t[2] / l * y, a / m, b / m, c / m, this.t[v * 2] + (depth > 0 && !(bare && bare(p[i], p[i + 1], Math.abs(p[i + 2]))) ? 40 : 0), this.t[v * 2 + 1]); // +40 marks the inside of a gap for the paint shader
      };
      const R = [new Map(), new Map(), new Map()], dep = [0, Math.min(.0022, flange * .4), flange], bl = [round, .15, 0];
      const get = (r, v) => { let k = R[r].get(v); if (k === undefined) { k = ring(v, dep[r], bl[r]); R[r].set(v, k); } return k; };
      for (const [a, b] of segs) for (let r = 0; r < 2; r++) {
        const a0 = get(r, a), b0 = get(r, b), a1 = get(r + 1, a), b1 = get(r + 1, b);
        if (flip) { this.tri(a0, b0, b1); this.tri(a0, b1, a1); } else { this.tri(a0, b1, b0); this.tri(a0, a1, b1); }
      }
    }
    return this;
  }
  mirror() {
    const n = this.p.length / 3, m = this.i.length;
    for (let k = 0; k < n; k++) { this.p.push(this.p[k * 3], this.p[k * 3 + 1], -this.p[k * 3 + 2]); this.n.push(this.n[k * 3], this.n[k * 3 + 1], -this.n[k * 3 + 2]); this.t.push(this.t[k * 2], this.t[k * 2 + 1]); }
    for (let k = 0; k < m; k += 3) this.i.push(this.i[k] + n, this.i[k + 2] + n, this.i[k + 1] + n);
    return this;
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.t, 2)); g.setIndex(this.i); return g;
  }
}

/* ---------- smooth fill: y = f(x, z) through scattered samples ---------- */
export function fill(pts) {
  const n = pts.length, m = n + 3, A = Array.from({ length: m }, () => new Float64Array(m + 1));
  const k = (dx, dz) => { const r2 = dx * dx + dz * dz; return r2 * Math.sqrt(r2); };
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) A[i][j] = k(pts[i][0] - pts[j][0], pts[i][2] - pts[j][2]);
    A[i][i] += pts[i][3] || 1e-7; const l = [1, pts[i][0], pts[i][2]]; for (let c = 0; c < 3; c++) { A[i][n + c] = l[c]; A[n + c][i] = l[c]; } A[i][m] = pts[i][1];
  }
  for (let c = 0; c < m; c++) {
    let b = c; for (let r = c + 1; r < m; r++) if (Math.abs(A[r][c]) > Math.abs(A[b][c])) b = r; [A[c], A[b]] = [A[b], A[c]];
    for (let r = c + 1; r < m; r++) { const f = A[r][c] / A[c][c]; if (f) for (let q = c; q <= m; q++) A[r][q] -= f * A[c][q]; }
  }
  const w = new Float64Array(m); for (let r = m - 1; r >= 0; r--) { let s = A[r][m]; for (let q = r + 1; q < m; q++) s -= A[r][q] * w[q]; w[r] = s / A[r][r]; }
  return (x, z) => { let y = w[n] + w[n + 1] * x + w[n + 2] * z; for (let i = 0; i < n; i++) y += w[i] * k(x - pts[i][0], z - pts[i][2]); return y; };
}

/* ---------- solids ---------- */
export const range = (a, b, step) => { const n = Math.max(1, Math.round(Math.abs(b - a) / step)); return Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n); };
export function merge(list) {
  const l = list.flat(9).filter(Boolean).map(g => { let h = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(h.attributes)) if (!['position', 'normal', 'uv'].includes(k)) h.deleteAttribute(k); if (!h.attributes.uv) h.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(h.attributes.position.count * 2), 2)); return h; });
  return l.length ? mergeGeometries(l) : new THREE.BufferGeometry();
}
export const at = (g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) => {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s)); return g.clone().applyMatrix4(m);
};
export function mirrorZ(g) {
  const h = (g.index ? g.toNonIndexed() : g.clone()), p = h.attributes.position, n = h.attributes.normal, u = h.attributes.uv;
  for (let i = 0; i < p.count; i++) { p.setZ(i, -p.getZ(i)); n && n.setZ(i, -n.getZ(i)); }
  for (const a of [p, n, u]) if (a) { const s = a.itemSize, d = a.array; for (let i = 0; i < p.count; i += 3) for (let c = 0; c < s; c++) { const t = d[(i + 1) * s + c]; d[(i + 1) * s + c] = d[(i + 2) * s + c]; d[(i + 2) * s + c] = t; } }
  return h;
}
export const both = g => merge([g, mirrorZ(g)]);
// rounded box centred on origin
export function box(w, h, d, r = .008, seg = 2) {
  r = Math.min(r, w / 2.01, h / 2.01, d / 2.01); const s = new THREE.Shape(), a = w / 2 - r, b = h / 2 - r;
  s.absarc(a, b, r, 0, TAU / 4); s.absarc(-a, b, r, TAU / 4, TAU / 2); s.absarc(-a, -b, r, TAU / 2, TAU * .75); s.absarc(a, -b, r, TAU * .75, TAU);
  // bevel grows outward by bevelSize, so inset first
  const t = new THREE.Shape(), c = r * .6, q = r - c + 1e-4, a2 = w / 2 - c - q, b2 = h / 2 - c - q;
  t.absarc(a2, b2, q, 0, TAU / 4); t.absarc(-a2, b2, q, TAU / 4, TAU / 2); t.absarc(-a2, -b2, q, TAU / 2, TAU * .75); t.absarc(a2, -b2, q, TAU * .75, TAU);
  const g = new THREE.ExtrudeGeometry(t, { depth: Math.max(1e-4, d - 2 * c), bevelEnabled: true, bevelThickness: c, bevelSize: c, bevelSegments: seg, curveSegments: 3 }); g.translate(0, 0, -(d - 2 * c) / 2); return g;
}
export const cyl = (r, h, seg = 32, r2 = r) => new THREE.CylinderGeometry(r2, r, h, seg);           // axis y
export const cylX = (r, h, seg = 32, r2 = r) => cyl(r, h, seg, r2).rotateZ(-Math.PI / 2);          // axis x
export const cylZ = (r, h, seg = 32, r2 = r) => cyl(r, h, seg, r2).rotateX(Math.PI / 2);           // axis z
export const lathe = (pts, seg = 48) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg); // axis y
export const latheX = (pts, seg) => lathe(pts, seg).rotateZ(-Math.PI / 2);
export const latheZ = (pts, seg) => lathe(pts, seg).rotateX(Math.PI / 2);
export const sph = (r, a = 24, b = 16) => new THREE.SphereGeometry(r, a, b);
export const torus = (R, r, a = 48, b = 12, arc = TAU) => new THREE.TorusGeometry(R, r, b, a, arc);
export function tube(pts, r, { seg, rad = 12, closed = false, tension = .5 } = {}) {
  const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), closed, 'catmullrom', tension);
  return new THREE.TubeGeometry(c, seg || Math.max(8, pts.length * 10), r, rad, closed);
}
export function rod(a, b, r, seg = 14) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), g = cyl(r, d.length(), seg);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); return g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2);
}
export function helix(r, h, turns, wire, seg = 160) {
  const pts = []; for (let i = 0; i <= seg; i++) { const t = i / seg, a = t * turns * TAU; pts.push(new THREE.Vector3(Math.cos(a) * r, (t - .5) * h, Math.sin(a) * r)); }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, wire, 10);
}
export function extrude(pts, depth, { bevel = .002, holes = [], seg = 8 } = {}) {
  const s = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1]))); for (const h of holes) s.holes.push(new THREE.Path(h.map(p => new THREE.Vector2(p[0], p[1]))));
  const g = new THREE.ExtrudeGeometry(s, { depth: depth - 2 * bevel, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: seg }); return g.translate(0, 0, -(depth - 2 * bevel) / 2);
}
// sweep a closed 2D profile [[n, b]] along points with given surface normals
export function ribbon(pts, nrm, prof, closed = false) {
  let ar = 0; prof.forEach((q, i) => { const w = prof[(i + 1) % prof.length]; ar += q[0] * w[1] - w[0] * q[1]; }); const ccw = ar > 0, sg = ccw ? 1 : -1;
  const B = new Builder(), n = pts.length, m = prof.length, T = new THREE.Vector3(), N = new THREE.Vector3(), S = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const a = pts[closed ? (i - 1 + n) % n : Math.max(0, i - 1)], b = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); N.set(...(Array.isArray(nrm[0]) ? nrm[i] : nrm)); S.crossVectors(T, N).normalize(); N.crossVectors(S, T).normalize();
    for (let j = 0; j < m; j++) {
      const [h, w] = prof[j], q = prof[(j + 1) % m], r = prof[(j - 1 + m) % m]; let dn = sg * (q[1] - r[1]), dw = -sg * (q[0] - r[0]); const l = Math.hypot(dn, dw) || 1; dn /= l; dw /= l;
      B.v(pts[i][0] + N.x * h + S.x * w, pts[i][1] + N.y * h + S.y * w, pts[i][2] + N.z * h + S.z * w, N.x * dn + S.x * dw, N.y * dn + S.y * dw, N.z * dn + S.z * dw, i / n, j / m);
    }
  }
  for (let i = 0; i < (closed ? n : n - 1); i++) for (let j = 0; j < m; j++) { const a = i * m + j, b = i * m + (j + 1) % m, c = ((i + 1) % n) * m + j, d = ((i + 1) % n) * m + (j + 1) % m; if (ccw) { B.tri(a, b, c); B.tri(b, d, c); } else { B.tri(a, c, b); B.tri(b, c, d); } }
  if (!closed) for (const e of [0, n - 1]) { // end caps
    const q = pts[e === 0 ? 1 : n - 2], d = [pts[e][0] - q[0], pts[e][1] - q[1], pts[e][2] - q[2]], l = Math.hypot(...d) || 1, base = B.p.length / 3; d.forEach((_, i) => d[i] /= l); let cx = 0, cy = 0, cz = 0;
    for (let j = 0; j < m; j++) { const k = (e * m + j) * 3; cx += B.p[k] / m; cy += B.p[k + 1] / m; cz += B.p[k + 2] / m; B.v(B.p[k], B.p[k + 1], B.p[k + 2], ...d, 0, 0); }
    B.v(cx, cy, cz, ...d, 0, 0); for (let j = 0; j < m; j++) { const a = base + j, b = base + (j + 1) % m, c = base + m; (e === 0) === ccw ? B.tri(c, b, a) : B.tri(c, a, b); }
  }
  return B.geo();
}
export const oval = (a, b, n = 12) => Array.from({ length: n }, (_, i) => [Math.sin(i / n * TAU) * a, Math.cos(i / n * TAU) * b]);
