// Renderer, studio, floor, camera moves, picking.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { studioEnv } from './studio.js';
import { clamp, lerp } from './kernel.js';

const SKY = { day: { hor: '#bfc3c5', top: '#83898d', floor: '#b4b8ba', refl: .30, key: 1.7, exp: 1.0, env: 1 }, night: { hor: '#282b2d', top: '#161819', floor: '#2d3032', refl: .50, key: .9, exp: 1.14, env: 1.4 } };
export class Stage {
  constructor(el, tier) {
    this.el = el; this.tier = tier; const r = this.r = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' }); el.append(r.domElement);
    r.toneMapping = THREE.NeutralToneMapping; r.shadowMap.enabled = tier > 0; r.shadowMap.type = THREE.PCFShadowMap; r.shadowMap.autoUpdate = false; this.maxPR = [1.25, 1.5, 2][tier]; this.pr = Math.min(this.maxPR, devicePixelRatio);
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(26, 1, .08, 400); this.cam.position.set(9.5, 1.5, 2.2); this.ctl = new OrbitControls(this.cam, r.domElement); Object.assign(this.ctl, { enableDamping: true, dampingFactor: .07, minDistance: .35, maxDistance: 26, maxPolarAngle: 1.545, rotateSpeed: .55, zoomSpeed: .7, panSpeed: .6 });
    this.env = { day: studioEnv(r, 'day'), night: studioEnv(r, 'night') };
    this.key = new THREE.DirectionalLight('#fff7ee', 1.5); this.key.position.set(3.5, 9, 4.5); this.key.castShadow = true; const s = this.key.shadow; s.mapSize.set(2048, 2048); Object.assign(s.camera, { left: -5.4, right: 5.4, top: 5.4, bottom: -5.4, near: 2, far: 20 }); s.bias = -.0004; s.normalBias = .012; s.radius = 3; this.scene.add(this.key, this.key.target);
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(180, 32, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, toneMapped: false, uniforms: { h: { value: new THREE.Color() }, t: { value: new THREE.Color() } }, vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform vec3 h,t;varying vec3 p;void main(){float y=normalize(p).y;gl_FragColor=vec4(mix(h,t,smoothstep(0.,.62,y)),1.);}' })); this.sky.renderOrder = -10; this.scene.add(this.sky);
    this.mirror = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 0 });
    this.floor = new THREE.Mesh(new THREE.CircleGeometry(60, 96).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, toneMapped: false,
      uniforms: { m: { value: this.mirror.texture }, res: { value: new THREE.Vector2() }, col: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, refl: { value: .3 }, sh: { value: 1 }, on: { value: tier > 0 ? 1 : 0 }, o: { value: new THREE.Vector2() }, yaw: { value: 0 }, mode: { value: 0 }, wet: { value: 0 }, fade: { value: 17 }, pool: { value: 0 }, mv: { value: 0 } },
      vertexShader: 'varying vec3 w;void main(){vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}',
      fragmentShader: `uniform sampler2D m;uniform vec2 res,o;uniform vec3 col,hor;uniform float refl,sh,on,yaw,mode,wet,fade,pool,mv;varying vec3 w;
        float bx(vec2 p,vec2 b,float r){vec2 d=abs(p)-b+r;return length(max(d,0.))+min(max(d.x,d.y),0.)-r;}
        float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
        float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
        float ln(float d,float h){float a=fwidth(d)*.75;return 1.-smoothstep(h-a,h+a,abs(d));}
        void main(){vec2 p=w.xz-o;float c=cos(yaw),s=sin(yaw);p=mat2(c,-s,s,c)*p;
          vec3 base=col;float R=length(w.xz-cameraPosition.xz*0.);
          if(mode>.5){float g=ns(w.xz*38.)*.5+ns(w.xz*9.)*.3+ns(w.xz*.55)*.35;if(mv>0.){vec2 e=mode<1.5?w.xz:p;float q=ns(vec2(e.x*.35,e.y*26.))*.5+ns(vec2(e.x*.2,e.y*7.))*.4;g=mix(g,q*.95,mv);}base=mix(vec3(.058,.061,.065),vec3(.115,.118,.122),g*.85)*(col.r>.25?2.1:1.);
            vec3 paint=vec3(.62);float k=0.;
            if(mode<1.5){k=max(k,ln(abs(w.z)-3.6,.06));k=max(k,ln(w.z-7.2,.06)*step(.5,fract(w.x/9.)));k=max(k,ln(w.x-3.0,.10)*step(abs(w.z),3.6));k=max(k,ln(w.x-404.9,.35)*step(abs(w.z),3.6));k=max(k,ln(mod(w.x+15.24-3.,30.48)-15.24,.05)*step(2.6,abs(w.z))*step(abs(w.z),3.6)*step(3.5,w.x));}
            else{float r1=length(w.xz-vec2(0.,42.));k=max(k,ln(r1-30.,.09));k=max(k,ln(r1-22.,.06)*step(.5,fract(atan(w.z-42.,w.x)*12.)));k=max(k,ln(r1-1.,.08));vec2 q=w.xz-vec2(0.,-40.);k=max(k,ln(bx(q,vec2(95.,26.),24.),.09));k=max(k,ln(bx(q,vec2(84.,15.),14.),.09));k=max(k,ln(q.x,.25)*step(15.,-q.y)*step(-q.y,26.));k=max(k,ln(fract(w.x/20.)*20.-10.,.03)*.18);k=max(k,ln(fract(w.z/20.)*20.-10.,.03)*.18);}
            base=mix(base,paint*(col.r>.25?1.1:.8),k*.8);}
          base*=1.+pool*(mode>.5?.25:2.6)*exp(-dot(p,p)*.055);float d=bx(p,vec2(2.18,.80),.35);float a=exp(-max(d+.18,0.)*4.2)*.86+exp(-max(d,0.)*1.25)*.24;
          float t=1e9;for(int i=0;i<4;i++){vec2 q=p-vec2(i<2?1.4285:-1.4285,(i==0||i==2)?.81:-.81);t=min(t,bx(q,vec2(.07,.13),.03));}a=max(a,exp(-max(t,0.)*13.)*.93);
          vec3 cc=base*(1.-clamp(a,0.,.95)*sh);
          vec3 V=normalize(cameraPosition-w);float F=pow(1.-clamp(V.y,0.,1.),3.2);
          if(on>.5&&refl>0.){vec2 uv=gl_FragCoord.xy/res;float L=mode>.5?mix(4.2,1.2,wet):1.9;vec3 q=vec3(0.);float tw=0.;for(int i=-2;i<=2;i++)for(int j=-1;j<=1;j++){float k=exp(-float(i*i+j*j)*.35);q+=min(textureLod(m,uv+vec2(float(j)*3.,float(i)*5.)/res*(mode>.5?1.6:1.),L).rgb,vec3(1.1))*k;tw+=k;}q/=tw;float k=clamp(refl*mix(.35,1.15,F)*(mode>.5?mix(.25,1.4,wet):1.),0.,1.);cc=mix(cc,q,k);}
          float f=smoothstep(fade*.35,fade,length(w.xz-(mode>.5?cameraPosition.xz:o*0.)));gl_FragColor=vec4(mix(cc,hor,f),1.-smoothstep(.96,1.,f));}` }));
    this.floor.renderOrder = -5; this.scene.add(this.floor);
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: tier > 0 ? 4 : 2 }); this.comp = new EffectComposer(r, this.rt); this.comp.addPass(new RenderPass(this.scene, this.cam));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .13, .45, 1.6); if (tier > 0) this.comp.addPass(this.bloom); this.comp.addPass(new OutputPass());
    this.pickRT = new THREE.WebGLRenderTarget(1, 1); this.look = 'day'; this.k = 0; this.kT = 0; this.dirty = 3; this.shift = [0, 0]; this.shiftT = [0, 0]; this.applyLook(0); this.scene.environment = this.env.day;
    this.ctl.addEventListener('start', () => { this.fly = null; this.onUser?.(); }); this.ctl.addEventListener('change', () => this.touch()); new ResizeObserver(() => this.resize()).observe(el); this.resize();
  }
  touch(n = 2) { this.dirty = Math.max(this.dirty, n); }
  setCar(car) { this.car = car; this.scene.add(car.root); this.shadow(); }
  shadow() { this.r.shadowMap.needsUpdate = true; this.touch(); }
  setLook(l) { this.look = l; this.kT = l === 'night' ? 1 : 0; this.scene.environment = this.env[l]; this.touch(60); }
  applyLook(k) { const a = SKY.day, b = SKY.night, C = (x, y) => new THREE.Color(x).lerp(new THREE.Color(y), k), f = this.floor.material.uniforms, s = this.sky.material.uniforms; s.h.value.copy(C(a.hor, b.hor)); s.t.value.copy(C(a.top, b.top)); f.col.value.copy(C(a.floor, b.floor)); f.hor.value.copy(s.h.value); f.refl.value = lerp(a.refl, b.refl, k); this.key.intensity = lerp(a.key, b.key, k); this.r.toneMappingExposure = lerp(a.exp, b.exp, k); this.scene.environmentIntensity = lerp(a.env, b.env, k); f.pool.value = k; const g = this.car?.ghosts; if (g) { g.x.uniforms.c.value.copy(C('#2b3a46', '#9db6cc')); g.dim.uniforms.c.value.copy(C('#39444d', '#8fa9c0')); g.dim.uniforms.e.value = lerp(.13, .21, k); g.dim.uniforms.b.value = lerp(.018, .012, k); } }
  buffers(pr) { const { w, h } = this; this.r.setPixelRatio(pr); this.r.setSize(w, h); this.comp.setPixelRatio(pr); this.comp.setSize(w, h); this.mirror.setSize(Math.round(w * pr / 2), Math.round(h * pr / 2)); this.floor.material.uniforms.res.value.set(w * pr, h * pr); }
  resize() { const w = this.el.clientWidth, h = this.el.clientHeight; if (!w || !h) return; this.w = w; this.h = h; this.full = false; this.idle = 0; this.buffers(this.pr); this.cam.aspect = w / h; this.ctl.maxDistance = w < 820 ? 54 : 30; this.applyShift(); this.onResize?.(); this.touch(4); if (this.car) this.frameLoop(0); /* setSize clears the canvas, so draw before the browser paints */ }
  setShift(x, y) { this.shiftT = [x, y]; this.touch(40); }
  applyShift() { const [x, y] = this.shift; if (Math.abs(x) + Math.abs(y) > .5) this.cam.setViewOffset(this.w, this.h, x, y, this.w, this.h); else this.cam.clearViewOffset(); this.cam.updateProjectionMatrix(); }
  /* distances are authored for a 1440 x 900 window with the panel open; pull back when there is less room */
  roomy() { return clamp(this.h / Math.max(280, this.w < 820 ? this.w : this.w - 372) / .843, .9, 2.6); }
  flyTo(pos, tgt, dur = 1.3, fov = this.cam.fov, fit = 1) { const f = fit ? this.roomy() : 1; pos = pos.map((v, i) => i === 1 ? tgt[1] + (v - tgt[1]) * f : tgt[i] + (v - tgt[i]) * f); this.fly = { t: 0, dur, p0: this.cam.position.clone(), q0: this.ctl.target.clone(), p1: new THREE.Vector3(...pos), q1: new THREE.Vector3(...tgt), f0: this.cam.fov, f1: fov }; this.touch(); if (matchMedia('(prefers-reduced-motion: reduce)').matches) this.fly.dur = .01; }
  // frame a sphere from the current viewing side
  frame(center, radius, dir, dur = 1.1) { const d = (dir || this.cam.position.clone().sub(this.ctl.target)).normalize(); d.y = clamp(d.y, .12, .7); d.normalize(); const asp = Math.min(1, (this.w - Math.abs(this.shiftT[0]) * 2) / this.h), dist = Math.max(.45, radius / Math.sin(this.cam.fov * Math.PI / 360) / Math.max(.45, asp) * 1.02); const p = center.clone().addScaledVector(d, dist); p.y = Math.max(.12, p.y); this.flyTo(p.toArray(), center.toArray(), dur, this.cam.fov, 0); }
  pick(x, y) {
    const c = this.car, cam = this.cam.clone(); cam.position.copy(this.cam.position); cam.quaternion.copy(this.cam.quaternion); cam.setViewOffset(this.w, this.h, this.shift[0] + x, this.shift[1] + y, 1, 1); cam.updateMatrixWorld(); cam.updateProjectionMatrix(); c.root.updateMatrixWorld();
    for (const P of c.ids) for (const q of P.proxies) { const m = q.userData.src; q.visible = P.group.visible && m.visible && P.state !== 'dim'; q.matrixWorld.copy(m.matrixWorld); }
    const r = this.r, bg = r.getClearColor(new THREE.Color()), al = r.getClearAlpha(); r.setClearColor(0, 0); r.setRenderTarget(this.pickRT); r.clear(); const su = r.shadowMap.needsUpdate; r.render(c.pick, cam); r.shadowMap.needsUpdate = su; const b = new Uint8Array(4); r.readRenderTargetPixels(this.pickRT, 0, 0, 1, 1, b); r.setRenderTarget(null); r.setClearColor(bg, al);
    if (b[2] < 128) return null; return c.ids[Math.round(b[0] / 17) + (Math.round(b[1] / 17) << 4) - 1] || null;
  }
  project(v) { const p = v.clone().project(this.cam); return [(p.x + 1) / 2 * this.w, (1 - p.y) / 2 * this.h, p.z]; }
  frameLoop(dt) {
    if (this.fly) { const f = this.fly; f.t = Math.min(1, f.t + dt / f.dur); const k = f.t < .5 ? 4 * f.t ** 3 : 1 - Math.pow(-2 * f.t + 2, 3) / 2; this.ctl.target.lerpVectors(f.q0, f.q1, k); const a = f.p0.clone().sub(f.q0), b = f.p1.clone().sub(f.q1), sa = new THREE.Spherical().setFromVector3(a), sb = new THREE.Spherical().setFromVector3(b); let dth = sb.theta - sa.theta; if (dth > Math.PI) dth -= 2 * Math.PI; if (dth < -Math.PI) dth += 2 * Math.PI; const s = new THREE.Spherical(Math.exp(lerp(Math.log(Math.max(.01, sa.radius)), Math.log(sb.radius), k)), lerp(sa.phi, sb.phi, k), sa.theta + dth * k); this.cam.position.setFromSpherical(s).add(this.ctl.target); this.cam.fov = lerp(f.f0, f.f1, k); this.cam.updateProjectionMatrix(); this.cam.lookAt(this.ctl.target); if (f.t >= 1) this.fly = null; this.touch(); }
    if (this.ctl.enabled) this.ctl.update();
    if (Math.abs(this.k - this.kT) > .002) { this.k = lerp(this.k, this.kT, 1 - Math.exp(-dt * 5)); this.applyLook(this.k); this.touch(); }
    const s = this.shift, t = this.shiftT; if (Math.abs(s[0] - t[0]) + Math.abs(s[1] - t[1]) > .5) { const e = 1 - Math.exp(-dt * 7); s[0] += (t[0] - s[0]) * e; s[1] += (t[1] - s[1]) * e; this.applyShift(); this.touch(); }
    // moving: draw at the resolution this GPU can hold. Once still: draw one frame at the screen's own sharpness and leave it up
    if (this.dirty <= 0) { this.idle = (this.idle || 0) + dt; const best = Math.min(this.maxPR, devicePixelRatio); if (this.full || this.idle < .3 || this.pr >= best) return false; this.full = true; this.buffers(best); this.dirty = 1; } else { this.idle = 0; if (this.full) { this.full = false; this.buffers(this.pr); } }
    this.dirty--; this.car?.seal(); this.car?.bury(); this.sky.position.copy(this.cam.position);
    if (this.tier > 0 && this.floor.visible && this.car && this.floor.material.uniforms.refl.value > 0) { // planar reflection: flip the car through the floor
      const c = this.car.root, v = [this.floor, this.sky, ...(this.noMirror || [])], vis = v.map(o => o.visible); v.forEach(o => { o.visible = false; }); const y = c.position.y, bg = this.scene.background; this.scene.background = this.floor.material.uniforms.hor.value; c.scale.y = -1; c.position.y = -y; c.rotation.x *= -1; c.rotation.z *= -1; this.scene.environmentRotation.x = Math.PI - (this.envX || 0); const su = this.r.shadowMap.needsUpdate; this.r.shadowMap.needsUpdate = false; const tm = this.r.toneMapping; this.r.toneMapping = THREE.NoToneMapping;
      this.r.setRenderTarget(this.mirror); this.r.clear(); this.r.render(this.scene, this.cam); this.r.setRenderTarget(null); this.r.toneMapping = tm; this.r.shadowMap.needsUpdate = su; c.scale.y = 1; c.position.y = y; c.rotation.x *= -1; c.rotation.z *= -1; this.scene.environmentRotation.x = this.envX || 0; this.scene.background = bg; v.forEach((o, i) => { o.visible = vis[i]; });
    }
    this.comp.render(dt); return true;
  }
}
