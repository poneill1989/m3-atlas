import * as THREE from 'three';
import { h, btn, seg, slider, big, chart, plot, hud } from '../ui.js';
import { brakeStep, DISC, MPH, CAR } from '../sim.js';
import { clamp, lerp } from '../kernel.js';
const F = c => c * 9 / 5 + 32;
export class Brakes {
  id = 'brakes'; label = 'Brakes'; look = 'night';
  constructor(app) { this.app = app; this.type = 'steel'; this.from = 125; }
  enter() {
    const { stage, car, panel, hud: H } = this.app; car.setStates(P => ['disc', 'caliper'].includes(P.base) && P.tag === 'FR' ? 'solid' : P.tag === 'FR' && ['tire', 'rim'].includes(P.base) ? 'x' : ['front-suspension', 'front-springs'].includes(P.base) ? 'solid' : P.own.group === 'body' || P.base === 'tire' ? 'dim' : 'hidden'); stage.shadow(); stage.flyTo([2.44, .62, 2.42], [1.4285, .35, .80], 1.6, 24); this.hud = hud(); H.append(this.hud[0]); this.reset();
    this.big = big([['T', '°F', 'front disc'], ['d', 'ft', 'last stop'], ['n', '', 'stops']]);
    this.ch = chart(150, (g, w, hh, c) => { const D = DISC[this.type], mx = this.type === 'steel' ? 1000 : 1200, x = i => 6 + i / 900 * (w - 12), y = T => hh - 8 - T / mx * (hh - 18); g.setLineDash([4, 4]); g.strokeStyle = c.rear; g.lineWidth = 1; g.beginPath(); g.moveTo(6, y(D.fade)); g.lineTo(w - 6, y(D.fade)); g.stroke(); g.setLineDash([]); g.fillStyle = c.rear; g.textAlign = 'left'; g.fillText(`Fade begins, ${Math.round(F(D.fade)).toLocaleString('en-US')} °F`, 6, y(D.fade) - 6); if (this.hist.length > 1) plot(g, this.hist.map((T, i) => [x(i), y(T)]), c.ink, 2); });
    this.b1 = btn('Brake', () => this.go(1), { class: 'btn go' }); this.b2 = btn('Ten stops in a row', () => this.go(10));
    panel.append(h('h2', {}, 'Brake heat'), h('p', {}, 'Stopping turns motion into heat, and most of it lands in the front discs.'), seg('Brakes', [['steel', 'M Compound'], ['ceramic', 'Carbon ceramic']], this.type, v => { this.type = v; this.reset(); this.app.car.M.disc.color.set(v === 'steel' ? '#9b9fa2' : '#4a4d50'); this.app.car.M.caliper.color.set(v === 'steel' ? '#123a8c' : '#b48a35'); }), slider('Brake from', { min: 40, max: 155, step: 5, value: this.from, fmt: v => v + ' mph', on: v => { this.from = v; if (this.phase === 'cruise') this.s.v = v / MPH; } }), h('div', { class: 'row' }, this.b1, this.b2, btn('Cool down', () => this.reset())), this.big, this.ch, h('p', { class: 'note' }, 'A lumped thermal model of one front disc, with estimated disc mass and cooling. It shows the trend, not a measured temperature.'));
  }
  reset() { this.s = { v: this.from / MPH, T: 60, x: 0 }; this.hist = [60]; this.hc = 0; this.left = 0; this.n = 0; this.last = 0; this.phase = 'cruise'; this.wait = 0; this.ch?.draw(); }
  go(n) { if (this.left) return; this.app.askSound(); this.left = n; this.wait = .25; if (n > 1 && this.hist.length > 500) this.hist = this.hist.slice(-200); }
  exit() { this.app.audio.set(800, 0, 0); const M = this.app.car.M; M.disc.emissiveIntensity = 0; M.disc.color.set('#9b9fa2'); M.caliper.color.set('#123a8c'); }
  sound(s) { // pads on the disc up front, the engine kept low behind them
    const stop = this.phase === 'stop', G = CAR.ratios.map(r => s.v / CAR.rw * 30 / Math.PI * r * CAR.fd), up = this.phase === 'accel', rpm = up ? Math.max(...G.filter(r => r < 6800), 900) : Math.max(G.findLast(r => r > 1500) || 0, 850); this.rpm = lerp(this.rpm || rpm, rpm, .2);
    this.app.audio.set(this.rpm, up ? .7 : stop ? 0 : .12, .35); this.app.audio.car({ v: s.v, brake: stop ? 1 : 0, abs: stop && s.v > 3 ? .5 : 0, front: stop && s.v > 5 ? .22 : 0, rear: 0 });
  }
  update(dt) {
    const s = this.s, warp = 2.2, n = 8; for (let i = 0; i < n; i++) { const d = dt * warp / n; if (this.phase === 'stop') { brakeStep(s, d, { type: this.type, braking: true }); if (s.v <= 0) { this.last = s.x; this.n++; this.left--; this.phase = 'accel'; } } else { brakeStep(s, d, { type: this.type, braking: false }); const V = this.from / MPH; if (s.v < V) s.v = Math.min(V, s.v + lerp(9, 2.6, s.v / 60) * d); else { s.v = V; this.phase = 'cruise'; if (this.left) { this.wait -= d; if (this.wait <= 0) { this.phase = 'stop'; s.x = 0; this.wait = .6; } } } } }
    this.sound(s); this.app.car.spinWheels(s.v / CAR.rw * dt * .5); const k = clamp((s.T - 400) / 520), D = this.app.car.M.disc; D.emissiveIntensity = Math.pow(k, 1.6) * 2.2; D.emissive.setRGB(1, lerp(.03, .26, k), lerp(.0, .03, k)); this.hc += dt; if (this.hc > .05) { this.hc = 0; this.hist.push(s.T); if (this.hist.length > 900) this.hist.shift(); this.ch.draw(); }
    this.big.set({ T: Math.round(F(s.T)).toLocaleString('en-US'), d: this.last ? Math.round(this.last * 3.281) : '–', n: this.n }); this.hud.set(s.v * MPH, '', 0); this.b1.disabled = this.b2.disabled = this.left > 0; this.app.stage.touch();
  }
}
