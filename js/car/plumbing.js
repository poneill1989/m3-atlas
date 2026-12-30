// Plumbing kit: hoses with true round bends, clamps, quick connectors, soldered cooler cores and moulded tanks.
// Local frame of anything that sits on a pipe: +x runs along the pipe, +y is up.
import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import * as K from '../kernel.js';
const { TAU, lerp, clamp, range, merge, at, extrude } = K;
/* phones get the same parts with fewer sides */
let LOW = false; export const detail = q => { LOW = q < .5; };
const sg = (s, d) => LOW ? Math.max(6, Math.round((s || d) * .46)) : s || d;
export const cyl = (r, h, s, r2) => K.cyl(r, h, sg(s, 24), r2), cylX = (r, h, s) => K.cylX(r, h, s === 6 ? 6 : sg(s, 24)), cylZ = (r, h, s) => K.cylZ(r, h, s === 6 ? 6 : sg(s, 24)), lathe = (p, s) => K.lathe(p, sg(s, 40)), latheX = (p, s) => K.latheX(p, sg(s, 40)), latheZ = (p, s) => K.latheZ(p, sg(s, 40)), torus = (R, r, a = 32, b = 8, c) => K.torus(R, r, sg(a, 32), LOW ? 5 : b, c);

const V = (...a) => new THREE.Vector3(...a), UP = V(0, 1, 0);
export const ext = (pts, d, o = {}) => toCreasedNormals(extrude(pts, d, { bevel: .0006, ...o, ...(LOW ? { bevel: 0 } : {}) }), .75);
/* rounded box with fewer triangles than the kernel's */
export const rb = (w, h, d, r = .003) => {
  r = Math.min(r, w / 2.2, h / 2.2); if (LOW || r <= .0008 || Math.min(w, h, d) < .0022) return new THREE.BoxGeometry(w, h, d); const a = w / 2 - r, b = h / 2 - r, p = [], c = Math.min(r, d / 3), k = r > .0021 ? 2 : 1, e = r > .0021 ? r : r * .8;
  for (const [x, y, q] of [[a, b, 0], [-a, b, 1], [-a, -b, 2], [a, -b, 3]]) for (let i = 0; i <= k; i++) { const t = (q + i / k) * Math.PI / 2; p.push(new THREE.Vector2(x + Math.cos(t) * e, y + Math.sin(t) * e)); }
  return toCreasedNormals(new THREE.ExtrudeGeometry(new THREE.Shape(p), { depth: Math.max(1e-4, d - c), bevelEnabled: true, bevelThickness: c / 2, bevelSize: c / 2, bevelOffset: -c / 2, bevelSegments: 1 }).translate(0, 0, -(d - c) / 2), .75);
};
export const slab = (w, h, d) => new THREE.BoxGeometry(w, h, d);

