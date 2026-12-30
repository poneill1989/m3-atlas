// Straight-six synthesiser: harmonic series on the engine cycle, shaped by load, plus intake noise and turbo whistle.
export class Engine {
  constructor() { this.on = false; }
  start() {
    if (this.ctx) { this.ctx.resume(); return; } const c = this.ctx = new (window.AudioContext || window.webkitAudioContext)(), N = 40, re = new Float32Array(N), im = new Float32Array(N);
    const amp = { 1: .02, 2: .03, 3: .30, 4: .05, 5: .06, 6: 1, 7: .07, 8: .05, 9: .42, 10: .05, 12: .55, 13: .05, 15: .22, 18: .34, 21: .10, 24: .20, 27: .08, 30: .12, 36: .07 }; for (const k in amp) { const p = k * 1.7; re[k] = amp[k] * Math.cos(p); im[k] = amp[k] * Math.sin(p); }
    const wave = c.createPeriodicWave(re, im); this.osc = [0, 1].map(i => { const o = c.createOscillator(); o.setPeriodicWave(wave); o.detune.value = i ? 7 : -5; o.start(); return o; });
    const pre = c.createGain(); pre.gain.value = .55; const sh = c.createWaveShaper(), cv = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; cv[i] = Math.tanh(2.6 * x + .35 * x * x); } sh.curve = cv; sh.oversample = '2x';
    this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.Q.value = .8; const body = c.createBiquadFilter(); body.type = 'peaking'; body.frequency.value = 185; body.Q.value = 1.1; body.gain.value = 7; const bark = c.createBiquadFilter(); bark.type = 'peaking'; bark.frequency.value = 950; bark.Q.value = .9; bark.gain.value = 4; this.bark = bark;
    this.osc.forEach(o => o.connect(pre)); pre.connect(sh).connect(this.lp).connect(body).connect(bark); this.main = c.createGain(); this.main.gain.value = 0; bark.connect(this.main);
    const buf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const nz = c.createBufferSource(); nz.buffer = buf; nz.loop = true; nz.start(); this.nf = c.createBiquadFilter(); this.nf.type = 'bandpass'; this.nf.Q.value = .7; this.ng = c.createGain(); this.ng.gain.value = 0; nz.connect(this.nf).connect(this.ng);
    this.tf = c.createBiquadFilter(); this.tf.type = 'bandpass'; this.tf.frequency.value = 1500; this.tf.Q.value = 1.6; this.tg = c.createGain(); this.tg.gain.value = 0; nz.connect(this.tf).connect(this.tg); // tyres
    this.wh = c.createOscillator(); this.wh.type = 'sine'; this.wh.start(); this.wg = c.createGain(); this.wg.gain.value = 0; this.wh.connect(this.wg);
    const comp = c.createDynamicsCompressor(); this.out = c.createGain(); this.out.gain.value = 0; for (const n of [this.main, this.ng, this.wg, this.tg]) n.connect(comp); comp.connect(this.out).connect(c.destination);
  }
  toggle(v) { this.on = v; if (v) this.start(); if (this.ctx) this.out.gain.setTargetAtTime(v ? .5 : 0, this.ctx.currentTime, .06); }
  set(rpm, load, run = 1, squeal = 0) {
    if (!this.ctx || !this.on) return; const t = this.ctx.currentTime, f = rpm / 120, k = .035; this.osc.forEach(o => o.frequency.setTargetAtTime(f, t, k)); this.lp.frequency.setTargetAtTime(260 + rpm * .34 + load * 2600, t, k); this.bark.gain.setTargetAtTime(1 + load * 7, t, k);
    this.main.gain.setTargetAtTime(run * (.16 + .30 * load + .12 * rpm / 7200), t, k); this.nf.frequency.setTargetAtTime(400 + rpm * .28, t, k); this.ng.gain.setTargetAtTime(run * (.012 + .07 * load * rpm / 7200), t, k); this.wh.frequency.setTargetAtTime(2400 + rpm * 1.15 * (.55 + .45 * load), t, .12); this.wg.gain.setTargetAtTime(run * .014 * load * Math.min(1, rpm / 3500), t, .15); this.tg.gain.setTargetAtTime(squeal * .10, t, .05);
  }
}
