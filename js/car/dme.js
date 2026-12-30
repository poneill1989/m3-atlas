// The engine computer: finned cast housing, six connector modules, brackets and its share of the loom.
// From BMW's manual: the name, the two fin fields, the row of six modules numbered 100 to 600 and what each serves.
// Placed by estimate: where it sits in this car, its measurements and every wire run.
import * as THREE from 'three';
import { lerp, range, merge, at, rpoly } from '../kernel.js';
import { cyl, cylX, lathe, latheX, ext, rb, slab, route, along, on, pipe, hexb, bush, strap, plug, seat } from './plumbing.js';

export const DME = { x: 1.300, y: .744, z: -.360, L: .208, W: .112, tilt: .10 };
const M0 = new THREE.Matrix4().makeRotationX(DME.tilt).setPosition(DME.x, DME.y, DME.z), put = p => new THREE.Vector3(...p).applyMatrix4(M0).toArray();
const PX = i => (i - 2.5) * .0332; export const dmePort = i => put([PX(i), 0, .112]);
const flat = (pts, h, o) => ext(pts, h, o).rotateX(-Math.PI / 2); // outline given as [x, -z]
const R = (w, d, r, n = 4) => rpoly([[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]], r, n);

export function buildDME(add, q = 1) {
  const low = q < .5, n = k => Math.max(8, Math.round(k * (low ? .55 : q < 1 ? .8 : .86))), { L, W } = DME, A = (part, mat, g) => add(part, mat, g.clone().applyMatrix4(M0));
  /* ---- housing ---- */
  const g = [], S = [], P = [], K = [], G = [], needle = slab(.0009, .0009, .0100); needle.setIndex([...needle.index.array].filter((_, i) => i < 30)); // the end inside the wall is left out
  const ear = [[-L / 2, -W / 2], [-L * .36, -W / 2], [-L * .345, -W / 2 - .013], [-L * .255, -W / 2 - .013], [-L * .24, -W / 2], [L * .24, -W / 2], [L * .255, -W / 2 - .013], [L * .345, -W / 2 - .013], [L * .36, -W / 2], [L / 2, -W / 2], [L / 2, W / 2], [-L / 2, W / 2]].map(([x, z]) => [x, -z]).reverse();
  g.push(at(flat(rpoly(ear, .0050, 3), .0080, { bevel: .0010 }), 0, -.0030, 0), at(flat(R(L - .008, W - .008, .008), .0090, { bevel: .0016 }), 0, .0040, 0)); // rim, then the tub
  for (const s of [1, -1]) { g.push(at(flat(R(.0790, .0780, .006), .0060, { bevel: .0014 }), s * .0580, .0100, -.0080)); const N = low ? 8 : 13; for (let i = 0; i < N; i++) { const x = s * .0580 + lerp(-.0345, .0345, i / (N - 1)), f = [[-.0370, 0], [.0370, 0], [.0340, .0110], [.0325, .0122], [-.0325, .0122], [-.0340, .0110]]; g.push(at(ext(f, .0020, { bevel: .0006 }).rotateY(-Math.PI / 2), x, .0120, -.0080)); } }
  g.push(at(flat(R(.030, .084, .004), .0040, { bevel: .0008 }), 0, .0098, -.0060)); // pad for the label
  for (const x of [-L / 2 + .0075, -.0000, L / 2 - .0075]) for (const z of [-W / 2 + .0070, W / 2 - .0070]) { if (x === 0 && z < 0) continue; g.push(at(lathe([[0, .0150], [.0046, .0150], [.0052, .0142], [.0062, .0030]], n(20)), x, -.0010, z)); S.push(at(hexb(.0030, .0026, n(12)), x, .0138, z, 0, 0, Math.PI / 2)); }
  if (!low) for (const z of range(-.038, .0381, .0127)) for (const s of [1, -1]) g.push(at(slab(.0030, .0075, .0022), s * (L / 2 - .0030), .0035, z)); for (const x of range(-.09, .0901, .018)) g.push(at(slab(.0022, .0075, .0030), x, .0035, -W / 2 + .0030));
  A('dme', 'k_cast', merge(g));
  { const b = [at(flat(R(L + .001, W + .001, .006), .0022, { bevel: .0004 }), 0, -.0095, 0)]; for (const s of [1, -1]) b.push(at(flat(R(.070, .064, .006), .0020, { bevel: .0005 }), s * .050, -.0112, 0)); A('dme', 'k_alu', merge(b)); }
  P.push(at(lathe([[0, .0030], [.0048, .0030], [.0056, .0022], [.0060, 0]], n(24)), .0000, .0110, .0425), at(latheX([[.0040, .0032], [.0046, .0034]], 8), 0, .0110, .0425)); // breather
  { const l = new THREE.PlaneGeometry(.0720, .0240).rotateX(-Math.PI / 2).rotateY(Math.PI / 2); A('dme', 'k_dmelabel', at(l, 0, .01265, -.0085)); }
  /* ---- six sockets in one strip ---- */
  const z0 = W / 2, d = .0230, w = .0310, h = .0270; P.push(at(rb(PX(5) - PX(0) + w + .004, h + .003, .0100, .002), 0, .0010, z0 + .0020));
  for (let i = 0; i < 6; i++) { const x = PX(i), t = .0017, zc = z0 + .0070 + d / 2; for (const s of [1, -1]) { P.push(at(rb(t, h, d, .0006), x + s * (w - t) / 2, .0010, zc), at(rb(w, t, d, .0006), x, .0010 + s * (h - t) / 2, zc)); } P.push(at(rb(.0090, .0026, .0036, .0006), x, .0010 + h / 2 + .0010, z0 + d + .0045), at(rb(.0012, h * .62, d * .62, .0004), x + (i % 2 ? .0052 : -.0052), .0010, z0 + .0120));
    K.push(at(slab(w - .002, h - .002, .0010), x, .0010, z0 + .0080)); const nx = low ? 5 : 9, ny = low ? 3 : 6; for (let a = 0; a < nx; a++) for (let b = 0; b < ny; b++) { const u = lerp(-.0125, .0125, a / (nx - 1)), v = lerp(-.0100, .0100, b / (ny - 1)); if (Math.abs(u - (i % 2 ? .0052 : -.0052)) < .0014) continue; G.push(at(needle, x + u, .0010 + v, z0 + .0130)); } }
  A('dme', 'k_poly', merge(P)); A('dme', 'k_rubber', merge(K)); A('dme', 'k_pin', merge(G)); A('dme', 'k_steel', merge(S));
  { const l = new THREE.PlaneGeometry(PX(5) - PX(0) + .0332, .0166).rotateX(-Math.PI / 2); A('dme', 'k_numlabel', at(l, 0, .0010 + h / 2 + .0008, z0 + .0150)); }
  /* ---- sheet-metal carrier on rubber bushes ---- */
  { const Z = [], B = []; for (const s of [1, -1]) { const x = s * L * .30, z = -W / 2 - .0065, b = bush(.0080); B.push(at(b.rubber, x, -.0030, z, 0, 0, Math.PI / 2)); Z.push(at(b.steel, x, -.0030, z, 0, 0, Math.PI / 2), strap([[x, -.0085, z + .012], [x, -.0085, z - .006], [x, -.080, z - .010], [x, -.084, z - .036]], .020, [1, 0, 0]), strap([[x, -.0085, z + .010], [x, -.0170, z + .026], [x, -.0170, W / 2 - .012], [x, -.0125, W / 2 - .004]], .016, [1, 0, 0]), at(hexb(.0045, .005, n(14)), x, -.0825, z - .026, 0, 0, Math.PI / 2)); } Z.push(at(rb(L * .62, .0020, .018, .0006), 0, -.0182, .012), at(rb(L * .62, .0020, .014, .0006), 0, -.0820, -W / 2 - .026)); A('dme', 'k_zinc', merge(Z)); A('dme', 'k_rubber', merge(B)); }
  loom(add, n, low, A);
}

