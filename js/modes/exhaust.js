// The exhaust, running: nine lessons, a cutaway, an exploded view and the car up on a lift.
import * as THREE from 'three';
import { h, btn, slider, seg, big, chart, plot, specs } from '../ui.js';
import { INFO, PARTS } from '../parts.js';
import { LESSONS, DEEP } from '../lessons-exhaust.js';
import { Labels } from '../callouts.js';
import { hpAt } from '../sim.js';
import { clamp, lerp, sstep, range } from '../kernel.js';
import { SR, SL, SO, SI, IT, XP, STUB, TIPS, LEN, heatU, gasT, growth, poseExhaust } from '../car/exhaust.js';
const INN = ['cat-bricks', 'muffler-baffles', 'muffler-pipes', 'box-wool', 'box-pipes', 'flap-gears'], NEED = { 'under-bricks': 'under-cats', 'muffler-wool': 'muffler', 'box-wool': 'centre-box', 'box-pipes': 'centre-box' }, V3 = new THREE.Vector3(), LIFT = 1.62, C = 500, F = c => Math.round(c * 1.8 + 32), num = v => Math.round(v).toLocaleString('en-US'), HOME = LESSONS[0].cam;
const APART = [[-6.7, 3.9, 5.5], [-.80, .30, .02]], UPCAM = [[-7.0, .34, 4.1], [-.25, LIFT + .22, 0]];

/* gas drawn inside the pipes: steady streaks, or separate pressure pulses. s runs from the turbine, so pulses pass from pipe to pipe without a seam */
class Gas {
  constructor(pts, r, s0, k) {
    const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), false, 'centripetal'), n = 8; this.k = k; this.len = c.getLength(); c.arcLengthDivisions = pts.length * 12; const g = new THREE.TubeGeometry(c, Math.max(14, Math.round(this.len / .014)), r, 14);
    this.u = { t: { value: 0 }, a: { value: 0 }, m: { value: 0 }, s0: { value: s0 }, L: { value: this.len }, hot: { value: 1 }, q: { value: new Float32Array(n).fill(-9) }, w: { value: new Float32Array(n) } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.u, vertexShader: 'uniform float s0,L;varying float s,f;void main(){s=s0+uv.x*L;vec4 m=modelViewMatrix*vec4(position,1.);f=abs(dot(normalize(normalMatrix*normal),normalize(-m.xyz)));gl_Position=projectionMatrix*m;}',
      fragmentShader: `uniform float t,a,m,hot,q[8],w[8];varying float s,f;void main(){float k=fract(s*6.-t),d=smoothstep(0.,.55,k)*(1.-smoothstep(.86,1.,k));vec3 c=mix(vec3(1.,.62,.30),vec3(1.,.34,.12),exp(-s*.45)*hot);float o=(.14+.80*d)*(.45+.55*f);if(m>.5){float P=0.,N=0.;for(int i=0;i<8;i++){float x=(s-q[i])/.17;float e=exp(-x*x)*abs(w[i]);if(w[i]>0.)P+=e;else N+=e;}c=mix(vec3(.62,.50,.42),vec3(1.,.30,.04),clamp(P*1.4,0.,1.));c=mix(c,vec3(.10,.42,.95),clamp(N*1.5,0.,1.));o=.10+.88*clamp(P+N,0.,1.)*(.55+.45*f);}gl_FragColor=vec4(c,o*a);}` }));
    this.mesh.renderOrder = 9; this.mesh.frustumCulled = false;
  }
  step(dt, v, amt, pulse) { const u = this.u; u.t.value = (u.t.value + dt * v) % 1000; u.a.value += (amt - u.a.value) * Math.min(1, dt * 7); u.m.value = pulse ? 1 : 0; this.mesh.visible = u.a.value > .015; }
}

/** How far the flaps open. Which modes open them is BMW's; where exactly in rpm and pedal is this model's estimate. */
export const flapMap = (mode, sound, rpm, ped) => { const f = rpm / 7200 * (.12 + .88 * ped); return !sound ? sstep(.40, .62, f) : mode === 'eff' ? sstep(.13, .36, f) : 1; };

export class ExhaustMode {
  id = 'exhaust'; label = 'Cat-back'; look = 'day';
  constructor(app) { Object.assign(this, { app, rpm: 900, target: 2600, ped: .25, load: .2, mode: 'eff', sound: true, fix: -1, open: 0, view: 'cut', L: null, step: -1, sel: null, e: 0, eT: 0, a: 0, open0: 0, slow: 300, health: 1, loud: 1, hard: .5, grow: 0, heat: 0 }); }

