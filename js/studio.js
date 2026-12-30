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
    vec3 wall=mix(vec3(.50,.515,.53),vec3(.20,.21,.225),smoothstep(0.,.30,h));wall=mix(wall,vec3(.09,.095,.105),smoothstep(.30,.8,h));
    vec3 fl=mix(vec3(.36,.365,.37),vec3(.10,.103,.107),smoothstep(-.02,-.50,h));vec3 c=mix(fl,wall,smoothstep(-.018,.018,h));gl_FragColor=vec4(c*k,1.);}` }));
  s.add(dome);
  const add = (w, h, x, y, z, i, tint, soft) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), softMat(i, tint, soft)); m.position.set(x, y, z); m.lookAt(0, .6, 0); s.add(m); return m; };
  if (day) {
    const t = add(15, 5.4, -.5, 8.5, 0, 6.2, [1, .995, .98], .13); t.rotation.set(Math.PI / 2, 0, 0);               // overhead bank: broad, clean-edged light on hood, roof and deck
    add(24, .95, 0, 4.7, 12.5, 6.0, [1, 1, 1], .26); add(24, .95, 0, 4.7, -12.5, 6.0, [.96, .985, 1], .26);         // long strips that run down the shoulder line
    add(24, .30, 0, 2.0, 14, 2.0, [1, 1, 1], .35); add(24, .30, 0, 2.0, -14, 2.0, [1, 1, 1], .35);                 // low liners for the lower doors and sills
    add(1.5, 6.0, 14, 4.4, 5.2, 5.0, [1, .985, .96], .22); add(1.5, 6.0, 14, 4.4, -5.2, 5.0, [.96, .98, 1], .22);   // uprights that model the nose and tail corners
    add(1.5, 6.0, -14, 4.4, 5.2, 5.0, [1, .985, .96], .22); add(1.5, 6.0, -14, 4.4, -5.2, 5.0, [.96, .98, 1], .22);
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
