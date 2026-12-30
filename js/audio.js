/* Sound of the car, calculated sample by sample. There are no recordings.

   HOW TO USE IT
     audio.toggle(true|false)                 switch sound on or off (the first call must come from a click or key press)
     audio.on                                 is it on?
     audio.set(rpm, load, run = 1, squeal)    call every frame. load 0..1 is throttle, run 0..1 is engine volume (0 also silences the rest of the car), squeal 0..1 is optional tyre squeal
     audio.car({ v, front, rear, brake, abs, hold })   optional, any subset, kept until changed or until run = 0:
                                              v road speed in m/s · front, rear tyre slip 0..1.5 · brake pedal 0..1 · abs 0|1 · hold 0|1 launch control
                                              flap exhaust flaps 0..1, or -1 to let load and rpm decide · muf 1 full silencing .. 0 none
     audio.shift(+1 | -1, seconds = .1)       one gear change: ignition cut going up, throttle blip going down

   HOW IT WORKS
     Each cylinder sends one pressure pulse into the exhaust per two turns of the crank, in the order 1-5-3-6-2-4. Cylinders 1-3 feed one turbo and pipe,
     4-6 the other. Six even pulses give the third engine order (rpm / 20 Hz) and its multiples. Each bank of three alone gives order 1.5, which cancels where
     the banks meet except for the small difference in pipe length, and cylinder-to-cylinder differences add faint half orders.
     Pulses go through: turbine, a pipe that reflects at its open end, a muffler whose flaps open with load and rpm, then out of the tailpipe.
     Around that: intake, injector tick, turbo shaft tone with spool lag, compressor hiss, afterfire, road, wind, tyres and brakes.
     Lengths, levels and filter values are estimates chosen to land in published frequency ranges. */

