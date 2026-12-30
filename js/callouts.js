// Names beside the model with leader lines, sorted into two columns so they never cross.
import { h } from './ui.js';
export class Labels {
  constructor(app, onClick) { this.app = app; this.onClick = onClick; this.items = []; this.pool = new Map(); this.key = ''; }
  /** items: { id, name, at: [x, y, z] | () => Vector3, dot? } in car space. `at` places the text; `dot`, if given, is where the line ends, so a moving part can carry it while the text stays still */
  set(items) { this.items = items; this.key = ''; if (!items.length) this.clear(); }
  clear() { for (const b of this.pool.values()) b.remove(); this.app.wires.innerHTML = ''; this.key = ''; this.on = false; }
  draw(V) {
    const { stage: s, calls, wires } = this.app; if (!this.items.length || s.w < 1080 || s.fly) { if (this.on) this.clear(); return; }
    const m = s.cam.matrixWorld.elements, p = s.cam.projectionMatrix.elements, key = [m[12], m[13], m[14], m[8], m[9], p[8], p[9], p[0], s.w, s.h, ...this.items.filter(q => q.dot).map(q => q.dot().y)].map(v => v.toFixed(4)).join(); if (key === this.key) return; this.key = key; this.on = true;
    const cx = (s.w - 372) / 2, L = []; for (const q of this.items) { const [x, y, z] = s.project(typeof q.at === 'function' ? q.at() : V.set(...q.at)); if (z > 1 || x < 0 || x > s.w - 380 || y < 60 || y > s.h - 80) continue; const e = q.dot && s.project(q.dot()); L.push({ q, x, y, dx: e ? e[0] : x, dy: e ? e[1] : y, side: x < cx ? 0 : 1 }); }
    const top = 92, bot = s.h - 100, gap = 29, seen = new Set(); let d = '', dots = '';
    for (const side of [0, 1]) {
      const C = L.filter(l => l.side === side).sort((a, b) => a.y - b.y).slice(0, Math.floor((bot - top) / gap)); C.forEach((l, i) => { l.ly = Math.max(l.y, i ? C[i - 1].ly + gap : top); }); let b = bot; for (let i = C.length - 1; i >= 0; i--) { C[i].ly = Math.min(C[i].ly, b); b = C[i].ly - gap; }
      for (const l of C) { const k = l.q.id + l.q.name; seen.add(k); let e = this.pool.get(k); if (!e) { e = h('button', { type: 'button', onclick: () => this.onClick(l.q.id) }, l.q.name); this.pool.set(k, e); } if (!e.isConnected) { calls.append(e); e._w = e.offsetWidth; }
        const lx = side ? s.w - 392 - e._w : 26, ex = side ? lx - 4 : lx + e._w + 4, mx = side ? Math.max(l.dx + 6, ex - 30) : Math.min(l.dx - 6, ex + 30); e.style.transform = `translate(${lx.toFixed(1)}px,${(l.ly - 13).toFixed(1)}px)`; d += `M${ex.toFixed(1)} ${l.ly.toFixed(1)}L${mx.toFixed(1)} ${l.ly.toFixed(1)}L${l.dx.toFixed(1)} ${l.dy.toFixed(1)}`; dots += `<circle cx="${l.dx.toFixed(1)}" cy="${l.dy.toFixed(1)}" r="2.4"/>`; }
    }
    for (const [k, e] of this.pool) if (!seen.has(k)) e.remove(); wires.innerHTML = d ? `<path d="${d}"/>${dots}` : '';
  }
}
