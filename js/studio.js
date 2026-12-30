// Procedural photo studio rendered into a reflection environment.
import * as THREE from 'three';
export const LOOKS = {
  day: { bg: ['#c9cccd', '#8f9497'], floor: '#a7abad', room: 1.05, exposure: 1.0 },
  night: { bg: ['#1c2024', '#07090b'], floor: '#14171a', room: .10, exposure: 1.1 },
};
const softMat = (i, tint = [1, 1, 1], soft = .18) => new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(...tint).multiplyScalar(i) }, s: { value: soft } }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform vec3 c;uniform float s;varying vec2 v;void main(){vec2 d=min(v,1.-v);float a=smoothstep(0.,s,d.x)*smoothstep(0.,s,d.y);gl_FragColor=vec4(c*a,1.);}' });
export function studioScene(kind) {
  const s = new THREE.Scene(), L = LOOKS[kind] || LOOKS.day, day = kind !== 'night';
  const dome = new THREE.Mesh(new THREE.SphereGeometry(30, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { k: { value: L.room }, d: { value: day ? 1 : 0 } }, vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `uniform float k,d;varying vec3 p;void main(){float h=p.y;
    vec3 wall=mix(vec3(.17,.178,.187),vec3(.10,.106,.114),smoothstep(0.,.5,h));wall=mix(wall,vec3(.05,.053,.058),smoothstep(.5,1.,h));
    vec3 fl=mix(vec3(.30,.31,.315),vec3(.10,.103,.107),smoothstep(-.02,-.6,h));vec3 c=mix(fl,wall,smoothstep(-.012,.012,h));gl_FragColor=vec4(c*k,1.);}` }));
  s.add(dome);
  const add = (w, h, x, y, z, i, tint, soft) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), softMat(i, tint, soft)); m.position.set(x, y, z); m.lookAt(0, .6, 0); s.add(m); return m; };
  if (day) {
    const t = add(11, 3.0, 0, 9, 0, 7.5, [1, .99, .97], .06); t.rotation.set(Math.PI / 2, 0, 0);
    add(17, 1.7, 0, 6.2, 11, 6.5, [1, 1, 1], .10); add(17, 1.7, 0, 6.2, -11, 6.0, [.95, .98, 1], .10);
    add(17, .28, 0, 1.9, 13, 3.4, [1, 1, 1], .2); add(17, .28, 0, 1.9, -13, 3.4, [1, 1, 1], .2);
    add(3.2, 5.5, 13, 4.2, 6.5, 4.2, [1, .97, .93], .10); add(3.2, 5.5, -13, 4.2, -6.5, 4.2, [.93, .97, 1], .10);
    add(3.2, 5.5, 13, 4.2, -6.5, 3.2, [.95, .98, 1], .10); add(3.2, 5.5, -13, 4.2, 6.5, 3.2, [1, .98, .95], .10);
  } else {
    const t = add(12, .55, 0, 8, 2.2, 26, [1, .98, .95], .3); t.rotation.set(Math.PI / 2, 0, 0); const u = add(12, .55, 0, 8, -2.2, 26, [.9, .95, 1], .3); u.rotation.set(Math.PI / 2, 0, 0);
    add(15, .5, 0, 3.4, 13, 10, [.85, .93, 1], .3); add(15, .5, 0, 3.4, -13, 10, [.85, .93, 1], .3);
    add(.8, 5, 14, 3, 6, 9, [1, .95, .9], .3); add(.8, 5, -14, 3, 6, 9, [1, .5, .42], .3); add(.8, 5, 14, 3, -6, 9, [.6, .78, 1], .3); add(.8, 5, -14, 3, -6, 8, [.6, .78, 1], .3);
  }
  return s;
}
export function studioEnv(renderer, kind) {
  const g = new THREE.PMREMGenerator(renderer), rt = g.fromScene(studioScene(kind), 0, .1, 80, { size: 512, position: new THREE.Vector3(0, .8, 0) }); g.dispose(); return rt.texture;
}