/* ---------- centre lines ---------- */
/** pts: [x, y, z, bend radius?]. Straight runs stay straight, corners become arcs. */
export function route(pts, R = .03, fine = 1) {
  const P = pts.map(p => V(p[0], p[1], p[2])), n = P.length, out = [], add = p => { if (!out.length || out[out.length - 1].distanceToSquared(p) > 1e-9) out.push(p); };
  const L = P.slice(1).map((p, i) => p.distanceTo(P[i])), use = i => i === 0 || i === n - 2 ? .92 : .5; add(P[0]);
  for (let i = 1; i < n - 1; i++) {
    const b = P[i], u = P[i - 1].clone().sub(b).normalize(), w = P[i + 1].clone().sub(b).normalize(), a = Math.acos(clamp(u.dot(w), -1, 1)), turn = Math.PI - a; if (turn < .03 || !(pts[i][3] || R)) { add(b); continue; }
    const t = Math.min((pts[i][3] || R) / Math.tan(a / 2), L[i - 1] * use(i - 1), L[i] * use(i)), r = t * Math.tan(a / 2), C = b.clone().add(u.clone().add(w).normalize().multiplyScalar(r / Math.sin(a / 2))), s = b.clone().addScaledVector(u, t).sub(C), ax = V().crossVectors(u, w).normalize(), k = Math.max(2, Math.ceil(turn / (fine < .5 ? .50 : .265)));
    for (let j = 0; j <= k; j++) add(C.clone().add(s.clone().applyAxisAngle(ax, -turn * j / k)));
  }
  add(P[n - 1]); const m = out.length, T = out.map((p, i) => out[Math.min(m - 1, i + 1)].clone().sub(out[Math.max(0, i - 1)]).normalize()), S = [0]; for (let i = 1; i < m; i++) S.push(S[i - 1] + out[i].distanceTo(out[i - 1]));
  T[0] = out[1].clone().sub(out[0]).normalize(); T[m - 1] = out[m - 1].clone().sub(out[m - 2]).normalize();
  // carry one frame along so nothing twists
  let N = V().crossVectors(Math.abs(T[0].y) > .9 ? V(1, 0, 0) : UP, T[0]).normalize(); N = V().crossVectors(T[0], N).normalize(); const F = [N.clone()], q = new THREE.Quaternion(); for (let i = 1; i < m; i++) { q.setFromUnitVectors(T[i - 1], T[i]); N.applyQuaternion(q).normalize(); F.push(N.clone()); }
  return { P: out, T, N: F, S, len: S[m - 1] };
}
/** position and direction at distance s from the start, or from the end when s < 0 */
export function along(c, s) { if (s < 0) s += c.len; s = clamp(s, 0, c.len); let i = 0; while (i < c.S.length - 2 && c.S[i + 1] < s) i++; const t = (s - c.S[i]) / (c.S[i + 1] - c.S[i] || 1); return { p: c.P[i].clone().lerp(c.P[i + 1], t), t: c.T[i].clone().lerp(c.T[i + 1], t).normalize(), n: c.N[i].clone().lerp(c.N[i + 1], t).normalize() }; }
/** seat a part built along +x at p, pointing along d, rolled about it */
export function seat(g, p, d, roll = 0, up = null) { const X = V(...(d.isVector3 ? d.toArray() : d)).normalize(); let Y = up ? V(...(up.isVector3 ? up.toArray() : up)) : Math.abs(X.y) > .92 ? V(1, 0, 0) : V(0, 1, 0); const Z = V().crossVectors(X, Y).normalize(); Y = V().crossVectors(Z, X); const k = g.clone(); if (roll) k.rotateX(roll); return k.applyMatrix4(new THREE.Matrix4().makeBasis(X, Y, Z).setPosition(...(p.isVector3 ? p.toArray() : p))); }
export const on = (g, c, s, roll = 0) => { const a = along(c, s); return seat(g, a.p, a.t, roll); };