  build() {
    if (this.g) return; const g = this.g = new THREE.Group(); this.app.car.sprung.add(g); this.gas = []; const fz = (P, m) => P.map(([x, y, z]) => [x, y, z * m]), add = (P, r, s0, k, side) => { const q = new Gas(P, r, s0, k); q.side = side; g.add(q.mesh); this.gas.push(q); }, pts = (R, a, b, st = .03) => R.pts(a, b, st), n = SR.len, i0 = SI.len, M = [SR.S.length];
    for (const [S, side] of [[SR, 0], [SL, 1]]) { const m = side ? -1 : 1, len = S.len; add(pts(S, 0, S.len), .0285, 0, 'main', side); add(fz([...pts(SO, 0, SO.len), [TIPS.x1 - .10, TIPS.y, TIPS.zo]], m), .0255, len, 'outer', side); add(fz(pts(SI, 0, SI.len), m), .0205, len, 'inner', side);
      const a = SI.at(SI.len).p, st0 = STUB[0], room = [[a.x, a.y, a.z], [a.x - .05, a.y + .02, .125], [-2.045, .330, .105], [-1.985, .333, .140], [st0[0], st0[1], .182], [st0[0], st0[1], .236], [-1.965, .326, .275], [-1.985, .306, .270], [-2.035, TIPS.y, TIPS.zi], [-2.20, TIPS.y, TIPS.zi], [TIPS.x1 - .10, TIPS.y, TIPS.zi]]; add(fz(room, m), .0135, len + SI.len, 'room', side);
      add(fz([[st0[0], st0[1], .236], [-1.985, .345, .300], [-2.060, .352, .345], [-2.120, .320, .352], [-2.190, TIPS.y, TIPS.zo], [TIPS.x1 - .10, TIPS.y, TIPS.zo]], m), .0100, len + SI.len + .2, 'leak', side); add(fz([[-2.045, .300, .105], [XP.x, XP.y + .03, .085], [XP.x, XP.y, .05], [XP.x, XP.y, -.10], [XP.x, XP.y, -XP.l], [XP.x + .02, XP.y + .03, -XP.l - .03]], m), .0075, len + SI.len + .1, 'cross', side); }
    this.labels = new Labels(this.app, id => this.part(id));
  }
  enter() { this.build(); this.g.visible = true; const { stage: s } = this.app; this.min = s.ctl.minDistance; this.pol = s.ctl.maxPolarAngle; s.ctl.minDistance = .16; s.floor.material.uniforms.sh.value = 0; Object.assign(this, { e: 0, eT: 0, sel: null, L: null, view: 'cut', open0: 0, fix: -1, loud: 1, hot: 0, hard: .5, ped: .25, health: 1 }); this.light(1); this.home(1); }
  exit() { const { stage: s, car, audio } = this.app; this.g.visible = false; this.rev = false; this.labels.set([]); this.lift(0); this.light(0); audio.set(800, 0, 0); audio.car({ flap: -1, muf: 1 }); Object.assign(heatU.th, { value: 0 }); heatU.glow.value = 0; heatU.load.value = .3; this.heat = this.grow = 0; s.floor.material.uniforms.sh.value = 1; s.ctl.minDistance = this.min; s.ctl.maxPolarAngle = this.pol; car.cut = false; car.setExplode(0); poseExhaust(car, 0, 0); }
  /* the showroom light covers a whole car; pull it in so small parts shade each other. For the lift it comes from below */
  light(on, r = 2.5, at = [-.5, .2, 0], up = 1) {
    const k = this.app.stage.key, s = k.shadow, c = s.camera; this.was ||= { p: k.position.clone(), t: k.target.position.clone(), l: c.right, n: c.near, f: c.far, b: s.bias, nb: s.normalBias, rad: s.radius }; const w = this.was, d = w.p.clone().sub(w.t).normalize(); if (up < 0) d.set(-.30, -.82, .48).normalize();
    if (on) { k.target.position.set(...at); k.position.copy(k.target.position).addScaledVector(d, 5); Object.assign(c, { left: -r, right: r, top: r, bottom: -r, near: .5, far: 10 }); s.bias = -.0003; s.normalBias = .0022 * r; s.radius = 2.4; } else { k.position.copy(w.p); k.target.position.copy(w.t); Object.assign(c, { left: -w.l, right: w.l, top: w.l, bottom: -w.l, near: w.n, far: w.f }); s.bias = w.b; s.normalBias = w.nb; s.radius = w.rad; }
    c.updateProjectionMatrix(); k.target.updateMatrixWorld(); this.app.stage.shadow();
  }
  lift(on) { const { stage: s, car } = this.app; if (!!on === !!this.up) return; this.up = on; car.below = !!on; car.root.position.y = on ? LIFT : 0; s.envX = on ? Math.PI : 0; s.scene.environmentRotation.x = s.envX; s.ctl.maxPolarAngle = on ? 2.35 : this.pol; s.floor.material.uniforms.sh.value = on ? .35 : 0; on ? this.light(1, 2.9, [0, LIFT + .4, 0], -1) : this.light(1); }
  fly(c, d = 1.5) { this.app.stage.flyTo(c[0], c[1], d, 26); }
  apart(v) { if (v !== this.eT) v ? this.light(1, 3.0, [-.6, .4, 0]) : this.light(1); this.eT = v; }
  look2(v) { this.view = v; this.lift(v === 'lift'); this.apart(v === 'apart' ? 1 : 0); this.states(); this.relabel(); }

