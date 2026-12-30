import * as THREE from 'three';
import { Stage } from './stage.js';
import { Car } from './car.js';
import { makeMaterials, setPaint, PAINTS } from './materials.js';
import { buildBody } from './car/body.js';
import { buildMech } from './car/mech.js';
import { Engine } from './audio.js';
import { Showroom, Anatomy } from './modes/explore.js';
import { EngineMode } from './modes/engine.js';
import { ExhaustMode } from './modes/exhaust.js';
import { XDrive } from './modes/xdrive.js';
import { LaunchMode } from './modes/launch.js';
import { Tunnel } from './modes/tunnel.js';
import { Brakes } from './modes/brakes.js';
import { Drive } from './modes/drive.js';
const $ = s => document.querySelector(s), next = () => new Promise(r => setTimeout(r, 20)), msg = async (t, p) => { $('#loadmsg').textContent = t; $('#load i').style.setProperty('--p', p + '%'); await next(); };

async function main() {
  await Promise.race([document.fonts.load('700 40px "Barlow Condensed"').then(() => document.fonts.load('500 20px "Barlow Condensed"')), new Promise(r => setTimeout(r, 1500))]).catch(() => {});
  const mem = navigator.deviceMemory || 8, small = Math.min(screen.width, screen.height) < 820, q = new URLSearchParams(location.search), tier = q.has('q') ? +q.get('q') : small ? 1 : mem < 4 ? 0 : 2;
  await msg('Lighting the studio', 8); const stage = new Stage($('#stage'), tier), M = makeMaterials();
  await msg('Shaping the body', 25); const dq = tier === 2 ? 1 : tier === 1 ? .52 : .42, items = buildBody(dq); await msg('Building the S58', 60); items.push(...buildMech(dq));
  await msg('Bolting it together', 82); const car = new Car(items, M); setPaint(M, PAINTS[0]); stage.setCar(car);
  const app = window.app = { stage, car, M, audio: new Engine(), panel: $('#panel'), hud: $('#hud'), calls: $('#calls'), wires: $('#wires'), cur: null };
  const snd = $('#snd'), lk = $('#look'); app.sound = v => { app.audio.toggle(v); snd.textContent = v ? 'Sound on' : 'Sound off'; snd.setAttribute('aria-pressed', v); }; app.askSound = () => { if (!app.soundAsked) { app.soundAsked = true; app.sound(true); } }; snd.onclick = () => { app.soundAsked = true; app.sound(!app.audio.on); };
  app.setLook = l => { stage.setLook(l); document.body.dataset.look = l; lk.textContent = l === 'day' ? 'Night studio' : 'Day studio'; $('meta[name=theme-color]').content = l === 'day' ? '#b3b7b9' : '#14171a'; app.cur?.ch?.draw(); }; lk.onclick = () => { app.setLook(stage.look === 'day' ? 'night' : 'day'); app.lookLock = stage.look; };
  const modes = [Showroom, Anatomy, EngineMode, ExhaustMode, XDrive, LaunchMode, Tunnel, Brakes, Drive].map(C => new C(app)), rail = document.createElement('div'); $('#modes').append(rail);
  for (const m of modes) { const b = document.createElement('button'); b.type = 'button'; b.textContent = m.label; b.onclick = () => app.go(m.id); m.tab = b; rail.append(b); }
  const shift = () => { const p = app.panel, on = p.childElementCount && getComputedStyle(p).display !== 'none'; if (stage.w < 820) stage.setShift(0, on && app.cur?.id !== 'drive' ? Math.min(p.offsetHeight, stage.h * .42) / 2 + 10 : 0); else stage.setShift(on ? 176 : 0, app.cur?.id === 'drive' ? 0 : 14); }; stage.onResize = shift; new ResizeObserver(shift).observe(app.panel);
  app.go = (id, o) => { const m = modes.find(x => x.id === id); if (!m || (m === app.cur && !o)) return; app.cur?.exit(); app.panel.replaceChildren(); app.hud.replaceChildren(); app.cur = m; document.body.dataset.mode = id; modes.forEach(x => x.tab.setAttribute('aria-current', x === m)); m.tab.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }); if (!app.lookLock || id !== 'showroom') app.setLook(app.lookLock || m.look); m.enter(o); app.panel.scrollTop = 0; shift(); history.replaceState(null, '', id === 'showroom' ? location.pathname + location.search : '#' + id); };
  /* pointer: hover label, click to select */
  const tip = $('#tip'), el = $('#stage'); let down = null, hov = 0, moved = false; el.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY, performance.now()]; moved = false; tip.classList.remove('on'); }); addEventListener('pointerup', e => { if (down && e.target.closest?.('#stage') && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 6 && performance.now() - down[2] < 450 && app.cur.onPick) { const P = stage.pick(e.clientX, e.clientY); P ? app.cur.onPick(P) : app.cur.onMiss?.(); tip.classList.remove('on'); } down = null; });
  el.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' || down || !app.cur.onPick || stage.fly) { tip.classList.remove('on'); return; } const n = performance.now(); if (n - hov < 50) return; hov = n; const P = stage.pick(e.clientX, e.clientY); el.classList.toggle('hit', !!P); tip.classList.toggle('on', !!P); if (P) { tip.textContent = P.info.name; tip.style.transform = `translate(${Math.min(e.clientX + 14, innerWidth - tip.offsetWidth - 8)}px,${e.clientY + 16}px)`; } }); el.addEventListener('pointerleave', () => tip.classList.remove('on'));
  addEventListener('keydown', e => { if (e.key === 'Escape') app.cur.onMiss?.(); });
  await msg('Polishing', 94); app.go(modes.some(m => '#' + m.id === location.hash) ? location.hash.slice(1) : 'showroom');
  /* pick a resolution this GPU can hold: time real frames, reading a pixel back so the work has to finish */
  if (!q.has('q')) {
    const g = stage.r.getContext(), px = new Uint8Array(4), frame = () => { const t = performance.now(); stage.touch(); stage.frameLoop(0); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); return performance.now() - t; };
    const cost = () => { for (let i = 0; i < 3; i++) frame(); return Math.min(...Array.from({ length: 6 }, frame)); }; // best of six after a warm-up, so one slow first frame can't decide it
    let c = cost(); while (stage.pr > 1 && c > (stage.pr > 1.5 ? 20 : 30)) { const was = stage.pr; stage.pr = Math.max(1, was - .25); stage.resize(); const n = cost(); if (n > c * .95) { stage.pr = was; stage.resize(); break; } c = n; } // stop once fewer pixels no longer buy speed
  }
  let last = performance.now(); const loop = now => { const dt = Math.min(.05, (now - last) / 1000); last = now; app.cur.update(dt); stage.frameLoop(dt); requestAnimationFrame(loop); }; app.step = dt => { app.cur.update(dt); stage.touch(); stage.frameLoop(dt); }; requestAnimationFrame(loop); await next(); $('#load').classList.add('off'); setTimeout(() => $('#load').remove(), 900);
}
main().catch(e => { console.error(e); $('#loadmsg').textContent = /webgl/i.test(e.message) ? 'This browser could not start WebGL 2.' : 'Something went wrong while building the car. Reload to try again.'; });