/** tube round a centre line. r may be a number or [[distance, radius], ...] */
export function pipe(c, r, { rad = 14, cap = false, uv = 1, bore = .78 } = {}) {
  const st = [], list = Array.isArray(r) ? r.map(([s, v]) => [s < 0 ? s + c.len : s, v]) : null, rr = s => { if (!list) return r; if (s <= list[0][0]) return list[0][1]; for (let i = 1; i < list.length; i++) if (s <= list[i][0]) return lerp(list[i - 1][1], list[i][1], (s - list[i - 1][0]) / (list[i][0] - list[i - 1][0] || 1)); return list[list.length - 1][1]; };
  c.S.forEach((s, i) => st.push({ s, p: c.P[i], t: c.T[i], n: c.N[i] })); if (list) for (const [s] of list) if (s > 0 && s < c.len) { const a = along(c, s); st.push({ s, ...a }); } st.sort((a, b) => a.s - b.s);
  const pos = [], nor = [], tex = [], ix = [], b = V(), w = rad + 1; const ring = (q, R, nx, nt) => { b.crossVectors(q.t, q.n).normalize(); for (let j = 0; j <= rad; j++) { const a = j / rad * TAU, x = Math.cos(a), y = Math.sin(a); pos.push(q.p.x + (q.n.x * x + b.x * y) * R, q.p.y + (q.n.y * x + b.y * y) * R, q.p.z + (q.n.z * x + b.z * y) * R); nor.push((q.n.x * x + b.x * y) * nx + q.t.x * nt, (q.n.y * x + b.y * y) * nx + q.t.y * nt, (q.n.z * x + b.z * y) * nx + q.t.z * nt); tex.push(j / rad, q.s * uv); } }, join = a => { for (let j = 0; j < rad; j++) ix.push(a + j, a + j + 1, a + w + j, a + w + j, a + j + 1, a + w + j + 1); };
  st.forEach((q, i) => { ring(q, rr(q.s), 1, 0); if (i) join((i - 1) * w); });
  if (cap) for (const e of [0, st.length - 1]) { const q = st[e], R = rr(q.s), sg = e ? 1 : -1, a = pos.length / 3; ring(q, R, 0, sg); ring(q, R * bore, 0, sg); e ? join(a) : (() => { const k = ix.length; join(a); for (let i = k; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; } })(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(tex, 2)); g.setIndex(ix); return g;
}

/* ---------- small hardware, all built round +x ---------- */
export const hexb = (r = .005, h = .004, seg = 18) => LOW ? at(cylX(r * 1.1, h, 6), h / 2, 0, 0) : merge([at(cylX(r, h, 6), h / 2, 0, 0), at(cylX(r * 1.5, h * .28, seg), h * .14, 0, 0)]);
/** worm-drive band: rolled edges, slots, housing and screw */
export function band(r, w = .009, seg = 28) {
  if (LOW) return merge([latheX([[r, -w / 2], [r + .0013, -w / 2], [r + .0013, w / 2], [r, w / 2]], seg), at(slab(w * .92, .0062, .0150), 0, r + .0036, 0)]);
  const t = .0009, g = [latheX([[r - .0002, -w / 2], [r + t, -w / 2], [r + t * 1.5, -w / 2 + .0008], [r + t, -w / 2 + .0018], [r + t, w / 2 - .0018], [r + t * 1.5, w / 2 - .0008], [r + t, w / 2], [r - .0002, w / 2]], seg)];
  g.push(at(rb(w * .92, .0058, .0125, .0012), 0, r + .0038, 0), at(cyl(.0022, .0150, 10).rotateX(Math.PI / 2), 0, r + .0044, .0006), at(cyl(.0038, .0042, 6).rotateX(Math.PI / 2), 0, r + .0044, .0090), at(slab(w * .8, .0009, .010), 0, r + .0015, -.0085, .18, 0, 0)); return merge(g);
}
/** one-ear crimped ring, for lines that are never undone in service */
export function ring(r, w = .007, seg = 26) { const t = .0008; if (LOW) return merge([latheX([[r, -w / 2], [r + t, -w / 2], [r + t, w / 2], [r, w / 2]], seg), at(slab(w * .86, .0038, .0052), 0, r + .0018, 0)]); return merge([latheX([[r, -w / 2], [r + t, -w / 2 + .0004], [r + t, w / 2 - .0004], [r, w / 2]], seg), at(slab(w * .86, .0032, .0052), 0, r + .0018, 0), at(cylX(.0016, w * .86, 8), 0, r + .0032, .0022), at(cylX(.0016, w * .86, 8), 0, r + .0032, -.0022)]); }
/** quick connector: collar, grip ribs and the wire that locks it. Returns plastic and steel. */
export function quick(r, l = .034, seg = 26) {
  if (LOW) return { body: merge([latheX([[r * 1.02, 0], [r * 1.06, l * .26], [r * 1.28, l * .32], [r * 1.28, l * .76], [r * 1.42, l * .82], [r * 1.42, l], [r * .92, l]], seg), ...[1, -1].map(s => at(slab(l * .30, r * .36, r * .55), l * .60, s * r * 1.36, 0))]), wire: merge([1, -1].map(s => at(slab(.0022, .0022, r * 1.34), l * .88, s * r * 1.42, 0))) };
  const a = r, body = [latheX([[a * .80, 0], [a * 1.02, 0], [a * 1.06, .001], [a * 1.06, l * .26], [a * 1.24, l * .30], [a * 1.28, l * .34], [a * 1.28, l * .74], [a * 1.24, l * .78], [a * 1.38, l * .80], [a * 1.42, l * .83], [a * 1.42, l * .95], [a * 1.38, l], [a * .92, l]], seg)];
  for (let i = 0; i < 6; i++) { const t = (i + .5) / 6 * TAU; body.push(at(slab(l * .36, a * .10, a * .24), l * .54, Math.cos(t) * a * 1.29, Math.sin(t) * a * 1.29, t, 0, 0)); } for (const s of [1, -1]) body.push(at(rb(l * .30, a * .36, a * .55, .0012), l * .60, s * a * 1.36, 0));
  const w = .0011, k = a * 1.44, c = route([[l * .88, k * .98, -a * .62], [l * .88, k * .98, a * .72], [l * .88, -k * .98, a * .72], [l * .88, -k * .98, -a * .62]], a * .7), st = [pipe(c, w, { rad: 5 })]; return { body: merge(body), wire: merge(st) };
}
/** moulded neck with a sealing bead, base at x = 0 */
export const neck = (r, l, seg = 26) => latheX(LOW ? [[r * 1.34, -.002], [r * 1.12, .0035], [r, .007], [r, l - .008], [r * 1.09, l - .0058], [r * .97, l], [r * .78, l]] : [[r * 1.34, -.002], [r * 1.34, .0015], [r * 1.12, .0035], [r, .007], [r, l - .010], [r * 1.09, l - .0065], [r * 1.09, l - .0050], [r * .97, l], [r * .78, l], [r * .78, l - .012]], seg);
/** pipe clip on a foot, holding a line of radius r; foot points to -y */
export const clip = (r, h = .014, w = .012) => merge([latheX([[r, -w / 2], [r + .0022, -w / 2], [r + .0022, w / 2], [r, w / 2], [r, -w / 2]], 22), at(slab(w, h, .0045), 0, -r - h / 2, 0), at(rb(w * 1.5, .0035, .020, .001), 0, -r - h, 0), at(rb(w * .7, .0052, .0060, .001), 0, r + .0030, 0)]);
/** rubber bush with a steel sleeve and washer, axis +x */
export const bush = r => LOW ? { rubber: latheX([[r * .5, -r * .62], [r, -r * .56], [r * .74, 0], [r, r * .56], [r * .5, r * .62]], 22), steel: at(cylX(r * .46, r * 1.7, 6), r * .1, 0, 0) } : ({ rubber: latheX([[r * .5, -r * .62], [r * .82, -r * .62], [r, -r * .50], [r * .74, -r * .14], [r * .74, r * .14], [r, r * .50], [r * .82, r * .62], [r * .5, r * .62]], 26), steel: merge([latheX([[r * .28, -r * .78], [r * .5, -r * .78], [r * .5, r * .78], [r * .28, r * .78]], 20), at(cylX(r * .40, r * .3, 6), r * .9, 0, 0)]) });

/* ---------- soldered cooler core ----------
   Air runs along local x, tubes along local z, rows stack along y. The tubes are real; the folded fins between them are
   two flat sheets that the k_fins material traces rays into, so they have depth from any angle at the cost of four triangles. */
export function core(w, rows, p, D, { t = .0019, bead = .0012 } = {}) {
  const H = rows * p, x = D / 2 - bead, face = s => { const g = new THREE.PlaneGeometry(w, H).rotateY(s * Math.PI / 2).translate(s * x, 0, 0), P = g.attributes.position, U = g.attributes.uv; for (let i = 0; i < 4; i++) U.setXY(i, P.getZ(i) / p + 200, (P.getY(i) + H / 2) / p); return g; };
  const prof = [[0, .5], [.62, .40], [1, 0], [.62, -.40], [0, -.5]], pos = [], nor = [], N = prof.map(([a, b]) => { const u = a * .9 / bead * .0012, v = b * 2.0, l = Math.hypot(u + .12, v); return [(u + .12) / l, v / l]; });
  for (const s of [1, -1]) for (let i = 0; i <= rows; i++) { const y = -H / 2 + i * p; for (let k = 0; k < 4; k++) { const A = [s * (x + prof[k][0] * bead), y + prof[k][1] * t], B = [s * (x + prof[k + 1][0] * bead), y + prof[k + 1][1] * t], a = N[k], b = N[k + 1], q = [[A, a, -1], [B, b, -1], [A, a, 1], [B, b, 1]], o = s > 0 ? [0, 2, 1, 1, 2, 3] : [0, 1, 2, 1, 3, 2]; for (const j of o) { const [c, m, z] = q[j]; pos.push(c[0], c[1], z * w / 2); nor.push(s * m[0], m[1], 0); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return { fins: merge([face(1), face(-1)]), tubes: g, H };
}
/** pressed aluminium channel that closes the top or bottom of a core; lies along z, open side to -y */
export const channel = (w, D, h = .0075, k = 0) => { const g = [at(slab(D + .003, .0016, w), 0, h - .0008, 0), at(slab(.0014, h, w), D / 2 + .0008, h / 2, 0), at(slab(.0014, h, w), -D / 2 - .0008, h / 2, 0)]; for (let i = 0; i < k; i++) g.push(at(rb(D * .5, .0022, w / k * .62, .001), 0, h, lerp(-w / 2, w / 2, (i + .5) / k))); return merge(g); };
/** ribbed end tank standing along y with its open side at z = 0, bulging to +z. Returns plastic, crimped aluminium header. */
export function tank(H, d, out, { ribs = 20, tabs = 40, rib = .0022 } = {}) {
  const k = d / 2, sec = e => [[-k - e, 0], [-k - e, out * .30], [-k * .93 - e, out * .66], [-k * .66 - e * .7, out * .93 + e * .7], [-k * .34, out + e], [k * .34, out + e], [k * .66 + e * .7, out * .93 + e * .7], [k * .93 + e, out * .66], [k + e, out * .30], [k + e, 0]].reverse();
  const g = [ext(sec(0), H, { bevel: .003 }).rotateX(Math.PI / 2)], thin = pts => { const s = new THREE.Shape(pts.map(q => new THREE.Vector2(...q))); return new THREE.ExtrudeGeometry(s, { depth: .0024, bevelEnabled: false }).translate(0, 0, -.0012).rotateX(Math.PI / 2); }, r = thin(sec(rib)); for (let i = 0; i < ribs; i++) g.push(at(r, 0, lerp(-H / 2 + .010, H / 2 - .010, i / (ribs - 1)), 0));
  g.push(at(slab(.0030, H - .010, .0050), 0, 0, out + .0016)); const m = [at(slab(d + .009, H + .004, .0022), 0, 0, -.0011)]; if (LOW) tabs = Math.round(tabs * .6); for (const s of [1, -1]) { m.push(at(slab(.0014, H + .004, .0085), s * (k + .0045), 0, .0030)); for (let i = 0; i < tabs; i++) m.push(at(slab(.0048, H / tabs * .60, .0013), s * (k + .0027), lerp(-H / 2, H / 2, (i + .5) / tabs), .0078, 0, s * .12, 0)); }
  return { plastic: merge(g), metal: merge(m) };
}

/* ---------- more parts ---------- */
/** pressed steel strap along a centre line: flat section with a stiffening bead down the middle. wd = direction across the strap */
export function strap(pts, w = .020, wd = [0, 0, 1], { t = .0018, R = .008, bead = .0016, fine = 1 } = {}) {
  const P = pts.map(p => V(...p)), e = Math.min(.010, P[0].distanceTo(P[1]) * .45), f0 = P[0].clone().lerp(P[1], e / P[0].distanceTo(P[1])), n = P.length, e1 = Math.min(.010, P[n - 1].distanceTo(P[n - 2]) * .45), f1 = P[n - 1].clone().lerp(P[n - 2], e1 / P[n - 1].distanceTo(P[n - 2]));
  const c = route([pts[0], f0.toArray(), ...pts.slice(1, -1), f1.toArray(), pts[n - 1]], R, fine), W = V(...wd).normalize(), sec = b => LOW ? [[-w / 2, 0], [w / 2, 0], [w / 2, -t], [-w / 2, -t]] : [[-w / 2, 0], [-w * .20, 0], [-w * .11, b], [w * .11, b], [w * .20, 0], [w / 2, 0], [w / 2, -t], [w * .22, -t], [w * .10, b - t], [-w * .10, b - t], [-w * .22, -t], [-w / 2, -t]], pos = [], ix = [], k = LOW ? 4 : 12;
  c.P.forEach((p, i) => { const N = V().crossVectors(W, c.T[i]).normalize(), B = V().crossVectors(c.T[i], N).normalize(); for (const [a, b] of sec(i === 0 || i === c.P.length - 1 ? 0 : bead)) pos.push(p.x + B.x * a + N.x * b, p.y + B.y * a + N.y * b, p.z + B.z * a + N.z * b); if (i) for (let j = 0; j < k; j++) { const o = (i - 1) * k, a = o + j, b = o + (j + 1) % k; ix.push(a, b, a + k, b, b + k, a + k); } });
  const m = c.P.length - 1; for (const e of [0, m]) for (let j = 1; j < k - 1; j++) ix.push(e * k, e * k + j, e * k + j + 1); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(ix); const f = toCreasedNormals(g.toNonIndexed(), .5); return f;
}
/** small moulded plug with latch, its cable pointing back along -x. Returns plastic and a contrasting lock. */
export const plug = (w = .016, h = .013, l = .026) => LOW ? { body: merge([at(slab(l * .62, h, w), -l * .31, 0, 0), at(slab(l * .36, h * .78, w * .80), -l * .78, 0, 0), at(slab(l * .42, h * .16, w * .42), -l * .34, h * .58, 0)]), lock: at(slab(l * .16, h * .22, w * .56), -l * .52, h * .56, 0) } : ({ body: merge([at(rb(l * .62, h, w, .0015), -l * .31, 0, 0), at(rb(l * .30, h * .80, w * .82, .0015), -l * .74, 0, 0), at(latheX([[h * .22, -l * 1.08], [h * .34, -l * 1.08], [h * .38, -l * .86], [h * .22, -l * .86]], 14), 0, 0, 0), at(rb(l * .42, h * .16, w * .42, .0006), -l * .34, h * .58, 0), ...[1, -1].map(s => at(rb(l * .50, h * .55, w * .07, .0005), -l * .30, 0, s * w * .52))]), lock: at(rb(l * .16, h * .22, w * .56, .0006), -l * .52, h * .56, 0) });
/** sleeve that closes a branch on a line: straight body with beads, and a stub in direction d */
export function tee(c, s, R, d, r, len) { const a = along(c, s), x = V(...d).normalize(), l = Math.max(.018, r * 2.6); const g = LOW ? [seat(latheX([[R * .98, -l], [R * 1.10, -l], [R * 1.10, l], [R * .98, l]], 22), a.p, a.t), seat(latheX([[r * 1.45, R * .6], [r * 1.10, R * 1.30], [r, R + len]], 18), a.p, x)] : [seat(latheX([[R * .98, -l], [R * 1.12, -l], [R * 1.12, -l + .003], [R * 1.05, -l + .004], [R * 1.05, l - .004], [R * 1.12, l - .003], [R * 1.12, l], [R * .98, l]], 26), a.p, a.t), seat(latheX([[r * 1.45, R * .6], [r * 1.35, R * 1.10], [r * 1.08, R * 1.35], [r, R * 1.5], [r, R + len], [r * .8, R + len]], 22), a.p, x)]; return { g: merge(g), p: a.p.clone().addScaledVector(x, R + len * .45).toArray(), d: x.toArray() }; }
/**
 * Electric coolant pump, axis +x, eye of the inlet at x = +len of nose. r = radius of the wet end, l = length of the motor.
 * o: { ri inlet radius, ro outlet radius, roll of the outlet, fins, steelband }
 */
export function epump(r, l, { ri = .010, ro = .009, li = .026, lo = .030, roll = 0, fins = 20, seg = 34 } = {}) {
  const pl = [], me = [], st = [], th = r * .62; // wet end: a scroll that grows towards its outlet
  pl.push(latheX([[0, -th * .55], [r * 1.02, -th * .55], [r * 1.06, -th * .40], [r * 1.06, th * .05], [r * .92, th * .45], [r * .60, th * .74], [ri * 1.55, th * .92], [ri, th * 1.18]], seg)); pl.push(at(neck(ri, li, 26), th * 1.05, 0, 0));
  const pts = [], N = LOW ? 11 : 22; for (let i = 0; i <= N; i++) { const a = roll + .5 + i / N * 4.9; pts.push([0, Math.sin(a) * (r * .86 + i / N * r * .20), Math.cos(a) * (r * .86 + i / N * r * .20)]); } const e = pts[N], a = roll + 5.4, d = [0, Math.cos(a), -Math.sin(a)], out = [0, e[1] + d[1] * (r * .9 + lo), e[2] + d[2] * (r * .9 + lo)], c = route([...pts, [0, e[1] + d[1] * r * .9, e[2] + d[2] * r * .9]], .5), L = c.len; pl.push(pipe(c, [[0, r * .16], [L * .75, r * .40], [L * .86, ro * 1.25], [L, ro * 1.12]], { rad: LOW ? 7 : 14 })); pl.push(seat(neck(ro, lo, 24), [0, e[1] + d[1] * r * .86, e[2] + d[2] * r * .86], d));
  for (let i = 0; i < 6; i++) { const t = i / 6 * TAU + .3; pl.push(at(cylX(r * .13, th * .62, 14), -th * .28, Math.sin(t) * r * 1.10, Math.cos(t) * r * 1.10)); st.push(at(cylX(r * .085, r * .07, 6), th * .06, Math.sin(t) * r * 1.10, Math.cos(t) * r * 1.10)); if (!LOW) st.push(at(cylX(r * .12, r * .02, 14), th * .035, Math.sin(t) * r * 1.10, Math.cos(t) * r * 1.10)); }
  for (let i = 0; i < (LOW ? 0 : 9); i++) pl.push(slab(r * .10, r * .045, r * .34).rotateY(-.51).translate(th * .60, 0, r * .76).rotateX(-i / 9 * TAU)); // ribs lie on the cone
  const q = r * .90, x0 = -th * .55; me.push(latheX([[q * 1.10, x0], [q * 1.10, x0 - .003], [q, x0 - .004], [q, x0 - l * .42], [q * .96, x0 - l * .43], [q * .96, x0 - l * .95], [q * .90, x0 - l], [0, x0 - l]], seg)); for (let i = 0; i < fins; i++) { const t = i / fins * TAU; me.push(at(slab(l * .50, r * .16, r * .055), x0 - l * .70, Math.sin(t) * q * 1.02, Math.cos(t) * q * 1.02, -(t - Math.PI / 2), 0, 0)); } for (let i = 0; i < 7; i++) me.push(at(slab(.0030, q * 1.5 * Math.sqrt(1 - ((i - 3) / 3.6) ** 2), .0016), x0 - l - .0014, 0, (i - 3) * q * .25));
  st.push(at(band(q * 1.005, l * .22, seg), x0 - l * .22, 0, 0)); const con = plug(r * .72, r * .55, r * .95); return { pl: merge(pl), me: merge(me), st: merge(st), sock: at(rb(r * .8, r * .55, r * .75, .0015), x0 - l * .30, q * 1.12, 0), inlet: [th * 1.05 + li * .72, 0, 0], outlet: { p: [0, e[1] + d[1] * (r * .86 + lo * .72), e[2] + d[2] * (r * .86 + lo * .72)], d }, tail: x0 - l, plugAt: [x0 - l * .30 - r * .30, q * 1.12, 0], plug: con };
}