  home(first) {
    Object.assign(this, { L: null, step: -1, sel: null, ch: null, fix: -1, loud: 1 }); const p = this.app.panel; p.replaceChildren(); this.states(); this.relabel(); this.fly(this.view === 'apart' ? APART : this.view === 'lift' ? UPCAM : HOME, 1.6);
    p.append(h('h2', {}, 'The exhaust, turbo to tip'), h('p', {}, 'Everything behind the turbos, inside and out. Pick a lesson, or click any part.'),
      seg('View', [['cut', 'Complete'], ['open', 'Cutaway'], ['apart', 'Exploded'], ['lift', 'On a lift']], this.open0 ? 'open' : this.view, v => { this.open0 = v === 'open' ? 1 : 0; this.look2(v === 'open' ? 'cut' : v); this.fly(v === 'apart' ? APART : v === 'lift' ? UPCAM : HOME, v === 'open' || v === 'cut' ? 1.8 : 2.4); }), h('ol', { class: 'less' }, LESSONS.map((l, i) => h('li', {}, h('button', { type: 'button', onclick: () => this.lesson(i) }, h('b', {}, l.name), h('span', {}, l.sub))))), this.speed(1), this.flaps(), this.out('tour'),
      h('p', { class: 'note' }, 'The route, joints, boxes, split pipes, flaps and hangers follow photos and parts diagrams of the US car. Sizes are fitted by eye to this model. The inside of the rear silencer follows the principle BMW describes. Temperatures, flow and pressures are calculated estimates.')); p.scrollTop = 0;
  }
  speed(rev) {
    this.sl = slider('Engine speed', { min: 700, max: 7200, step: 50, value: this.target, fmt: v => num(v) + ' rpm', on: v => { this.target = v; } }); const kids = [this.sl], pulse = this.L?.flow === 'pulse'; if (pulse) kids.push(slider('Slow motion', { min: 60, max: 800, step: 10, value: this.slow, fmt: v => `1/${v} speed`, on: v => { this.slow = v; } }));
    const go = h('button', { type: 'button', class: 'btn go' }, 'Hold to rev'), on = e => { e.preventDefault(); this.rev = true; this.app.askSound(); }, off = () => { this.rev = false; }; go.addEventListener('pointerdown', on); for (const e of ['pointerup', 'pointerleave', 'pointercancel', 'blur']) go.addEventListener(e, off); go.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') on(e); }); go.addEventListener('keyup', off);
    const cam = btn('Heat camera', b => { this.hot = this.hotNow() ? -1 : 1; b.setAttribute('aria-pressed', this.hotNow()); this.states(); }, { 'aria-pressed': this.hotNow() }); this.camB = cam; return h('div', {}, kids, h('div', { class: 'row' }, go, cam));
  }
  flaps() { return this.fs = seg('Exhaust flaps', [[-1, 'Automatic'], [0, 'Shut'], [1, 'Open']], this.fix, v => { this.fix = v; }); }
  hotNow() { const S = this.L?.steps[this.step]; return !!(this.hot > 0 || !this.hot && (S?.heat ?? this.L?.heat)); }

