import * as THREE from 'three';
import { h, seg, btn, hud } from '../ui.js';
import { CAR, torque, drag, MPH } from '../sim.js';
import { Smoke, Skids } from '../fx.js';
import { clamp, lerp } from '../kernel.js';
import { outside } from './launch.js';
const c = CAR, m = c.mass + c.driver, W = m * c.g, a = c.L * (1 - c.front), b = c.L * c.front, Iz = 2950, MU = 1.08, REAR = 1.19; // REAR: the wider 285 rear tyres grip a little more than the 275 fronts, est.
const TUNE = {
  '4wd':  { cap: .72, min: .10, spin: .16, free: 2 },
  '4wds': { cap: 1.55, min: .02, spin: .30, free: 5 },
  '2wd':  { cap: 9, min: 0, spin: .50, free: 11 },
}; // cap: rear force at which the clutch starts sending torque forward, min: front share at rest, spin, free: rear wheelspin allowed with DSC off, as a share of road speed and at least so many m/s, like a middle setting of M Traction Control
/* Rear tyres. kx, ky: slip at peak grip along and across the tyre; past the peak grip falls away towards `slide`. IW: both rear wheels, IE: engine and flywheel, kg m2, est. */
const TYRE = { kx: .10, ky: .15, slide: .80 }, IW = 3.4, IE = .15, LIMIT = 7200;
const grab = p => p < 1 ? p * (1.5 - .5 * p * p) : TYRE.slide + (1 - TYRE.slide) / (1 + .30 * (p - 1) ** 2);
/* Stability control. It may brake one wheel and cut engine torque. Nothing in here, or anywhere else but steer(), writes the steering angle.
   yaw: turning faster than the steering asks for (rad/s), slide: slide angle allowed (rad), run: turning slower than asked (rad/s), grip: share of rear grip the engine may use. */
