// Exterior: samples the master surfaces once, then hands the grids to the nose, flank and tail builders.
import { Grid, Builder, mirrorZ, range } from '../kernel.js';
import { UE, wrap, arcOf, uAtX, dWrap, DIM, archRing, RING, setInset, setLid, insetR } from './shape.js';
import { badges } from './badges.js';
import { buildFront, aFront, aRear } from './front.js';
import { buildSides } from './sides.js';
import { buildRear } from './rear.js';
export { DIM };
export function buildBody(q = 1) {
  const out = [], step = .0052 / q, add = (part, mat, geo, o = {}) => { if (geo && geo.attributes.position?.count) out.push({ part, mat, geo, ...o }); };
  const side = (part, mat, geo, o = {}) => { add(part + '.R', mat, geo, o); add(part + '.L', mat, mirrorZ(geo), o); };
  const uF1 = uAtX(1.02), uM1 = uAtX(-1.72), smp = (a, b, s) => wrap.sampleU(6, s, a, b), vs = [...wrap.sampleV(3, .0050 / q, 0, 11), ...wrap.sampleV(3, .0050 / q, 11, 12).slice(1)];
  const mk = us => new Grid(us, vs, (u, v, o) => wrap.eval(u, v, o), { flip: true, arc: arcOf, mu0: us[0] === 0, mu1: us[us.length - 1] === UE }).displace(dWrap);
  const uf = smp(0, uF1, .0050 / q), um = smp(uF1, uM1, .0100 / q), ur = smp(uM1, UE, .0044 / q);
  // neighbouring grids overlap by one sample so their normals agree at the join
  const gF = mk([...uf, um[1]]), gM = mk([uf[uf.length - 2], ...um, ur[1]]), gR = (() => { setLid(1); const g = mk([um[um.length - 2], ...ur]); setLid(0); return g; })(), half = i => { setInset(i); setLid(-1); const g = mk([um[um.length - 2], ...ur]); setInset(0); setLid(0); return g; }, IR = p => p.y < .70 && p.a > 5.02 ? insetR(p.a, p.y) : -1;
  // the tail's big crease is an exact cut between two skins
  const gRo = half(-1), gRi = half(1);
  const ring = (cx, cy, R) => { const d = archRing(cx, cy, R), g = new Grid(d.us, d.vs, d.fn, { flip: true }); if (g.N[((g.nu >> 1) * g.nv + 4) * 3 + 2] < 0) { g.flip = false; g.normals(); } return g.displace(dWrap); }, rgF = ring(DIM.xf, DIM.rf, DIM.arcF), rgR = ring(DIM.xr, DIM.rr, DIM.arcR);
  const off = p => Math.min(-aFront(p), -aRear(p)) - RING + .0008;
  /* cut one panel out of several grids, handing the wheel-arch bands to the polar rings */
  const pan = (B, grids, reg, o) => { const lim = p => { const a = off(p); return a < -.02 ? a : Math.min(a, reg(p)); }; for (const g of grids) if (g === gR) B.trim(gRo, p => { const a = -IR(p); return a < -.02 ? a : Math.min(a, lim(p)); }, o).trim(gRi, p => { const a = IR(p); return a < -.02 ? a : Math.min(a, lim(p)); }, o); else B.trim(g, lim, o); return B.trim(rgF, reg, o).trim(rgR, reg, o); };
  const trim = (g, r, o) => new Builder().trim(g, r, o), sym2 = (g, r, o) => trim(g, r, o).mirror().geo();
  const ctx = { add, side, q, step, gF, gM, gR, trim, sym2, badges, out, pan, off, rgF, rgR };
  buildFront(ctx); buildSides(ctx); buildRear(ctx);
  return out;
}
