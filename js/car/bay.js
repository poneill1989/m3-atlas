// Engine bay furniture: bulkhead, strut towers, side covers, slam panel, braces and the engine cover.
import * as THREE from 'three';
import { lerp, clamp, sstep, range, merge, at, both, box, cyl, cylX, lathe, torus, ribbon, oval, rpoly, poly, tube } from '../kernel.js';
import { S, uAtX, arcOf, hood, IN } from './shape.js';
import { NOSE, sheet, mir2, cowlX } from './front.js';

const hex = (x, y, z, r = .007, h = .007) => merge([at(cyl(r, h, 6), x, y + h / 2, z), at(cyl(r * 1.45, h * .3, 20), x, y + h * .1, z)]);
/* where the fender meets the hood at a given x: [y, z] */
const seamAt = x => { let l = null; for (let v = 7; v <= 12; v += .04) { const u = uAtX(x, v), s = S(u, v); if (NOSE.hoodSeam(arcOf(u), s[1]) > 0) return l || [s[1], s[2]]; l = [s[1], s[2]]; } return l; };
const uvm = (g, k = 1) => { const p = g.attributes.position, t = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { t[i * 2] = (p.getX(i) + p.getY(i) * .6) * k; t[i * 2 + 1] = (p.getZ(i) + p.getY(i) * .6) * k; } g.setAttribute('uv', new THREE.BufferAttribute(t, 2)); return g; };