const DSC = {
  on:  { yaw: .08, slide: .07, run: .12, grip: .92, spin: .06, free: .7, text: 'Steps in at the first sign of a slide.' },
  mdm: { yaw: .42, slide: .26, run: .35, grip: 1.20, spin: .15, free: 1.6, text: 'Lets the tail step out about 15° before it helps.' },
  off: { text: 'No stability control. ABS still works, and M Traction Control sits at a middle setting. 2WD needs this.' },
};
const LOCK = .62, T2 = .80; // full lock at the front wheels (rad), half the track (m)
const WHEEL = ['front left', 'front right', 'rear left', 'rear right'];
/* A key is all or nothing, so holding one winds the wheel to about the angle the front tyres can use at that speed. */
const keyLock = v => clamp(c.L * MU * c.g / Math.max(9, v * v) + .10, .10, .58);
export class Drive {
  id = 'drive'; label = 'Drive'; look = 'day';
  constructor(app) { this.app = app; this.tune = TUNE; this.mode = '4wds'; this.dsc = 'mdm'; this.keys = {}; this.in = { gas: 0, brake: 0, hand: 0, steer: 0, hold: null }; this.drag = null; this.best = 0; const map = { ArrowUp: 'gas', w: 'gas', ArrowDown: 'brake', s: 'brake', ArrowLeft: 'left', a: 'left', ArrowRight: 'right', d: 'right', ' ': 'hand' }; const f = on => e => { if (this.app.cur !== this || e.metaKey || e.ctrlKey) return; const k = map[e.key.length === 1 ? e.key.toLowerCase() : e.key]; if (k) { this.keys[k] = on; e.preventDefault(); if (on) { this.app.askSound(); if (document.activeElement?.tagName === 'BUTTON') document.activeElement.blur(); } } else if (on && e.key.toLowerCase() === 'r') this.reset(); }; addEventListener('keydown', f(1)); addEventListener('keyup', f(0)); addEventListener('blur', () => { this.keys = {}; this.drag = null; }); }
  build() {
    if (this.g) return; const g = this.g = new THREE.Group(); this.app.stage.scene.add(g); this.smoke = new Smoke(640); this.skid = new Skids(3600); g.add(this.smoke.mesh, this.skid.mesh);
    const P = []; for (let i = 0; i < 8; i++) P.push([22 + i * 18, 0]); for (let i = 0; i < 20; i++) { const t = i / 20 * Math.PI * 2; P.push([Math.cos(t) * 21, 42 + Math.sin(t) * 21]); } for (const [x, z] of [[95, -30], [97, -40], [95, -50], [-95, -30], [-97, -40], [-95, -50]]) P.push([x, z]); this.cones = P.map(([x, z]) => ({ x, z, x0: x, z0: z, y: 0, vx: 0, vy: 0, vz: 0, r: 0, w: 0, hit: false }));
    const geo = new THREE.LatheGeometry([[.0, .0], [.19, .0], [.19, .025], [.12, .03], [.028, .50], [.0, .50]].map(p => new THREE.Vector2(...p)), 20); this.im = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: '#ff5a12', roughness: .6 }), P.length); this.im.frustumCulled = false; g.add(this.im); this.place();
    { // light masts and a tyre wall give the eye something to measure speed against
      const dark = new THREE.MeshStandardMaterial({ color: '#3a4046', roughness: .7, metalness: .4 }), mast = new THREE.InstancedMesh(new THREE.CylinderGeometry(.09, .16, 14, 10).translate(0, 7, 0), dark, 28), head = new THREE.InstancedMesh(new THREE.BoxGeometry(2.4, .28, .5).translate(0, 14, 0), dark, 28), M = new THREE.Matrix4(); for (let i = 0; i < 28; i++) { const t = i / 28 * Math.PI * 2, x = Math.sign(Math.cos(t)) * Math.abs(Math.cos(t)) ** .6 * 150, z = -5 + Math.sign(Math.sin(t)) * Math.abs(Math.sin(t)) ** .6 * 110; M.makeRotationY(-t + Math.PI / 2).setPosition(x, 0, z); mast.setMatrixAt(i, M); head.setMatrixAt(i, M); }
      const wall = { geometry: new THREE.BoxGeometry(2.3, .9, .5).translate(0, .45, 0), material: new THREE.MeshStandardMaterial({ roughness: .8 }) }, red = new THREE.Color('#b9202c'), wht = new THREE.Color('#878f94'), P = []; for (let x = -156; x <= 156; x += 2.4) P.push([x, -121, 0], [x, 111, 0]); for (let z = -119; z <= 110; z += 2.4) P.push([-157, z, 1], [157, z, 1]); const w2 = new THREE.InstancedMesh(wall.geometry, wall.material, P.length); P.forEach(([x, z, r], i) => { M.makeRotationY(r * Math.PI / 2).setPosition(x, 0, z); w2.setMatrixAt(i, M); w2.setColorAt(i, (i >> 2) % 6 < 3 ? wht : red); }); for (const o of [mast, head, w2]) { o.frustumCulled = false; g.add(o); } this.far = [mast, head, w2]; }
    const pads = document.createElement('div'); pads.className = 'pads'; const pb = (k, t) => { const e = h('button', { type: 'button' }, t); const on = v => ev => { ev.preventDefault(); this.keys[k] = v; e.classList.toggle('on', !!v); if (v) this.app.askSound(); }; e.addEventListener('pointerdown', on(1)); for (const q of ['pointerup', 'pointercancel', 'pointerleave']) e.addEventListener(q, on(0)); return e; }; pads.append(h('div', {}, pb('left', 'Left'), pb('right', 'Right')), h('div', {}, pb('brake', 'Brake'), pb('gas', 'Gas'))); document.body.append(pads); this.pads = pads;
    const cv = this.app.stage.r.domElement; // drag sideways to steer: the angle holds for as long as the finger or button is down
    cv.addEventListener('pointerdown', e => { if (this.app.cur !== this || this.drag) return; this.drag = { id: e.pointerId, x: e.clientX, k: 0 }; try { cv.setPointerCapture(e.pointerId); } catch {} this.app.askSound(); });
    cv.addEventListener('pointermove', e => { if (this.drag?.id === e.pointerId) this.drag.k = clamp((this.drag.x - e.clientX) / Math.min(300, innerWidth * .4), -1, 1); });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) cv.addEventListener(n, e => { if (this.drag?.id === e.pointerId) this.drag = null; });
  }
  place() { const M = new THREE.Matrix4(), q = new THREE.Quaternion(), ax = new THREE.Vector3(1, 0, .3).normalize(); this.cones.forEach((k, i) => { q.setFromAxisAngle(ax, k.r); M.compose(new THREE.Vector3(k.x, k.y, k.z), q, new THREE.Vector3(1, 1, 1)); this.im.setMatrixAt(i, M); }); this.im.instanceMatrix.needsUpdate = true; }
  enter() {
    this.build(); this.g.visible = true; this.pads.classList.add('on'); const { stage, car, panel, hud: H } = this.app; car.setStates(P => outside(P) ? 'solid' : 'hidden'); const f = stage.floor.material.uniforms; f.mode.value = 2; f.fade.value = 220; stage.floor.scale.setScalar(4); stage.noMirror = [this.smoke.mesh, this.skid.mesh, this.im, ...this.far]; stage.ctl.enabled = false; stage.fly = null; this.hud = hud(); H.append(...this.hud); this.sc = h('b'); this.bs = h('b'); this.reset();
    const say = h('p', { class: 'note' }), tell = x => { say.textContent = (x ? x + ' ' : '') + DSC[this.dsc].text; };
    const s = seg('Driven wheels', [['4wd', '4WD'], ['4wds', '4WD Sport'], ['2wd', '2WD']], this.mode, v => { this.mode = v; if (v === '2wd' && this.dsc !== 'off') { this.dsc = 'off'; d.set('off'); tell('DSC is now off.'); } else tell(); });
    const d = seg('Stability control', [['on', 'DSC on'], ['mdm', 'M Dynamic'], ['off', 'DSC off']], this.dsc, v => { this.dsc = v; if (v !== 'off' && this.mode === '2wd') { this.mode = '4wds'; s.set('4wds'); tell('2WD only works with DSC off, so the car is back in 4WD Sport.'); } else tell(); });
    s.classList.add('keep'); d.classList.add('keep'); tell(); this.gauge(H);
    panel.append(h('h2', {}, 'Proving ground'), h('p', {}, 'Arrow keys or WASD to drive, space for the handbrake, R to reset. The skidpad is on your right, the slalom straight ahead, the oval on your left.'), s, d, say,
      h('p', { class: 'note' }, 'Only you turn the wheel. Holding a key winds it on, and letting go runs it back to straight, because a key cannot hold an angle. To hold one, drag sideways on the scene or use a gamepad.'),
      h('p', { class: 'note' }, 'When DSC helps, it brakes a single wheel or cuts engine power. It never steers, and the picture by the speedometer lights the wheel it is braking.'),
      h('div', { class: 'big' }, h('div', {}, this.sc, h('span', {}, 'drift points')), h('div', {}, this.bs, h('span', {}, 'best drift'))), h('div', { class: 'row' }, btn('Reset car and cones', () => this.reset())));
  }
  /* A small plan view of the car in the speedometer: front wheels at the real steering angle, a wheel lit while DSC brakes it, and a line of text saying why. */
  gauge(H) {
    const w = (x, y) => `<g transform="translate(${x} ${y})"><rect x="-4" y="-8" width="8" height="16" rx="2" fill="currentColor"/></g>`;
    const e = h('div', { 'aria-hidden': 'true', html: `<svg viewBox="0 0 56 84" style="display:block;height:clamp(52px,6vw,84px)"><rect x="14" y="5" width="28" height="74" rx="9" fill="none" stroke="currentColor" stroke-opacity=".45" stroke-width="2"/><path d="M19 27q9-5 18 0M20 61q8 3 16 0" fill="none" stroke="currentColor" stroke-opacity=".45" stroke-width="2"/>${w(9, 19)}${w(47, 19)}${w(9, 65)}${w(47, 65)}</svg>` });
    this.wh = [...e.querySelectorAll('g')]; this.note = h('div', { role: 'status', style: 'position:absolute;left:0;white-space:nowrap;background:var(--card);border-radius:8px;padding:9px 14px;font-weight:500;opacity:0;transition:opacity .15s' }); this.noteT = 0; this.mob = null; H.append(e, this.note);
  }
  exit() { this.g.visible = false; this.pads.classList.remove('on'); this.keys = {}; this.drag = null; const { stage, car, audio } = this.app, f = stage.floor.material.uniforms; f.mode.value = 0; f.fade.value = 17; stage.floor.scale.setScalar(1); f.o.value.set(0, 0); f.yaw.value = 0; f.mv.value = 0; stage.noMirror = null; stage.ctl.enabled = true; stage.floor.position.set(0, 0, 0); car.root.position.set(0, 0, 0); car.root.rotation.y = 0; car.sprung.rotation.set(0, 0, 0); car.spinWheels(0, 0); stage.key.position.set(3.5, 9, 4.5); stage.key.target.position.set(0, 0, 0); stage.cam.position.set(-6, 1.8, 4); stage.ctl.target.set(0, .6, 0); audio.set(800, 0, 0); stage.shadow(); }
  reset() { this.q = { x: 0, z: 0, yaw: 0, vx: 0, vy: 0, r: 0, d: 0, gear: 0, rpm: 850, ax: 0, ay: 0, spin: 0, cut: 0, th: 0, wb: [0, 0, 0, 0], tc: 0, why: '', sh: 0, wr: 0, slip: 0, pr: 0, lim: 0 }; this.ask = 0; this.side = 0; this.pts = 0; this.run = 0; this.idle = 0; this.cam = null; this.puff = {}; this.cones?.forEach(k => Object.assign(k, { x: k.x0, z: k.z0, y: 0, vx: 0, vy: 0, vz: 0, r: 0, w: 0, hit: false })); if (this.im) this.place(); this.skid?.clear(); }
  /* Collect what the driver is asking for: keys, touch pads, a sideways drag, or a gamepad. */
  read() {
    const K = this.keys, I = this.in, g = [...(navigator.getGamepads?.() || [])].find(p => p?.connected); I.steer = (K.left ? 1 : 0) - (K.right ? 1 : 0); I.gas = K.gas ? 1 : 0; I.brake = K.brake ? 1 : 0; I.hand = K.hand ? 1 : 0; I.hold = this.drag ? this.drag.k * LOCK : null;
    if (g) { const x = g.axes[0] || 0, k = Math.max(0, Math.abs(x) - .08) / .92; if (k && I.hold === null && !I.steer) I.hold = -Math.sign(x) * k ** 1.7 * LOCK; I.gas = Math.max(I.gas, g.buttons[7]?.value || 0); I.brake = Math.max(I.brake, g.buttons[6]?.value || 0); if (g.buttons[0]?.pressed) I.hand = 1; }
  }
  /* The only place that sets the steering angle, and it looks at the driver's input alone. The hands have a limited speed: 60 degrees a second at the road wheels winding on, quicker into a slide or back to straight, where the front tyres pull the same way. */
  steer(dt, v, beta) {
    const q = this.q, I = this.in; let want = 0, rate = 1.4;
    if (I.hold !== null) { want = I.hold; rate = 2.0; this.side = 0; }
    else if (I.steer) { if (this.side !== I.steer) { this.side = I.steer; this.ask = Math.max(0, q.d * I.steer); } this.ask = Math.max(this.ask, keyLock(v), I.steer * beta > 0 ? Math.min(LOCK, Math.abs(beta) + .06) : 0); want = I.steer * this.ask; rate = q.d * I.steer < 0 ? 2.4 : I.steer * beta > .02 ? 1.5 : 1.05; } // steering into a slide may use more lock; once wound on, it stays until the key is released
    else this.side = 0;
    q.d += clamp(want - q.d, -rate * dt, rate * dt);
  }
  /* One small time step. The rear wheels have their own speed: the engine drives them, the tyres pull back, and the difference to the road is wheelspin.
     A tyre has one budget of grip, spent along the direction it slips. Spinning wheels spend it going forwards, which leaves little to hold the tail: that is a power slide. */
  physics(dt) {
    const q = this.q, I = this.in, Q = this.tune[this.mode], S_ = DSC[this.dsc], help = this.dsc !== 'off', v = Math.max(0, q.vx), sp = Math.hypot(q.vx, q.vy), rev = I.brake > .1 && q.vx < .6 && sp < 2, br = rev ? 0 : I.brake, beta = Math.atan2(q.vy, Math.max(3, q.vx));
    this.steer(dt, v, beta); q.th += (I.gas - q.th) * Math.min(1, dt * 11); const gas = q.th > .02 ? q.th : 0;
    const Ff = W * c.front - m * q.ax * c.h / c.L, Fr = W * (1 - c.front) + m * q.ax * c.h / c.L, grip = (F, F0) => MU * (1 - .18 * (F / F0 - 1)) * F, Df = grip(Math.max(500, Ff), W * c.front), Dr = grip(Math.max(500, Fr), W * (1 - c.front)) * REAR; // a tyre pressed twice as hard does not grip twice as hard
    /* gearbox and engine speed */
    q.cut = Math.max(0, q.cut - dt); const G = c.ratios[q.gear] * c.fd, toRpm = 30 / Math.PI * G, wr = Math.max(0, q.wr) * toRpm; q.rpm += (clamp(Math.max(wr, 850 + gas * 1500 * (1 - clamp(Math.max(v, q.wr * c.rw) / 8))), 850, 7250) - q.rpm) * Math.min(1, dt * 22);
    if (q.cut <= 0) { const road = sp / c.rw * toRpm, next = road * c.ratios[Math.min(7, q.gear + 1)] / c.ratios[q.gear]; // with the tyres spinning, change up only if the road speed can use the next gear
      if (wr > (gas > .5 ? 6950 : 3600) && q.gear < 7 && (q.slip < .25 || next > 2600)) { q.gear++; q.cut = .16; q.sh = 1; } else if (q.gear > 0 && wr * c.ratios[q.gear - 1] / c.ratios[q.gear] < (gas > .5 ? 5400 : 2000)) { q.gear--; q.cut = .14; q.sh = -1; } }
    if (wr > LIMIT) q.lim = 1; else if (wr < LIMIT - 130) q.lim = 0; // rev limiter
    const lo = clamp((Math.max(sp, Math.abs(q.slip) > .3 ? 9 : 0) - 1.5) / 3), vv = Math.max(1.5, Math.abs(q.vx)), lat = clamp(Math.abs(q.ay) / (MU * c.g), 0, 1), room = Math.sqrt(Math.max(.05, 1 - lat * lat));
    /* DSC: compare the turn the steering asks for with the turn the car is making */
    const tgt = [0, 0, 0, 0]; let cut = 0, why = '';
    if (help && lo > .5 && q.vx > 0) {
      const ref = clamp(q.vx * q.d / (c.L * (1 + (q.vx / 24) ** 2)), -.92 * MU * c.g / vv, .92 * MU * c.g / vv), sg = Math.sign(q.r) || 1, slide = beta * sg < 0 ? Math.abs(beta) : 0;
      const o = clamp(Math.max((q.r - ref) * sg - S_.yaw, 0) / .30 * clamp(slide / S_.slide) + Math.max(0, slide - S_.slide) / .10), u = o > 0 ? 0 : clamp((ref * Math.sign(q.d || 1) - q.r * Math.sign(q.d || 1) - S_.run) / .35) * clamp(1 - slide / .1);
      if (o > .02) { tgt[sg > 0 ? 1 : 0] = o * .80 * Df * (.5 + .22 * lat); cut = o * .9; why = 'out'; } // tail coming round: brake the outside front
      else if (u > .05) { tgt[q.d > 0 ? 2 : 3] = u * .55 * Dr * (.5 - .22 * lat); cut = u * .6; why = 'wide'; } // running wide: brake the inside rear
    }
    /* engine torque at the wheels, shared between the axles, then trimmed as wheelspin passes what the setting allows */
    let drive = q.lim ? 0 : gas * torque(q.rpm) * G * c.loss / c.rw * (q.cut > .08 ? .4 : 1) * (1 - q.tc), share = 0; if (this.mode !== '2wd') { const cap = Dr * room * Q.cap; share = clamp((drive - cap) / Math.max(1, drive), Q.min, .5); }
    let Fxf = drive * share, Tr = drive - Fxf; if (help) { const cap = Dr * Math.max(.25, room) * S_.grip, full = Tr / Math.max(.1, 1 - q.tc); if (full > cap) { const k = 1 - cap / full; if (k > cut) { cut = k; why ||= 'spin'; } } }
    const A = help ? S_ : Q, over = q.wr * c.rw - q.vx, may = Math.max(A.free, sp * A.spin / (1 - A.spin)); Tr *= clamp(1 - (over - may) / (.35 * may));
    for (let i = 0; i < 4; i++) q.wb[i] += (tgt[i] - q.wb[i]) * Math.min(1, dt / .07); q.tc += (cut - q.tc) * Math.min(1, dt / (cut > q.tc ? .06 : .18)); if (why) q.why = why;
    if (rev) Tr = q.vx > -7 ? -5200 : 0; let Tb = !gas && !rev && Math.abs(q.wr) * c.rw > .6 ? 900 + Math.abs(q.vx) * 14 + (q.vx < 0 ? 900 : 0) : 0; // engine braking, whichever way the wheels turn
    if (br) { const B = MU * W * .94 * br, keep = (D, al, pk, k) => D * .97 * Math.sqrt(1 - (k * clamp(Math.abs(al) / pk)) ** 2); Fxf -= Math.min(B * .66, keep(Df, q.af || 0, .17, .62)); Tb += Math.min(B * .34, keep(Dr, q.ar || 0, .14, .93) * .86); } // ABS gives up some braking in a corner so the tyres can still steer
    Fxf -= (q.wb[0] + q.wb[1]) * Math.sign(q.vx); Tb += q.wb[2] + q.wb[3]; if (I.hand) Tb = 16000; Fxf = clamp(Fxf, -Df * .97, Df * .95);
    /* rear axle: slip along and across, one grip budget, then the wheel's own speed */
    const vyr = q.vy - b * q.r, wv = q.wr * c.rw, V = Math.max(Math.abs(q.vx), Math.abs(wv), 1.2), sx = (wv - q.vx) / V, sy = vyr / Math.max(Math.abs(q.vx), Math.abs(wv) * .75, 1.5), px = sx / TYRE.kx, py = sy / TYRE.ky, p = Math.hypot(px, py), F = Dr * grab(p), Fxr = p > 1e-5 ? F * px / p : 0, Fyr = p > 1e-5 ? -F * py / p : 0;
    const I_ = IW + IE * G * G * (I.hand ? .1 : 1), K = Dr * (p > 1 ? 1 / p : 1.5) / (TYRE.kx * V) * c.rw * c.rw; let w = q.wr + dt * (Tr - Fxr) * c.rw / (I_ + dt * K); if (Tb) { const dw = dt * Tb * c.rw / (I_ + dt * K); w = Math.abs(w) <= dw && (I.hand || sp < .5) ? 0 : w - Math.sign(w) * Math.min(dw, Math.abs(w)); } q.wr = w; q.slip = sx; q.pr = p;
    /* front axle: sideways slip measured at the wheel itself, so it stays right when the car is nearly side-on */
    const cs = Math.cos(q.d), sn = Math.sin(q.d), vyf = q.vy + a * q.r, fx = q.vx * cs + vyf * sn, fy = vyf * cs - q.vx * sn, af = -Math.atan2(fy, Math.max(1.5, Math.abs(fx))), ar = -Math.atan2(vyr, vv), Fyf = Df * Math.sin(1.42 * Math.atan(11.5 * af)) * Math.sqrt(Math.max(.05, 1 - (Fxf / Df) ** 2));
    const Mz = a * (Fyf * cs + Fxf * sn) - b * Fyr + T2 * (q.wb[0] + q.wb[2] - q.wb[1] - q.wb[3]), Fx = Fxr + Fxf * cs - Fyf * sn - Math.sign(q.vx) * (drag(q.vx) + .012 * W * clamp(Math.abs(q.vx))), Fy = Fyr + Fyf * cs + Fxf * sn;
    q.ax += (Fx / m - q.ax) * Math.min(1, dt * 12); q.ay += (Fy / m - q.ay) * Math.min(1, dt * 12); q.vx += (Fx / m + q.r * q.vy) * dt; q.vy += (Fy / m - q.r * q.vx) * dt; q.r += Mz / Iz * dt;
    if (lo < 1) { const kr = q.vx * Math.tan(q.d) / c.L; q.r = lerp(kr, q.r, lo); q.vy = lerp(b * kr, q.vy, lo); } // walking pace with the tyres rolling: simply follow the front wheels
    if (!gas && !I.brake && sp < .15) { q.vx = 0; q.wr = 0; } if (br && sp < .25) { q.vx = 0; q.wr = 0; }
    q.yaw += q.r * dt; const C = Math.cos(q.yaw), S = Math.sin(q.yaw); q.x += (C * q.vx - S * q.vy) * dt; q.z += (-S * q.vx - C * q.vy) * dt; const hx = Math.abs(q.x) > 154.4, hz = q.z < -118.4 || q.z > 108.4; if (hx || hz) { let U = C * q.vx - S * q.vy, Z = -S * q.vx - C * q.vy; if (hx) { if (U * q.x > 0) U *= -.25; q.x = clamp(q.x, -154.4, 154.4); } if (hz) { if (Z * q.z > 0) Z *= -.25; q.z = clamp(q.z, -118.4, 108.4); } q.vx = C * U - S * Z; q.vy = -S * U - C * Z; q.r *= .9; } // tyre wall: bounce a little, then scrape along it
    q.af = af; q.ar = ar; q.br = br; q.spin = clamp((q.slip - .06) * 1.4);
  }
  /* Say what DSC is doing while it does it, and show the steering angle. */
  showHelp(dt) {
    const q = this.q, W4 = q.wb, i = W4.indexOf(Math.max(...W4)), on = W4[i] > 500, cut = q.tc > .12; this.wh.forEach((g, k) => { const r = g.firstChild; r.setAttribute('transform', k < 2 ? `rotate(${(-q.d * 57.3).toFixed(1)})` : ''); r.setAttribute('fill', W4[k] > 500 ? '#ff7a1a' : 'currentColor'); });
    const t = on ? `DSC is braking the ${WHEEL[i]} wheel${cut ? ' and cutting power' : ''}: ${q.why === 'wide' ? 'the nose is running wide' : 'the tail is stepping out'}` : cut ? 'DSC is cutting power: the rear tyres are at their limit' : ''; this.noteT = Math.max(0, this.noteT - dt); if (t && (this.noteT < .35 || t.length > this.note.textContent.length)) { this.note.textContent = t; this.noteT = .8; } this.note.style.opacity = this.noteT > 0 ? 1 : 0;
    const mob = this.app.stage.w <= 820; if (mob !== this.mob) { this.mob = mob; Object.assign(this.note.style, mob ? { top: 'calc(100% + 8px)', bottom: 'auto', whiteSpace: 'normal', fontSize: '13px', width: 'min(280px, 80vw)' } : { top: 'auto', bottom: 'calc(100% + 8px)', whiteSpace: 'nowrap', fontSize: '', width: '' }); }
  }
  update(dt) {
    const { stage, car, audio } = this.app, q = this.q, I = this.in, n = Math.max(1, Math.ceil(dt / .004)); this.read(); for (let i = 0; i < n; i++) this.physics(dt / n); const C = Math.cos(q.yaw), S = Math.sin(q.yaw), sp = Math.hypot(q.vx, q.vy), beta = Math.atan2(q.vy, Math.max(.1, q.vx)); car.root.position.set(q.x, 0, q.z); car.root.rotation.y = q.yaw; const B = car.sprung.rotation; B.z += (q.ax * .0024 - B.z) * Math.min(1, dt * 8); B.x += (q.ay * .0036 - B.x) * Math.min(1, dt * 8);
    const w = q.vx / c.rw * dt; car.spinWheels({ FL: w, FR: w, RL: q.wr * dt, RR: q.wr * dt }, q.d); const f = stage.floor.material.uniforms; stage.floor.position.set(q.x, 0, q.z); f.o.value.set(q.x, q.z); f.yaw.value = q.yaw; f.mv.value = clamp((sp - 8) / 40) * .75 * clamp(1 - Math.abs(beta) * 2.5); stage.key.position.set(q.x + 3.5, 9, q.z + 4.5); stage.key.target.position.set(q.x, 0, q.z);
    const rub = Math.hypot(q.wr * c.rw - q.vx, q.vy - b * q.r), slipR = clamp((q.pr - 1.1) / 1.4) * clamp(rub / 4), burn = clamp((rub - 2.5) / 9) * clamp(q.pr - 1), /* how fast the rubber is sliding decides how much it smokes */ slipF = clamp((Math.abs(q.af) - .14) * 5) * clamp(sp / 5) + (q.br && sp > 8 ? .25 : 0); const at = (lx, lz) => [q.x + C * lx + S * lz, q.z - S * lx + C * lz];
    for (const [id, lx, lz, k] of [['a', -1.4285, .80, slipR], ['b', -1.4285, -.80, slipR], ['c', 1.4285, .81, slipF], ['d', 1.4285, -.81, slipF]]) { const [x, z] = at(lx, lz); const rear = lx < 0; this.skid.mark(id, x, z, S, C, rear ? .135 : .125, clamp(k) * (rear ? .80 : .55)); const sm = rear ? burn : clamp(k - .55) * clamp(sp / 14) * .5; this.puff[id] = (this.puff[id] || 0) + sm * 74 * dt; while (this.puff[id] > 1) { this.puff[id]--; const back = rear ? Math.min(6, Math.max(0, q.wr * c.rw - q.vx)) * .28 : 0, j = () => Math.random() - .5; this.smoke.emit(x + j() * .3, .12, z + j() * .3, (C * q.vx - S * q.vy) * .30 - C * back + j() * 1.3, .25 + Math.random() * .5, (-S * q.vx - C * q.vy) * .30 + S * back + j() * 1.3, .24 + .46 * sm); } } this.smoke.step(dt);
    let mv = false; for (const k of this.cones) { const dx = k.x - q.x, dz = k.z - q.z, lx = C * dx - S * dz, lz = S * dx + C * dz; if (!k.hit && Math.abs(lx) < 2.4 && Math.abs(lz) < 1.02) { k.hit = true; k.vx = (C * q.vx - S * q.vy) * 1.15 + (Math.random() - .5) * 2; k.vz = (-S * q.vx - C * q.vy) * 1.15 + (Math.random() - .5) * 2; k.vy = 2 + sp * .16; k.w = 4 + sp * .4; } if (k.hit && (k.vy !== 0 || k.y > 0)) { mv = true; k.vy -= 9.8 * dt; k.x += k.vx * dt; k.z += k.vz * dt; k.y += k.vy * dt; k.r += k.w * dt; if (k.y < .12 && k.vy < 0) { k.y = .12; k.vy *= -.35; k.vx *= .6; k.vz *= .6; k.w *= .5; if (Math.abs(k.vy) < .5) { k.vy = 0; k.y = 0.001; k.r = Math.PI / 2; k.y = .10; k.vy = 0; k.done = 1; } } if (k.done) { k.vy = 0; k.vx = k.vz = 0; k.done = 0; k.y = 0; } } } if (mv) this.place();
    const ang = Math.abs(beta) * 57.3, dr = ang > 11 && sp > 2 && ang < 100; if (dr) { this.run += sp * Math.min(ang, 60) * dt * .12; this.idle = 0; } else if (this.run) { this.idle += dt; if (this.idle > .9) { this.pts += this.run; this.best = Math.max(this.best, this.run); this.run = 0; } } this.sc.textContent = Math.round(this.pts + this.run).toLocaleString('en-US'); this.bs.textContent = Math.round(Math.max(this.best, this.run)).toLocaleString('en-US');
    if (q.sh) { audio.shift(q.sh, q.cut); q.sh = 0; } audio.set(q.rpm, q.th * (1 - q.tc * .7), 1); audio.car({ v: sp, front: slipF, rear: slipR, brake: Math.max(q.br * (sp > .05 ? 1 : 0), Math.max(...q.wb) / 9000), abs: q.br > .8 && sp > 2 ? 1 : 0 }); this.showHelp(dt); this.hud.set(Math.abs(q.vx) < .3 ? 0 : sp * MPH, q.vx < -.3 ? 'R' : 'D' + (q.gear + 1), q.rpm, dr ? `Drift ${Math.round(ang)}°` : '');
    /* chase camera */
    const turn = Math.atan2(q.vy, Math.max(Math.abs(q.vx), 3)), vd = q.yaw + clamp(turn, -.9, .9) * .62 * clamp((sp - 1) / 5), mob = stage.w < 820, dist = (mob ? 9.4 : 7.0) + sp * .035; if (!this.cam) this.cam = { y: vd, p: new THREE.Vector3(q.x, 0, q.z) }; this.cam.y += (vd - this.cam.y) * (1 - Math.exp(-dt * 3.6)); const cy = this.cam.y; stage.cam.position.set(q.x - Math.cos(cy) * dist, 1.95 + sp * .008, q.z + Math.sin(cy) * dist); stage.ctl.target.set(q.x + Math.cos(cy) * 2.4, .75, q.z - Math.sin(cy) * 2.4); stage.cam.lookAt(stage.ctl.target); const fov = 36 + Math.min(12, sp * .2); if (Math.abs(stage.cam.fov - fov) > .05) { stage.cam.fov = fov; stage.cam.updateProjectionMatrix(); } stage.touch(); if (stage.tier > 1) stage.r.shadowMap.needsUpdate = true;
  }
}
