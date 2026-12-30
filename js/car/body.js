// Exterior: every panel is cut from a handful of master surfaces, so highlights run unbroken across shut lines.
import * as THREE from 'three';
import { Net, Grid, Builder, curve, poly, spl, rpoly, rightOf, above, fill, range, lerp, clamp, sstep, TAU, both, merge, at, box, cyl, cylX, cylZ, latheX, sph, torus, tube, ribbon, oval, extrude, rod, mirrorZ } from '../kernel.js';

export const DIM = { xf: 1.4285, xr: -1.4285, rf: .3385, rr: .3395, tf: .809, tr: .8025, arcF: .374, arcR: .378 };
const GAP = .0019; // half shut line

/* ================= master surface 1: side wrap (nose -> flank -> tail) ================= */
const COL = [ // x, z, dx, dz
  [2.262, 0, 1, 0], [2.257, .17, 1, .03], [2.238, .34, .985, .12], [2.206, .50, .95, .3], [2.128, .667, .82, .57], [1.985, .807, .58, .81], [1.805, .881, .28, .96], [1.60, .914, .06, 1],
  [1.40, .928, 0, 1], [1.20, .920, 0, 1], [1.00, .898, 0, 1], [.75, .884, 0, 1], [.40, .880, 0, 1], [0, .880, 0, 1], [-.40, .882, 0, 1], [-.75, .889, 0, 1], [-1.02, .910, 0, 1], [-1.25, .934, 0, 1],
  [-1.45, .944, 0, 1], [-1.65, .940, -.02, 1], [-1.90, .915, -.1, 1], [-2.13, .862, -.36, .93], [-2.30, .765, -.74, .68], [-2.395, .625, -.93, .36], [-2.446, .44, -.99, .13], [-2.468, .22, -1, .03], [-2.473, 0, -1, 0]];
const PRO = { // column: [outward offset, height] x 11 rows
  0: [-.10, .165, -.015, .19, .004, .27, .008, .40, .006, .52, -.006, .62, -.024, .70, -.052, .757, -.092, .80, -.142, .829, -.20, .848],
  3: [-.10, .165, -.012, .19, .006, .28, .008, .40, .004, .52, -.008, .62, -.026, .70, -.054, .762, -.096, .808, -.15, .838, -.21, .858],
  5: [-.08, .17, -.002, .20, .010, .29, .010, .41, .004, .53, -.006, .63, -.022, .71, -.05, .778, -.098, .824, -.158, .852, -.225, .872],
  6: [-.07, .172, .002, .205, .012, .30, .014, .42, .012, .545, .006, .65, -.010, .735, -.038, .80, -.086, .846, -.146, .874, -.212, .89],
  8: [-.05, .175, .004, .21, .012, .32, .018, .44, .022, .56, .022, .67, .013, .757, -.010, .823, -.056, .872, -.118, .90, -.186, .915],
  10: [-.055, .175, .0, .205, -.004, .31, -.004, .43, .006, .56, .012, .68, .008, .78, -.006, .845, -.036, .90, -.082, .938, -.138, .957],
  13: [-.06, .175, -.004, .20, -.016, .30, -.020, .42, .000, .56, .015, .69, .017, .79, .002, .846, -.020, .902, -.050, .952, -.086, .972],
  16: [-.06, .175, -.004, .205, -.006, .31, -.004, .43, .007, .56, .013, .69, .009, .79, -.006, .856, -.032, .918, -.070, .968, -.112, .992],
  18: [-.05, .175, .002, .21, .008, .33, .014, .46, .018, .58, .018, .69, .008, .785, -.017, .867, -.058, .938, -.114, .988, -.172, 1.016],
  21: [-.07, .19, -.008, .22, .004, .33, .008, .45, .008, .57, .000, .68, -.013, .78, -.035, .868, -.070, .942, -.118, .992, -.176, 1.018],
  23: [-.09, .195, -.006, .225, .012, .33, .022, .45, .020, .56, -.004, .65, -.030, .74, -.042, .83, -.052, .925, -.078, .996, -.125, 1.028],
  26: [-.10, .20, -.004, .23, .018, .33, .034, .45, .032, .555, -.002, .635, -.036, .72, -.046, .82, -.048, .925, -.066, 1.005, -.108, 1.040],
};
const keys = Object.keys(PRO).map(Number).sort((a, b) => a - b);
const rows = Array.from({ length: 22 }, (_, k) => curve(keys, keys.map(c => PRO[c][k])));
const sideNet = new Net(COL.map(([x, z, dx, dz], c) => { const l = Math.hypot(dx, dz); return Array.from({ length: 11 }, (_, r) => { const d = rows[r * 2](c), y = rows[r * 2 + 1](c); return [x + dx / l * d, y, z + dz / l * d]; }); }), { u0: 'mirror', u1: 'mirror' });

// running length along the waist: drawing coordinate `a`
const AN = 1600, AL = [0]; { let p = sideNet.eval(0, 5).slice(); for (let i = 1; i <= AN; i++) { const q = sideNet.eval(26 * i / AN, 5).slice(); AL.push(AL[i - 1] + Math.hypot(q[0] - p[0], q[2] - p[2])); p = q; } }
const LEN = AL[AN], arcOf = u => { const t = clamp(u / 26) * AN, i = Math.min(AN - 1, t | 0); return lerp(AL[i], AL[i + 1], t - i); };
const uAtX = (x, v = 5) => { let a = 0, b = 26; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; sideNet.eval(m, v)[0] > x ? a = m : b = m; } return (a + b) / 2; };
const uAtZf = (z, v = 5) => { let a = 0, b = 8; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; sideNet.eval(m, v)[2] < z ? a = m : b = m; } return (a + b) / 2; };
const uAtZr = (z, v = 5) => { let a = 18, b = 26; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; sideNet.eval(m, v)[2] > z ? a = m : b = m; } return (a + b) / 2; };
const aX = x => arcOf(uAtX(x)), aF = z => arcOf(uAtZf(z)), aR = z => arcOf(uAtZr(z));

