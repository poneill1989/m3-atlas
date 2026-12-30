// Showroom and Anatomy.
import * as THREE from 'three';
import { h, btn, slider, seg, specs } from '../ui.js';
import { PAINTS, PAINT_GROUPS, setPaint } from '../materials.js';
import { PARTS, GROUPS, INFO } from '../parts.js';
import { clamp } from '../kernel.js';
export const hero = w => w < 820 ? [[6.9, 1.75, 3.7], [.1, .66, 0]] : [[6.6, 1.42, 5.35], [.27, .64, 0]];
const internal = P => P.own.group === 'engine' || ['transmission', 'gearsets', 'transfer-case', 'xdrive-clutch', 'm-diff-gears', 'fuel-tank', 'battery', 'strut-braces'].includes(P.base);

export class Showroom {
  id = 'showroom'; label = 'Showroom'; look = 'day';
  constructor(app) { this.app = app; this.paint = PAINTS[0]; this.t = { doors: 0, hood: 0, trunk: 0 }; }
  enter() {
    const { stage, car, panel, M } = this.app; this.states(); car.setExplode(0); const [p, t] = hero(stage.w); stage.flyTo(p, t, 1.4, 26);
    const name = h('output', {}, this.paint.name), all = [], sw = h('div', { class: 'swatches', role: 'radiogroup', 'aria-label': 'Paint' }, PAINT_GROUPS.map(([g, t]) => [h('p', { class: 'paintg' }, t), h('div', { class: 'paints' }, PAINTS.filter(q => q.g === g).map(q => { const b = h('button', { type: 'button', role: 'radio', 'aria-label': q.name, title: q.name, 'aria-checked': q === this.paint, class: q.matte ? 'matte' : undefined, style: `background-color:${q.c}`, onclick: () => { this.paint = q; setPaint(M, q); name.textContent = q.name; all.forEach(o => o.setAttribute('aria-checked', o === b)); stage.touch(4); } }); all.push(b); return b; }))]).flat());
    const tg = (k, a, b) => btn(this.t[k] ? b : a, e => { this.t[k] = this.t[k] ? 0 : 1; e.textContent = this.t[k] ? b : a; this.states(); this.look3(k); });
    panel.append(h('h2', {}, '523 hp to all four wheels, or just two'), h('p', {}, 'Drag to orbit, scroll or pinch to move in. Click or tap any part to see what it does.'),
      h('label', { class: 'sl' }, h('span', {}, 'Paint', name)), sw, h('div', { class: 'row' }, tg('doors', 'Open doors', 'Close doors'), tg('hood', 'Open hood', 'Close hood'), tg('trunk', 'Open trunk', 'Close trunk')),
      specs([['Engine', '3.0 L twin-turbo inline-six'], ['Power', '523 hp at 6,250 rpm'], ['Torque', '479 lb-ft'], ['0–60 mph', '3.4 s'], ['Top speed', '155 mph, 180 with M Driver’s Package'], ['Curb weight', '3,990 lb']]), h('p', { class: 'note' }, 'Figures are for the 2025-on US car. The 2022–24 model makes 503 hp. This is an unofficial fan project, not affiliated with BMW. The body is modelled in code by hand from photos: a 2021 car for the shape, 2025 cars for the headlights. Small details differ.'));
  }
  look3(k) { const s = this.app.stage, on = this.t[k], any = Object.keys(this.t).find(q => this.t[q]), P = { hood: [[4.9, 3.35, 2.9], [1.25, .80, 0]], doors: [[2.6, 1.75, -6.2], [-.05, .80, -.2]], trunk: [[-5.6, 2.35, 3.4], [-1.55, .85, 0]] }, q = on ? P[k] : any ? P[any] : hero(s.w); s.flyTo(...q, 1.5, 26); }
  states() { const o = this.t.hood || this.app.car.open.hood > .001; this.app.car.setStates(P => internal(P) && !o ? 'hidden' : 'solid'); this.app.stage.shadow(); }
  exit() { this.t = { doors: 0, hood: 0, trunk: 0 }; Object.assign(this.app.car.open, this.t); this.app.car.update(); }
  update(dt) { const o = this.app.car.open; let ch = false; for (const k in this.t) if (Math.abs(o[k] - this.t[k]) > .0005) { o[k] += (this.t[k] - o[k]) * (1 - Math.exp(-dt * 4.2)); if (Math.abs(o[k] - this.t[k]) < .001) { o[k] = this.t[k]; if (k === 'hood') this.states(); } ch = true; } if (ch) { this.app.car.update(); this.app.stage.shadow(); } }
  onPick(P) { this.app.go('anatomy', { select: P.base }); }
}