/* The whole synthesiser. It must stay self-contained: its source text is what gets sent to the audio thread. */
export function makeSynth(fs) {
  const TAU = Math.PI * 2, clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, mix = (a, b, k) => a + (b - a) * k, ease = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
  let seed = 0x2F6E2B1; const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) / 4294967296; }, white = () => rnd() * 2 - 1;
  const pole = f => 1 - Math.exp(-TAU * f / fs); // one-pole smoothing factor for a corner frequency
  class Band { constructor(f, q) { this.a = this.b = 0; this.set(f, q); } set(f, q) { const g = Math.tan(Math.PI * Math.min(f, fs * .45) / fs), k = 1 / q; this.k = k; this.a1 = 1 / (1 + g * (g + k)); this.a2 = g * this.a1; this.a3 = g * this.a2; } run(x) { const v3 = x - this.b, v1 = this.a1 * this.a + this.a2 * v3, v2 = this.b + this.a2 * this.a + this.a3 * v3; this.a = 2 * v1 - this.a; this.b = 2 * v2 - this.b; this.lo = v2; return v1 * this.k; } } // returns the band, leaves the low-pass in .lo
  class Line { constructor(s) { this.n = 1 << Math.ceil(Math.log2(s * fs)); this.d = new Float32Array(this.n); this.i = 0; } push(x) { this.i = (this.i + 1) & (this.n - 1); this.d[this.i] = x; } at(t) { const p = this.i - t + this.n * 2, k = Math.floor(p), f = p - k; return this.d[k & (this.n - 1)] * (1 - f) + this.d[(k + 1) & (this.n - 1)] * f; } }

  const want = { rpm: 800, load: 0, run: 0, v: 0, front: 0, rear: 0, brake: 0, abs: 0, hold: 0, flap: -1, muf: 1 }, s = { ...want };
  /* engine */
  const ORDER = [0, 4, 2, 5, 1, 3], EVEN = [1, .955, 1.035, .975, 1.03, .95], RUNNER = [.30, .20, .27, .28, .19, .32]; // per-cylinder strength, and manifold runner length in metres
  let phase = 0, fired = -1, cut = 0, after = 0, blip = 0, fuel = 0, spool = .05, dump = 0, was = 0, flap = 0, sway = 0;
  const bank = [0, 1].map(i => ({ s1: 0, s2: 0, l1: 0, l2: 0, burst: 0, t: 0, fb: 0, pipe: new Line(.06), box: new Line(.01), m: new Band(600, .75), hp: 0, len: i ? 3.49 : 3.41 }));
  const due = []; // pulses on their way down a runner: [samples left, bank, strength, late]
  const inA = new Band(215, 2.6), inB = new Band(455, 3.2), hiss = new Band(2300, .8), blockA = new Band(980, 7), blockB = new Band(2250, 8), tick = new Band(4300, 5), whoosh = new Band(1900, 1.1), rasp = new Band(1500, .8); let hit = 0, tk = 0, th1 = 0, th2 = .4;
  /* car */
  const road = new Band(870, .55), rumble = new Band(95, .8), wind = new Band(520, .45), scrub = new Band(1150, 1.1), rub = new Band(900, .65), shh = new Band(3600, .8), body1 = new Band(118, 5), body2 = new Band(262, 6), valve = new Band(1350, 6);
  const tyre = [[.93, 0], [.97, 0], [.80, 1], [.83, 1]].map(([f, ax]) => ({ f: f * 860, ax, p: rnd(), slow: 0, fast: 0 })); let hole = 0, turn = 0, groan = 0, pump = 0, beat = 0, click = 0, grip = 0;
  let dcL = 0, dcR = 0, c = 0; const kDC = pole(18), kT = [0, 0], G = {};

  function fire(k) { // one cylinder's exhaust valve opens
    const cyl = ORDER[k], b = cyl < 3 ? 0 : 1, load = Math.min(1, s.load + blip * .5), limiter = want.rpm > 7185 && want.load > .5; let a = (.17 + .83 * load ** .85) * EVEN[cyl] * (1 + white() * mix(.09, .022, load)), late = 0;
    const skip = cut > 0 ? 1 : limiter ? .5 : s.hold > .5 ? .30 : 0; if (skip && rnd() < skip) { a *= .10; if (rnd() < (cut > 0 ? .16 : .45)) late = cut > 0 ? .2 + .3 * rnd() : .55 + .5 * rnd(); } // spark cut: the cylinder only pumps, and some of the charge burns late in the manifold
    else if (after > 0) { a *= 1.25; late = 1.3 * after; after = after > .3 ? after - .2 : 0; } // the first pulses after a cut burn late and loud
    const over = s.load < .14 && s.rpm > 2300 && cut <= 0 ? fuel : 0; if (over > .05 && rnd() < over * .045) { late = Math.max(late, .35 + 1.1 * rnd() * rnd()); fuel *= .91; } // overrun: leftover fuel lights in the hot pipe
    due.push([RUNNER[cyl] / 640 * fs + rnd() * mix(6, 1.5, load), b, a, late]); hit += (.35 + .65 * load) * (1 + white() * .3) * (a > .12 ? 1 : .2); tk += .6 + .4 * rnd();
  }
  function control() { // slower settings, 3,000 times a second
    const r = s.rpm / 7200, load = s.load, flow = r * (.12 + .88 * load), d = 16 / fs;
    if (want.load < was - .02 && spool > .35) dump = Math.max(dump, spool * clamp((was - want.load) * 4)); was += (want.load - was) * d * 25; dump *= Math.exp(-d / .16);
    const tgt = clamp((.06 + .94 * Math.max(load, s.hold * .6)) * (s.rpm / 3600)) ** .8; spool += (tgt - spool) * d / (tgt > spool ? .32 : .75);
    flap += ((want.flap < 0 ? Math.max(ease(2300, 3900, s.rpm), ease(.45, .8, load)) : want.flap) * (s.run > .01 ? 1 : 0) - flap) * d / .12; s.muf += (want.muf - s.muf) * d / .1; fuel = clamp(fuel + (load > .5 ? d * 2.2 * load : -d / 2.2)); cut -= d; if (cut <= 0 && cut > -d) after = 1; blip *= Math.exp(-d / .07);
    G.dn = Math.exp(-1 / (fs * mix(.00095, .00034, Math.min(1, load + blip * .5)))); G.dl = Math.exp(-1 / (fs * .0017)); G.db = Math.exp(-1 / (fs * .0032)); // blowdown is faster at high load
    G.turb = pole(750 + 2600 * flow + 500 * load); const cs = mix(455, 560, clamp(load * .7 + r * .3)); for (const b of bank) { b.D = b.len / cs * fs; b.m.set(mix(4200, mix(420, 1700 + 1100 * load, flap), s.muf), .72); } G.echo = mix(.22, .38, load); G.fb = pole(mix(500, 900, load)); G.out = mix(.75, 1, flap) * mix(1.35, 1, s.muf); G.rad = pole(420);
    G.pump = .50 * (.10 + .90 * load) * (.35 + .65 * r); G.nz = .55 * flow ** .8; rasp.set(900 + 1500 * r, .8); G.intake = (.02 + .98 * load) * (.25 + .75 * r); G.hiss = .055 * flow + .0015; G.turbo = .024 * spool ** 2 * (.25 + .75 * load); G.f1 = 260 + 2350 * spool; whoosh.set(1300 + 1500 * dump, 1.1); G.mech = .10 * (.5 + .5 * r); G.vol = 1 + 1.1 * (1 - load) * (1 - r); // idle is lifted a little so small speakers can show it
    const v = s.v; G.road = .040 * (v / 30) ** 1.6; G.rumble = .085 * (v / 30); G.wind = .050 * (v / 45) ** 3; G.rub = .085 * s.brake ** .8 * Math.min(1, v / 14) ** .7; rub.set(420 + 48 * v, .6); G.shh = .30 * Math.min(1, v / 35); G.wheel = v / (TAU * .3395); G.hole = .016 * s.brake * Math.min(1, v / 7) / (1 + (v / 48) ** 2); G.groan = s.brake > .06 && v > .015 && v < 1.6 ? .55 * (1 - v / 1.6) ** .7 * Math.min(1, s.brake * 1.6) : 0;
    grip += ((s.brake > .02 ? 1 : 0) - grip) * d * 40; for (const [i, k] of [[0, s.front], [1, s.rear]]) kT[i] = ease(.12, .75, k) * (1 - .45 * ease(.9, 1.5, k)); G.scrub = .055 * clamp(s.front + s.rear, 0, 1.6);
  }
  return {
    want, s,
    set(o) { for (const k in o) if (k in want && Number.isFinite(o[k])) want[k] = o[k]; },
    shift(dir, secs = .1) { if (dir > 0) cut = clamp(secs, .04, .25); else blip = 1; },
    render(L, R, n) {
      const kr = pole(16), kl = pole(9), kc = pole(5);
      for (let i = 0; i < n; i++) {
        s.rpm += (want.rpm - s.rpm) * kr; s.load += (want.load - s.load) * kl; s.run += (want.run - s.run) * kc; s.v += (want.v - s.v) * kc; s.front += (want.front - s.front) * kc; s.rear += (want.rear - s.rear) * kc; s.brake += (want.brake - s.brake) * kc; s.abs += (want.abs - s.abs) * kc; s.hold += (want.hold - s.hold) * kc;
        if ((c++ & 15) === 0) control();
        let l = 0, r = 0;
        /* engine */
        if (s.run > .0004) {
          sway += (white() - sway) * .00012; phase += s.rpm * (1 + sway * mix(.9, .15, s.load)) / 120 / fs; if (phase >= 1) phase -= 1; const k = Math.floor(phase * 6); if (k !== fired) { fired = k; fire(k); }
          for (let j = due.length - 1; j >= 0; j--) if (--due[j][0] <= 0) { const [f, bi, a, late] = due[j], b = bank[bi], u = 1 + f; b.s1 += a * (1 - G.dn) * 2.72 * G.dn ** (1 - u); if (late) { b.l1 += late * (1 - G.dl) * 3.4; b.burst += late * .9; } due.splice(j, 1); }
          for (let bi = 0; bi < 2; bi++) {
            const b = bank[bi]; b.s2 = (b.s2 + b.s1) * G.dn; b.s1 *= G.dn; b.l2 = (b.l2 + b.l1) * G.dl; b.l1 *= G.dl; b.burst *= G.db;
            const q = (phase * 3 + (bi ? .5 : 0) + .02) % 1, push = q < .75 ? Math.sin(Math.PI * q / .75) : 0, w = white(), src = b.s2 + b.l2 + push * G.pump + b.burst * w * .55; // pressure at the turbine
            b.t += (src - b.t) * G.turb; const x = b.t + w * G.nz * b.t * .5; b.fb += (b.pipe.at(2 * b.D) - b.fb) * G.fb; b.pipe.push(x - G.echo * b.fb); b.o = b.pipe.at(b.D); // pipe: open end sends back an inverted, duller echo
          }
          for (let bi = 0; bi < 2; bi++) { const b = bank[bi], x = b.o * .6 + bank[1 - bi].o * .4; b.box.push(x); b.m.run(x + .32 * b.box.at(.0011 * fs)); const y = b.m.lo * G.out; b.hp += (y - b.hp) * G.rad; b.y = Math.tanh(2.5 * (y - .88 * b.hp)) * .62; }
          const w = white(), third = (phase * 6 + .35) % 1, suck = third < .8 ? Math.sin(Math.PI * third / .8) : 0, intake = (inA.run(suck) * .20 + inB.run(suck) * .12) * G.intake + hiss.run(w) * G.hiss;
          const tail = (bank[0].y + bank[1].y) * .5, fizz = rasp.run(w) * G.nz * Math.abs(tail) * .55 * flap;
          const mech = (blockA.run(hit) * .42 + blockB.run(hit) * .30) * G.mech * 2.2 + tick.run(tk) * .07; hit = 0; tk = 0;
          th1 += G.f1 / fs; th1 -= th1 | 0; th2 += G.f1 * 1.013 / fs; th2 -= th2 | 0; const turbo = (Math.sin(TAU * th1) + .8 * Math.sin(TAU * th2)) * G.turbo + whoosh.run(w) * (dump * .075 + G.turbo * .5);
          const mono = intake + mech + turbo + fizz; l = (bank[0].y * .53 + bank[1].y * .47 + mono) * s.run * G.vol; r = (bank[0].y * .47 + bank[1].y * .53 + mono) * s.run * G.vol;
        }
        /* road, wind, tyres and brakes */
        if (s.v > .01 || s.front + s.rear > .001 || s.brake > .001) {
          const w = white(), w2 = white(); let y = road.run(w) * G.road + wind.run(w2) * G.wind; rumble.run(w2); y += rumble.lo * G.rumble;
          beat += 14 / fs; beat -= beat | 0; const press = beat < .55 ? 1 : .30, edge = beat < 14 / fs ? 1 : 0; click += (mix(1, press, s.abs) - click) * .004; // ABS: pressure let go and restored 14 times a second
          for (const t of tyre) { t.slow += (white() - t.slow) * .0009; t.fast += (white() - t.fast) * .006; const k = t.ax ? s.rear : s.front, a = kT[t.ax]; if (a > .001) { t.p += t.f * (1 + .10 * k + t.slow * 1.6 + t.fast * .28) / fs; t.p -= t.p | 0; const p = TAU * t.p; y += (Math.sin(p) + .42 * Math.sin(2 * p + .6) + .16 * Math.sin(3 * p + 1.1)) * a * .030 * (.72 + t.slow * 9) * click; } }
          y += scrub.run(w) * G.scrub * click;
          turn += G.wheel / fs; turn -= turn | 0; hole = turn * 24 % 1; const h = Math.sin(TAU * hole) + .35 * Math.sin(2 * TAU * hole), wob = 1 + .16 * Math.sin(TAU * turn); y += (rub.run(w) * (1 + .35 * h) + shh.run(w2) * G.shh) * G.rub * wob * click + h * G.hole * wob * click; // pads on a drilled disc: 24 holes a turn pass the pad edge
          let g = 0; if (G.groan > .001) { groan += (44 + 46 * s.v) * (1 + tyre[0].slow * 1.5) / fs; groan -= groan | 0; g = (groan < .86 ? groan / .86 : (1 - groan) / .14) - .5; } const gg = g * G.groan; y += body1.run(gg) * .42 + body2.run(gg) * .30 + gg * .05; // stick and slip just before the car stops
          pump += 104 / fs; pump -= pump | 0; y += (valve.run(edge * s.abs) * .5 + (Math.sin(TAU * pump) + .5 * Math.sin(2 * TAU * pump)) * .006 * s.abs);
          l += y; r += y;
        }
        dcL += (l - dcL) * kDC; dcR += (r - dcR) * kDC; L[i] = Math.tanh((l - dcL) * 1.15) * .92; R[i] = Math.tanh((r - dcR) * 1.15) * .92;
      }
    },
  };
}

