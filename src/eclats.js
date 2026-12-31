// Débris : éclats de verre et de plastique qui rebondissent puis restent sur la route, et pare-chocs arrachés.
import * as THREE from '../vendor/three.module.js';
import { propMat } from './flora.js';
const R = () => Math.random() - .5;
export class Eclats {
  constructor(scene, n = 420) {
    this.n = n; this.scene = scene; this.k = 0; this.vif = 0; this.grands = []; const g = new THREE.TetrahedronGeometry(1).toNonIndexed(); g.computeVertexNormals(); this.m = new THREE.InstancedMesh(g, propMat({ roughness: .22, metalness: .1, color: 0xffffff }, 'eclat'), n); this.m.frustumCulled = false; this.m.castShadow = false; this.m.layers.set(1); this.m.count = 0;
    this.L = Array.from({ length: n }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), a: new THREE.Vector3(1, 0, 0), g: 0, w: 0, s: new THREE.Vector3(1, 1, 1), d: 1 })); this.O = new THREE.Object3D(); const c = new THREE.Color(); for (let i = 0; i < n; i++) this.m.setColorAt(i, c.set(0xffffff)); scene.add(this.m);
  }
  // t : 'verre' | 'plastique' | 'rouge' | 'tole' ; col : teinte de la peinture
  jette(p, v, nb, t = 'plastique', col = 0x808080) {
    const c = new THREE.Color(); for (let i = 0; i < nb; i++) { const j = this.k++ % this.n, e = this.L[j]; e.p.set(p[0] + R() * .5, p[1] + R() * .3, p[2] + R() * .5); e.v.set(v[0] * (.3 + Math.random() * .7) + R() * 6, v[1] + Math.random() * 4.2, v[2] * (.3 + Math.random() * .7) + R() * 6); e.a.set(R(), R(), R()).normalize(); e.w = 8 + Math.random() * 25; e.g = Math.random() * 6; e.d = 0; const s = t === 'verre' ? .006 + Math.random() * .012 : .014 + Math.random() ** 3 * .045; e.s.set(s * (1 + Math.random()), t === 'verre' ? s * .7 : s * .16, s * (.6 + Math.random() * .7));
      c.set(t === 'verre' ? 0xb9d6d0 : t === 'rouge' ? 0x9c0d08 : t === 'tole' ? col : Math.random() < .6 ? 0x15161a : 0x3a3d42); this.m.setColorAt(j, c); }
    this.m.instanceColor.needsUpdate = true; this.vif = 1; this.m.count = Math.min(this.n, this.k);
  }
  grand(mesh, v, w) { const b = mesh.geometry.boundingBox.getSize(new THREE.Vector3()); this.grands.push({ m: mesh, v: new THREE.Vector3(...v), w: new THREE.Vector3(...w), h: Math.max(.05, Math.min(b.y, b.z) * .4), t: 0, d: 0 }); this.scene.add(mesh); if (this.grands.length > 8) this.ote(this.grands.shift()); }
  ote(g) { this.scene.remove(g.m); g.m.geometry.dispose(); }
  vide() { this.grands.forEach(g => this.ote(g)); this.grands = []; this.m.count = 0; this.k = 0; this.vif = 0; }
  update(dt, map, son) {
    if (this.vif) { let actif = 0; const O = this.O, n = this.m.count; for (let i = 0; i < n; i++) { const e = this.L[i]; if (!e.d) { actif = 1; e.v.y -= 9.8 * dt; e.p.addScaledVector(e.v, dt); e.g += e.w * dt; const h = map.surface(e.p.x, e.p.z, this.o ||= {}).h + e.s.y * .4; if (e.p.y < h) { e.p.y = h; e.v.y *= -.32; e.v.x *= .62; e.v.z *= .62; e.w *= .55; if (e.v.lengthSq() < .25) { e.d = 1; e.a.set(0, 1, 0); } } } O.position.copy(e.p); O.quaternion.setFromAxisAngle(e.a, e.g); O.scale.copy(e.s); O.updateMatrix(); this.m.setMatrixAt(i, O.matrix); } this.m.instanceMatrix.needsUpdate = true; this.vif = actif; }
    for (const g of this.grands) if (!g.d) { g.t += dt; const m = g.m; g.v.y -= 9.8 * dt; m.position.addScaledVector(g.v, dt); const L = g.w.length(); if (L > .01) m.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(g.w.clone().divideScalar(L), L * dt)); const S = map.surface(m.position.x, m.position.z, this.o ||= {}); if (m.position.y < S.h + g.h) { if (g.v.y < -1.5) son?.(-g.v.y); m.position.y = S.h + g.h; g.v.y *= -.24; const k = Math.exp(-dt * 3.2); g.v.x *= k; g.v.z *= k; g.w.multiplyScalar(Math.exp(-dt * 5)); // la pièce se couche : son côté le plus fin vers le haut
          const u = new THREE.Vector3(0, 1, 0).applyQuaternion(m.quaternion); u.y = Math.abs(u.y) + .001; const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0).applyQuaternion(m.quaternion).normalize(), new THREE.Vector3(S.n[0], S.n[1], S.n[2]).multiplyScalar(new THREE.Vector3(0, 1, 0).applyQuaternion(m.quaternion).y < 0 ? -1 : 1)); m.quaternion.premultiply(new THREE.Quaternion().slerp(q, Math.min(1, dt * 7))); if (g.v.lengthSq() < .05 && g.t > 1.5) g.d = 1; } }
  }
}