export function buildBay(add, E) {
  /* ---- bulkhead: quilted insulation over the steel, bulging round the gearbox ---- */
  { const Z = range(-.70, .7001, .0125), Y = range(.40, .8951, .0125), pad = poly(rpoly([[-.66, .56], [.66, .56], [.66, .872], [-.66, .872]], .05, 5));
    const rows = Y.map(y => Z.map(z => { const d = pad(z, y), q = Math.abs(Math.sin((z + y) * 26)) * Math.abs(Math.sin((z - y) * 26)); let x = .968 + .016 * sstep(-.004, .014, d) + .006 * sstep(.012, .03, d) * Math.sqrt(q); x += .10 * Math.exp(-((z / .17) ** 4)) * sstep(.66, .44, y); return [x, y, z]; }));
    add('floor', 'insul', uvm(sheet(rows, {}), 2)); add('floor', 'steel', merge(range(-.6, .61, .2).flatMap(z => [.60, .84].map(y => at(cylX(.007, .004, 20), .991, y, z))))); }
  /* ---- cowl tray and cabin filter housings under the wipers ---- */
  { const Z = range(-.62, .6201, .02), T = [[.965, -.055], [1.000, -.050], [1.055, -.047], [1.098, -.050], [1.110, -.062], [1.112, -.092]]; const x0 = z => cowlX(Math.abs(z)) + .010;
    add('shell', 'plastic', sheet(T.map(([x, d]) => Z.map(z => { const X = x - .965 + x0(z), a = Math.abs(z); return [X, Math.min(hood(X, a) + d, .925 + d * .4) - .008 * sstep(.50, .62, a), z]; })), {}));
    const c = []; for (const s of [1, -1]) { for (let i = 0; i < 9; i++) { const z = s * (.20 + i * .036), X = x0(z) + .055; c.push(at(box(.075, .005, .010, .002), X, Math.min(hood(X, Math.abs(z)) - .046, .907) , z)); } } add('shell', 'plastic', merge(c)); }

  /* ---- strut towers: ribbed castings with the damper mount showing ---- */
  { const t = [lathe([[.031, .838], [.031, .846], [.052, .846], [.056, .8505], [.088, .8505], [.097, .846], [.103, .832], [.108, .79], [.116, .752]], 64)]; for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2 + .2; t.push(at(box(.016, .030, .009, .003), Math.cos(a) * .100, .832, Math.sin(a) * .100, 0, -a, .45)); }
    add('shell', 'cast', both(at(merge(t), 1.375, 0, .553))); const n = []; for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + .5; n.push(hex(1.375 + Math.cos(a) * .071, .8505, .553 + Math.sin(a) * .071, .0065, .009)); } add('front-suspension', 'steel', both(merge(n))); add('front-suspension', 'rubber', both(at(lathe([[0, .868], [.020, .868], [.026, .863], [.028, .846], [.030, .842]], 40), 1.375, 0, .553))); }

  /* ---- moulded side covers between fender and engine ---- */
  { const X = range(1.0, 1.8601, .02), sm = X.map(seamAt), hole = (x, z) => Math.hypot(x - 1.375, z - .553), inn = x => lerp(.455, .435, sstep(1.0, 1.8, x)) - .035 * sstep(1.52, 1.62, x), T = [0, .03, .08, .16, .26, .36, .46, .56, .66, .76, .86, .94, 1];
    const top = (x, z, ys) => { const h = hole(x, z), base = Math.min(ys - .050, lerp(.842, .775, sstep(1.10, 1.70, x))); return base - .030 * sstep(.185, .135, h) + .0035 * sstep(.35, .75, Math.sin(x * 105)) * sstep(.16, .20, h); };
    const rows = T.map(t => X.map((x, i) => { const [ys, zs] = sm[i], z = lerp(zs - .014, inn(x), t), y = lerp(ys - .022, top(x, z, ys), sstep(0, .10, t)); return [x, y, z]; })), n = rows[rows.length - 1];
    rows.push(n.map(p => [p[0], p[1] - .004, p[2] - .005]), n.map(p => [p[0], p[1] - .014, p[2] - .008]), n.map(p => [p[0], p[1] - .11, p[2] - .004]));
    // the casting comes up through the cover, so leave a clean round opening for it
    const g = sheet(rows, {}), P = g.attributes.position, I = g.index.array, keep = []; for (let i = 0; i < I.length; i += 3) { let m = 0; for (let k = 0; k < 3; k++) m += hole(P.getX(I[i + k]), P.getZ(I[i + k])) / 3; if (m > .118) keep.push(I[i], I[i + 1], I[i + 2]); } g.setIndex(keep); add('shell', 'plastic', mir2(g));
    add('shell', 'rubber', both(at(torus(.121, .0085, 64, 12), 1.375, .800, .553, Math.PI / 2, 0, 0)));
    const clip = []; for (const x of [1.06, 1.20, 1.56, 1.70, 1.82]) { const i = Math.round((x - 1.0) / .02), [ys, zs] = sm[i], z = lerp(zs, inn(x), .30); clip.push(at(cyl(.0095, .004, 24), x, top(x, z, ys) + .004, z), at(cyl(.005, .003, 6), x, top(x, z, ys) + .007, z)); } add('shell', 'dark', both(merge(clip))); }

  /* ---- slam panel over the radiators, with the hood latch ---- */
  { const A = range(-.56, .5601, .02), row = (h, y, k) => A.map(c => { const a = Math.max(.0004, Math.abs(c)), p = IN(a, .735, -h); return [k ? Math.max(1.915, p[0] - k) : p[0], Math.min(y, hood(Math.min(2.12, p[0] - (k || 0)), Math.min(.6, p[2])) - .024), p[2] * (c < 0 ? -1 : 1)]; });
    const R = [row(.014, .722), row(.026, .742), row(.030, .751, .04), row(.030, .758, .09), row(.030, .760, .14), row(.030, .760, .19), row(.030, .754, .197), row(.030, .690, .200)];
    add('shell', 'plastic', sheet(R, {})); const b = []; for (let i = -5; i <= 5; i++) if (i) b.push(hex(1.985 - .030 * (i / 5) ** 2, .7595, i * .083, .0055, .003)); add('shell', 'dark', merge(b));
    add('shell', 'steel', merge([at(box(.060, .008, .085, .003), 1.965, .7625, 0), at(torus(.010, .0028, 28, 10, Math.PI), 1.965, .766, 0, 0, Math.PI / 2, 0), hex(1.965, .766, .031, .005, .003), hex(1.965, .766, -.031, .005, .003)])); }

  /* ---- braces: flattened forgings, bolted at both ends ---- */
  { const o = oval(.0095, .0185, 20), g = [ribbon([[1.375, .866, .530], [1.24, .872, .43], [1.10, .886, .31], [1.015, .892, .235]], [0, 1, 0], o), ribbon([[1.405, .864, .520], [1.54, .846, .455], [1.70, .806, .375], [1.845, .772, .310]], [0, 1, 0], o), at(cyl(.034, .016, 40), 1.385, .862, .530), at(box(.052, .014, .058, .006), 1.012, .888, .228), at(box(.058, .014, .056, .006), 1.850, .768, .306)];
    add('strut-braces', 'satin', merge([both(merge(g)), ribbon([[1.372, .868, .52], [1.355, .872, .30], [1.350, .874, 0], [1.355, .872, -.30], [1.372, .868, -.52]], [0, 1, 0], o)]));
    add('strut-braces', 'steel', both(merge([hex(1.385, .870, .530, .009, .010), hex(1.012, .895, .213), hex(1.012, .895, .243), hex(1.850, .775, .292), hex(1.850, .775, .320)]))); }

  /* ---- S58 cover: raised spine between two sculpted wings ---- */
  { const { xb, xf, cy } = E, x0 = xb - .004, x1 = xf - .004, X = range(0, 1.0001, 1 / 84), W = range(-1, 1.0001, 1 / 44), hw = t => .148 - .012 * sstep(.75, 1, t) - .006 * sstep(.2, 0, t);
    const H = (t, w) => { const a = Math.abs(w), z = a * hw(t), e = Math.min(1 - a, t * 3.6, (1 - t) * 3.6), edge = Math.sqrt(clamp(1 - (1 - clamp(e / .10)) ** 2)); let h = -.034 + .034 * edge + .012 * (1 - a * a); h += .011 * sstep(.060, .052, z) * sstep(.03, .09, t) * sstep(.985, .95, t); h -= .0035 * Math.exp(-(((z - .066) / .003) ** 2)); if (z > .078 && z < .126 && t > .10 && t < .90) h += .0042 * sstep(.2, .7, Math.sin(t * 92)) * sstep(.078, .083, z) * sstep(.126, .121, z) * sstep(.10, .13, t) * sstep(.90, .87, t); return cy + h; };
    add('engine-cover', 'covertop', sheet(X.map(t => W.map(w => [lerp(x0, x1, t), H(t, w), w * hw(t)])), { flip: true }));
    const txt = new THREE.PlaneGeometry(.215, .040, 24, 2).rotateX(-Math.PI / 2).rotateY(Math.PI / 2); { const P = txt.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i) + lerp(x0, x1, .50), z = P.getZ(i); P.setXYZ(i, x, H((x - x0) / (x1 - x0), z / .148) + .0008, z); } } add('engine-cover', 'mpower', at(txt, 0, 0, 0));
    add('engine-cover', 'dark', merge([at(lathe([[0, .020], [.024, .020], [.029, .016], [.030, 0]], 40), lerp(x0, x1, .90), cy + .010, .098), at(box(.044, .010, .007, .002), lerp(x0, x1, .90), cy + .032, .098)])); }

  /* ---- reservoirs, fuse box, hoses ---- */
  add('shell', 'tankwhite', merge([at(box(.105, .075, .100, .018, 4), 1.085, .805, -.395), at(box(.12, .06, .085, .016, 4), 1.725, .715, .345)])); add('shell', 'dark', merge([at(lathe([[0, .020], [.022, .020], [.026, .016], [.027, 0]], 36), 1.085, .842, -.395), at(lathe([[0, .016], [.022, .016], [.026, .012], [.027, 0]], 36), 1.725, .744, .345), at(box(.17, .055, .11, .012, 3), 1.095, .815, .385), at(box(.15, .008, .09, .004), 1.095, .846, .385)]));
  add('shell', 'rubber', merge([tube([[1.725, .720, .30], [1.76, .70, .20], [1.80, .66, .10], [1.90, .64, .06]], .0095, { rad: 12, seg: 40 }), tube([[1.085, .79, -.34], [1.13, .74, -.30], [1.16, .66, -.29]], .0085, { rad: 12, seg: 30 }), tube([[1.10, .80, .33], [1.12, .745, .26], [1.20, .70, .19], [1.32, .70, .17]], .0065, { rad: 10, seg: 40 })]));
}