export class Anatomy {
  id = 'anatomy'; label = 'Anatomy'; look = 'day';
  constructor(app) { this.app = app; this.e = 0; this.sel = null; this.xray = false; }
  enter({ select } = {}) { this.eT = null; if (!select) { this.eT = 1; this.dur = 3.4; this.wide(1); } this.e = this.app.car.e; this.list(); if (select) this.select(select); else this.states(); }
  exit() { this.sel = null; this.xray = false; this.app.car.setExplode(0); this.app.stage.floor.material.uniforms.sh.value = 1; this.labels([]); }
  wide(e) { const s = this.app.stage, m = s.w < 820; e > .5 ? s.flyTo(m ? [14.0, 6.2, 11.4] : [12.6, 5.0, 11.0], [.15, 1.80, 0], 3.2, 26) : s.flyTo(...hero(s.w), 2.4, 26); }
  states() { const s = this.sel, x = this.xray; this.app.car.setStates(P => s ? (P.base === s ? 'solid' : 'dim') : x && P.own.group === 'body' ? 'x' : 'solid'); this.app.stage.shadow(); }
  list() {
    const p = this.app.panel; p.replaceChildren(); this.sl = slider('Distance apart', { value: this.app.car.e, step: .001, fmt: v => Math.round(v * 100) + '%', on: v => { this.eT = null; this.set(v); } });
    this.xb = btn('X-ray body', b => { this.xray = !this.xray; b.setAttribute('aria-pressed', this.xray); this.states(); }, { 'aria-pressed': this.xray });
    p.append(h('h2', {}, `${PARTS.filter(q => !q.alias).length} parts, one car`), h('p', {}, 'Slide it apart, then pick a part, on the car or from the list.'), this.sl, h('div', { class: 'row' }, btn('Take apart', () => { this.eT = 1; this.dur = 3.4; this.wide(1); }), btn('Put together', () => { this.eT = 0; this.dur = 2.6; this.wide(0); }), this.xb),
      h('div', { class: 'idx', style: 'margin-top:18px' }, GROUPS.map(g => { const L = PARTS.filter(q => q.group === g.id && !q.alias); return h('details', {}, h('summary', { 'data-n': L.length }, g.name), h('ul', {}, L.map(q => h('li', {}, h('button', { type: 'button', onclick: () => this.select(q.id), onpointerenter: () => this.hint(q.id), onpointerleave: () => this.hint(null) }, q.name))))); })));
  }
  hint(id) { if (this.sel) return; const c = this.app.car; id ? c.setStates(P => P.base === id ? 'solid' : 'dim') : this.states(); this.app.stage.touch(3); }
  set(v) { this.app.car.setExplode(v); this.app.stage.floor.material.uniforms.sh.value = clamp(1 - v * 1.6); this.app.stage.shadow(); }
  near(id) { const s = this.app.stage, L = this.app.car.of(id).filter(P => !P.own.alias); this.app.car.root.updateMatrixWorld(); return L.sort((a, b) => this.app.car.center(a).distanceTo(s.cam.position) - this.app.car.center(b).distanceTo(s.cam.position))[0]; }
  select(id) {
    const q = INFO[id]; if (!q) return; this.sel = id; this.eT = null; this.labels([]); this.states(); const P = this.near(id), s = this.app.stage, c = this.app.car.center(P), d = s.cam.position.clone().sub(s.ctl.target); if (P.side && Math.abs(P.center.z) > .25) d.z = Math.abs(d.z) * Math.sign(P.center.z); if (['rear-bumper', 'diffuser', 'taillight', 'muffler', 'exhaust-tips', 'exhaust-flaps', 'trunk', 'spoiler', 'rear-window'].includes(id)) d.x = -Math.abs(d.x); if (['front-bumper', 'kidneys', 'splitter', 'headlight', 'hood', 'cooling', 'windshield'].includes(id)) d.x = Math.abs(d.x);
    s.frame(c, Math.max(.10, P.radius), d); const L = PARTS.filter(x => x.group === q.group && !x.alias), i = L.findIndex(x => x.id === id), p = this.app.panel;
    p.replaceChildren(h('button', { class: 'back', type: 'button', onclick: () => this.clear() }, '← All parts'), h('h2', {}, q.name), h('p', {}, q.text), ...[specs(q.specs)].filter(Boolean), h('div', { class: 'pn' }, btn('Previous', () => this.select(L[(i - 1 + L.length) % L.length].id)), btn('Next', () => this.select(L[(i + 1) % L.length].id)))); p.scrollTop = 0;
  }
  clear() { this.sel = null; this.states(); this.list(); this.wide(this.app.car.e); }
  onPick(P) { this.select(P.base); } onMiss() { if (this.sel) this.clear(); }
  update(dt) { if (this.eT !== null && this.eT !== undefined) { const c = this.app.car, d = this.eT - c.e, st = dt / this.dur; if (Math.abs(d) <= st) { this.set(this.eT); this.eT = null; } else this.set(c.e + Math.sign(d) * st); this.sl?.set(c.e); } this.callouts(); }
  /* leader-line labels in two columns, like a workshop drawing */
  callouts() {
    const { stage: s, car } = this.app; if (this.sel || car.e < .86 || s.w < 1080 || s.fly) { if (this.shown) this.labels([]); return; } if (!s.dirty && this.shown) return;
    const L = [], cx = (s.w - 372) / 2; for (const q of PARTS) { if (!q.call) continue; const P = this.near(q.id); if (!P || !P.group.visible) continue; const [x, y, z] = s.project(car.center(P)); if (z > 1 || x < 0 || y < 40 || y > s.h - 70) continue; L.push({ q, x, y, side: x < cx ? 0 : 1 }); }
    const top = 86, bot = s.h - 92, gap = 30, out = []; for (const side of [0, 1]) { let C = L.filter(l => l.side === side).sort((a, b) => a.y - b.y); const max = Math.floor((bot - top) / gap); if (C.length > max) C = C.slice(0, max); C.forEach((l, i) => { l.ly = Math.max(l.y, i ? C[i - 1].ly + gap : top); }); let b = bot; for (let i = C.length - 1; i >= 0; i--) { C[i].ly = Math.min(C[i].ly, b); b = C[i].ly - gap; } out.push(...C); } this.labels(out);
  }
  labels(L) {
    const { calls, wires, stage: s } = this.app; this.shown = L.length > 0; this.pool ||= new Map(); const seen = new Set(); let d = '', dots = '';
    for (const l of L) { let b = this.pool.get(l.q.id); if (!b) { b = h('button', { type: 'button', onclick: () => this.select(l.q.id) }, l.q.name); this.pool.set(l.q.id, b); } if (!b.isConnected) { calls.append(b); b._w = b.offsetWidth; } seen.add(l.q.id); const lx = l.side ? s.w - 336 - 56 - b._w : 26, ex = l.side ? lx - 4 : lx + b._w + 4, mx = l.side ? Math.max(l.x + 6, ex - 34) : Math.min(l.x - 6, ex + 34); b.style.transform = `translate(${lx.toFixed(1)}px,${(l.ly - 13).toFixed(1)}px)`; d += `M${ex.toFixed(1)} ${l.ly.toFixed(1)}L${mx.toFixed(1)} ${l.ly.toFixed(1)}L${l.x.toFixed(1)} ${l.y.toFixed(1)}`; dots += `<circle cx="${l.x.toFixed(1)}" cy="${l.y.toFixed(1)}" r="2.2"/>`; }
    for (const [k, b] of this.pool) if (!seen.has(k)) b.remove(); wires.innerHTML = d ? `<path d="${d}"/>${dots}` : '';
  }
}