  lesson(i, keep) {
    const l = LESSONS[i], p = this.app.panel; Object.assign(this, { L: l, li: i, step: -1, sel: null }); if (!keep) { this.target = l.rpm; if (l.slow) this.slow = l.slow; Object.assign(this, { hot: 0, fix: -1, mode: 'eff', sound: true, ped: l.ped ?? .25, loud: 1, hard: .5, health: 1 }); } this.look2('cut'); this.fly(l.cam, 1.6); p.replaceChildren();
    this.rows = l.steps.map((s, k) => h('li', {}, h('button', { type: 'button', 'aria-expanded': 'false', onclick: () => this.go(this.step === k ? -1 : k) }, s.t), h('div', { class: 'body' }, h('p', {}, s.x))));
    p.append(h('button', { class: 'back', type: 'button', onclick: () => this.home() }, '← All lessons'), h('h2', {}, l.name), h('p', {}, l.lede), ...this.tool(l), this.out(l.id), l.chart ? this.graph(l.chart) : '', l.table ? specs(l.table) : '', h('ol', { class: 'steps' }, this.rows), this.speed(), h('div', { class: 'pn' }, i ? btn('Previous', () => this.lesson(i - 1)) : h('span'), btn(i < LESSONS.length - 1 ? 'Next: ' + LESSONS[i + 1].name : 'Back to the start', () => i < LESSONS.length - 1 ? this.lesson(i + 1) : this.home()))); p.scrollTop = 0;
  }
  go(k) { this.step = k; const S = this.L.steps[k]; this.rows.forEach((e, i) => { e.classList.toggle('on', i === k); e.firstChild.setAttribute('aria-expanded', i === k); }); this.fix = S?.flap ?? -1; this.fs?.set(this.fix); this.hot = 0; this.camB?.setAttribute('aria-pressed', this.hotNow()); this.states(); this.relabel(); this.fly(S ? S.cam : this.L.cam, 1.4); }

  part(id) {
    const q = INFO[id]; if (!q || !['exhaust', 'engine', 'driveline', 'chassis'].includes(q.group)) return; const d = DEEP[id] || {}, p = this.app.panel, back = this.sel ? this.from : this.L ? ['lesson', this.li, this.step] : ['home']; this.from = back; this.sel = id; this.states(); this.labels.set([]);
    const { stage: s, car } = this.app; car.root.updateMatrixWorld(); const P = car.of(id).find(x => !x.own.alias), c = car.center(P); s.frame(c, clamp(P.radius * .8, .12, 1.5), s.cam.position.clone().sub(s.ctl.target)); if (this.up) this.fly([[c.x - 1.4, .5, c.z + 1.0], c.toArray()], 1.1);
    const L = PARTS.filter(x => x.group === 'exhaust' && !x.alias), i = L.findIndex(x => x.id === id), see = d.see ? LESSONS.findIndex(l => l.id === d.see) : -1; this.ch = this.big = null;
    p.replaceChildren(h('button', { class: 'back', type: 'button', onclick: () => this.leave() }, back[0] === 'home' ? '← All lessons' : '← ' + LESSONS[back[1]].name), h('h2', {}, q.name), h('p', {}, q.text), ...[d.how && h('h3', {}, 'How it works'), d.how && h('p', {}, d.how), d.eng && h('h3', {}, 'The engineering'), d.eng && h('p', {}, d.eng), specs(q.specs)].filter(Boolean), see >= 0 ? h('div', { class: 'row' }, btn('Lesson: ' + LESSONS[see].name, () => { this.lesson(see); })) : '', i < 0 ? '' : h('div', { class: 'pn' }, btn('Previous part', () => this.part(L[(i - 1 + L.length) % L.length].id)), btn('Next part', () => this.part(L[(i + 1) % L.length].id)))); p.scrollTop = 0;
  }
  leave() { const b = this.from; this.sel = null; if (b[0] === 'home') this.home(); else { this.lesson(b[1], true); if (b[2] >= 0) this.go(b[2]); } }
  onPick(P) { this.part(P.base); } onMiss() { if (this.sel) this.leave(); }

