// The S58 running, with a ten-lesson course on how it works. Every part can be clicked, moving or not.
import * as THREE from 'three';
import { h, btn, slider, seg, big, chart, plot, specs } from '../ui.js';
import { INFO, PARTS } from '../parts.js';
import { LESSONS, DEEP } from '../lessons.js';
import { coolingFlows } from '../lessons-cooling.js';
import { Labels } from '../callouts.js';
import { torque, hpAt, LBFT } from '../sim.js';
import { Flow } from '../fx.js';
import { clamp, lerp, sstep, range } from '../kernel.js';
import { ENG, cylX0, mainX, TOP, XF, XB, XC, XP, TD, N1, PITCH, BELT, OIL, VG, VT, TUNE, CAM, own, pistonAt, exhaustAt, intakeAt, advI, retE, poseEngine, pressureTrace } from '../car/s58kin.js';
import { TURBO, FUELX, SUMP } from '../car/s58.js';
const R = Math.PI / 180, STROKES = ['Power', 'Exhaust', 'Intake', 'Compress'], AREA = Math.PI * ENG.bore ** 2, V3 = new THREE.Vector3(), BANDS = [[0, 'Power'], [180, 'Exhaust'], [360, 'Intake'], [540, 'Compression']];
/* exploded layout for this tab: bottom end in one column, top end in another. [right, up, toward you] as seen from the opening view */
const APART = { cam: [[5.18, 2.06, 4.70], [1.345, 1.02, .01]] }, SPREAD = { 'oil-pan': [-.36, -.02, 0], 'oil-pump': [-.36, .12, 0], bedplate: [-.36, .24, 0], crankshaft: [-.36, .36, 0], bearings: [-.36, .50, 0], 'engine-block': [-.36, .64, 0], 'oil-jets': [-.36, .80, 0], rods: [-.36, .92, 0], pistons: [-.36, 1.05, 0], 'head-gasket': [-.36, 1.17, 0],
  'cylinder-head': [.36, .10, 0], valves: [.36, .27, 0], followers: [.36, .37, 0], camshafts: [.36, .46, 0], valvetronic: [.36, .58, 0], injection: [.36, .72, 0], 'spark-plugs': [.36, .92, 0], 'cam-cover': [.36, .96, 0], coils: [.36, 1.12, 0], 'engine-cover': [.36, 1.28, 0],
  'timing-chain': [-.62, .42, .10], vanos: [-.72, .42, .10], 'vanos-cover': [-.80, .42, .10], 'chain-case': [-.90, .42, .10], flexplate: [-.62, .20, .05], damper: [.02, .02, .16], 'belt-drive': [.22, -.06, .22], 'exhaust-manifold': [-.44, .18, .58], turbos: [-.44, .10, .66], 'turbo-wheels': [-.44, -.09, .74], intake: [.82, .02, 0], 'charge-cooler': [.82, .26, 0], 'charge-pipes': [.70, .46, 0], 'air-boxes': [0, 2, 0] };
const mapAt = (rpm, th) => 1 + th * 1.45 * sstep(1200, 2750, rpm);             // manifold pressure for the traces, bar absolute (estimate)
/* gas torque of one cylinder on the crank, N·m */
const gasTorque = (P, c) => { const t = c * R, l = ENG.throw / ENG.rod, s = Math.sin(t), q = Math.sqrt(1 - (l * s) ** 2); return (P[c] - 1.1) * 1e5 * AREA * ENG.throw * s * (1 + l * Math.cos(t) / q); };

export class EngineMode {
  id = 'engine'; label = 'S58 engine'; look = 'day';
  constructor(app) { this.app = app; this.rpm = 900; this.target = 2600; this.th = 0; this.view = 'cut'; this.slow = 40; this.a = 0; this.L = null; this.step = -1; this.sel = null; this.tune = { ...TUNE }; this.e = 0; this.eT = 0; }