// sculpting added on top of the net: character lines, arch lips
const creaseY = curve([-2.2, -1.5, -.8, .4, 1.3], [.905, .893, .868, .842, .832]);
const lowY = curve([-1.05, -.6, 0, .7, .95], [.545, .47, .405, .345, .335]);
function sideFn(u, v, o) {
  sideNet.eval(u, v, o); const [x, y, z] = o;
  if (z > .5 && x < 1.75 && x > -2.25) {
    const f = sstep(1.7, 1.1, x) * sstep(-2.22, -1.9, x), t = y - creaseY(x);           // shoulder crease, scooped above
    o[2] -= f * (.0085 * Math.exp(-(((t - .022) / .02) ** 2)) - .002 * Math.exp(-(((t + .012) / .018) ** 2)));
    const g = sstep(1.0, .75, x) * sstep(-1.08, -.85, x), s = y - lowY(x);               // rising lower crease
    o[2] += g * (.007 * Math.exp(-(((s) / .03) ** 2)) * (s > 0 ? 1 : Math.exp(s * 25)));
    for (const [cx, cy, R] of [[DIM.xf, DIM.rf, DIM.arcF], [DIM.xr, DIM.rr, DIM.arcR]]) { // rolled wheel-arch lips
      const r = Math.hypot(x - cx, y - cy) - R; if (r > -.03 && r < .12 && y > .2) o[2] += .006 * Math.exp(-((r / .022) ** 2)) - .004 * Math.exp(-(((r - .055) / .03) ** 2));
    }
  }
  return o;
}

/* ================= master surface 2: greenhouse ================= */
const GH = [
  [1.02, .93, .80, .99, .945, .79, .965, .957, .78, .945, .968, .77, .94, .98, .755, .96, .988, .725, 1.02, .992, .60, 1.085, .995, .32, 1.11, .997, 0],
  [.78, .93, .80, .76, .985, .785, .74, 1.04, .765, .72, 1.09, .745, .70, 1.125, .722, .715, 1.146, .69, .775, 1.163, .56, .83, 1.177, .30, .85, 1.181, 0],
  [.54, .93, .80, .52, 1.02, .78, .495, 1.11, .745, .47, 1.197, .705, .45, 1.252, .67, .46, 1.277, .635, .51, 1.292, .51, .555, 1.302, .28, .575, 1.305, 0],
  [.30, .93, .80, .28, 1.04, .775, .255, 1.16, .728, .225, 1.272, .67, .205, 1.338, .622, .21, 1.365, .585, .245, 1.379, .47, .28, 1.391, .26, .295, 1.394, 0],
  [.02, .93, .80, .01, 1.05, .772, 0, 1.18, .718, -.01, 1.302, .65, -.015, 1.370, .595, -.01, 1.398, .55, 0, 1.415, .43, .01, 1.428, .23, .015, 1.432, 0],
  [-.32, .93, .80, -.32, 1.055, .772, -.32, 1.185, .716, -.32, 1.311, .645, -.32, 1.378, .588, -.32, 1.405, .54, -.32, 1.422, .42, -.32, 1.434, .22, -.32, 1.438, 0],
  [-.66, .93, .80, -.66, 1.055, .772, -.66, 1.18, .714, -.66, 1.296, .642, -.66, 1.361, .585, -.66, 1.388, .54, -.66, 1.406, .42, -.66, 1.419, .22, -.66, 1.423, 0],
  [-1.0, .93, .80, -.99, 1.05, .775, -.98, 1.16, .72, -.97, 1.26, .655, -.965, 1.32, .602, -.97, 1.347, .56, -.985, 1.366, .44, -1.0, 1.379, .23, -1.005, 1.383, 0],
  [-1.32, .94, .82, -1.30, 1.02, .785, -1.275, 1.10, .735, -1.25, 1.172, .68, -1.235, 1.217, .635, -1.24, 1.243, .598, -1.265, 1.263, .48, -1.29, 1.275, .25, -1.30, 1.278, 0],
  [-1.62, .95, .83, -1.58, 1.00, .79, -1.54, 1.042, .75, -1.51, 1.08, .71, -1.495, 1.107, .675, -1.50, 1.126, .64, -1.53, 1.144, .52, -1.56, 1.158, .27, -1.575, 1.163, 0],
  [-1.95, .95, .83, -1.87, .99, .79, -1.80, 1.015, .76, -1.76, 1.03, .73, -1.735, 1.04, .70, -1.735, 1.048, .67, -1.755, 1.055, .54, -1.775, 1.062, .28, -1.78, 1.065, 0]]
  .map(c => Array.from({ length: 9 }, (_, r) => c.slice(r * 3, r * 3 + 3)));
const ghNet = new Net(GH, { v1: 'mirror' });
function ghFn(u, v, o) {
  ghNet.eval(u, v, o);
  if (u > 2.8 && u < 7.3 && v > 5) { const f = sstep(2.9, 3.4, u) * sstep(7.2, 6.6, u), z = o[2]; o[1] += f * (.0075 * Math.exp(-(((z - .335) / .035) ** 2)) - .004 * Math.exp(-((z / .24) ** 2))); } // twin roof bows
  return o;
}