/* Address of the audio-thread program, built from the function above. */
export const workletURL = () => URL.createObjectURL(new Blob([`const makeSynth = ${makeSynth.toString()};
registerProcessor('m3-sound', class extends AudioWorkletProcessor {
  constructor() { super(); this.m = makeSynth(sampleRate); this.port.onmessage = e => { const d = e.data; if (d.shift) this.m.shift(d.shift, d.secs); else this.m.set(d); }; }
  process(_, [out]) { this.m.render(out[0], out[1] || out[0], out[0].length); return true; }
});`], { type: 'text/javascript' }));

export class Engine {
  constructor() { this.on = false; this.s = { rpm: 800, load: 0, run: 0, v: 0, front: 0, rear: 0, brake: 0, abs: 0, hold: 0, flap: -1, muf: 1 }; }
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const c = this.ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }); this.out = c.createGain(); this.out.gain.value = 0; this.out.connect(c.destination); c.resume();
    const plain = () => { const m = makeSynth(c.sampleRate), n = c.createScriptProcessor(1024, 0, 2); n.onaudioprocess = e => { const b = e.outputBuffer; m.render(b.getChannelData(0), b.getChannelData(1), b.length); }; this.send = d => d.shift ? m.shift(d.shift, d.secs) : m.set(d); this.kind = 'main thread'; return n; }; // for browsers or addresses without an audio thread
    const join = n => { this.node = n; n.connect(this.out); this.send(this.s); };
    if (!c.audioWorklet) return void join(plain());
    const url = workletURL(); c.audioWorklet.addModule(url).then(() => { const n = new AudioWorkletNode(c, 'm3-sound', { numberOfInputs: 0, outputChannelCount: [2] }); this.send = d => n.port.postMessage(d); this.kind = 'audio thread'; return n; }).catch(plain).then(n => { URL.revokeObjectURL(url); join(n); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) c.suspend(); else if (this.on) c.resume(); }); // a hidden page stops drawing, so the note would hang
  }
  toggle(v) { this.on = v; if (v) this.start(); if (this.ctx) this.out.gain.setTargetAtTime(v ? .8 : 0, this.ctx.currentTime, .06); }
  set(rpm, load, run = 1, squeal) { const s = this.s; s.rpm = rpm; s.load = load; s.run = run; if (squeal !== undefined) s.front = s.rear = squeal; if (!run) s.v = s.front = s.rear = s.brake = s.abs = s.hold = 0; this.push(); }
  car(o) { Object.assign(this.s, o); this.push(); }
  shift(dir, secs = .1) { if (this.on) this.send?.({ shift: dir, secs }); }
  push() { if (this.on) this.send?.(this.s); }
}