  /* ---------- things drawn over the metal: gas, sparks, spray, flows ---------- */
  build() {
    if (this.g) return; const g = this.g = new THREE.Group(); this.app.car.sprung.add(g); const Y = ENG.crankY, T = TURBO, xf = XF, iz = -.235, iy = TOP + .035, c = cylX0, SIX = [0, 1, 2, 3, 4, 5];
    const gas = new THREE.CylinderGeometry(.0412, .0412, 1, 40, 1), vs = 'varying vec3 n,v;void main(){vec4 m=modelViewMatrix*vec4(position,1.);v=-m.xyz;n=normalMatrix*normal;gl_Position=projectionMatrix*m;}';
    this.gas = SIX.map(i => { const m = new THREE.Mesh(gas, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { c: { value: new THREE.Color() }, a: { value: 0 } }, vertexShader: vs, fragmentShader: 'uniform vec3 c;uniform float a;varying vec3 n,v;void main(){float f=abs(dot(normalize(n),normalize(v)));gl_FragColor=vec4(c,a*(.30+.70*f));}' })); m.position.set(c(i), TOP, 0); m.renderOrder = 7; g.add(m); return m; });
    const glow = new THREE.SphereGeometry(1, 20, 14), add = (o, r) => { const m = new THREE.Mesh(glow, new THREE.MeshBasicMaterial({ color: o, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0, toneMapped: false })); m.scale.setScalar(r); m.renderOrder = 8; g.add(m); return m; };
    this.spark = SIX.map(i => { const m = add('#cfe2ff', .0055); m.position.set(c(i) - .002, TOP + .0012, .0068); return m; });
    const cone = new THREE.ConeGeometry(.026, .050, 28, 1, true).translate(0, -.025, 0); this.spray = SIX.map(i => { const m = new THREE.Mesh(cone, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { a: { value: 0 }, t: { value: 0 } }, vertexShader: 'varying vec2 q;void main(){q=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform float a,t;varying vec2 q;void main(){float j=smoothstep(.35,1.,abs(sin(q.x*37.7)));float p=.6+.4*sin(q.y*60.+t*30.);gl_FragColor=vec4(.80,.93,1.,a*(.12+.88*j)*p*q.y);}' })); m.position.set(c(i), TOP + .003, -.0062); m.renderOrder = 8; g.add(m); return m; });
    this.flows = []; const fl = (k, p, r, col, n = 9) => { const f = new Flow(p, r, col, n); f.k = k; g.add(f.mesh); this.flows.push(f); }, BL = '#3b9be6', VI = '#8d5bd6', OR = '#ff5a2a', GO = '#e8a712', HO = '#ff7a3c', CO = '#3aa8e8';
    /* air and exhaust */
    fl('air', [[1.72, .68, .46], [1.66, .66, .40], [T[0][0] + .14, T[0][1] + .03, .290], [T[0][0] + .07, T[0][1], T[0][2]]], .014, BL); fl('air', [[1.72, .68, .52], [1.55, .64, .44], [T[1][0] + .17, T[1][1] + .06, .345], [T[1][0] + .07, T[1][1], T[1][2]]], .014, BL);
    fl('air', [[T[0][0] + .046, T[0][1] + .056, T[0][2] + .012], [xf + .004, Y + .236, .236], [xf + .080, Y + .264, .135], [xf + .092, iy + .002, -.080], [xf + .086, iy, iz + .040], [xf + .060, iy, iz], [xf - .02, iy, iz], [c(5), iy, iz]], .012, VI); fl('air', [[T[1][0] + .046, T[1][1] + .056, T[1][2] + .012], [T[1][0] + .090, Y + .205, .296], [T[0][0] + .020, Y + .222, .308], [xf + .004, Y + .252, .268], [xf + .054, Y + .262, .196]], .012, VI);
    for (const i of SIX) { const t = T[i < 3 ? 0 : 1]; fl('air', [[c(i), iy + .01, iz + .03], [c(i), TOP + .058, -.170], [c(i), TOP + .046, -.120], [c(i), TOP + .012, -.024]], .008, VI); fl('ex', [[c(i), TOP + .008, .024], [c(i), TOP + .046, .110], [c(i), TOP + .043, .172], [lerp(c(i), t[0] - .028, .42), TOP + .018, .206], [t[0] - .028, t[1] + .050, t[2]]], .009, OR); }
    for (const t of T) fl('ex', [[t[0] - .070, t[1], t[2]], [t[0] - .12, t[1] - .02, t[2] + .015], [t[0] - .19, t[1] - .10, t[2] + .02]], .016, OR);
    /* oil: pickup, pump, filter, gallery, mains, head, jets, turbos */
    fl('oil', [[SUMP.x, SUMP.y, 0], [SUMP.x, SUMP.y + .022, 0], [1.520, Y - .118, .020], [1.455, Y - .1085, .030], [1.30, Y - .1085, .030], [1.165, Y - .1085, .022], [1.1335, Y + OIL.y - .012, .020]], .0055, GO, 16); fl('oil', [[1.1235, Y + OIL.y + .010, .012], [1.135, Y - .040, -.060], [1.20, Y - .010, -.092], [1.55, Y + .020, -.098], [XF - .055, Y + .070, -.150], [XF - .055, Y + .150, -.150]], .0050, GO, 16); fl('oil', [[XF - .055, Y + .120, -.110], [XF - .070, Y + .066, -.082], [1.45, Y + .062, -.080], [1.13, Y + .062, -.080]], .0060, GO, 16);
    for (let i = 0; i < 7; i++) fl('oil', [[mainX(i), Y + .062, -.080], [mainX(i), Y + .052, -.045], [mainX(i), Y + .034, -.008]], .0030, GO, 40); for (const i of SIX) for (const s of [1, -1]) fl('oil', [[c(i) + .011, Y + .0905, s * .034], [c(i) + .006, Y + .125, s * .024], [c(i) + .004, Y + .155, s * .018]], .0018, GO, 40);
    fl('oil', [[1.13, Y + .062, -.080], [1.112, Y + .10, -.088], [1.112, TOP + .04, -.092], [1.112, TOP + .085, -.070]], .0040, GO, 18); fl('oil', [[1.112, TOP + .060, -.090], [1.112, TOP + .055, .02], [1.112, TOP + .070, .070]], .0040, GO, 18); for (const z of [-1, 1]) fl('oil', [[1.112, TOP + (z < 0 ? .092 : .080), z * .062], [1.40, TOP + (z < 0 ? .092 : .080), z * .062], [1.66, TOP + (z < 0 ? .092 : .080), z * .062]], .0034, GO, 18);
    for (const [x, y, z] of T) { fl('oil', [[x + .034, y + .080, .112], [x + .032, y + .100, .180], [x + .012, y + .075, z + .012], [x + .006, y + .010, z]], .0034, GO, 22); fl('oil', [[x + .006, y - .020, z], [x + .004, y - .085, z - .018], [x - .010, y - .130, z - .075], [x - .010, Y - .050, .095]], .0042, GO, 18); }
    /* coolant: hot loop and cold loop */
    const pw = BELT.circles.find(q => q.id === 'pulW').c; fl('hot', [[1.98, .37, .22], [1.88, .345, .24], [XP + .05, Y + .09, .16], [XP - .03, Y + pw[1], pw[0]]], .0105, HO, 10); for (const s of [1, -1]) fl('hot', [[XP - .03, Y + pw[1], pw[0]], [XF - .02, Y + .130, s * .062], [1.45, Y + .125, s * .062], [1.13, Y + .150, s * .058], [1.13, TOP + .030, s * .050], [1.42, TOP + .034, s * .056], [XF - .02, TOP + .034, s * .040]], .0085, HO, 10); fl('hot', [[XF - .02, TOP + .034, 0], [1.76, .60, -.10], [1.88, .70, -.20], [1.99, .69, -.25]], .0105, HO, 10); fl('hot', [[1.99, .69, -.24], [1.995, .62, .05], [1.995, .52, -.15], [1.985, .42, .10], [1.98, .37, .22]], .009, HO, 10);
    fl('cold', [[2.05, .43, -.26], [1.92, .44, -.30], [1.76, .50, -.31], [XF - .01, iy - .055, iz - .055], [XF - .05, iy - .035, iz - .028]], .0095, CO, 10); fl('cold', [[XF - .05, iy - .030, iz - .028], [1.40, iy - .025, iz - .028], [XB + .05, iy - .020, iz - .028], [XB + .035, iy, iz], [XB + .05, iy + .020, iz + .028], [1.40, iy + .025, iz + .028], [XF - .05, iy + .030, iz + .028]], .0095, CO, 10); fl('cold', [[XF - .05, iy + .030, iz + .028], [1.74, .60, -.30], [1.90, .66, -.33], [2.05, .66, -.28]], .0095, CO, 10); fl('cold', [[2.05, .66, -.28], [2.06, .60, .22], [2.06, .53, -.22], [2.06, .46, .22], [2.05, .43, -.26]], .008, CO, 10);
    /* fuel: pumps to rail to injectors */
    const PA = 58 * R, rz = -.0062 - .0940 * Math.sin(.10), ry = TOP + .003 + .0940 * Math.cos(.10); for (const x of FUELX) { const p = [x, TOP + VG.camE[1] + Math.cos(PA) * .060, VG.camE[0] + Math.sin(PA) * .060]; fl('fuel', [[p[0] + .02, p[1], p[2]], [p[0] + .044, p[1], p[2]], [p[0] + .058, p[1] + .012, p[2] - .010], [p[0] + .055, TOP + .19, .060], [p[0] + .050, TOP + .188, .015], [p[0] + .046, TOP + .150, rz + .006], [p[0] + .0455, ry, rz]], .0042, '#43c59e', 26); } fl('fuel', [[XB + .03, ry, rz], [1.40, ry, rz], [XF - .03, ry, rz]], .0046, '#43c59e', 20); for (const i of SIX) fl('fuel', [[c(i), ry, rz], [c(i), TOP + .05, -.0110], [c(i), TOP + .004, -.0064]], .0028, '#43c59e', 26);
    for (const f of coolingFlows(this.app.car)) { g.add(f.mesh); this.flows.push(f); }
    this.labels = new Labels(this.app, id => this.part(id));
  }

  /* ---------- entering, leaving, moving between pages ---------- */
  enter() {
    this.build(); this.g.visible = true; const { stage } = this.app, f = stage.floor.material.uniforms; f.sh.value = 0; this.min = stage.ctl.minDistance; stage.ctl.minDistance = .16; this.e = this.eT = 0; this.sel = null; this.L = null; this.view = 'cut'; Object.assign(this.tune, TUNE); this.spread(1); this.light(1); this.home(1);
  }
  exit() { const { stage, car, audio } = this.app; this.g.visible = false; this.rev = false; this.labels.set([]); this.light(0); audio.set(800, 0, 0); car.M.hot.emissiveIntensity = 0; stage.floor.material.uniforms.sh.value = 1; stage.ctl.minDistance = this.min; car.cut = false; this.spread(0); car.setExplode(0); poseEngine(car, 0); this.app.car.nodes.throttle.rotation.z = 0; }
  /* the showroom light covers a whole car; pull it in so parts a few millimetres apart shade each other, live */
  light(on, r = .62, at = [1.42, .48, .02]) {
    const k = this.app.stage.key, s = k.shadow, c = s.camera; this.was ||= { p: k.position.clone(), t: k.target.position.clone(), l: c.right, n: c.near, f: c.far, b: s.bias, nb: s.normalBias, rad: s.radius }; const w = this.was, d = w.p.clone().sub(w.t).normalize();
    if (on) { k.target.position.set(...at); k.position.copy(k.target.position).addScaledVector(d, 3); Object.assign(c, { left: -r, right: r, top: r, bottom: -r, near: .5, far: 6 }); s.bias = -.0002; s.normalBias = .0012 * r / .62; s.radius = 2.2; } else { k.position.copy(w.p); k.target.position.copy(w.t); Object.assign(c, { left: -w.l, right: w.l, top: w.l, bottom: -w.l, near: w.n, far: w.f }); s.bias = w.b; s.normalBias = w.nb; s.radius = w.rad; }
    c.updateProjectionMatrix(); k.target.updateMatrixWorld(); this.app.stage.shadow();
  }
  fly(cam, dur = 1.5) { this.app.stage.flyTo(cam[0], cam[1], dur, 26); }
  spread(on) { const Rt = [.755, -.656], Fw = [.656, .755]; for (const P of this.app.car.ids) { const q = SPREAD[P.base]; if (!q || P.own.group !== 'engine') continue; P.off0 ||= P.off; P.off = on ? [Rt[0] * q[0] + Fw[0] * q[2], q[1], Rt[1] * q[0] + Fw[1] * q[2]] : P.off0; } }
  apart(v) { if (v !== this.eT) v ? this.light(1, 1.5, [1.36, 1.0, 0]) : this.light(1); this.eT = v; }

  home(first) {
    this.L = null; this.step = -1; this.sel = null; this.ch = null; const p = this.app.panel; p.replaceChildren(); this.tools = []; if (this.view !== 'apart') this.light(1);
    this.states(); this.relabel(); if (this.view === 'apart') this.fly(APART.cam, first ? 1.6 : 1.4); else this.fly(LESSONS[0].cam, first ? 1.6 : 1.4);
    p.append(h('h2', {}, 'Learn the S58, running'), h('p', {}, 'Pick a lesson, or click any part to see what it is and how it works.'),
      seg('View', [['cut', 'Cutaway'], ['apart', 'Exploded'], ['full', 'Complete']], this.view, v => { this.view = v; this.apart(v === 'apart' ? 1 : 0); this.states(); this.relabel(); this.fly(v === 'apart' ? APART.cam : v === 'full' ? [[2.75, 1.15, 1.75], [1.42, .48, .03]] : LESSONS[0].cam, v === 'apart' ? 2.6 : 1.8); }),
      h('ol', { class: 'less' }, LESSONS.map((l, i) => h('li', {}, h('button', { type: 'button', onclick: () => this.lesson(i) }, h('b', {}, l.name), h('span', {}, l.sub))))), this.speed(true));
    p.append(this.out(LESSONS[0]), this.graph('power'), h('h3', {}, 'Firing order 1-5-3-6-2-4'), this.fires(), h('p', { class: 'note' }, 'Bore, stroke, rod length, valve sizes and lifts, pressures and outputs are published figures. The motion is calculated from them. Shapes in between, tooth counts, cam timing and the pressure traces are this model’s own, drawn to work together, not measured from an engine.')); p.scrollTop = 0;
  }
  speed(rev) {
    this.sl = slider('Engine speed', { min: 700, max: 7200, step: 50, value: this.target, fmt: v => v.toLocaleString('en-US') + ' rpm', on: v => { this.target = v; } }); const S = slider('Slow motion', { min: 5, max: 240, step: 1, value: this.slow, fmt: v => `1/${v} speed`, on: v => { this.slow = v; } }), kids = [this.sl, S];
    const row = h('div', { class: 'row' }), hold = btn(this.paused ? 'Run' : 'Freeze', b => { this.paused = !this.paused; b.textContent = this.paused ? 'Run' : 'Freeze'; }); if (rev) { const go = h('button', { type: 'button', class: 'btn go' }, 'Hold to rev'), on = e => { e.preventDefault(); this.rev = true; this.app.askSound(); }, off = () => { this.rev = false; }; go.addEventListener('pointerdown', on); for (const e of ['pointerup', 'pointerleave', 'pointercancel', 'blur']) go.addEventListener(e, off); go.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') on(e); }); go.addEventListener('keyup', off); row.append(go); }
    row.append(hold, btn('Turn by hand', () => { this.paused = true; hold.textContent = 'Run'; this.hand.style.display = ''; })); this.hand = slider('Crank angle', { min: 0, max: 720, step: 1, value: Math.round(this.a), fmt: v => v + '°', on: v => { this.a = v % 720; this.paused = true; hold.textContent = 'Run'; } }); this.hand.style.display = 'none'; return h('div', {}, kids, row, this.hand);
  }
  fires() { return this.cy = h('div', { class: 'cyl' }, Array.from({ length: 6 }, (_, i) => h('div', {}, h('b', {}, i + 1), h('span', {}, '')))); }

  lesson(i, keep) {
    const l = LESSONS[i], p = this.app.panel; this.L = l; this.li = i; this.step = -1; this.sel = null; this.cy = null; if (!keep) { this.target = l.rpm; this.slow = l.slow; Object.assign(this.tune, TUNE); } this.view = 'cut'; this.apart(0); this.light(1, ...(l.light || [])); this.states(); this.relabel(); this.fly(l.cam, 1.6); p.replaceChildren();
    this.rows = l.steps.map((s, k) => { const b = h('div', { class: 'body' }, h('p', {}, s.x)), e = h('li', {}, h('button', { type: 'button', 'aria-expanded': 'false', onclick: () => this.go(this.step === k ? -1 : k) }, s.t), b); return e; });
    p.append(h('button', { class: 'back', type: 'button', onclick: () => this.home() }, '← All lessons'), h('h2', {}, l.name), h('p', {}, l.lede), ...this.tool(l), this.out(l), l.chart ? this.graph(l.chart) : '', h('ol', { class: 'steps' }, this.rows), this.speed(false),
      h('div', { class: 'pn' }, i ? btn('Previous', () => this.lesson(i - 1)) : h('span'), btn(i < LESSONS.length - 1 ? 'Next: ' + LESSONS[i + 1].name : 'Back to the start', () => i < LESSONS.length - 1 ? this.lesson(i + 1) : this.home()))); p.scrollTop = 0;
  }
  go(k) { this.step = k; this.rows.forEach((e, i) => { e.classList.toggle('on', i === k); e.firstChild.setAttribute('aria-expanded', i === k); }); this.states(); this.relabel(); this.fly(k < 0 ? this.L.cam : this.L.steps[k].cam, 1.4); }

  /* ---------- one part ---------- */
  part(id) {
    const q = INFO[id]; if (!q || !['engine', 'driveline', 'chassis', 'cooling'].includes(q.group)) return; const d = DEEP[id] || {}, p = this.app.panel, back = this.sel ? this.from : this.L ? ['lesson', this.li] : ['home']; this.from = back; this.sel = id; this.cy = null; this.states(); this.labels.set([]);
    const { stage: s, car } = this.app; car.root.updateMatrixWorld(); const P = car.of(id).find(x => !x.own.alias), c = car.center(P), dir = s.cam.position.clone().sub(s.ctl.target); s.frame(c, clamp(P.radius * .92, .06, .6), dir);
    const L = PARTS.filter(x => x.group === (q.group === 'cooling' ? 'cooling' : 'engine') && !x.alias), i = L.findIndex(x => x.id === id), see = d.see && LESSONS.findIndex(l => l.id === d.see); this.ch = null; this.big = null; this.tools = [];
    p.replaceChildren(h('button', { class: 'back', type: 'button', onclick: () => this.leave() }, back[0] === 'home' ? '← All lessons' : '← ' + LESSONS[back[1]].name), h('h2', {}, q.name), h('p', {}, q.text), ...[d.how && h('h3', {}, 'How it works'), d.how && h('p', {}, d.how), d.eng && h('h3', {}, 'The engineering'), d.eng && h('p', {}, d.eng), specs(q.specs)].filter(Boolean), see >= 0 && see !== undefined ? h('div', { class: 'row' }, btn('Lesson: ' + LESSONS[see].name, () => this.lesson(see))) : '', i < 0 ? '' : h('div', { class: 'pn' }, btn('Previous part', () => this.part(L[(i - 1 + L.length) % L.length].id)), btn('Next part', () => this.part(L[(i + 1) % L.length].id)))); p.scrollTop = 0;
  }
  leave() { const b = this.from; this.sel = null; if (b[0] === 'home') this.home(); else this.lesson(b[1], true); }
  onPick(P) { this.part(P.base); } onMiss() { if (this.sel) this.leave(); }

  /* ---------- what is solid, what is glass, what is gone ---------- */
  states() {
    const { car, stage } = this.app, L = this.L || LESSONS[0], S = this.step >= 0 ? L.steps[this.step] : null, sel = this.sel, solid = new Set(L.s), ghost = new Set(L.x), on = S && new Set(S.on), eng = P => P.own.group === 'engine';
    const cutOn = this.view === 'cut' && !this.eT && (sel ? sel !== 'engine-block' && L.s.includes('block-cut') : S ? S.on.includes('block-cut') : L.s.includes('block-cut')); car.cut = cutOn;
    const base = P => P.own.cut ? 'block-cut' : P.own.alias || P.base, lead = P => { if (P.own.cut && P.own.group === 'exhaust') return 'hidden'; const b = base(P); if (S) return on.has(b) ? 'solid' : S.only ? S.only.includes(b) ? 'x' : 'hidden' : solid.has(b) ? L.id === 'overview' ? 'dim' : 'x' : ghost.has(b) && !S.quiet ? 'dim' : 'hidden'; if (b === 'engine-block' && cutOn) return 'hidden'; return solid.has(b) ? 'solid' : ghost.has(b) ? 'x' : 'hidden'; };
    car.setStates(P => {
      if (sel && this.view !== 'cut') return eng(P) ? P.base === sel ? 'solid' : 'dim' : 'hidden';
      if (sel) return P.base === sel ? (P.own.cut ? 'hidden' : 'solid') : (eng(P) || P.own.group === 'cooling') && lead(P) !== 'hidden' && !P.own.cut ? 'dim' : 'hidden';
      if (this.view !== 'cut' || this.e > .001) return eng(P) && !P.own.cut && P.base !== 'air-boxes' ? 'solid' : this.view === 'full' && P.base === 'downpipes' ? 'solid' : 'hidden';
      return lead(P);
    }); if (sel) car.cut = false; stage.shadow();
  }
  relabel() {
    if (this.view === 'full' || this.sel) return this.labels.set([]);
    if (this.view === 'apart') { const { car } = this.app; if (this.e < .97) return this.labels.set([]); return this.labels.set(PARTS.filter(q => q.group === 'engine' && !q.alias && q.id !== 'air-boxes').map(q => { const P = car.of(q.id).find(x => !x.own.alias); return { id: q.id, name: q.name, at: () => { car.center(P, V3); const f = V3; if (['coils', 'cam-cover', 'spark-plugs', 'injection', 'valvetronic', 'camshafts', 'followers', 'valves', 'cylinder-head', 'head-gasket', 'pistons', 'rods', 'oil-jets', 'engine-block', 'bearings', 'crankshaft', 'bedplate', 'oil-pan', 'engine-cover'].includes(q.id)) f.x += (P.box.max.x - P.box.min.x) * .46 * (PARTS.indexOf(q) % 2 ? 1 : -1); return f; } }; })); }
    const L = this.L || LESSONS[0], S = this.step >= 0 ? L.steps[this.step] : null; this.labels.set((S?.labels || L.labels).filter(([id]) => !S || S.on.includes(id)).map(([id, at, name]) => ({ id, name: name || INFO[id].name, at })));
  }

  /* ---------- controls and read-outs ---------- */
  tool(l) {
    this.tools = []; const T = this.tune, mk = { vi: ['Intake cam', v => `${Math.round(v * CAM.range)}° earlier`], ve: ['Exhaust cam', v => `${Math.round(v * CAM.range * .7)}° later`], vt: ['Lift setting', v => { let m = 0; for (let c = 430; c < 500; c += 5) m = Math.max(m, intakeAt(c, { ...T, vt: v }).lift); return (m * 1000).toFixed(1) + ' mm'; }] };
    return (l.tools || []).map(k => slider(mk[k][0], { value: T[k], step: .01, fmt: mk[k][1], on: v => { T[k] = v; this.ch?.draw(); } }));
  }
  out(l) {
    const F = {
      overview: [[['hp', 'hp', 'power'], ['tq', 'lb-ft', 'torque'], ['f', '/s', 'burns']], () => ({ hp: Math.round(hpAt(Math.max(1000, this.rpm))), tq: Math.round(torque(this.rpm) * LBFT), f: Math.round(this.rpm / 20) })],
      strokes: [[['s', '', 'cylinder 1'], ['p', 'bar', 'on the piston']], () => ({ s: BANDS[Math.floor(own(this.a, 0) / 180) % 4][1], p: Math.round(this.trace()[Math.floor(own(this.a, 0))]) })],
      bottom: [[['v', 'm/s', 'mean piston speed'], ['g', 'g', 'at the top of each stroke']], () => ({ v: (2 * .09 * this.rpm / 60).toFixed(1), g: Math.round(ENG.throw * (this.rpm * Math.PI / 30) ** 2 * (1 + ENG.throw / ENG.rod) / 9.81).toLocaleString('en-US') })],
      timing: [[['c', 'rpm', 'crankshaft'], ['k', 'rpm', 'camshafts'], ['v', 'm/s', 'chain speed']], () => ({ c: Math.round(this.rpm).toLocaleString('en-US'), k: Math.round(this.rpm / 2).toLocaleString('en-US'), v: (N1 * PITCH * this.rpm / 60).toFixed(1) })],
      vanos: [[['o', '°', 'both valves open'], ['i', '°', 'intake opens, from top dead centre']], () => this.overlap()],
      valvetronic: [[['l', 'mm', 'lift right now'], ['d', '°', 'intake open for']], () => { const k = this.tune.vt; if (k !== this._k) { this._k = k; let n = 0; for (let c = 0; c < 720; c++) if (intakeAt(c, this.tune).lift > 1e-4) n++; this._d = n; } return { l: (intakeAt(own(this.a, 0), this.tune).lift * 1000).toFixed(1), d: this._d }; }],
      fuel: [[['p', 'psi', 'in the rail, at most'], ['s', '/s', 'sparks'], ['m', 'ms', 'one intake stroke']], () => ({ p: '5,000', s: Math.round(this.rpm / 20), m: (30000 / this.rpm).toFixed(1) })],
      turbo: [[['b', 'psi', 'full-throttle boost, estimated'], ['f', '/s', 'pulses at each turbine']], () => ({ b: ((mapAt(this.rpm, 1) - 1) * 14.5).toFixed(0), f: Math.round(this.rpm / 40) })],
    }[l.id]; this.outF = F?.[1]; return F ? this.big = big(F[0]) : (this.big = null, '');
  }
  overlap() { const k = this.tune.vi + this.tune.ve * 10; if (k !== this._o) { this._o = k; let n = 0, io = 0; for (let c = 270; c < 480; c++) { const e = exhaustAt(c, this.tune).lift > 1e-4, i = intakeAt(c, this.tune).lift > 1e-4; if (e && i) n++; if (i && !io) io = c; } this._r = { o: n, i: (io > 360 ? '+' : io < 360 ? '−' : '') + Math.abs(io - 360) }; } return this._r; }
  trace() { const k = Math.round(mapAt(this.rpm, .75) * 20); if (k !== this._m) { this._m = k; this._p = pressureTrace(k / 20); } return this._p; }
  graph(kind) {
    this.kind = kind; const band = (g, w, H, c, y0) => { g.textAlign = 'center'; const X = v => 4 + v / 720 * (w - 8); for (const [a, t] of BANDS) { if (a) { g.strokeStyle = c.line; g.lineWidth = 1; g.beginPath(); g.moveTo(X(a), y0); g.lineTo(X(a), H - 18); g.stroke(); } g.fillStyle = c.mute; g.fillText(t, X(a + 90), H - 4); } return X; }, now = (g, X, c, y0, H) => { const x = X(own(this.a, 0)); g.strokeStyle = c.ink; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y0); g.lineTo(x, H - 18); g.stroke(); return x; }, dot = (g, x, y, k) => { g.fillStyle = k; g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); };
    const draw = {
      power: (g, w, H, c) => { const x = r => 6 + (r - 1000) / 6200 * (w - 12), y = v => H - 18 - v / 560 * (H - 34); g.strokeStyle = c.line; g.lineWidth = 1; for (const r of [2000, 4000, 6000]) { g.beginPath(); g.moveTo(x(r), 6); g.lineTo(x(r), H - 18); g.stroke(); g.fillStyle = c.mute; g.textAlign = 'center'; g.fillText(r.toLocaleString('en-US') + (r === 6000 ? ' rpm' : ''), x(r), H - 4); } plot(g, range(1000, 7200, 50).map(r => [x(r), y(torque(r) * LBFT)]), c.front); plot(g, range(1000, 7200, 50).map(r => [x(r), y(hpAt(r))]), c.rear); g.textAlign = 'left'; g.fillStyle = c.front; g.fillText('lb-ft', x(1900), y(500) - 4); g.fillStyle = c.rear; g.fillText('hp', x(4350), y(290)); const r = clamp(this.rpm, 1000, 7200); g.strokeStyle = c.ink; g.beginPath(); g.moveTo(x(r), 4); g.lineTo(x(r), H - 18); g.stroke(); dot(g, x(r), y(torque(r) * LBFT), c.front); dot(g, x(r), y(hpAt(r)), c.rear); },
      pressure: (g, w, H, c) => { const X = band(g, w, H, c, 18), P = this.trace(), m = 1.08 * Math.max(...P), y = v => H - 18 - v / m * (H - 38); plot(g, range(0, 720, 4).map(a => [X(a), y(P[a])]), c.rear); dot(g, now(g, X, c, 18, H), y(P[Math.floor(own(this.a, 0))]), c.rear); g.textAlign = 'left'; g.fillStyle = c.mute; g.fillText(`Cylinder 1 pressure, peak ${Math.round(m / 1.08)} bar (modelled)`, 4, 12); },
      lift: (g, w, H, c) => { const X = band(g, w, H, c, 18), y = v => H - 18 - v * 1000 / 11 * (H - 40), E = range(0, 720, 4).map(a => [a, exhaustAt(a % 720, this.tune).lift]), I = range(0, 720, 4).map(a => [a, intakeAt(a % 720, this.tune).lift]); g.fillStyle = c.link; g.globalAlpha = .28; g.beginPath(); g.moveTo(X(200), y(0)); for (let k = 0; k < E.length; k++) g.lineTo(X(E[k][0]), y(E[k][0] > 200 && E[k][0] < 520 ? Math.min(E[k][1], I[k][1]) : 0)); g.lineTo(X(720), y(0)); g.fill(); g.globalAlpha = 1; plot(g, E.filter(q => q[1] > 0).map(([a, v]) => [X(a), y(v)]), c.rear); plot(g, I.filter(q => q[1] > 0).map(([a, v]) => [X(a), y(v)]), c.front); const x = now(g, X, c, 18, H), k = own(this.a, 0); dot(g, x, y(exhaustAt(k, this.tune).lift), c.rear); dot(g, x, y(intakeAt(k, this.tune).lift), c.front); g.textAlign = 'left'; g.fillStyle = c.mute; g.fillText('Valve lift, cylinder 1:', 4, 12); g.fillStyle = c.rear; const q = g.measureText('Valve lift, cylinder 1: ').width + 4; g.fillText('exhaust', q, 12); g.fillStyle = c.front; g.fillText('intake', q + g.measureText('exhaust  ').width, 12); },
      torque: (g, w, H, c) => { const P = this.trace(), X = v => 4 + v / 720 * (w - 8), A = range(0, 720, 4), one = i => A.map(a => gasTorque(P, Math.floor(own(a, i)))), all = [0, 1, 2, 3, 4, 5].map(one), sum = A.map((_, k) => all.reduce((s, q) => s + q[k], 0)), hi = Math.max(...sum, ...all[0]) * 1.1, lo = Math.min(...sum, ...all[0]) * 1.15, y = v => 20 + (hi - v) / (hi - lo) * (H - 38); g.strokeStyle = c.line; g.lineWidth = 1; g.beginPath(); g.moveTo(4, y(0)); g.lineTo(w - 4, y(0)); g.stroke(); g.globalAlpha = .45; all.forEach(q => plot(g, A.map((a, k) => [X(a), y(q[k])]), c.mute, 1)); g.globalAlpha = 1; plot(g, A.map((a, k) => [X(a), y(sum[k])]), c.rear, 2); const x = X(this.a); g.strokeStyle = c.ink; g.beginPath(); g.moveTo(x, 18); g.lineTo(x, H - 14); g.stroke(); g.textAlign = 'left'; g.fillStyle = c.mute; g.fillText('Push on the crank: each cylinder, and', 4, 12); g.fillStyle = c.rear; g.fillText('all six', 4 + g.measureText('Push on the crank: each cylinder, and ').width, 12); g.fillStyle = c.mute; g.textAlign = 'center'; g.fillText('two turns of the crank (modelled)', w / 2, H - 2); },
    }[kind]; return this.ch = chart(132, draw);
  }

  /* ---------- every frame ---------- */
  update(dt) {
    const { car, audio, stage, M = car.M } = this.app, tgt = this.rev ? 7150 : this.target, k = this.rev ? 5200 : tgt > this.rpm ? 4200 : 3400; this.rpm += clamp(tgt - this.rpm, -k * dt, k * dt); this.th += ((this.rev ? 1 : this.rpm < tgt - 30 ? .8 : .18) - this.th) * Math.min(1, dt * 7); audio.set(this.rpm, this.th, Math.min(1, this.rpm / 500)); M.hot.emissiveIntensity = Math.pow(clamp((this.rpm - 3500) / 3700), 2) * .55;
    if (Math.abs(this.e - this.eT) > .0005) { const was = this.e; this.e += clamp(this.eT - this.e, -dt / 2.2, dt / 2.2); if (Math.abs(this.e - this.eT) < .001) this.e = this.eT; car.setExplode(this.e); stage.shadow(); if (this.e === 0 || was === 0 || this.e === 1) this.states(); if (this.e === 1) this.relabel(); }
    const lp = !this.paused && !this.sel && this.L?.steps[this.step]?.loop; if (lp) { let q = this.a; if (q < lp[0] - .01 && q + 720 <= lp[1]) q += 720; if (q < lp[0] - .01 || q > lp[1] + 40) q = lp[0]; if (q >= lp[1]) { this.wait = (this.wait || 0) + dt; if (this.wait > .7) { q = lp[0]; this.wait = 0; } } else q = Math.min(lp[1], q + this.rpm * 6 * dt / this.slow); this.a = q % 720; }
    else if (!this.paused) this.a = (this.a + this.rpm * 6 * dt / this.slow) % 720; else if (this.a !== +this.hand?.input.value) this.hand?.set(Math.round(this.a)); const a = this.a, N = car.nodes, spin = this.paused ? 0 : dt; poseEngine(car, a, this.tune); for (const g of [0, 1]) N['spool' + g].rotation.x += spin * (this.rpm < 1 ? 0 : 4 + this.rpm / 260) * (g ? 1 : 1.04); N.throttle.rotation.z = -Math.PI / 2 * .06 - .12 * (1 - this.th);
    /* gas in the cylinders */
    const L = this.L || LESSONS[0], S = this.step >= 0 ? L.steps[this.step] : null, inside = this.view === 'cut' && !this.sel && !this.eT && this.e === 0 && (S ? S.on.includes('pistons') : L.s.includes('pistons')), C = this.C ||= { fire: new THREE.Color('#ffd9a0'), burn: new THREE.Color('#ff7a22'), ex: new THREE.Color('#a8674a'), air: new THREE.Color('#5fb4f2'), hi: new THREE.Color('#8d5bd6') };
    for (let i = 0; i < 6; i++) {
      const c = own(a, i), y = ENG.crankY + pistonAt(a, i).y + ENG.comp, H = TOP + .003 - y, m = this.gas[i], u = m.material.uniforms, dens = clamp(.012 / H, .10, 1); m.visible = inside; if (inside) { m.position.y = y + H / 2; m.scale.y = Math.max(.001, H - .0008); if (c < 180) { u.c.value.copy(C.fire).lerp(C.burn, sstep(4, 70, c)).lerp(C.ex, sstep(80, 175, c)); u.a.value = lerp(.95, .30, sstep(10, 170, c)); } else if (c < 360) { u.c.value.copy(C.ex); u.a.value = .26; } else if (c < 540) { u.c.value.copy(C.air); u.a.value = .10 + .16 * sstep(365, 460, c); } else { u.c.value.copy(C.air).lerp(C.hi, sstep(560, 700, c)); u.a.value = .26 + .5 * dens; } }
      const sp = inside && (c > 702 || c < 4); this.spark[i].visible = sp; if (sp) this.spark[i].material.opacity = .9; const s = this.spray[i], on = inside && this.view === 'cut' && c > 400 && c < 474; s.visible = on; if (on) { s.material.uniforms.a.value = .85 * Math.min(1, (c - 400) / 8, (474 - c) / 8); s.material.uniforms.t.value = a; s.scale.setScalar(Math.min(1, H / .055)); }
      if (this.cy) { const d = this.cy.children[i], q = Math.floor(c / 180) % 4, t = d.lastChild; if (t.textContent !== STROKES[q]) { t.textContent = STROKES[q]; d.className = q === 0 ? 'fire' : ''; } }
    }
    const show = this.view === 'cut' && !this.sel && this.e === 0, fl = .25 + this.rpm / 7200 * 1.6; for (const f of this.flows) f.step(spin, fl * (f.k === 'oil' ? 1.1 : f.k === 'hot' || f.k === 'cold' ? .8 : 2.2), show && (S?.flows || L.flows).includes(f.k) && !(S && (S.quiet && !S.flows || L.id === 'overview' && this.step)) ? (f.k === 'oil' ? .85 : .32 + .5 * this.rpm / 7200 + (f.k === 'hot' || f.k === 'cold' ? .3 : 0)) : 0);
    if (this.big && this.outF) this.big.set(this.outF()); this.fr = (this.fr || 0) + 1; if (this.ch && (this.kind !== 'power' ? this.fr % 2 === 0 && (!this.paused || this._ha !== a) : Math.abs(this.rpm - (this.cr || 0)) > 12)) { this.cr = this.rpm; this._ha = a; this.ch.draw(); } if (this.rev) this.sl?.set(this.rpm);
    this.labels.draw(V3); if (!this.paused || this._pa !== a || Math.abs(this.rpm - tgt) > 1 || this.e !== this.eT) { stage.shadow(); stage.touch(); } this._pa = a;
  }
}