/* ================= loom ================= */
const J = [1.415, 1.350, 1.262, 1.190];
export const WIRES = {
  trunk: { r: .0115, pts: [[1.440, .742, -.222], [1.330, .748, -.218], [1.180, .748, -.222], [1.060, .742, -.252], [.965, .735, -.262]] },
  front: { r: .0095, pts: [[1.400, .744, -.230], [1.520, .744, -.216], [1.640, .740, -.205], [1.716, .720, -.150], [1.736, .690, -.060], [1.744, .655, .034], [1.738, .598, .080]] },
  coils: { r: .0070, pts: [[1.360, .747, -.229], [1.352, .762, -.190], [1.350, .780, -.150]] },
  coils2: { r: .0070, pts: [[1.220, .747, -.231], [1.212, .762, -.190], [1.210, .780, -.150]] },
  throttle: { r: .0045, pts: [[1.640, .740, -.205], [1.690, .738, -.226], [1.704, .712, -.230], [1.704, .700, -.230]] },
};
function loom(add, n, low, A) {
  const L = [], T = [], P = [], K = [], C = []; const W = Object.fromEntries(Object.entries(WIRES).map(([k, w]) => [k, { ...w, c: route(w.pts, .030, low ? .4 : 1) }]));
  const V = (c, r) => { const g = pipe(c, r, { rad: low ? 7 : n(14), uv: 1 }), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setY(i, u.getY(i) * 330); return g; };
  for (const w of Object.values(W)) L.push(V(w.c, w.r));
  for (let i = 0; i < 6; i++) { const a = dmePort(i), up = [0, .995, -.0998], x = a[0], big = [.0074, .0060, .0060, .0066, .0054, .0070][i]; // plug, lever, cover, then a short conduit into the trunk
    const body = merge([at(rb(.0270, .0225, .0300, .0020), PX(i), .0010, DME.W / 2 + .0290), at(rb(.0285, .0245, .0060, .0015), PX(i), .0010, DME.W / 2 + .0330), at(rb(.0230, .0190, .0130, .0030), PX(i), .0010, DME.W / 2 + .0490), ...[1, -1].map(s => at(rb(.0014, .0060, .0200, .0005), PX(i) + s * .0142, .0060, DME.W / 2 + .0390))]); P.push(body.clone().applyMatrix4(M0));
    K.push(merge([at(rb(.0290, .0036, .0060, .0010), PX(i), .0155, DME.W / 2 + .0410), ...[1, -1].map(s => at(rb(.0018, .0170, .0050, .0008), PX(i) + s * .0150, .0080, DME.W / 2 + .0400))]).applyMatrix4(M0));
    const s = put([PX(i), .0010, DME.W / 2 + .0530]), e = put([PX(i), .0010, DME.W / 2 + .0660]), k = (i < 3 ? -1 : 1) * .040, c = route([s, e, [x + k * .4, .746, -.226], [x + k * 1.3, .747, -.220]], .018, low ? .4 : 1); L.push(V(c, big)); C.push(on(latheX([[big * 1.02, -.0030], [big * 1.32, -.0030], [big * 1.32, .0030], [big * 1.02, .0030]], n(18)), c, .0040)); }
  for (const [k, S] of [['trunk', [.028, .100, .175, .245]], ['front', [.030, .115, .235, .350]]]) for (const s of S) T.push(on(latheX([[W[k].r, -.012], [W[k].r * 1.10, -.011], [W[k].r * 1.12, 0], [W[k].r * 1.10, .011], [W[k].r, .012]], n(20)), W[k].c, s));
  { const w = W.trunk, c = w.c; C.push(on(latheX([[w.r, -.014], [w.r * 1.25, -.014], [w.r * 1.6, -.004], [.0230, -.003], [.0230, 0], [.0200, .0010], [.0200, .0040], [.0230, .005], [.0230, .008], [w.r * 1.5, .009], [w.r, .010]], n(30)), c, -.022)); } // bulkhead grommet
  const end = (k, w, h, l) => { const a = along(W[k].c, W[k].c.len), g = plug(w, h, l); P.push(seat(g.body.clone().translate(l * .9, 0, 0), a.p, a.t)); K.push(seat(g.lock.clone().translate(l * .9, 0, 0), a.p, a.t)); }; end('throttle', .0150, .0120, .0240);
  for (const k of ['coils', 'coils2']) C.push(on(latheX([[.0070, -.0100], [.0098, -.0090], [.0110, 0], [.0070, .0010]], n(20)), W[k].c, -.0010));
  for (const x of [1.300, 1.130]) { const w = W.trunk, i = w.c.S.find((s, j) => w.c.P[j].x <= x) ?? .1; C.push(on(merge([latheX([[w.r * 1.0, -.0030], [w.r * 1.20, -.0030], [w.r * 1.20, .0030], [w.r * 1.0, .0030]], n(20)), at(slab(.0050, .0060, .0070), 0, -w.r * 1.35, 0)]), w.c, i)); }
  add('dme-loom', 'k_loom', merge(L)); add('dme-loom', 'k_tape', merge(T)); add('dme-loom', 'k_poly', merge(P)); add('dme-loom', 'k_key', merge(K)); add('dme-loom', 'k_rubber', merge(C));
}