/* ================= fill surfaces: hood, deck + quarter foot ================= */
const sym = l => l.concat(l.filter(p => p[2] > .004).map(p => [p[0], p[1], -p[2], p[3]]));
const S = (u, v) => sideFn(u, v, [0, 0, 0]);
const G = (u, v) => ghNet.eval(u, v, [0, 0, 0]);
let hoodFn, deckFn;
{
  const p = []; for (let u = 0; u <= 10.5; u += .5) for (const v of [9.1, 9.6, 10]) p.push(S(u, v));
  for (const [x, y] of [[2.0, .871], [1.9, .889], [1.75, .912], [1.55, .938], [1.35, .961], [1.15, .982], [.95, 1.0]]) { p.push([x, y, 0]); if (x < 1.95) p.push([x - .02, y - .0055, .30]); }
  p.push([.86, .985, .7], [.86, 1.0, .35]);
  const f = fill(sym(p));
  const ridge = curve([.95, 1.3, 1.7, 2.02], [.56, .50, .405, .315]);
  hoodFn = (x, z) => {
    const a = Math.abs(z), r = ridge(x), t = a - r, w = sstep(2.13, 1.85, x);
    let y = f(x, z) + w * (.0105 * sstep(.045, -.03, t) - .0045 * Math.exp(-(((t - .05) / .035) ** 2)));
    // sunken "vents" in the centre dome
    const sx = sstep(1.98, 1.86, x) * sstep(1.40, 1.72, x), e = Math.abs(a - .185 - (1.9 - x) * .12) - .085; y -= .009 * sx * sstep(.03, -.02, e);
    return y;
  };
}
const vh = curve([7, 7.4, 8, 8.6, 9.2, 9.6, 10], [.62, .66, .95, 1.75, 2.75, 3.4, 4.3]); // greenhouse/quarter hand-over
const LID = .647; // trunk shut line half width
// upper edge of the side wrap as x -> point + upward tangent
const topAt = x => { const u = uAtX(x, 10), p = S(u, 10), q = S(u, 9.7), l = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); return { p, t: [(p[0] - q[0]) / l, (p[1] - q[1]) / l, (p[2] - q[2]) / l] }; };
let xEnd; { let a = -2.45, b = -1.9; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; topAt(m).p[2] > LID + .004 ? b = m : a = m; } xEnd = b; }
const deckEdgeY = curve([-2.42, -2.28, -2.1, -1.9, -1.74, -1.6], [1.032, 1.037, 1.043, 1.0475, 1.050, 1.052]);
{
  const p = []; for (let u = 23.4; u <= 26; u += .4) p.push([...S(u, 10), 1e-5]);
  for (let x = -2.24; x < -1.6; x += .08) p.push([x, deckEdgeY(x), LID, 1e-5], [x, deckEdgeY(x) + .006, LID - .09, 1e-5]);
  for (const [x, y] of [[-1.6, 1.070], [-1.75, 1.069], [-1.9, 1.067], [-2.05, 1.064], [-2.2, 1.058], [-2.29, 1.052]]) p.push([x, y, 0, 1e-5], [x, y - .003, .3, 1e-5]);
  deckFn = fill(sym(p));
}
// inner edge of the quarter patch: up the C-pillar foot, then back along the trunk seam
const inner0 = (() => {
  const pts = []; for (let u = 7.05; u <= 10; u += .05) { const p = G(u, vh(u)), q = G(u, vh(u) + .12), l = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); pts.push([...p, (q[0] - p[0]) / l, (q[1] - p[1]) / l, (q[2] - p[2]) / l]); }
  for (let x = pts[pts.length - 1][0] - .10; x > xEnd; x -= .03) pts.push([x, deckEdgeY(x), LID, 0, .09, -.995]);
  pts.push([xEnd, deckEdgeY(xEnd), LID, 0, .2, -.98]); pts.reverse();
  const X = pts.map(p => p[0]); return [1, 2, 3, 4, 5].map(k => curve(X, pts.map(p => p[k])));
})();
function quarterFn(x, t, o) {
  const a = topAt(x), k = inner0.map(f => f(x)), q = [x, k[0], k[1]], L = Math.hypot(a.p[1] - q[1], a.p[2] - q[2]) * 1.05;
  const t2 = t * t, t3 = t2 * t, h0 = 2 * t3 - 3 * t2 + 1, h1 = t3 - 2 * t2 + t, h2 = -2 * t3 + 3 * t2, h3 = t3 - t2;
  o[0] = x; for (const [i, d] of [[1, 3], [2, 4]]) o[i] = h0 * a.p[i] + h1 * a.t[i] * L + h2 * q[i] + h3 * k[d] * L; return o;
}

/* ================= panel outlines ================= */
const sFD = rightOf([.17, .45, .65, .85, 1.0], [.79, .812, .836, .85, .846]);                                  // fender | front door
const sDD = rightOf([.17, .5, .75, 1.0], [-.238, -.226, -.212, -.206]);                                        // door | door
const sDQ = rightOf([.17, .36, .46, .56, .66, .76, .88, 1.02], [-.885, -.915, -.965, -1.03, -1.075, -1.10, -1.108, -1.09]); // rear door | quarter
const sBF = above([1.6, 1.765, 1.86, 1.93, 2.0], [.45, .52, .655, .725, .76]);                                 // bumper | fender
const sRB = above([-2.5, -2.20, -2.15, -1.95, -1.76, -1.6], [.84, .82, .765, .665, .565, .50]);                            // rear bumper | quarter
const arch = (cx, cy, R) => p => { const r = R - Math.hypot(p.x - cx, p.y - cy), b = p.y < cy ? R - Math.abs(p.x - cx) : -1; return Math.max(r, b); };
const aFront = arch(DIM.xf, DIM.rf, DIM.arcF), aRear = arch(DIM.xr, DIM.rr, DIM.arcR);
const hoodSeam = (() => { const A = [[0, .800], [aF(.3), .797], [aF(.45), .789], [aF(.62), .806], [aX(1.98), .826], [aX(1.80), .838], [aX(1.6), .868], [aX(1.4), .896], [aX(1.2), .922], [aX(1.0), .945], [aX(.85), .958]]; return above(A.map(q => q[0]), A.map(q => q[1])); })();
const lamp = poly(rpoly([[aF(.378), .712, .008], [aF(.415), .737, .02], [aF(.60), .779, .05], [aF(.76), .803, .04], [aX(1.90), .812, .03], [aX(1.80), .815, .006], [aX(1.88), .765, .03], [aX(1.965), .728, .04], [aF(.74), .701, .05], [aF(.56), .683, .04], [aF(.42), .680, .012]], .02));
const kidPts = rpoly([[.024, .766, .012], [.05, .781, .02], [.205, .776, .045], [.292, .738, .05], [.334, .615, .05], [.326, .515, .05], [.262, .375, .035], [.225, .352, .02], [.05, .352, .02], [.027, .372, .012]], .02);
const kidney = poly(kidPts);
const intake = poly(rpoly([[aF(.348), .520, .02], [aF(.62), .540, .012], [aF(.705), .550, .008], [aF(.645), .362, .03], [aF(.59), .322, .025], [aF(.292), .318, .02], [aF(.287), .345, .012]], .02));
const slit = poly(rpoly([[aX(1.925), .615, .006], [aX(1.885), .60, .02], [aX(1.868), .48, .05], [aX(1.878), .30, .008], [aX(1.905), .30, .01], [aX(1.905), .46, .05]], .02));
const lip = p => .248 - p.y + (p.a > aF(.62) ? .03 * sstep(aF(.62), aX(1.9), p.a) : 0);                         // black splitter zone
const tLamp = poly(rpoly([[aR(.322), .782, .012], [aR(.345), .872, .012], [aR(.60), .897, .1], [aX(-2.24), .915, .05], [aX(-2.10), .905, .006], [aX(-2.155), .83, .03], [aX(-2.19), .772, .03], [aR(.70), .762, .08], [aR(.45), .760, .06], [aR(.35), .762, .012]], .02));
const trunkCut = poly(rpoly([[-.1, 1.3], [.647, 1.3], [.647, .92, .1], [.628, .80, .1], [.572, .69, .06], [.505, .608, .05], [-.1, .598]], .03));
const diff = poly(rpoly([[-.1, .392], [.615, .392, .02], [.70, .345, .02], [.715, .292, .015], [aX(-1.70) > 0 ? 1.2 : 1.2, .29, .01], [1.2, .10], [-.1, .10]], .01));
const refl = poly(rpoly([[aX(-2.155), .515, .004], [aX(-2.135), .515, .004], [aX(-2.112), .31, .004], [aX(-2.135), .31, .004]], .004));
const gill = poly(rpoly([[1.082, .800, .012], [.945, .812, .012], [.930, .792, .01], [.968, .665, .06], [.952, .52, .06], [.912, .425, .008], [.932, .415, .008], [.992, .50, .06], [1.018, .62, .06], [1.05, .72, .05]], .01));
const DLO = [[.868, .966], [.64, 1.118], [.42, 1.226], [.20, 1.305], [0, 1.334], [-.32, 1.343], [-.60, 1.330], [-.84, 1.292], [-1.06, 1.205], [-1.245, 1.098], [-1.285, 1.062], [-1.262, 1.040], [-1.16, 1.012], [-.9, .998], [-.2, .984], [.4, .972]];
const dloPoly = spl(DLO, 6), dlo = poly(dloPoly);

