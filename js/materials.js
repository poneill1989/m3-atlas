import * as THREE from 'three';
const canvas = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; };
const tex = (c, { srgb = true, rep = null, an = 8 } = {}) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; if (rep) t.repeat.set(...rep); t.anisotropy = an; return t; };
const rnd = (s => () => (s = Math.imul(s ^ s >>> 15, 1 | s) + 0x6D2B79F5 | 0, ((s ^ s >>> 14) >>> 0) / 4294967296))(7);

export const PAINTS = [
  { id: 'iom', name: 'Isle of Man Green', c: '#0a5a3c', m: .72, r: .34, f: .55 },
  { id: 'yellow', name: 'São Paulo Yellow', c: '#c9d21a', m: 0, r: .5, f: 0 },
  { id: 'toronto', name: 'Toronto Red', c: '#9e0f1b', m: .62, r: .34, f: .5 },
  { id: 'portimao', name: 'Portimao Blue', c: '#12429a', m: .66, r: .34, f: .55 },
  { id: 'brooklyn', name: 'Brooklyn Grey', c: '#8e989d', m: .6, r: .38, f: .45 },
  { id: 'white', name: 'Alpine White', c: '#e6e8e7', m: 0, r: .5, f: 0 },
  { id: 'black', name: 'Black Sapphire', c: '#0b0d11', m: .55, r: .36, f: .6 },
  { id: 'frozen', name: 'Frozen Portimao', c: '#1d4c9c', m: .62, r: .46, f: .5, matte: true },
];
function flakes() {
  const n = 256, c = canvas(n, n, (g) => { const d = g.createImageData(n, n); for (let i = 0; i < n * n; i++) { const a = rnd() * 6.283, k = rnd() ** 2 * 70; d.data.set([128 + Math.cos(a) * k, 128 + Math.sin(a) * k, 235, 255], i * 4); } g.putImageData(d, 0, 0); });
  const t = tex(c, { srgb: false, rep: [7, 7], an: 16 }); return t;
}
function weave() {
  const n = 64, col = canvas(n, n, g => { for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const o = ((x + y) % 4) < 2; const gr = o ? g.createLinearGradient(x * 8, 0, x * 8 + 8, 0) : g.createLinearGradient(0, y * 8, 0, y * 8 + 8); const a = o ? ['#17181a', '#34363a', '#17181a'] : ['#0b0c0d', '#1c1d20', '#0b0c0d']; a.forEach((q, i) => gr.addColorStop(i / 2, q)); g.fillStyle = gr; g.fillRect(x * 8, y * 8, 8, 8); } });
  return tex(col, { rep: [62, 62], an: 16 });
}
function roundelTex() {
  return tex(canvas(512, 512, (g, w) => { const c = w / 2; g.fillStyle = '#b9bdc0'; g.beginPath(); g.arc(c, c, c, 0, 7); g.fill(); g.fillStyle = '#0c0d0f'; g.beginPath(); g.arc(c, c, c * .95, 0, 7); g.fill();
    g.fillStyle = '#c9ccce'; g.beginPath(); g.arc(c, c, c * .585, 0, 7); g.fill();
    for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#1a6fc4' : '#f3f4f4'; g.beginPath(); g.moveTo(c, c); g.arc(c, c, c * .55, i * Math.PI / 2, (i + 1) * Math.PI / 2); g.fill(); } }), {});
}
function plateTex() {
  return tex(canvas(1024, 220, (g, w, h) => { g.fillStyle = '#e9eaea'; g.fillRect(0, 0, w, h); g.strokeStyle = '#20262b'; g.lineWidth = 6; g.strokeRect(9, 9, w - 18, h - 18); g.fillStyle = '#14181b'; g.font = '700 168px "Barlow Condensed",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.letterSpacing = '14px'; g.fillText('S58 · 523', w / 2, h / 2 + 10); }), {});
}
function screenTex() {
  return tex(canvas(1024, 220, (g, w, h) => { g.fillStyle = '#05070a'; g.fillRect(0, 0, w, h); g.fillStyle = '#e9eef2'; g.font = '600 74px "Barlow Condensed",sans-serif'; g.textAlign = 'center'; g.fillText('0', 235, 122); g.font = '500 20px "Barlow Condensed",sans-serif'; g.fillStyle = '#8b98a3'; g.fillText('MPH', 235, 148);
    for (let i = 0; i < 30; i++) { g.fillStyle = i > 25 ? '#e4222a' : i < 4 ? '#58b7ff' : '#28333d'; g.fillRect(46 + i * 13, 22, 9, 12 + i * .5); } g.font = '700 40px "Barlow Condensed",sans-serif'; g.fillStyle = '#fff'; g.fillText('M1', 90, 110); g.fillText('D1', 385, 110);
    g.fillStyle = '#121a22'; g.fillRect(520, 14, 490, 192); g.strokeStyle = '#2f6fb8'; g.lineWidth = 5; g.beginPath(); g.moveTo(540, 170); g.bezierCurveTo(640, 60, 700, 190, 800, 90); g.stroke(); g.fillStyle = '#1b2732'; g.fillRect(830, 30, 164, 74); g.fillRect(830, 116, 164, 74); g.fillStyle = '#cfd8df'; g.font = '500 24px "Barlow Condensed",sans-serif'; g.fillText('4WD SPORT', 912, 76); g.fillText('M TRACTION 5', 912, 162); }), {});
}
function noiseTex(a, b, n = 128) { return tex(canvas(n, n, g => { const d = g.createImageData(n, n); for (let i = 0; i < n * n; i++) { const v = a + (b - a) * rnd(); d.data.set([v, v, v, 255], i * 4); } g.putImageData(d, 0, 0); }), { srgb: false, rep: [6, 6] }); }

export function makeMaterials() {
  const P = o => new THREE.MeshPhysicalMaterial(o), S = o => new THREE.MeshStandardMaterial(o), fl = flakes(), cw = weave(), D = THREE.DoubleSide;
  const M = {
    paint: P({ color: '#0a5a3c', metalness: .72, roughness: .34, clearcoat: 1, clearcoatRoughness: .025, normalMap: fl, normalScale: new THREE.Vector2(.5, .5), side: D }),
    paintdark: P({ color: '#052c1e', metalness: .6, roughness: .4, clearcoat: 1, clearcoatRoughness: .05, side: D }),
    carbon: P({ map: cw, color: '#ffffff', metalness: .2, roughness: .42, clearcoat: 1, clearcoatRoughness: .03, side: D }),
    gloss: P({ color: '#08090a', metalness: 0, roughness: .22, clearcoat: 1, clearcoatRoughness: .04, side: D }),
    satin: P({ color: '#0b0c0d', roughness: .38, clearcoat: .35, clearcoatRoughness: .3, side: D }),
    black: S({ color: '#121314', roughness: .72, metalness: .1, side: D }),
    void: new THREE.MeshBasicMaterial({ color: '#030404', side: D }),
    frit: S({ color: '#060707', roughness: .4, side: D }),
    glass: P({ color: '#0c1412', metalness: 0, roughness: .02, transparent: true, opacity: .42, envMapIntensity: 1.25, specularIntensity: 1, clearcoat: 1, clearcoatRoughness: 0, depthWrite: false }),
    glassdark: P({ color: '#080b0c', metalness: 0, roughness: .02, transparent: true, opacity: .78, envMapIntensity: 1.2, clearcoat: 1, clearcoatRoughness: 0, depthWrite: false }),
    lens: P({ color: '#eef3f6', roughness: .015, transparent: true, opacity: .13, envMapIntensity: 1.3, clearcoat: 1, clearcoatRoughness: 0, depthWrite: false }),
    lensred: P({ color: '#1d0204', roughness: .03, transparent: true, opacity: .34, envMapIntensity: 1.1, clearcoat: 1, clearcoatRoughness: 0, depthWrite: false }),
    optic: P({ color: '#93a6b5', roughness: .02, metalness: .55, clearcoat: 1, envMapIntensity: 1.6 }),
    chrome: S({ color: '#b8bcc0', roughness: .14, metalness: 1, side: D }),
    drl: S({ color: '#ffffff', emissive: '#e8f1ff', emissiveIntensity: 3.2, roughness: .4 }),
    blueaccent: S({ color: '#1766c9', emissive: '#1c6fe0', emissiveIntensity: .55, roughness: .4 }),
    tailglow: S({ color: '#7a0306', emissive: '#ff0406', emissiveIntensity: .82, roughness: .4 }),
    tailred: S({ color: '#a00a10', emissive: '#8a0509', emissiveIntensity: .45, roughness: .25 }),
    mirrorglass: S({ color: '#cfd6da', roughness: .02, metalness: 1 }),
    roundel: P({ map: roundelTex(), roughness: .25, clearcoat: 1, side: D }),
    plate: S({ map: plateTex(), roughness: .5 }),
    tire: S({ color: '#131415', roughness: .86, bumpMap: noiseTex(110, 150), bumpScale: .4 }),
    // mechanicals
    alu: S({ color: '#a9adb0', metalness: .92, roughness: .42, side: D }),
    cast: S({ color: '#83878a', metalness: .82, roughness: .58, bumpMap: noiseTex(90, 165), bumpScale: .5, side: D }),
    iron: S({ color: '#5b5e61', metalness: .85, roughness: .5, side: D }),
    steel: S({ color: '#c3c7ca', metalness: 1, roughness: .24, side: D }),
    dark: S({ color: '#25282b', metalness: .55, roughness: .55, side: D }),
    plastic: S({ color: '#17191b', metalness: 0, roughness: .62, side: D }),
    rubber: S({ color: '#101112', metalness: 0, roughness: .9, side: D }),
    exhaust: S({ color: '#8d837a', metalness: .95, roughness: .38, side: D }),
    hot: S({ color: '#6d5a4c', metalness: .9, roughness: .5, emissive: '#ff3a08', emissiveIntensity: 0, side: D }),
    copper: S({ color: '#b36b3c', metalness: 1, roughness: .3, side: D }),
    disc: S({ color: '#9b9fa2', metalness: .95, roughness: .3, emissive: '#ff3a06', emissiveIntensity: 0, side: D }),
    caliper: P({ color: '#123a8c', metalness: .2, roughness: .4, clearcoat: 1, clearcoatRoughness: .1 }),
    rimface: S({ color: '#c6cacd', metalness: 1, roughness: .2, side: D }),
    rimdark: P({ color: '#1b1d1f', metalness: .75, roughness: .32, clearcoat: .7, clearcoatRoughness: .12, side: D }),
    leather: S({ color: '#17181a', roughness: .62, bumpMap: noiseTex(100, 160), bumpScale: .6, side: D }),
    accent: S({ color: '#5a2417', roughness: .6, bumpMap: noiseTex(100, 160), bumpScale: .6, side: D }),
    trim: P({ map: cw, roughness: .4, metalness: .2, clearcoat: 1, clearcoatRoughness: .06, side: D }),
    redbtn: S({ color: '#c5121b', roughness: .35, emissive: '#5a0206', emissiveIntensity: .5 }),
    floorpan: S({ color: '#3b3f42', metalness: .45, roughness: .6, side: D }),
    biw: S({ color: '#777d81', metalness: .55, roughness: .5, side: D }),
    coolant: S({ color: '#2d3236', metalness: .7, roughness: .5, side: D }),
    hot2: S({ color: '#8c7a6c', metalness: 1, roughness: .32, side: D }),
    screen: S({ color: '#000000', emissive: '#ffffff', emissiveMap: screenTex(), emissiveIntensity: .9, roughness: .2, side: D }),
    mblue: S({ color: '#1c69d4', roughness: .4, metalness: .2 }),
  };
  return M;
}
export function setPaint(M, p) {
  for (const k of ['paint']) { const m = M[k]; m.color.set(p.c); m.metalness = p.m; m.roughness = p.r; m.normalScale.set(p.f, p.f); m.clearcoat = p.matte ? .35 : 1; m.clearcoatRoughness = p.matte ? .42 : .025; }
  M.paintdark.color.set(p.c).multiplyScalar(.45); M.paintdark.metalness = p.m;
}
