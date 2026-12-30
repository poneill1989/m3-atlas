// Shared vehicle physics. Inputs marked "est." are estimates; the rest are published figures.
import { clamp, lerp, curve } from './kernel.js';
export const CAR = { mass: 1810, driver: 80, g: 9.81, L: 2.857, h: .52, front: .531, rw: .3395, Cd: .33, A: 2.30 /* est. */, rho: 1.2, ratios: [5.0, 3.2, 2.143, 1.72, 1.313, 1.0, .823, .64], fd: 3.154, loss: .845, redline: 7200 };
export const KW = { 523: 390, 503: 375 };
const lowT = curve([800, 1200, 1700, 2200, 2750], [230, 330, 470, 590, 650]);
export function torque(rpm, hp = 523) { // Nm at full load
  if (rpm < 2750) return lowT(Math.max(800, rpm)); const w = rpm * Math.PI / 30, P = KW[hp] * 1000 * (rpm > 6250 ? 1 - .085 * ((rpm - 6250) / 950) ** 1.6 : 1); return Math.min(650, P / w);
}
export const hpAt = (rpm, hp) => torque(rpm, hp) * rpm * Math.PI / 30 / 745.7;
export const LBFT = .737562, MPH = 2.23694;
export const drag = v => .5 * CAR.rho * CAR.Cd * CAR.A * v * v;
export const SURF = { dry: { name: 'Dry', mu: .99 }, damp: { name: 'Damp', mu: .78 }, snow: { name: 'Snow', mu: .30 } };

export function launch({ hp = 523, drive = '4wd', surf = 'dry', limit = 155 } = {}) {
  const c = CAR, m = c.mass + c.driver, mu = SURF[surf].mu, dt = 1 / 500, W = m * c.g; let v = 0, x = 0, t = 0, gear = 0, boost = .72, cut = 0, a = 0; const log = [], ev = {}, shifts = [];
  const mark = (k, d) => { if (ev[k] === undefined) ev[k] = d ?? t; };
  while (t < 60 && !(x > 402.34 && v * MPH > 100) && t < 40) {
    const G = c.ratios[gear] * c.fd, wr = v / c.rw * 30 / Math.PI * G, sr = clamp(wr / 3000, 0, 1), rpm = Math.max(wr, lerp(2900, 3000, sr)), conv = gear === 0 ? lerp(1.55, 1, clamp(sr / .88)) : 1;
    boost += (1 - boost) * dt / .28; cut = Math.max(0, cut - dt); const T = torque(rpm, hp) * boost * conv * (cut > 0 ? .55 : 1);
    let F = T * G * c.loss / c.rw; const Fz = drive === '4wd' ? W * .985 : (W * (1 - c.front) + m * a * c.h / c.L) * (surf === 'dry' ? 1.32 : 1.1), cap = mu * Fz; const slip = F > cap; if (slip) F = cap;
    const inert = 1 + .035 + .0028 * c.ratios[gear] ** 2 * 1.4; a = (F - drag(v) - .012 * W) / (m * inert); if (v * MPH >= limit) a = Math.min(0, a);
    v += a * dt; x += v * dt; t += dt;
    if (rpm > 7050 && gear < 7) { gear++; cut = .11; shifts.push({ t, gear: gear + 1, v }); }
    if (log.length === 0 || t - log[log.length - 1].t > .0199) log.push({ t, v, x, rpm: Math.min(rpm, 7200), gear: gear + 1, a: a / c.g, slip });
    if (x > .3048) mark('roll'); if (x > 18.288) mark('60ft'); const mph = v * MPH; if (mph >= 30) mark('30'); if (mph >= 60) mark('60'); if (mph >= 100) mark('100'); if (mph >= 124.27) mark('124'); if (x >= 201.168) { mark('eighth'); mark('eighthV', mph); } if (x >= 402.336) { mark('quarter'); mark('trap', mph); }
  }
  return { log, ev, shifts, t60: ev['60'] ? ev['60'] - ev.roll : null, quarter: ev.quarter - ev.roll, trap: ev.trap };
}
/** Steady-state torque split for the xDrive explainer. */
export function split({ mode, throttle, lat, surf, mtc = 5 }) {
  const c = CAR, m = c.mass + c.driver, W = m * c.g, mu = SURF[surf].mu, latG = clamp(lat, 0, 1) * mu * .92, want = throttle * 650 * c.ratios[1] * c.fd * c.loss / c.rw;
  const calc = fs => { const F = Math.min(want, mu * W * 1.2), ax = Math.min(F, mu * W) / m, dz = m * ax * c.h / c.L, Ff = W * c.front - dz, Fr = W * (1 - c.front) + dz; return { Ff, Fr }; };
  const { Ff, Fr } = calc(), latUse = clamp(latG / mu, 0, .96), room = Math.sqrt(1 - latUse * latUse), capF = mu * Ff * room, capR = mu * Fr * room; let share = 0;
  if (mode !== '2wd') { const base = mode === '4wd' ? .10 : .02, tgt = mode === '4wd' ? .82 : 1.12, need = clamp((want - capR * tgt) / Math.max(want, 1), 0, .5); share = Math.max(base * clamp(want / 3000), need); }
  let front = want * share, rear = want - front, allow = mode === '2wd' ? lerp(.92, 1.75, (mtc - 1) / 9) : mode === '4wds' ? 1.18 : .98, cutBy = 0; if (rear > capR * allow) { cutBy = rear - capR * allow; rear = capR * allow; } if (front > capF) front = capF;
  const lt = latG * m * c.h / 1.61, rOut = clamp(.5 + lt / Math.max(Fr, 1) * .5, .5, .93), lock = clamp(rear / Math.max(capR, 1) * .9 + latUse * .25, 0, 1), rOutShare = lerp(.5, rOut, lock), use = { F: front / Math.max(capF, 1), R: rear / Math.max(capR, 1) }, total = front + rear || 1;
  return { front: front / total, rear: rear / total, total: total * c.rw, wheels: { FL: front * .5 * c.rw, FR: front * .5 * c.rw, RO: rear * rOutShare * c.rw, RI: rear * (1 - rOutShare) * c.rw }, use, lock, clutch: clamp(share / .5), cutBy: cutBy * c.rw, latG, ax: Math.min(front + rear, mu * W) / W, yaw: use.R - use.F };
}
/** Brake thermal model, one front disc. */
export const DISC = { steel: { name: 'M Compound', kg: 9.6, c: 540, fade: 620, max: 780, A: .20 }, ceramic: { name: 'Carbon ceramic', kg: 5.9, c: 1050, fade: 980, max: 1200, A: .22 } };
export function brakeStep(s, dt, { type, braking }) {
  const d = DISC[type], m = CAR.mass + CAR.driver; const fade = clamp(1 - Math.max(0, s.T - d.fade) / (d.max - d.fade) * .42, .5, 1); let a = 0, P = 0;
  if (braking && s.v > 0) { a = 11.4 * fade + drag(s.v) / m; const v1 = Math.max(0, s.v - a * dt); P = .5 * m * (s.v * s.v - v1 * v1) / dt * .355 * .93; s.x += (s.v + v1) / 2 * dt; s.v = v1; }
  const Tk = s.T + 273, cool = (14 + 3.1 * s.v) * d.A * (s.T - 22) + .75 * 5.67e-8 * d.A * (Tk ** 4 - 295 ** 4); s.T += (P - cool) * dt / (d.kg * d.c); s.P = P; s.a = a; s.fade = fade; return s;
}