  /* ---------- what is solid, what is glass, what is gone ---------- */
  states() {
    const { car, stage } = this.app, L = this.L, S = L?.steps[this.step], sel = this.sel, solid = new Set(L ? L.s : [...LESSONS[0].s, ...(this.open0 ? INN : [])]), ghost = new Set([...(L?.x || []), ...(S?.g || [])]), on = S && new Set(S.on), ex = P => P.own.group === 'exhaust';
    const cut = car.cut = this.view === 'cut' && !this.eT && this.e === 0 && !!(sel ? INN.includes(sel) || L?.cut : S ? S.cut ?? L.cut : L ? L.cut : this.open0);
    car.setStates(P => {
      const b = P.base; if (P.own.cut) return cut && (sel ? sel === b : on ? on.has(b) : solid.has(b)) ? 'solid' : 'hidden'; if (cut && P.own.lid && (!sel || b !== sel || INN.includes(b))) return 'hidden';
      if (this.view === 'lift') { const u = P.own.group === 'cabin' ? b === 'floor' : b !== 'diffuser' && b !== 'exhaust-shields' || b === 'exhaust-shields'; return !u ? 'hidden' : sel ? b === sel ? 'solid' : ex(P) ? 'dim' : 'hidden' : 'solid'; }
      if (sel) return b === sel ? 'solid' : ex(P) && b !== 'exhaust-shields' && b !== 'tunnel-brace' ? 'dim' : 'hidden';
      if (this.view === 'apart' || this.e > .001) return ex(P) ? 'solid' : 'hidden';
      const need = NEED[P.own.id || b], has = on || solid; if (need && has.has(b) && !has.has(need)) return ghost.has(need) || on && solid.has(need) ? 'x' : 'hidden';
      if (on) return on.has(b) ? 'solid' : ghost.has(b) ? 'x' : solid.has(b) ? L.id === 'tour' || L.id === 'change' ? 'dim' : 'x' : 'hidden';
      return solid.has(b) ? 'solid' : ghost.has(b) ? 'x' : 'hidden';
    });
    if (this.hotNow()) for (const P of car.ids) if (P.state === 'solid') for (const m of P.meshes) { const k = m.userData.mat; if (ex(P) ? !/^x_(pipe|shell|flange|weld)$/.test(k) : P.base === 'turbos' && /cast|exhaust|iron|hot/.test(k)) m.material = car.M[ex(P) ? ['flap-motors', 'exhaust-mounts', 'flap-gears'].includes(P.base) || /rubber|plastic/.test(k) ? 'x_cold' : 'x_therm' : 'x_therm']; }
    stage.shadow();
  }
  relabel() {
    const { car } = this.app; if (this.sel) return this.labels.set([]); const up = this.up ? LIFT : 0;
    if (this.view === 'apart') return this.labels.set(this.e < .97 ? [] : PARTS.filter(q => q.group === 'exhaust' && !q.alias && !['exhaust-clamps', 'box-pipes', 'tunnel-brace'].includes(q.id)).map(q => { const P = car.of(q.id).find(x => !x.own.alias); return { id: q.id, name: q.name, at: () => { car.center(P, V3); if (q.id !== 'crossover') V3.z += (P.box.max.z - P.box.min.z) * .40 * (PARTS.indexOf(q) % 2 ? 1 : -1); return V3; } }; }));
    const L = this.L || LESSONS[0], S = L.steps[this.step]; this.labels.set((S?.labels || L.labels).filter(([id]) => !S || S.on.includes(id)).map(([id, at, name]) => ({ id, name: name || INFO[id].name, at: up ? [at[0], at[1] + up - (id === 'exhaust-tips' ? .05 : .09), at[2]] : at })));
  }

