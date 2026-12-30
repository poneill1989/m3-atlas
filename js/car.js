// Turns the raw part list into a car that can come apart, open up, go transparent and move.
import * as THREE from 'three';
import { INFO, PARTS } from './parts.js';
import { WHEELS } from './car/mech.js';
import { poseEngine } from './car/s58kin.js';
import { clamp } from './kernel.js';
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
export const ghostMat = (color, base, edge, pow = 2.2) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color(color) }, b: { value: base }, e: { value: edge }, p: { value: pow } },
  vertexShader: `varying vec3 n,v;void main(){vec4 q=vec4(position,1.);vec3 k=normal;
#ifdef USE_INSTANCING
q=instanceMatrix*q;k=mat3(instanceMatrix)*k;
#endif
vec4 m=modelViewMatrix*q;v=-m.xyz;n=normalMatrix*k;gl_Position=projectionMatrix*m;}`,
  fragmentShader: 'uniform vec3 c;uniform float b,e,p;varying vec3 n,v;void main(){float f=1.-abs(dot(normalize(n),normalize(v)));gl_FragColor=vec4(c,b+e*pow(f,p));}',
});
const UNDER = new Set(['transmission', 'gearsets', 'transfer-case', 'xdrive-clutch', 'front-shaft', 'front-diff', 'propshaft', 'm-diff', 'm-diff-gears', 'strut-braces', 'crash-beam', 'battery', 'fuel-tank']);
export class Car {
  constructor(items, M) {
    this.M = M; this.root = new THREE.Group(); this.sprung = new THREE.Group(); this.root.add(this.sprung); this.parts = new Map(); this.nodes = {}; this.inst = {}; this.cut = false; this.wheels = {}; this.meshes = [];
    this.ghosts = { x: ghostMat('#2b3a46', .035, .30), dim: ghostMat('#39444d', .018, .13) }; this.e = 0; this.open = { doors: 0, hood: 0, trunk: 0 };
    for (const it of items) {
      if (!M[it.mat]) throw new Error('No material ' + it.mat); const P = this.part(it.part), m = it.inst ? new THREE.InstancedMesh(it.geo, M[it.mat], it.n) : new THREE.Mesh(it.geo, M[it.mat]); m.userData = { part: P, mat: it.mat }; m.castShadow = !/glass|lens|void|frit/.test(it.mat); m.receiveShadow = !/void/.test(it.mat);
      m.renderOrder = /glass|lens/.test(it.mat) ? 3 : 0; P.meshes.push(m); this.meshes.push(m);
      if (it.inst) { (this.inst[it.inst] ||= []).push(m); m.frustumCulled = false; P.group.add(m); }
      else if (it.wheel) {
        const [x, y, z] = WHEELS[it.wheel]; if (!P.hub) { P.hub = new THREE.Group(); P.hub.position.set(x, y, z); P.spin = new THREE.Group(); P.hub.add(P.spin); P.group.add(P.hub); (this.wheels[it.wheel] ||= []).push(P); }
        (it.spin ? P.spin : P.hub).add(m);
      } else if (it.node) {
        const k = it.node; if (!this.nodes[k]) { const g = this.nodes[k] = new THREE.Group(); g.position.set(...it.pos); if (it.rot) g.rotation.set(...it.rot); g.userData.home = g.position.clone(); P.group.add(g); } this.nodes[k].add(m);
      } else P.group.add(m);
    }
    poseEngine(this, 0);
    for (const P of this.parts.values()) { const b = new THREE.Box3().setFromObject(P.group); P.box = b; P.center = b.getCenter(new THREE.Vector3()); P.radius = b.getSize(new THREE.Vector3()).length() / 2; }
    // id buffer for picking
    this.pick = new THREE.Scene(); this.pick.matrixWorldAutoUpdate = false; this.ids = [...this.parts.values()];
    this.ids.forEach((P, i) => { P.idx = i + 1; const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(((i + 1) & 15) / 15, ((i + 1) >> 4 & 15) / 15, 1, THREE.LinearSRGBColorSpace), side: THREE.DoubleSide, toneMapped: false }); P.proxies = P.meshes.map(m => { const q = m.isInstancedMesh ? new THREE.InstancedMesh(m.geometry, mat, m.count) : new THREE.Mesh(m.geometry, mat); if (m.isInstancedMesh) q.instanceMatrix = m.instanceMatrix; q.matrixAutoUpdate = false; q.matrixWorldAutoUpdate = false; q.frustumCulled = false; q.userData.src = m; this.pick.add(q); return q; }); });
    this.update();
  }
  part(id) {
    if (this.parts.has(id)) return this.parts.get(id);
    const [base, tag] = id.split('.'), info = INFO[base]; if (!info) throw new Error('No catalogue entry for ' + id);
    const side = /L$/.test(tag || '') ? -1 : 1, rear = tag === 'R' && (base === 'crash-beam' || base === 'half-shafts') || /^R[RL]$/.test(tag || '');
    const off = info.off.slice(); off[2] *= side; if (base === 'crash-beam' && tag === 'R') off[0] = -.75;
    const P = { id, base: info.alias || base, info: INFO[info.alias || base], own: info, tag, side, rear, off, win: info.win, group: new THREE.Group(), meshes: [], state: 'solid' };
    (['tire', 'rim', 'disc', 'caliper'].includes(base) ? this.root : this.sprung).add(P.group); this.parts.set(id, P); return P;
  }
  of(base) { return this.ids.filter(P => P.base === base); }
  setExplode(e) { this.e = e; this.update(); }
  update() {
    const v = new THREE.Vector3(), q = new THREE.Vector3();
    for (const P of this.parts.values()) {
      const t = ease(clamp((this.e - P.win[0]) / (P.win[1] - P.win[0]))), g = P.group; g.position.set(P.off[0] * t, P.off[1] * t, P.off[2] * t); g.rotation.set(0, 0, 0);
      const h = P.own.hinge; if (h) { const o = this.open[h.key] * (1 - t); if (o > 0) { const s = h.axis === 'y' ? -P.side : 1, a = h.a * o * s * (h.axis === 'y' ? -1 : 1); v.set(h.p[0], h.p[1], h.p[2] * P.side); g.rotation[h.axis] = a; q.copy(v).applyEuler(g.rotation); g.position.add(v).sub(q); } }
    }
  }
  /** with the body closed nothing under it can be seen, so leave it out of the draw */
  seal() {
    let shut = this.e === 0 && !this.open.hood && !this.below; if (shut) for (const P of this.parts.values()) if (P.own.group === 'body' && P.state !== 'solid') { shut = false; break; }
    if (shut === this.shut) return; this.shut = shut; for (const P of this.parts.values()) if (P.own.group === 'engine' || P.own.group === 'cooling' || P.own.group === 'exhaust' && P.base !== 'exhaust-tips' || UNDER.has(P.own.id || P.base)) for (const m of P.meshes) m.layers.set(shut ? 1 : 0); this.buried = undefined;
  }
  /** an assembled engine hides its own insides: skip those too */
  bury() {
    const on = { engine: this.e === 0, exhaust: this.e === 0 }, k = P => P.own.group === 'exhaust' ? 'exhaust' : 'engine'; for (const P of this.parts.values()) if (P.own.shuts && P.state !== 'solid') on[k(P)] = false;
    const key = on.engine + '|' + on.exhaust; if (key === this.buried) return; this.buried = key; for (const P of this.parts.values()) if (P.own.inner) for (const m of P.meshes) m.layers.set(on[k(P)] || this.shut ? 1 : 0);
  }
  center(P, out = new THREE.Vector3()) { return out.copy(P.center).applyMatrix4(P.group.matrixWorld); }
  /** state: fn(part) -> 'solid' | 'x' | 'dim' | 'hidden' */
  setStates(fn) {
    for (const P of this.parts.values()) { const s = P.own.cut && !this.cut ? 'hidden' : fn(P); P.state = s; P.group.visible = s !== 'hidden';
      for (const m of P.meshes) { const k = m.userData.mat; m.material = s === 'solid' ? this.M[k] : this.ghosts[s] || this.M[k]; m.visible = s === 'solid' || s === 'hidden' || !/void|frit|black|glass|lens|screen|roundel|plate$/.test(k); m.renderOrder = s === 'solid' ? (/glass|lens/.test(k) ? 3 : 0) : 5; m.castShadow = s === 'solid' && !/glass|lens|void|frit/.test(k); } }
  }
  spinWheels(d, steer = 0) { for (const [k, L] of Object.entries(this.wheels)) for (const P of L) { P.spin.rotation.z -= typeof d === 'object' ? d[k] : d; P.hub.rotation.y = k[0] === 'F' ? steer : 0; } }
}
export { PARTS, INFO };
