// Materials for the cooling pack and the engine computer.
import * as THREE from 'three';
const canvas = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; };
const tex = (c, srgb = true, rep = null) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; if (rep) t.repeat.set(...rep); t.anisotropy = 8; return t; };
const rnd = (s => () => (s = Math.imul(s ^ s >>> 15, 1 | s) + 0x6D2B79F5 | 0, ((s ^ s >>> 14) >>> 0) / 4294967296))(11);
/* position-based grain, so moulded and cast parts need no unwrapping */
const grain = (m, scale, amt) => {
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec3 vGp;\nvoid main() { vGp = position;');
    s.fragmentShader = s.fragmentShader.replace('void main() {', `varying vec3 vGp; uniform mat3 normalMatrix;
float gh(vec3 p){p=fract(p*vec3(.1031,.1130,.0973));p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
float gn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(gh(i),gh(i+vec3(1,0,0)),f.x),mix(gh(i+vec3(0,1,0)),gh(i+vec3(1,1,0)),f.x),f.y),mix(mix(gh(i+vec3(0,0,1)),gh(i+vec3(1,0,1)),f.x),mix(gh(i+vec3(0,1,1)),gh(i+vec3(1,1,1)),f.x),f.y),f.z);}
void main() {`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ vec3 gp=vGp*${scale.toFixed(1)}; float gk=${amt.toFixed(3)}*(1.-smoothstep(.35,1.1,length(fwidth(gp)))); if(gk>0.){ float g0=gn(gp); normal=normalize(normal-gk*(normalMatrix*(vec3(gn(gp+vec3(.35,0,0)),gn(gp+vec3(0,.35,0)),gn(gp+vec3(0,0,.35)))-g0))); } }`);
  };
  m.customProgramCacheKey = () => 'grain' + scale + '_' + amt; return m;
};

/* Folded, louvred fins between flat tubes. uv is in tube pitches: x along the tubes, y across them, whole numbers on tube centres.
   Between two tubes the fin is a zigzag ribbon running straight back into the core. Looking in from one point you are inside a
   triangular cell, so the first wall the eye meets can be solved for directly. */
function fins() {
  const m = new THREE.MeshStandardMaterial({ color: '#b3b8bc', metalness: .86, roughness: .40, side: THREE.DoubleSide });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec2 vF;\nvoid main() { vF = uv;');
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying vec2 vF;\nfloat fHash(float n){return fract(sin(n*12.9898)*43758.5453);}\nfloat fAO;\nvoid main() {').replace('#include <normal_fragment_maps>', `
      { vec3 V=normalize(vViewPosition), N=normal; if(dot(N,V)<0.)N=-N;
        vec3 q0=dFdx(-vViewPosition),q1=dFdy(-vViewPosition); vec2 a0=dFdx(vF),a1=dFdy(vF); vec3 p1=cross(q1,N),p0=cross(N,q0); vec3 T=p1*a0.x+p0*a1.x, B=p1*a0.y+p0*a1.y; float dt=max(dot(T,T),dot(B,B)); float sc=dt==0.?0.:inversesqrt(dt); T*=sc; B*=sc;
        const float G=.80, LO=.10, H=.150; float row=floor(vF.y), ty=fract(vF.y), u=clamp((ty-LO)/G,0.,1.), px=length(vec2(length(a0),length(a1)));
        float ss=vF.x/H+fHash(row)*7.3+.10*sin(vF.x*1.7+row*2.1), id=floor(ss), f=ss-id; bool od=mod(id,2.)>.5; float e=od?1.-u:u, sy=od?-1.:1.;
        float rs=-dot(V,T)/H, rt=-dot(V,B)/G*sy, rd=max(dot(V,N),.02); float x=f, y=e, dy=rt; bool up=e>f; if(up){x=f+1.;y=1.-e;dy=-rt;}
        float k=1e5; vec2 n2=vec2(0.,1.); float hit=0.; if(dy<-1e-5){k=-y/dy;} float d1=dy-rs; if(d1>1e-5){float t=(x-y)/d1;if(t<k){k=t;n2=vec2(G,-H);hit=1.;}} float d2=dy+rs; if(d2>1e-5){float t=(2.-x-y)/d2;if(t<k){k=t;n2=vec2(-G,-H);hit=1.;}}
        n2=normalize(n2)*vec2(1.,sy*(up?-1.:1.)); float dep=k*rd; vec3 nf=T*n2.x+B*n2.y; float ao=1.;
        float lv=fract(dep/.115), seen=1.-smoothstep(.05,.16,px*1.); if(hit>.5){ float hy=clamp(y+k*dy,0.,1.), in1=smoothstep(.06,.12,hy)*smoothstep(.94,.88,hy)*smoothstep(.05,.14,dep); float bank=dep<2.?1.:-1.; nf=normalize(nf+N*bank*.62*in1*seen); ao*=mix(1.,.30+.70*smoothstep(.04,.24,lv),in1*seen); }
        ao*=.10+.90*exp(-dep*.62); ao*=mix(.55,1.,smoothstep(0.,.25,min(y,1.-y)+.12));
        vec3 R0=reflect(-V,nf); ao*=.16+.84*smoothstep(-.75,.45,dot(R0,N)); float l=sqrt(H*H+G*G), ed=abs(e-f)*H*G/l, aa=max(px*.7,.004), rim=1.-smoothstep(.013-aa*.5,.013+aa,ed); nf=normalize(mix(nf,N,rim)); ao=mix(ao,.95,rim);
        float far=smoothstep(.055,.16,px); vec3 nm=normalize(N+B*.10*sin(ty*6.283)); normal=normalize(mix(nf,nm,far)); fAO=mix(ao,.36+.10*smoothstep(.0,.3,min(u,1.-u)),far); }`)
      .replace('#include <opaque_fragment>', 'outgoingLight*=fAO;\n#include <opaque_fragment>').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.62,smoothstep(.04,.2,length(fwidth(vF))));');
  }; m.customProgramCacheKey = () => 'k_fins'; return m;
}
function capTex() { return tex(canvas(512, 512, (g, w) => { g.fillStyle = '#141618'; g.fillRect(0, 0, w, w); g.strokeStyle = '#d9dcde'; g.fillStyle = '#d9dcde'; g.lineWidth = 9; g.textAlign = 'center'; g.textBaseline = 'middle';
  const c = w / 2; g.beginPath(); g.moveTo(c - 92, c + 40); g.lineTo(c, c - 118); g.lineTo(c + 92, c + 40); g.closePath(); g.lineJoin = 'round'; g.stroke(); g.lineWidth = 11; g.beginPath(); g.moveTo(c, c - 60); g.lineTo(c, c - 6); g.stroke(); g.beginPath(); g.arc(c, c + 18, 7, 0, 7); g.fill();
  g.font = '600 34px "Barlow Condensed",sans-serif'; for (const [t, a0] of [['DO NOT OPEN HOT', 0], ['ENGINE COOLANT', Math.PI]]) { const n = t.length; for (let i = 0; i < n; i++) { g.save(); g.translate(c, c); g.rotate(a0 + (i - (n - 1) / 2) * .125); g.fillText(t[i], 0, -c * .80); g.restore(); } } })); }
function dmeTex() { return tex(canvas(768, 256, (g, w, h) => { g.fillStyle = '#e4e6e6'; g.fillRect(0, 0, w, h); g.fillStyle = '#15181a'; g.textBaseline = 'middle'; g.font = '700 74px "Barlow Condensed",sans-serif'; g.fillText('DME 8.6.S', 26, 62); g.font = '500 34px "Barlow Condensed",sans-serif'; g.fillText('S58 · engine control unit', 28, 122); let x = 28; while (x < 470) { const b = 2 + (rnd() * 4 | 0); g.fillRect(x, 154, b, 74); x += b + 2 + (rnd() * 5 | 0); } const o = 548, k = 9.2; for (let i = 0; i < 20; i++) for (let j = 0; j < 20; j++) if (i === 0 || j === 19 || (i === 19 && j % 2) || (j === 0 && i % 2 === 0) || (i > 0 && j > 0 && i < 19 && j < 19 && rnd() > .5)) g.fillRect(o + i * k, 34 + j * k, k + .4, k + .4); })); }
/* numbers printed over the six sockets, in one strip */
function numTex() { return tex(canvas(1536, 128, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#dfe3e5'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 84px "Barlow Condensed",sans-serif'; for (let i = 0; i < 6; i++) g.fillText((i + 1) * 100, (i + .5) * w / 6, h / 2 + 4); })); }
function levelTex() { return tex(canvas(256, 256, (g, w) => { g.clearRect(0, 0, w, w); g.strokeStyle = g.fillStyle = '#d5d9dc'; g.lineWidth = 7; for (const [y, t] of [[66, 'MAX'], [190, 'MIN']]) { g.beginPath(); g.moveTo(20, y); g.lineTo(236, y); g.stroke(); g.font = '700 50px "Barlow Condensed",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 128, y + (y < 128 ? 36 : -34)); } })); }
/* convoluted loom sleeve: v counts ribs */
function loomTex() { return tex(canvas(8, 64, (g, w, h) => { for (let y = 0; y < h; y++) { const k = .5 + .5 * Math.cos((y + .5) / h * Math.PI * 2), v = Math.round(255 * k ** .6); g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(0, y, w, 1); } }), false); }
function tapeTex() { return tex(canvas(64, 64, (g, w, h) => { g.fillStyle = '#8a8a8a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 1500; i++) { const v = 90 + rnd() * 90 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 5, 1); } }), false, [2, 60]); }

export function coolingMaterials() {
  const S = o => new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, ...o }), P = o => new THREE.MeshPhysicalMaterial({ side: THREE.DoubleSide, ...o }), loom = loomTex();
  return {
    k_fins: fins(),
    k_tube: S({ color: '#c0c5c8', metalness: .92, roughness: .34 }),
    k_alu: grain(S({ color: '#aeb3b6', metalness: .90, roughness: .40 }), 1900, .07),
    k_cast: grain(S({ color: '#9a9ea1', metalness: .80, roughness: .50 }), 1900, .26),
    k_poly: grain(P({ color: '#191b1d', roughness: .50, metalness: 0, specularIntensity: .8 }), 2600, .24),
    k_polyg: grain(P({ color: '#26292c', roughness: .44, metalness: 0, specularIntensity: .9 }), 2600, .2),
    k_tank: grain(P({ color: '#141618', roughness: .34, metalness: 0, clearcoat: .25, clearcoatRoughness: .35 }), 2400, .08),
    k_hose: grain(P({ color: '#151617', roughness: .56, metalness: 0, specularIntensity: .7, sheen: .25, sheenRoughness: .6, sheenColor: new THREE.Color('#5b6166') }), 1100, .22),
    k_rubber: S({ color: '#101112', roughness: .84 }),
    k_steel: S({ color: '#c6cacd', metalness: 1, roughness: .25 }),
    k_zinc: S({ color: '#a7aeb2', metalness: .95, roughness: .36 }),
    k_pin: S({ color: '#d0b06a', metalness: 1, roughness: .28 }),
    k_wax: S({ color: '#b98a4b', metalness: 1, roughness: .32 }),
    k_mark: S({ color: '#dfe3e5', roughness: .5 }),
    k_key: S({ color: '#c9ccc4', roughness: .5 }),
    k_blue: S({ color: '#2b6fb0', roughness: .5 }),
    k_loom: S({ color: '#1b1d1f', roughness: .58, bumpMap: loom, bumpScale: 2.2, map: (() => { const t = loom.clone(); t.colorSpace = THREE.NoColorSpace; return t; })() }),
    k_tape: S({ color: '#17181a', roughness: .8, bumpMap: tapeTex(), bumpScale: .6 }),
    k_caplabel: P({ map: capTex(), roughness: .42, clearcoat: .3 }),
    k_dmelabel: S({ map: dmeTex(), roughness: .45 }),
    k_numlabel: S({ map: numTex(), alphaTest: .4, roughness: .5 }),
    k_levlabel: S({ map: levelTex(), alphaTest: .4, roughness: .5 }),
  };
}
