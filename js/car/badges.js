// Emblems: small plates and domes that carry the drawn textures.
import * as THREE from 'three';
import { extrude, merge } from '../kernel.js';
export const badges = {
  plate: (w, h) => new THREE.PlaneGeometry(w, h),
  // raised lettering: a stack of cut-out layers reads as solid relief
  letters: (w, h, d = .0032, n = 7) => merge(Array.from({ length: n }, (_, i) => new THREE.PlaneGeometry(w, h).translate(0, 0, d * i / (n - 1)))),
  back: (w, h) => { const k = h * .30; return extrude([[-w / 2, -h / 2], [w / 2 - k * .3, -h / 2], [w / 2, h / 2], [-w / 2 + k, h / 2]], .0032, { bevel: .0006 }); },
  // shallow lens-shaped disc with a flat texture projection
  dome: (r, k = .10) => { const g = new THREE.SphereGeometry(1, 64, 20, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), P = g.attributes.position, U = g.attributes.uv; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i); U.setXY(i, .5 + x / 2, .5 + y / 2); P.setXYZ(i, x * r, y * r, P.getZ(i) * r * k); } g.computeVertexNormals(); return g; },
};