/* ================= build ================= */
export function buildBody(q = 1) {
  const out = [], step = .0088 / q, add = (part, mat, geo, o = {}) => out.push({ part, mat, geo, ...o });
  const side = (part, mat, geo, o = {}) => { add(part + '.R', mat, geo, o); add(part + '.L', mat, mirrorZ(geo), o); };
  const vs = sideNet.sampleV(12, step * .82), vsF = sideNet.sampleV(2, step * .62);
  const uAll = sideNet.sampleU(5, step), uF = sideNet.sampleU(5, step * .62, 0, 7.6), uM = uAll.filter(u => u > 7), uR = sideNet.sampleU(5, step * .75, 18.6, 26);
  const mk = (us, vv, fn = sideFn) => new Grid(us, vv, fn, { flip: true, arc: arcOf, mu0: us[0] === 0, mu1: us[us.length - 1] === 26 });
  const gF = mk(uF, vsF), gM = mk(uM.filter(u => u < 20.6), vs), gR = mk(uR, vsF);
  const trim = (g, region, o) => new Builder().trim(g, region, o);
  const sym2 = (g, region, o) => trim(g, region, o).mirror().geo();

  /* ---- front bumper ---- */
  const bumper = p => Math.min(-sBF(p.x, p.y) - GAP + (p.x > 2.02 ? 9 : 0), -hoodSeam(p.a, p.y) - GAP, -aFront(p));
  add('front-bumper', 'paint', sym2(gF, p => Math.min(bumper(p), -lamp(p.a, p.y) - .003, -kidney(p.z, p.y) - .001, -intake(p.a, p.y), -slit(p.a, p.y), -lip(p) - .001), { flange: .03 }));
  add('splitter', 'satin', sym2(gF, p => Math.min(bumper(p), lip(p) - .001), { flange: .02, border: [0, 0, 1, 0] }));
  { // blade under the bumper
    const pts = [], n = []; for (let u = -6.6; u <= 6.61; u += .3) { const s = S(Math.abs(u), 1.15), z = Math.sign(u) * s[2]; pts.push([s[0] - .006, .181, u === 0 ? 0 : z]); n.push([0, 1, 0]); }
    add('splitter', 'satin', ribbon(pts, [0, 1, 0], [[-.008, -.05], [-.008, .022], [-.002, .028], [.006, .022], [.008, -.05]]));
  }
  /* ---- kidneys: frameless rims, twin horizontal slats ---- */
  const slat = y => { const t = ((y - .372) / .0655) % 1; return (.17 - Math.abs(t - .28)) * .0655; };
  add('kidneys', 'gloss', sym2(gF, p => Math.min(kidney(p.z, p.y) - .0015, .013 - kidney(p.z, p.y)), { offset: .001, flange: .05 }));
  add('kidneys', 'gloss', sym2(gF, p => Math.min(kidney(p.z, p.y) - .008, slat(p.y)), { offset: -.020, flange: .03, round: .6 }));
  add('kidneys', 'black', sym2(gF, p => kidney(p.z, p.y) - .003, { offset: -.068, flange: .004 }));
  add('kidneys', 'black', merge([.09, .17, .25].flatMap(z => [z, -z]).map(z => at(box(.05, .36, .006, .002), 2.20, .565, z))));
  /* ---- lower intakes, honeycomb ---- */
  const hex = (x, y) => { const s = .0265, h = s * .866, r = Math.round(y / h); const ox = (r & 1) ? s / 2 : 0; let best = 1e9; for (let k = -1; k <= 1; k++) { const rr = r + k, o2 = (rr & 1) ? s / 2 : 0, cx = Math.round((x - o2) / s) * s + o2, cy = rr * h; const dx = Math.abs(x - cx), dy = Math.abs(y - cy); best = Math.min(best, Math.max(dx, dx * .5 + dy * .866)); } return best - s * .5 + .0032; };
  const fine = new Grid(sideNet.sampleU(5, .0036 / Math.min(q, 1.1), uAtZf(.27), uAtZf(.70)), sideNet.sampleV(3, .0036 / Math.min(q, 1.1), 2, 4.6), sideFn, { flip: true, arc: arcOf });
  add('front-bumper', 'black', sym2(fine, p => Math.min(intake(p.a, p.y) + .004, hex(p.a, p.y)), { offset: -.028, flange: .006, round: .3 }));
  add('front-bumper', 'void', sym2(gF, p => intake(p.a, p.y) + .012, { offset: -.075, flange: 0 }));
  add('front-bumper', 'void', sym2(gF, p => slit(p.a, p.y) + .012, { offset: -.05, flange: 0 }));
  /* ---- headlights ---- */
  const lampR = (r, o) => trim(gF, r, o).geo();
  side('headlight', 'lens', lampR(p => lamp(p.a, p.y) - .0006, { offset: -.0006, flange: .004 }));
  side('headlight', 'black', lampR(p => lamp(p.a, p.y) + .004, { offset: -.052, flange: .002 }));
  side('headlight', 'gloss', lampR(p => { const d = lamp(p.a, p.y); return Math.min(d + .002, .007 - d); }, { offset: -.006, flange: .046 }));
  const drl = (a0, y0, a1, y1, a2, y2, w) => { const seg = (ax, ay, bx, by, x, y) => { const ex = bx - ax, ey = by - ay, t = clamp(((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey)); return Math.hypot(x - ax - ex * t, y - ay - ey * t); }; return (x, y) => w - Math.min(seg(a0, y0, a1, y1, x, y), seg(a1, y1, a2, y2, x, y)); };
  const d1 = drl(aF(.512), .748, aF(.545), .716, aF(.518), .694, .0052), d2 = drl(aF(.690), .782, aF(.728), .744, aF(.694), .710, .0052);
  const fineL = new Grid(sideNet.sampleU(5, .0032, uAtZf(.40), uAtX(1.80)), sideNet.sampleV(5, .0032, 4.6, 8), sideFn, { flip: true, arc: arcOf });
  side('headlight', 'drl', trim(fineL, p => Math.min(Math.max(d1(p.a, p.y), d2(p.a, p.y)), lamp(p.a, p.y) - .006), { offset: -.020, flange: .008 }).geo());
  side('headlight', 'blueaccent', trim(fineL, p => Math.min(.0022 - Math.abs(p.y - .6965 - (p.a - aF(.55)) * .075), lamp(p.a, p.y) - .008, p.a - aF(.545), aX(1.93) - p.a), { offset: -.026, flange: .004 }).geo());
  for (const z of [.590, .770]) { const u = uAtZf(z), s = S(u, 6.35), k = z > .7 ? .82 : 1; const c = [s[0] - .050, .732 + (z - .59) * .17, s[2] - (z > .7 ? .035 : .012)];
    const ry = -(z > .7 ? .55 : .25);
    side('headlight', 'chrome', at(latheX([[.024, 0], [.030, .004], [.031, .020], [.027, .022], [.026, .006]], 40), ...c, 0, ry, 0, k)); side('headlight', 'optic', at(sph(.0245, 28, 18), c[0] + .002, c[1], c[2], 0, ry, 0, [k * .55, k, k])); }

  /* ---- hood ---- */
  const edge = []; for (let u = 0; u <= 11.4; u += .08) { const s = S(u, 10); edge.push([s[0], s[2]]); }
  const cowl = curve([0, .3, .55, .72, .9], [1.150, 1.125, 1.065, 1.0, .93]);
  const hoodPoly = poly([...edge, [.6, .7], [.6, -.2], [edge[0][0], -.2]]);
  const gx = range(.90, 2.10, step), gz = range(0, .84, step), gH = new Grid(gx, gz, (x, z, o) => { o[0] = x; o[1] = hoodFn(x, z); o[2] = z; }, { flip: true });
  gH.mu0 = false; for (let i = 0; i < gH.nu; i++) { const k = i * gH.nv * 3; const l = Math.hypot(gH.N[k], gH.N[k + 1]); gH.N[k] /= l; gH.N[k + 1] /= l; gH.N[k + 2] = 0; }
  const hoodTop = p => Math.min(hoodPoly(p.x, p.z), p.x - cowl(p.z) - GAP);
  const hoodB = new Builder().trim(gH, hoodTop, { flange: .02 });
  const hr = p => Math.min(hoodSeam(p.a, p.y) - GAP, p.x - cowl(p.z) - GAP);
  hoodB.trim(gF, hr, { flange: .022 }).trim(gM, p => Math.min(hr(p), p.x - .5), { flange: .022 });
  add('hood', 'paint', hoodB.mirror().geo());
  /* roundel sits on the nose */
  { const s = S(0, 7.72), t = S(0, 7.9), b = S(0, 7.5), ang = Math.atan2(t[1] - b[1], t[0] - b[0]); add('hood', 'roundel', at(new THREE.CircleGeometry(.041, 48).rotateY(Math.PI / 2), s[0] - .010, .8265, 0, 0, 0, 0), { roundel: [s[0], s[1], ang] }); }

  /* ---- fenders ---- */
  const fenderR = p => Math.min(sFD(p.x, p.y) - GAP, -hoodSeam(p.a, p.y) - GAP, -aFront(p), p.x > 1.72 ? sBF(p.x, p.y) - GAP : 9, 2.02 - p.x, -lamp(p.a, p.y) - .003, p.y - .262);
  const fe = new Builder().trim(gF, fenderR, { flange: .026 }).trim(gM, p => Math.min(fenderR(p), -gill(p.x, p.y)), { flange: .026 });
  side('fender', 'paint', fe.geo());
  side('gill', 'gloss', trim(gM, p => { const d = gill(p.x, p.y); return Math.min(d - .001, .008 - d); }, { offset: .0015, flange: .03 }).geo());
  side('gill', 'black', trim(gM, p => gill(p.x, p.y) + .003, { offset: -.024, flange: 0 }).geo());
  side('gill', 'gloss', trim(gM, p => Math.min(gill(p.x, p.y) - .004, Math.max(.0075 - Math.abs(p.y - .772 - (p.x - 1) * .10), .0075 - Math.abs(p.y - .700 - (p.x - 1) * .10))), { offset: -.004, flange: .02 }).geo());

  /* ---- doors ---- */
  const inDoor = p => Math.min(p.y - .288);
  const dF = p => Math.min(-sFD(p.x, p.y) - GAP, sDD(p.x, p.y) - GAP, inDoor(p)), dR = p => Math.min(-sDD(p.x, p.y) - GAP, sDQ(p.x, p.y) - GAP, inDoor(p), -aRear(p) - .02);
  side('door-front', 'paint', trim(gM, dF, { flange: .03, border: [0, 0, 0, 1] }).geo());
  side('door-rear', 'paint', trim(gM, dR, { flange: .03, border: [0, 0, 0, 1] }).geo());
  side('door-front', 'black', trim(gM, p => Math.min(dF(p) - .012, .985 - p.y), { offset: -.075, flange: 0 }).geo());
  side('door-rear', 'black', trim(gM, p => Math.min(dR(p) - .012, .985 - p.y), { offset: -.075, flange: 0 }).geo());
  side('door-front', 'leather', ribbon([[.62, .60, .795], [.4, .625, .775], [.1, .64, .77], [-.12, .65, .775]], [0, 1, 0], oval(.028, .038, 14)));
  side('door-rear', 'leather', ribbon([[-.28, .64, .79], [-.5, .655, .775], [-.75, .67, .78]], [0, 1, 0], oval(.026, .036, 14)));
  side('door-front', 'trim', ribbon([[.74, .80, .803], [.4, .825, .798], [.0, .83, .798], [-.18, .83, .80]], [0, .1, 1], [[-.012, -.02], [-.012, .02], [-.004, .02], [-.004, -.02]]));
  /* handles */
  for (const [part, x0, y0] of [['door-front', -.075, .842], ['door-rear', -.90, .866]]) {
    const pt = (x, y) => { let v = 7; const u0 = uAtX(x, 7); for (let i = 0; i < 12; i++) { const s = S(u0, v); v += (y - s[1]) / .07; } return S(u0, v); };
    const L = .098, pts = [], bowl = []; for (let i = 0; i <= 16; i++) { const t = i / 8 - 1, s = pt(x0 + t * L, y0 + t * -.006); s[2] += .020 * Math.sqrt(Math.max(0, 1 - Math.abs(t) ** 5)) + .002; pts.push(s); }
    side(part, 'paint', ribbon(pts, [0, .12, 1], oval(.0085, .0125, 14)));
    const c = pt(x0 + .01, y0); side(part, 'paintdark', at(sph(.05, 32, 14), c[0] - .008, c[1], c[2] - .001, 0, 0, .02, [1.15, .58, .055]));
  }

  /* ---- sills + skirts ---- */
  const sill = p => Math.min(.284 - p.y, 1.02 - p.x, p.x + 1.06, p.y - .232);
  add('shell', 'paint', sym2(gM, p => Math.min(Math.max(sill(p), Math.min(-sBF(p.x, p.y), sFD(p.x, p.y) - GAP, .258 - p.y, p.y - .232)), -aFront(p), -aRear(p)), { flange: .02 }));
  { const pts = []; for (let x = 1.035; x >= -1.045; x -= .04) { const s = S(uAtX(x, 1), 1); const e = sstep(1.04, .9, x) * sstep(-1.05, -.85, x); pts.push([x, .206 - .012 * e, s[2] - .012 + .030 * e]); }
    side('skirt', 'satin', ribbon(pts, [0, 1, 0], [[.030, .02], [.030, -.012], [.012, -.018], [.002, -.045], [-.008, -.046], [-.012, -.02], [-.012, .05]])); }

  /* ---- greenhouse ---- */
  const gu = ghNet.sampleU(4.5, step), gv = ghNet.sampleV(5, step * .8), gG = new Grid(gu, gv, ghFn, { flip: true, mv1: true, sx: true });
  const wsV = curve([0, .4, 1, 3], [5.2, 5.12, 5.05, 5.1]);
  const M = .30, Mv = .115; // approx metres per control step
  const wsR = p => Math.min((p.v - wsV(p.u)) * Mv, (p.u - .12) * M, (2.93 - .10 * Math.pow(clamp((8 - p.v) / 3), 2) - p.u) * M);
  const rwR = p => Math.min((p.v - lerp(5.05, 5.22, clamp((p.u - 7) / 3))) * Mv, (p.u - 7.06 + .05 * Math.pow(clamp((8 - p.v) / 3), 2)) * M, (9.93 - p.u) * M);
  const roofR = p => Math.min((p.v - 5.08) * Mv, (p.u - 3.0 + .10 * Math.pow(clamp((8 - p.v) / 3), 2)) * M, (7.0 - .05 * Math.pow(clamp((8 - p.v) / 3), 2) - p.u) * M);
  add('windshield', 'glass', sym2(gG, p => wsR(p) - .0015, { flange: .005 }));
  add('windshield', 'frit', sym2(gG, p => Math.min(wsR(p) - .002, .024 + .02 * sstep(.6, .1, p.u) - wsR(p)), { offset: -.0052, flange: 0 }));
  add('rear-window', 'glass', sym2(gG, p => rwR(p) - .0015, { flange: .005 }));
  add('rear-window', 'frit', sym2(gG, p => Math.min(rwR(p) - .002, .026 - rwR(p)), { offset: -.0052, flange: 0 }));
  add('roof', 'carbon', sym2(gG, p => roofR(p) - GAP, { flange: .012 }));
  { // shark fin
    const f = extrude(spl([[-.085, 0], [-.05, .018], [.0, .052], [.03, .062], [.045, .045], [.052, 0]], 6), .03, { bevel: .013 }); add('roof', 'gloss', at(f, -.86, 1.402, 0, 0, Math.PI, 0)); add('roof', 'gloss', at(sph(.05, 24, 10), -.87, 1.4035, 0, 0, 0, 0, [1.7, .16, .62])); }
  const onSide = p => (4.75 - p.v) * Mv;
  const bp = rightOf([.95, 1.36], [-.165, -.205]), bp2 = rightOf([.95, 1.36], [-.268, -.258]), cp = rightOf([.95, 1.36], [-.985, -.945]);
  // rails, A- and C-pillars
  const wedge = above([-2, .75, .86, .95, 1.05], [.90, .90, .966, .985, 1.0]);
  add('shell', 'paint', sym2(gG, p => Math.min(Math.max(-dlo(p.x, p.y), (p.v - 3.85) * Mv) - .003, -Math.max(wsR(p), rwR(p), roofR(p)) - .0025, (p.v - (p.u > 7 ? vh(p.u) : -1)) * .1, p.v > 4.6 ? (p.u - .16) * .3 : 9, p.u < 7.05 ? Math.min(p.y - .995 + (p.x > .5 ? .06 : 0), wedge(p.x, p.y)) : 9), { flange: .012 }));
  const win = o => p => Math.min(dlo(p.x, p.y) - o, onSide(p));
  side('door-front', 'glassdark', trim(gG, p => Math.min(win(.006)(p), bp(p.x, p.y)), { offset: -.004, flange: .004 }).geo());
  side('door-rear', 'glassdark', trim(gG, p => Math.min(win(.006)(p), -bp2(p.x, p.y), cp(p.x, p.y) - .008), { offset: -.004, flange: .004 }).geo());
  side('door-rear', 'glassdark', trim(gG, p => Math.min(win(.006)(p), -cp(p.x, p.y) - .008), { offset: -.004, flange: .004 }).geo());
  side('door-front', 'gloss', trim(gG, p => Math.min(win(.004)(p), -bp(p.x, p.y), sDD(p.x, p.y) - .002 + .0), { offset: -.002, flange: .02 }).geo());
  side('door-rear', 'gloss', trim(gG, p => Math.min(win(.004)(p), Math.max(Math.min(bp2(p.x, p.y), -sDD(p.x, p.y) - .002), .008 - Math.abs(cp(p.x, p.y)))), { offset: -.002, flange: .02 }).geo());
  { // window surround (Shadowline)
    const solve = (x, y) => { let u = clamp(3.6 - x * 3, 0, 9.8), v = 3; for (let i = 0; i < 40; i++) { const o = ghNet.eval(u, v, []), du = ghNet.eval(u + .01, v, []), dv = ghNet.eval(u, v + .01, []); const a = (du[0] - o[0]) * 100, b = (dv[0] - o[0]) * 100, c = (du[1] - o[1]) * 100, d = (dv[1] - o[1]) * 100, ex = x - o[0], ey = y - o[1], D = a * d - b * c; if (Math.abs(D) < 1e-6) break; u = clamp(u + clamp((d * ex - b * ey) / D, -.5, .5), 0, 9.99); v = clamp(v + clamp((a * ey - c * ex) / D, -.5, .5), 0, 7.9); } return ghNet.eval(u, v, []); };
    const pts = dloPoly.filter((_, i) => i % 2 === 0).map(([x, y]) => solve(x, y)), n = pts.map(p => [0, .45, 1]);
    const pr = [[.0045, -.0035], [.0045, .0035], [-.010, .008], [-.010, -.008]], key = p => p[1] < S(uAtX(p[0], 10), 9.9)[1] + .035 && p[0] < .80 ? (p[0] > -.207 ? 'door-front' : 'door-rear') : 'shell', K = pts.map(key), N = pts.length; // the belt moulding swings with the doors
    let i0 = 0; while (K[i0] === K[(i0 + N - 1) % N]) i0++; for (let i = 0; i < N;) { const k = K[(i0 + i) % N], run = []; let j = i; while (j < N && K[(i0 + j) % N] === k) run.push(pts[(i0 + j++) % N]); if (k === 'shell') run.push(pts[(i0 + j) % N]), run.unshift(pts[(i0 + i + N - 1) % N]); if (run.length > 1) side(k, 'gloss', ribbon(run, run.map(() => [0, .45, 1]), pr)); i = j; } }
  side('shell', 'black', ribbon([[-.195, .27, .735], [-.205, .6, .755], [-.212, .93, .742], [-.225, 1.06, .712], [-.24, 1.185, .660], [-.25, 1.311, .590], [-.25, 1.375, .530]], [0, .1, 1], [[-.02, -.05], [-.02, .05], [.008, .038], [.008, -.038]])); // B-pillar
  // belt filler between glass and door skin
  side('door-front', 'black', beltFill(.86, -.20)); side('door-rear', 'black', beltFill(-.214, -1.09));
  function beltFill(x0, x1) { const a = [], n = []; for (let i = 0; i <= 30; i++) { const x = lerp(x0, x1, i / 30), s = S(uAtX(x, 10), 9.9); a.push([x, s[1] + .002, s[2] - .012]); } return ribbon(a, [0, 1, 0], [[.004, -.026], [.006, .012], [-.012, .014], [-.02, -.03]]); }
  // cowl
  { const pts = []; for (let z = -.74; z <= .741; z += .04) pts.push([cowl(Math.abs(z)) - .045, hoodFn(cowl(Math.abs(z)) - .02, z) - .018, z]); add('shell', 'black', ribbon(pts, [0, 1, 0], [[.0, -.055], [.004, .05], [-.03, .05], [-.03, -.055]])); }

  /* ---- quarter panel ---- */
  const lidEdge = z => LID - z;
  const quarterW = p => Math.min(-sDQ(p.x, p.y) - GAP, -aRear(p), p.x < -1.72 ? sRB(p.x, p.y) - GAP : 9, -tLamp(p.a, p.y) - .003, p.x < -2.1 ? -trunkCut(p.z, p.y) - GAP : 9, p.y - .262);
  const qB = new Builder().trim(gM, p => quarterW(p), { flange: .026 });
  const gR2 = mk(sideNet.sampleU(5, step * .75, gM.us[gM.nu - 1], 26), vsF); // continue exactly where gM stops
  qB.trim(gR2, quarterW, { flange: .022 });
  const deckEdge = []; for (let u = 21; u <= 26.001; u += .06) { const e = S(Math.min(26, u), 10); deckEdge.push([e[0], e[2]]); }
  const gD = new Grid(range(-2.44, -1.02, step), range(0, .90, step), (x, z, o) => { o[0] = x; o[1] = deckFn(x, z); o[2] = z; }, { flip: true });
  for (let i = 0; i < gD.nu; i++) { const k = i * gD.nv * 3, l = Math.hypot(gD.N[k], gD.N[k + 1]); gD.N[k] /= l; gD.N[k + 1] /= l; gD.N[k + 2] = 0; }
  const rwBase = curve([0, .3, .5, .66, .8], [-1.772, -1.765, -1.748, -1.728, -1.70]);
  const inDeck = poly([[-1.2, .9], [xEnd + .02, .9], ...deckEdge.filter(p => p[1] < .75), [deckEdge[deckEdge.length - 1][0], -.3], [-1.2, -.3]]);
  const lid = p => Math.min(inDeck(p.x, p.z), rwBase(p.z) - .006 - p.x, lidEdge(p.z) - GAP);
  const gQ = new Grid(range(-1.08, xEnd - .001, step), range(0, 1, 1 / 26), quarterFn, { flip: true });
  qB.trim(gQ, p => Math.min(-1.0935 - p.x, p.x < rwBase(p.z) + .004 ? p.z - LID - GAP : 9), { flange: .02 });
  add('shell', 'paint', qB.mirror().geo());
  // fuel flap outline
  { const pt = []; for (let i = 0; i <= 40; i++) { const t = i / 40 * TAU, c = Math.cos(t), s = Math.sin(t), x = -1.66 + .082 * Math.sign(c) * Math.abs(c) ** .7, y = .845 + .075 * Math.sign(s) * Math.abs(s) ** .7; const u0 = uAtX(x, 7); let v = 7; for (let k = 0; k < 12; k++) v += (y - S(u0, v)[1]) / .075; pt.push(S(u0, v)); } pt.pop(); add('shell', 'void', ribbon(pt, [0, .3, 1], [[.0006, -.0016], [.0006, .0016], [-.004, .0016], [-.004, -.0016]], true)); }

  /* ---- trunk ---- */
  const tR = p => Math.min(trunkCut(p.z, p.y) - GAP, -2.1 - p.x, -tLamp(p.a, p.y) - .002);
  add('trunk', 'paint', new Builder().trim(gD, lid, { flange: .02 }).trim(gR, tR, { flange: .022 }).mirror().geo());
  { // carbon lip spoiler, gurney with stepped centre
    const pts = [], n = [], prof = []; for (let z = -.60; z <= .601; z += .02) { const u = uAtZr(Math.max(.0001, Math.abs(z)), 9.6), s = S(u, 9.6), k = .5 + .5 * sstep(.30, .24, Math.abs(z)), e = sstep(.61, .54, Math.abs(z)); pts.push([s[0] + .012, s[1] + .001, z]); prof.push([k, e]); }
    const B = new Builder(), m = 6; pts.forEach((p, i) => { const [k, e] = prof[i], h = .006 + .030 * k * e, l = .012 + .022 * e; const q = [[.055, 0], [.02, h * .45], [-l, h], [-l - .003, h - .003], [-l + .012, 0], [0, -.012]]; q.forEach(([x, y], j) => { const a = q[(j + 1) % m], b = q[(j + m - 1) % m]; let nx = -(a[1] - b[1]), ny = a[0] - b[0]; const L = -Math.hypot(nx, ny); B.v(p[0] + x, p[1] + y, p[2], nx / L * -1 * -1, ny / L, 0, p[2] * 1, x); }); });
    for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < m; j++) { const a = i * m + j, b = i * m + (j + 1) % m, c = a + m, d = b + m; B.tri(a, b, c); B.tri(b, d, c); }
    const g = B.geo().toNonIndexed(); g.computeVertexNormals(); add('spoiler', 'carbon', g); }
  { const s = S(26, 7.25); add('trunk', 'roundel', at(new THREE.CircleGeometry(.041, 48).rotateY(-Math.PI / 2), s[0] - .003, .945, 0), { roundelR: true });
    const pl = [Math.min(...[4.5, 5, 5.5, 6, 6.5, 7].flatMap(v => [S(26, v), S(24.6, v)]).filter(q => q[1] > .665 && q[1] < .81).map(q => q[0])) - .004]; add('trunk', 'black', at(box(.02, .135, .56, .008), pl[0] + .003, .735, 0, 0, 0, -.06)); add('trunk', 'plate', at(new THREE.PlaneGeometry(.52, .112).rotateY(-Math.PI / 2), pl[0] - .0085, .735, 0, 0, 0, -.06)); }

  /* ---- tail lamps ---- */
  const gT = new Grid(sideNet.sampleU(5, .0045, uAtX(-2.08), uAtZr(.30)), sideNet.sampleV(23, .0042, 5.4, 9), sideFn, { flip: true, arc: arcOf });
  const tl = (r, o) => trim(gT, r, o).geo(), T = p => tLamp(p.a, p.y), aEnd = aX(-2.10), aIn = aR(.322);
  const cutL = p => p.x < -2.1 ? trunkCut(p.z, p.y) : -1, outer = f => p => Math.min(f(p), -cutL(p) - GAP), innerL = f => p => Math.min(f(p), cutL(p) - GAP);
  const Lx = p => { const bar = .0135 - Math.abs(p.y - .7855 - .006 * sstep(aIn, aEnd, p.a)), t = p.a - lerp(aEnd, aIn, .16), up = .013 - Math.abs(t * .9 + (p.y - .79) * -.35 + .02), top = .905 - p.y; return Math.min(Math.max(bar, Math.min(up, top)), T(p) - .009); };
  for (const [id, w] of [['taillight', outer], ['lidlamp', innerL]]) {
    side(id, 'lensred', tl(w(p => T(p) - .0006), { offset: -.0004, flange: .004 })); side(id, 'black', tl(w(p => T(p) + .003), { offset: -.036, flange: .002 }));
    side(id, 'tailglow', tl(w(Lx), { offset: -.014, flange: .012 })); side(id, 'tailred', tl(w(p => Math.min(.004 - Math.abs(p.y - .845), T(p) - .012, aR(.44) - p.a)), { offset: -.022, flange: .006 }));
  }

  /* ---- rear bumper + diffuser ---- */
  const D = p => diff(p.x < -2.25 ? p.z : 1.0, p.y);
  const rb = p => Math.min(-sRB(p.x, p.y) - GAP, -aRear(p), -trunkCut(p.z, p.y) - GAP + (p.x > -2.1 ? 9 : 0), -T(p) - .003, -refl(p.a, p.y), -1.5 - p.x);
  add('rear-bumper', 'paint', new Builder().trim(gR2, p => Math.min(rb(p), -D(p) - .001), { flange: .026 }).trim(gM, p => Math.min(rb(p), -D(p) - .001), { flange: .026 }).mirror().geo());
  side('rear-bumper', 'tailred', trim(gR2, p => refl(p.a, p.y) + .002, { offset: -.008, flange: 0 }).geo());
  const inner = poly(rpoly([[-.1, .372], [.60, .372, .02], [.66, .335, .02], [.672, .20, .03], [.60, .165, .03], [-.1, .165]], .02));
  add('diffuser', 'gloss', new Builder().trim(gR2, p => Math.min(D(p) - .001, -aRear(p), p.x < -2.2 ? -inner(p.z, p.y) : 9, -1.5 - p.x), { flange: .03, border: [0, 0, 1, 0] }).trim(gM, p => Math.min(D(p) - .001, -aRear(p), -1.5 - p.x), { flange: .03, border: [0, 0, 1, 0] }).mirror().geo());
  add('diffuser', 'black', sym2(gR2, p => p.x < -2.2 ? inner(p.z, p.y) + .003 : -1, { offset: -.055, flange: .002 }));
  add('diffuser', 'gloss', merge([.105, .215, .475].flatMap(z => [z, -z]).map(z => at(extrude(rpoly([[-.05, .175], [.012, .170], [.030, .372], [-.05, .372]], .008), .009), -2.452, 0, z, 0, Math.PI, 0))));
  { const pts = []; for (let z = -.64; z <= .641; z += .04) pts.push([-2.40 + .07 * (z / .66) ** 2, .172, z]); add('diffuser', 'dark', ribbon(pts, [0, 1, 0], [[.004, .050], [.010, .040], [.004, -.12], [-.022, -.30], [-.030, -.30], [-.012, .040]])); }
  // wheel-arch liners
  for (const [cx, cy, R] of [[DIM.xf, DIM.rf, DIM.arcF], [DIM.xr, DIM.rr, DIM.arcR]]) { const p = []; for (let i = 0; i <= 40; i++) { const t = lerp(-.32, Math.PI + .32, i / 40); p.push([cx + Math.cos(t) * (R + .022), cy + Math.sin(t) * (R + .022), .735]); } side('shell', 'rubber', ribbon(p, p.map(q => [cx - q[0], cy - q[1], 0]), [[.002, -.17], [.002, .17], [-.002, .17], [-.002, -.17]])); }

  /* ---- mirrors: twin-arm M caps ---- */
  { const cap = new THREE.SphereGeometry(1, 48, 32), P = cap.attributes.position;
    for (let i = 0; i < P.count; i++) { let x = P.getX(i), y = P.getY(i), z = P.getZ(i); const sg = (v, e) => Math.sign(v) * Math.abs(v) ** e; x = sg(x, .78); y = sg(y, .66); z = sg(z, .62); if (x < 0) x *= .28; P.setXYZ(i, x * .080 * (1 - .16 * z), y * .058 * (1 - .16 * z) + .010 * z - .006 * x, z * .100); }
    cap.computeVertexNormals(); const pos = [.75, 1.028, .945];
    side('mirror', 'gloss', at(cap, ...pos, 0, .10, 0)); side('mirror', 'mirrorglass', at(box(.004, .092, .172, .002), pos[0] - .0235, pos[1], pos[2], 0, .10, 0));
    side('mirror', 'gloss', merge([ribbon([[.80, .985, .80], [.79, .992, .85], [.775, 1.0, .885]], [0, 1, 0], oval(.006, .028, 14)), ribbon([[.79, .965, .80], [.775, .968, .86], [.765, .985, .91]], [0, 1, 0], oval(.005, .022, 14)), at(box(.13, .05, .02, .01), .80, .976, .803, .25, 0, .12)])); }
  return out;
}
export const probe = { S, G, uAtX, uAtZf, uAtZr, hoodFn, deckFn, sideNet, ghNet, LEN };
