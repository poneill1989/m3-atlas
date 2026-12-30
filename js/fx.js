import * as THREE from 'three';
/** Dashes running through a tube along a path. */
export class Flow {
  constructor(pts, r, color, n = 8) { const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), false, 'catmullrom', .3); this.len = c.getLength(); this.u = { c: { value: new THREE.Color(color) }, t: { value: 0 }, a: { value: 1 }, n: { value: Math.max(1, Math.round(this.len * n)) } };
    this.mesh = new THREE.Mesh(new THREE.TubeGeometry(c, Math.max(12, pts.length * 14), r, 14), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, uniforms: this.u, vertexShader: 'varying vec2 q;varying float f;void main(){q=uv;vec4 m=modelViewMatrix*vec4(position,1.);f=abs(dot(normalize(normalMatrix*normal),normalize(-m.xyz)));gl_Position=projectionMatrix*m;}', fragmentShader: 'uniform vec3 c;uniform float t,a,n;varying vec2 q;varying float f;void main(){float k=fract(q.x*n-t);float d=smoothstep(0.,.55,k)*(1.-smoothstep(.86,1.,k));gl_FragColor=vec4(c*(.75+.4*f),(.16+.84*d)*a*(.45+.55*f));}' })); this.mesh.renderOrder = 9; this.mesh.frustumCulled = false; }
  step(dt, speed, amt) { this.u.t.value = (this.u.t.value + dt * speed) % 1000; this.u.a.value += (amt - this.u.a.value) * Math.min(1, dt * 8); this.mesh.visible = this.u.a.value > .015; }
}
/* Tyre smoke: soft, slowly turning puffs. Each particle keeps age, size, spin and which of four puff shapes it uses. */
function puffs() {
  const n = 128, c = document.createElement('canvas'); c.width = c.height = n * 2; const g = c.getContext('2d');
  for (let k = 0; k < 4; k++) { const ox = (k % 2) * n + n / 2, oy = (k >> 1) * n + n / 2; g.save(); g.beginPath(); g.rect(ox - n / 2, oy - n / 2, n, n); g.clip();
    for (let i = 0; i < 70; i++) { const a = Math.random() * 6.283, d = Math.random() ** .7 * n * .27, r = n * (.07 + Math.random() * .13), x = ox + Math.cos(a) * d, y = oy + Math.sin(a) * d, G = g.createRadialGradient(x, y, 0, x, y, r), o = .16 * (1 - d / (n * .36)); G.addColorStop(0, `rgba(255,255,255,${o})`); G.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = G; g.fillRect(x - r, y - r, r * 2, r * 2); } g.restore(); }
  const t = new THREE.CanvasTexture(c); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
export class Smoke {
  constructor(n = 220) {
    this.n = n; this.i = 0; this.live = 0; this.p = new Float32Array(n * 3); this.d = new Float32Array(n * 4); this.v = Array.from({ length: n }, () => ({ x: 0, y: 0, z: 0, t: 1, T: 1, k: 0, s: 1, w: 0 })); const g = this.g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('d', new THREE.BufferAttribute(this.d, 4));
    this.u = { c: { value: new THREE.Color('#c9ced2') }, t: { value: puffs() }, h: { value: 900 } };
    this.mesh = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.u,
      vertexShader: 'attribute vec4 d;uniform float h;varying vec4 q;void main(){q=d;vec4 m=modelViewMatrix*vec4(position,1.);gl_PointSize=min(d.x*h*projectionMatrix[1][1]*.5/max(.4,-m.z),h*.9);gl_Position=projectionMatrix*m;if(d.y<=0.)gl_Position=vec4(2.,2.,2.,1.);}',
      fragmentShader: 'uniform sampler2D t;uniform vec3 c;varying vec4 q;void main(){vec2 u=gl_PointCoord-.5;float s=sin(q.z),k=cos(q.z);u=mat2(k,s,-s,k)*u;if(max(abs(u.x),abs(u.y))>.49)discard;float a=texture2D(t,(u+.5+vec2(mod(q.w,2.),floor(q.w/2.)))*.5).a;gl_FragColor=vec4(c*(.80+.26*(.5-gl_PointCoord.y)+.10*a),a*q.y);}' }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; const v = new THREE.Vector2(); this.mesh.onBeforeRender = r => { r.getDrawingBufferSize(v); const T = r.getRenderTarget(); this.u.h.value = T ? T.height : v.y; };
  }
  emit(x, y, z, vx, vy, vz, k = 1) { const i = this.i = (this.i + 1) % this.n, v = this.v[i]; this.p.set([x, y, z], i * 3); Object.assign(v, { x: vx, y: vy, z: vz, t: 0, T: 1.3 + Math.random() * 1.3, k: .50 * k, s: .45 + Math.random() * .35, w: (Math.random() - .5) * 1.2 }); this.d.set([v.s, 0, Math.random() * 6.283, i % 4], i * 4); }
  step(dt) {
    let any = false; const f = Math.exp(-dt * 1.9);
    for (let i = 0; i < this.n; i++) { const v = this.v[i], o = i * 4; if (v.t >= 1) { this.d[o + 1] = 0; continue; } any = true; v.t = Math.min(1, v.t + dt / v.T); v.x *= f; v.y *= f; v.z *= f; this.p[i * 3] += v.x * dt; this.p[i * 3 + 1] += (v.y + .30) * dt; this.p[i * 3 + 2] += v.z * dt; this.d[o] = v.s + 2.5 * Math.sqrt(v.t) * v.T * .55; this.d[o + 1] = v.k * Math.min(1, v.t * 9) * (1 - v.t) ** 1.5; this.d[o + 2] += v.w * dt; }
    if (any || this.was) { this.g.attributes.position.needsUpdate = true; this.g.attributes.d.needsUpdate = true; } this.was = any; return any;
  }
}
/* Rubber on the road. Each strip is as wide as the part of the contact patch that crosses the direction of travel, so a car sliding sideways lays a mark as wide as the patch is long. */
export class Skids {
  constructor(n = 1600) {
    this.n = n; this.i = 0; this.p = new Float32Array(n * 12); this.a = new Float32Array(n * 12); const ix = []; for (let i = 0; i < n; i++) ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2);
    const g = this.g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('a', new THREE.BufferAttribute(this.a, 3)); g.setIndex(ix);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'attribute vec3 a;varying vec3 b;void main(){b=a;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'varying vec3 b;float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f*=f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}void main(){float e=1.-smoothstep(.62,1.,abs(b.y)),r=.58+.42*n(vec2(b.y*7.,b.z*.9)),s=.70+.30*n(vec2(b.y*22.,b.z*7.));gl_FragColor=vec4(.014,.014,.016,b.x*e*r*s);}' }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = -4; this.last = {};
  }
  /* (nx, nz): the car's sideways direction; w: half the tyre's width; k: how dark */
  mark(id, x, z, nx, nz, w, k) {
    const L = this.last[id]; if (k < .05) { this.last[id] = null; return; } if (!L) { this.last[id] = { x, z, k, s: 0 }; return; } let dx = x - L.x, dz = z - L.z; const len = Math.hypot(dx, dz); if (len < .10) return; if (len > 3) { this.last[id] = { x, z, k, s: 0 }; return; } dx /= len; dz /= len;
    const cr = Math.abs(dx * nz - dz * nx), al = Math.abs(dx * nx + dz * nz), half = w * cr + .075 * al, px = -dz * half, pz = dx * half, a = L.e || [L.x + px, L.z + pz, L.x - px, L.z - pz], b = [x + px, z + pz, x - px, z - pz], i = this.i = (this.i + 1) % this.n, y = .006, s = L.s + len;
    this.p.set([a[0], y, a[1], a[2], y, a[3], b[0], y, b[1], b[2], y, b[3]], i * 12); this.a.set([L.k, -1, L.s, L.k, 1, L.s, k, -1, s, k, 1, s], i * 12); this.g.attributes.position.needsUpdate = true; this.g.attributes.a.needsUpdate = true; this.last[id] = { x, z, k, s, e: b };
  }
  clear() { this.a.fill(0); this.g.attributes.a.needsUpdate = true; this.last = {}; }
}