  /* ---------- controls and read-outs ---------- */
  tool(l) {
    const pct = v => Math.round(v * 100) + '%', mk = {
      health: () => slider('Catalyst condition', { value: this.health, fmt: v => v > .8 ? 'like new' : v > .45 ? 'ageing' : v > .2 ? 'worn' : 'worn out', on: v => { this.health = v; } }), hard: () => slider('How hard you drive', { value: this.hard, fmt: v => v < .15 ? 'cruising' : v < .6 ? 'brisk' : v < .9 ? 'hard' : 'flat out', on: v => { this.hard = v; this.ch?.draw(); } }),
      pedal: () => slider('Gas pedal', { value: this.ped, fmt: pct, on: v => { this.ped = v; } }), flaps: () => this.flaps(), loud: () => seg('Listen', [[1, 'Factory silencing'], [.25, 'Boxes and wool removed']], this.loud, v => { this.loud = v; this.app.askSound(); }),
      mode: () => h('div', {}, seg('Drive mode', [['eff', 'Efficient'], ['sport', 'Sport'], ['plus', 'Sport Plus']], this.mode, v => { this.mode = v; this.fix = -1; }), seg('Sound button', [[true, 'Sound on'], [false, 'Sound off']], this.sound, v => { this.sound = v; this.fix = -1; })),
    }; this.fs = null; return (l.tools || []).map(k => mk[k]());
  }
  flow() { return hpAt(Math.max(900, this.rpm)) * .7457 * lerp(.06, 1, this.load) * 1.125; } // grams of exhaust a second: fuel for that power, plus 12.5 parts air
  share() { const f = this.open; return .74 * f / (f + .02 * (1 - f)) * (f > .001 ? 1 : 0); } // part of the gas that takes the outer branch
  out(id) {
    const gas = ['g', 'g/s', 'exhaust gas'], mph = () => { const T = gasT(1.6, this.load) + 273; return this.flow() / 2000 / (1.1e5 / (287 * T)) / (Math.PI * .0335 ** 2) * 2.237; }, K = {
      tour: [[gas, ['v', 'mph', 'in each pipe'], ['f', '%', 'flaps open']], () => ({ g: Math.round(this.flow()), v: Math.round(mph()), f: Math.round(this.open * 100) })], clean: [[['t', '°F', 'gas at the first pair'], ['u', '°F', 'at the second pair']], () => ({ t: num(F(gasT(.2, this.load))), u: num(F(gasT(.75, this.load))) })],
      sense: [[['a', '', 'air to fuel, ahead'], ['b', '', 'behind']], () => ({ a: this.lam(this.tt)[0].toFixed(2), b: this.lam(this.tt)[1].toFixed(2) })], heat: [[['t', '°F', 'gas at the turbos'], ['e', '°F', 'at the tips'], ['d', 'in', 'longer than cold']], () => ({ t: num(F(gasT(0, this.hard))), e: num(F(gasT(4.2, this.hard))), d: (growth(this.hard) / .0254).toFixed(2) })],
      pulse: [[['o', '/s', 'bursts in each pipe'], ['s', 'Hz', 'the note you hear']], () => ({ o: Math.round(this.rpm / 40), s: Math.round(this.rpm / 20) })], flap: [[['f', '%', 'flaps open'], ['d', '%', 'signal to the motor'], ['m', '', 'motor turns']], () => ({ f: Math.round(this.open * 100), d: Math.round(90 - 80 * this.open), m: (this.open * 4.5).toFixed(1) })],
      silencer: [[['o', '%', 'takes the outer pipes'], ['i', '%', 'goes through the rooms']], () => { const s = Math.round(this.share() * 100); return { o: s, i: 100 - s }; }], press: [[gas, ['p', '', 'pressure lost, full power = 100']], () => ({ g: Math.round(this.flow()), p: Math.round(this.loss(this.rpm, this.open)) })],
    }[id]; this.outF = K?.[1]; return K ? this.big = big(K[0]) : (this.big = null, '');
  }
  loss(rpm, f) { const m = hpAt(Math.max(900, rpm)) * lerp(.06, 1, this.load) / 503; return 100 * m * m * lerp(1.75, 1, f); }
  lam(t) { const a = v => clamp(Math.sin(v * 5.2) * 1.6 + .25 * Math.sin(v * 13), -1, 1) * .028, k = 1 - this.health; let b = 0; for (let i = 0; i < 6; i++) b += a(t - .16 - i * lerp(.20, .02, k)) / 6; return [14.7 * (1 + a(t)), 14.7 * (1 + b * lerp(.06, .97, k))]; }
  graph(kind) {
    this.kind = kind; const dot = (g, x, y, c, k) => { g.fillStyle = k; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); g.stroke(); }, grid = (g, w, H, c, X) => { g.textAlign = 'center'; for (const r of [2000, 4000, 6000]) { g.strokeStyle = c.line; g.lineWidth = 1; g.beginPath(); g.moveTo(X(r), 18); g.lineTo(X(r), H - 18); g.stroke(); g.fillStyle = c.mute; g.fillText(num(r) + (r === 6000 ? ' rpm' : ''), X(r), H - 4); } };
    const draw = {
      lambda: (g, w, H, c) => { const t = this.tt || 0, X = v => w - (t - v) / 5 * w, y = (v, m) => m - (v - 14.7) / .5 * 22; for (const [k, m, col, n] of [[0, 40, c.rear, 'Ahead of the catalyst'], [1, 96, c.front, 'Behind it']]) { g.strokeStyle = c.line; g.lineWidth = 1; g.beginPath(); g.moveTo(0, m); g.lineTo(w, m); g.stroke(); plot(g, range(t - 5, t, .025).map(v => [X(v), y(this.lam(v)[k], m)]), col); g.fillStyle = col; g.textAlign = 'left'; g.fillText(n, 4, m - 26); } g.fillStyle = c.mute; g.fillText('rich below the line, lean above (illustration)', 4, H - 3); },
      temp: (g, w, H, c) => { const X = s => 6 + s / 4.2 * (w - 12), y = T => H - 20 - T / 950 * (H - 38); const xi = t => { t = clamp(t); return [1.55 * t - .02, 2.2 * (t - .42), t < .35 ? 1.9 * t + .1 : Math.max(.9 - 2.4 * (t - .3), 4 * (t - .8))].map(v => Math.round(255 * clamp(v) ** .75)); }; for (let i = 0; i < w - 12; i++) { const T = gasT(i / (w - 12) * 4.2, this.hard); g.fillStyle = `rgb(${xi((T * .8 - 90) / 620)})`; g.fillRect(6 + i, y(T), 1.2, H - 20 - y(T)); } g.fillStyle = c.ink; g.textAlign = 'left'; g.fillText(num(F(gasT(0, this.hard))) + ' °F', 8, y(gasT(0, this.hard)) - 5); g.textAlign = 'right'; g.fillText(num(F(gasT(4.2, this.hard))) + ' °F', w - 6, y(gasT(4.2, this.hard)) - 5); g.fillStyle = c.mute; g.textAlign = 'left'; g.fillText('turbos', 6, H - 5); g.textAlign = 'center'; g.fillText('gas temperature (estimated)', w / 2, H - 5); g.textAlign = 'right'; g.fillText('tips', w - 6, H - 5); },
      pulse: (g, w, H, c) => { const X = v => 4 + v / 720 * (w - 8), P = (a, o) => { let s = 0; for (let k = -1; k < 4; k++) { const d = a - o - 240 * k; if (d > 0) s += (d / 26) * Math.exp(1 - d / 26); } return s; }, rows = [[0, c.rear, 'Right pipe', 34], [120, c.front, 'Left pipe', 72]]; for (const [o, col, n, m] of rows) { plot(g, range(0, 720, 3).map(a => [X(a), m - P(a, o) * 22]), col); g.fillStyle = col; g.textAlign = 'left'; g.fillText(n, 4, m - 22); } plot(g, range(0, 720, 3).map(a => [X(a), 116 - (P(a, 0) + P(a, 120)) * 20]), c.ink); g.fillStyle = c.ink; g.fillText('Together', 4, 90); const x = X(this.a % 720); g.strokeStyle = c.ink; g.lineWidth = 1; g.beginPath(); g.moveTo(x, 6); g.lineTo(x, H - 16); g.stroke(); g.fillStyle = c.mute; g.textAlign = 'center'; g.fillText('two turns of the crank', w / 2, H - 2); },
      map: (g, w, H, c) => { const X = r => 6 + (r - 700) / 6500 * (w - 12), Y = p => H - 18 - p * (H - 36), n = 44, m = 18; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const f = flapMap(this.mode, this.sound, 700 + (i + .5) / n * 6500, (j + .5) / m); g.globalAlpha = .10 + .80 * f; g.fillStyle = c.rear; g.fillRect(6 + i / n * (w - 12), Y((j + 1) / m), (w - 12) / n + .6, (H - 36) / m + .6); } g.globalAlpha = 1; g.textAlign = 'center'; g.fillStyle = c.mute; for (const r of [2000, 4000, 6000]) g.fillText(num(r) + (r === 6000 ? ' rpm' : ''), X(r), H - 4); g.textAlign = 'left'; g.fillText('Darker: further open. Up is more pedal.', 6, 12); dot(g, X(clamp(this.rpm, 700, 7200)), Y(clamp(this.load, .02, .98)), c, c.ink); },
      press: (g, w, H, c) => { const X = r => 6 + (r - 1000) / 6200 * (w - 12), Y = v => H - 18 - v / 185 * (H - 34); grid(g, w, H, c, X); const L0 = this.load; for (const [f, col, n] of [[0, c.front, 'flaps shut'], [1, c.rear, 'flaps open']]) { plot(g, range(1000, 7200, 100).map(r => [X(r), Y(this.loss(r, f))]), col); g.fillStyle = col; g.textAlign = 'left'; } g.fillStyle = c.mute; g.fillText('Pressure lost at this pedal:', 4, 12); let q = 4 + g.measureText('Pressure lost at this pedal: ').width; g.fillStyle = c.front; g.fillText('flaps shut', q, 12); q += g.measureText('flaps shut  ').width; g.fillStyle = c.rear; g.fillText('open', q, 12); dot(g, X(clamp(this.rpm, 1000, 7200)), Y(this.loss(this.rpm, this.open)), c, c.ink); },
    }[kind]; return this.ch = chart(kind === 'pulse' ? 136 : 126, draw);
  }

  update(dt) {
    const { car, audio, stage } = this.app, L = this.L, S = L?.steps[this.step], tgt = this.rev ? 7100 : this.target, up = this.rev ? 5200 : tgt > this.rpm ? 3800 : 3200; this.tt = (this.tt || 0) + dt; this.rpm += clamp(tgt - this.rpm, -up * dt, up * dt);
    const ld = this.rev ? 1 : L?.tools?.includes('pedal') ? this.ped : L?.tools?.includes('hard') ? this.hard : this.rpm < tgt - 30 ? .75 : .22; this.load += (ld - this.load) * Math.min(1, dt * 7);
    if (S?.swing) this.sw = (this.sw || 0) + dt; const want = S?.swing && this.fix < 0 ? sstep(.15, .85, .5 - .5 * Math.cos(this.sw * 1.15)) : this.fix >= 0 ? this.fix : flapMap(this.mode, this.sound, this.rpm, this.load), o0 = this.open; this.open += clamp(want - this.open, -dt / .55, dt / .55); audio.set(this.rpm, this.load, 1); audio.car({ flap: this.open, muf: this.loud });
    if (Math.abs(this.e - this.eT) > .0005) { const was = this.e; this.e += clamp(this.eT - this.e, -dt / 2.2, dt / 2.2); if (Math.abs(this.e - this.eT) < .001) this.e = this.eT; car.setExplode(this.e); stage.shadow(); if (this.e === 0 || was === 0) this.states(); if (this.e === 1) this.relabel(); }
    const hot = this.hotNow() ? 1 : 0, h0 = this.heat; this.heat += clamp(hot - this.heat, -dt * 2.5, dt * 2.5); heatU.th.value = this.heat; const hl = L?.id === 'heat' ? this.hard : this.load; heatU.load.value += (hl - heatU.load.value) * Math.min(1, dt * 1.6); heatU.glow.value = hot ? 0 : .8 * sstep(.75, 1.0, this.rpm / 7200 * hl * 1.05);
    const gT = L?.id === 'heat' ? growth(this.hard) : 0, g0 = this.grow; this.grow += (gT - this.grow) * Math.min(1, dt * 2.2); if (Math.abs(this.grow - gT) < 1e-5) this.grow = gT; if (this.open !== o0 || this.grow !== g0 || !this.posed) { poseExhaust(car, this.open, this.grow); this.posed = 1; stage.shadow(); }
    /* gas */
    const pulse = L?.flow === 'pulse', kind = this.sel || this.view !== 'cut' || this.e > 0 || this.heat > .5 ? '' : S?.flow ?? (L ? L.flow : ''), sh = this.share(), v = .5 + 2.6 * this.flow() / 420, amp = .45 + .45 * Math.min(1, this.flow() / 250); this.a = (this.a + this.rpm * 6 * dt / this.slow) % 7200;
    const amt = { main: 1, outer: pulse ? 1 : sh, inner: pulse ? 1 : lerp(1, .55, sh), room: pulse ? .7 : lerp(1, .25, sh), leak: pulse ? 0 : lerp(.8, .1, sh), cross: pulse ? 0 : lerp(.55, .2, sh) }; if (pulse) this.pulses();
    for (const g of this.gas) { const on = !!kind; g.step(dt, v * (g.k === 'outer' ? lerp(.4, 1.1, sh) : g.k === 'main' ? 1 : .9), on ? amt[g.k] * (pulse ? 1 : amp) : 0, pulse); g.mesh.scale.x = 1; }
    if (this.big && this.outF) this.big.set(this.outF()); this.fr = (this.fr || 0) + 1; if (this.ch && this.fr % 2 === 0 && this.kind !== 'temp') this.ch.draw(); if (this.rev) this.sl?.set(this.rpm);
    this.labels.draw(V3); if (kind || Math.abs(this.rpm - tgt) > 1 || this.heat !== h0 || this.e !== this.eT || hot || heatU.glow.value > .001) stage.touch(); if (h0 !== this.heat && (this.heat === 0 || h0 === 0)) this.states();
  }
  /* each exhaust valve opening sends one wave down its own pipe; the open end returns part of it upside down */
  pulses() {
    const per = C / (6 * this.rpm), E = [0, 1].map(b => { const L = b ? LEN.L : LEN.R, q = [], w = []; for (let k = 0; k < 5; k++) { let d = (this.a - b * 120) % 240; if (d < 0) d += 240; d += 240 * k; const s = d * per; if (s < L + .2) { q.push(s); w.push(1 - .22 * s / L); } if (s > L && s < 2 * L) { q.push(2 * L - s); w.push(-(.62 - .34 * (s - L) / L)); } } return [q, w]; });
    for (const g of this.gas) { const [q, w] = E[g.side], [q2, w2] = E[1 - g.side], Q = g.u.q.value, W = g.u.w.value; Q.fill(-9); W.fill(0); let n = 0; for (let i = 0; i < q.length && n < 5; i++, n++) { Q[n] = q[i]; W[n] = w[i] * (w[i] > 0 && q[i] > 2.45 ? .78 : 1); } for (let i = 0; i < q2.length && n < 8; i++) if (w2[i] > 0 && q2[i] > 2.35) { Q[n] = q2[i]; W[n++] = w2[i] * .5 * sstep(2.35, 2.6, q2[i]); } }
  }
}
