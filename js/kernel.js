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
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { fn(us[i], vs[j], o); P.set(o, (i * nv + j) * 3); }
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
    this.flip = flip;
  }
}

export class Builder {
  constructor() { this.p = []; this.n = []; this.t = []; this.i = []; }
  v(x, y, z, a, b, c, s = 0, t = 0) { this.p.push(x, y, z); this.n.push(a, b, c); this.t.push(s, t); return this.p.length / 3 - 1; }
  tri(a, b, c) { this.i.push(a, b, c); }
  /** Trim `g` by `region` (positive = keep), add thickness around every cut edge. */
  trim(g, region, { offset = 0, lift = null, flange = .012, border = [0, 0, 0, 0], round = 1, inner = 0 } = {}) {
    const { nu, nv, P, N, A, us, vs, flip } = g, G = new Float32Array(nu * nv), q = {}; let any = false;
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const k = i * nv + j; q.x = P[k * 3]; q.y = P[k * 3 + 1]; q.z = P[k * 3 + 2]; q.u = us[i]; q.v = vs[j]; q.a = A[i]; q.ny = N[k * 3 + 1];
      let r = region(q); if (Math.abs(r) < 1e-6) r = 1e-6; G[k] = r; if (r > 0) any = true;
    }
    if (!any) return this;
    const id = new Map(), rim = new Map(), segs = [];
    const mk = (x, y, z, a, b, c, s, t) => {
      const h = offset + (lift ? lift(x, y, z) : 0); return this.v(x + a * h, y + b * h, z + c * h, a, b, c, s, t);
    };
    const vert = k => { let r = id.get(k); if (r === undefined) { const i = k * 3; r = mk(P[i], P[i + 1], P[i + 2], N[i], N[i + 1], N[i + 2], g.sx ? P[i] : A[(k / nv) | 0], P[i + 1] - P[i + 2]); id.set(k, r); } return r; };
    const E = nu * nv, cut = (a, b) => {
      const lo = Math.min(a, b), hi = Math.max(a, b), key = E + lo * 2 + (hi - lo === 1 ? 1 : 0); let r = id.get(key); if (r !== undefined) return r;
      const t = G[lo] / (G[lo] - G[hi]), i = lo * 3, j = hi * 3, L = c => P[i + c] + (P[j + c] - P[i + c]) * t, M = c => N[i + c] + (N[j + c] - N[i + c]) * t;
      const a1 = M(0), b1 = M(1), c1 = M(2), l = Math.hypot(a1, b1, c1) || 1;
      r = mk(L(0), L(1), L(2), a1 / l, b1 / l, c1 / l, g.sx ? L(0) : A[(lo / nv) | 0], L(1) - L(2)); id.set(key, r); return r;
    };
    for (let i = 0; i < nu - 1; i++) for (let j = 0; j < nv - 1; j++) {
      const c = [i * nv + j, (i + 1) * nv + j, (i + 1) * nv + j + 1, i * nv + j + 1], s = c.map(k => G[k] > 0), cnt = s[0] + s[1] + s[2] + s[3];
      if (!cnt) continue;
      const pg = [], isCut = [];
      for (let e = 0; e < 4; e++) { const f = (e + 1) % 4; if (s[e]) { pg.push(vert(c[e])); isCut.push(0); } if (s[e] !== s[f]) { pg.push(cut(c[e], c[f])); isCut.push(s[e] ? 1 : 2); } }
      for (let k = 1; k < pg.length - 1; k++) flip ? this.tri(pg[0], pg[k + 1], pg[k]) : this.tri(pg[0], pg[k], pg[k + 1]);
      if (cnt < 4) for (let k = 0; k < pg.length; k++) if (isCut[k] === 1) { const m = (k + 1) % pg.length; if (isCut[m] === 2) segs.push([pg[k], pg[m]]); }
      const B = [[0, 1, border[2] && j === 0], [1, 2, border[1] && i === nu - 2], [2, 3, border[3] && j === nv - 2], [3, 0, border[0] && i === 0]];
      for (const [e, f, on] of B) if (on) { const a = s[e] ? vert(c[e]) : s[f] ? cut(c[e], c[f]) : -1, b = s[f] ? vert(c[f]) : s[e] ? cut(c[e], c[f]) : -1; if (a >= 0 && b >= 0) segs.push([a, b]); }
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
        return this.v(p[i] - n[i] * depth - t[0] / l * y, p[i + 1] - n[i + 1] * depth - t[1] / l * y, p[i + 2] - n[i + 2] * depth - t[2] / l * y, a / m, b / m, c / m, this.t[v * 2], this.t[v * 2 + 1]);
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
