// Compare un même arbre en 3D et en version lointaine : couleur moyenne et surface couverte, par essence et par angle de soleil.
import * as THREE from '/vendor/three.module.js';
import { U } from '/src/terrain.js';
export async function mesure(dist = 44, sc = 1, lignes = 8) {
  const G = game, f = G.flora, F = f.far, A = f.arb, H = [], W = 128, HH = 192, RT = new THREE.WebGLRenderTarget(W, HH, { type: THREE.FloatType, samples: 4 }), px = new Float32Array(W * HH * 4), out = [];
  G.scene.traverse(o => { if ((o.isMesh || o.isSprite || o.isPoints || o.isLine) && o.visible) { let p = o, k = 0; while (p) { if (p === A.group || p === F.m) k = 1; p = p.parent; } if (!k) { H.push(o); o.visible = false; } } });
  const P = G.map.at(6000), X = P.x, Z = P.z, Y = P.y, cam = new THREE.PerspectiveCamera(20, W / HH, .5, 500); cam.layers.enableAll(); const bg = G.scene.background; G.scene.background = null; U0(0);
  function U0(v) { U.uArb.value.w = v; }
  const cc = G.r.getClearColor(new THREE.Color()), ca = G.r.getClearAlpha(); G.r.setClearColor(0, 0); const sun = U.uSunDir.value, az = Math.atan2(sun.x, sun.z);
  for (let k = 0; k < lignes; k++) { const h = A.J[k].h * sc, r = []; for (const da of [0, 1.05, 2.09, 3.14, 4.19, 5.24]) for (const m of [0, 1]) { A.begin(); if (!m) A.add([X, Y, Z, k + .37, h], 0); A.end(); F.g.instanceCount = m; F.ib.array.set([X, Y, Z, k + .37, h]); F.ib.clearUpdateRanges(); F.ib.needsUpdate = true; const a = az + da; cam.position.set(X + Math.sin(a) * dist, Y + h * .4 + 1, Z + Math.cos(a) * dist); cam.lookAt(X, Y + h * .5, Z); cam.fov = 2 * Math.atan(h * .56 / dist) * 57.3; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      G.r.setRenderTarget(RT); G.r.clear(); G.r.render(G.scene, cam); G.r.readRenderTargetPixels(RT, 0, 0, W, HH, px); let R = 0, V = 0, B = 0, S = 0, L2 = 0; for (let i = 0; i < px.length; i += 4) { const a = px[i + 3]; if (a < .02) continue; S += a; R += px[i]; V += px[i + 1]; B += px[i + 2]; const l = (px[i] + px[i + 1] + px[i + 2]) / 3; L2 += l * l; } r.push([R / S, V / S, B / S, S / W / HH, L2 / S]); }
    const q = [0, 1, 2].map(c => { let a = 0, b = 0; r.forEach((v, i) => i % 2 ? b += v[c] : a += v[c]); return (a / b).toFixed(2); }); out.push(`${k} gain ${q.join(' ')} | par angle ${[0, 1, 2, 3, 4, 5].map(i => (r[i * 2][1] / r[i * 2 + 1][1]).toFixed(2)).join(' ')} | surface 3D ${r.filter((_, i) => !(i % 2)).map(v => v[3].toFixed(2)).join(' ')} loin ${r.filter((_, i) => i % 2).map(v => v[3].toFixed(2)).join(' ')} | V ${r[0][1].toFixed(3)} ${r[1][1].toFixed(3)}`); }
  G.r.setRenderTarget(null); G.r.setClearColor(cc, ca); G.scene.background = bg; H.forEach(o => o.visible = true); U0(1); RT.dispose(); f.acc = 9; return out.join('\n');
}
