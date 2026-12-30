// Trafic : circule à droite, ralentit dans les virages, évite de percuter par l'arrière.
import { loadCar } from './cars.js';
import { CARS } from './specs.js';
import * as THREE from '../vendor/three.module.js';
const COL = ['#8d9399', '#1a1c20', '#e6e6e2', '#7a1712', '#23405f', '#54606a', '#b8aa88', '#2f4a38'];
export class Traffic {
  constructor(map, scene) { this.map = map; this.scene = scene; this.list = []; this.gen = 0; }
  async set(n) { const my = ++this.gen; const ids = Object.keys(CARS).filter(k => k !== 'roadster'); while (this.list.length > n) { const t = this.list.pop(); this.scene.remove(t.car.root); t.car.dispose(); } while (this.list.length < n) { const car = await loadCar(ids[Math.random() * ids.length | 0], { lod: true, color: COL[Math.random() * COL.length | 0] }); if (my !== this.gen) { car.dispose(); return; } this.scene.add(car.root); this.list.push({ car, s: 0, dir: 1, v: 14, on: false, kick: [0, 0, 0], off: [0, 0], yawK: 0, spin: 0, pace: .8 + Math.random() * .3 }); car.root.visible = false; } }
  spawn(t, ps) { const { map } = this; t.dir = map.loop ? 1 : (Math.random() < .6 ? -1 : 1); const d = (180 + Math.random() * 620) * (Math.random() < .78 ? 1 : -1); let s = ps + d; if (map.loop) s = (s + map.length) % map.length; if (s < 60 || s > map.length - 80) { t.on = false; return; } if (this.list.some(o => o !== t && o.on && Math.abs(o.s - s) < 45)) return; t.s = s; t.v = 14; t.on = true; t.off = [0, 0]; t.kick = [0, 0, 0]; t.yawK = 0; t.spin = 0; t.wreck = 0; }
  update(dt, ps, player, lights) {
    const { map } = this; for (const t of this.list) {
      let gap = t.s - ps; if (map.loop) gap = ((gap + map.length * 1.5) % map.length) - map.length / 2; if (!t.on || Math.abs(gap) > 900) { this.spawn(t, ps); t.car.root.visible = false; continue; }
      let want = (map.loop ? 48 : 21) * t.pace; for (let k = 6; k < 70; k += 8) { const c = Math.abs(map.curv[map.wrap(Math.round((t.s + t.dir * k) / 2))]); want = Math.min(want, Math.sqrt((map.loop ? 9 : 4.2) / Math.max(c, .001)) + k * .12); } if (map.winter) want *= .62;
      for (const o of this.list) if (o !== t && o.on && o.dir === t.dir) { const g = (o.s - t.s) * t.dir; if (g > 0 && g < 26) want = Math.min(want, o.v * Math.max(0, (g - 8) / 14)); } const pg = gap * -t.dir; if (pg > 0 && pg < 30 && player.lat * t.dir < 1.2) want = Math.min(want, Math.max(0, (pg - 8) * .9)); if (t.wreck > 0) { t.wreck -= dt; want = 0; }
      const br = want < t.v - .6; t.v += Math.max(-8 * dt, Math.min(2.4 * dt, want - t.v)); t.s += t.v * t.dir * dt; if (map.loop) t.s = (t.s + map.length) % map.length; const f = t.s / 2, i = Math.floor(f), P = map.at(i * 2), Q = map.at(i * 2 + 2), a = f - i; if (!map.loop && (t.s < 20 || t.s > map.length - 20)) { t.on = false; continue; }
      const lat = -t.dir * map.hw * .5; const tx = P.tx + (Q.tx - P.tx) * a, tz = P.tz + (Q.tz - P.tz) * a, h = P.y + (Q.y - P.y) * a - P.bank * lat, slope = (Q.y - P.y) / 2; const r = t.car.root; for (let k = 0; k < 2; k++) { t.off[k] += t.kick[k] * dt; t.kick[k] *= Math.exp(-1.8 * dt); if (t.wreck <= 0) t.off[k] *= Math.exp(-.5 * dt); } t.yawK += t.spin * dt; t.spin *= Math.exp(-1.6 * dt); if (t.wreck <= 0) t.yawK *= Math.exp(-1 * dt);
      const x = P.x + (Q.x - P.x) * a + tz * lat + t.off[0], z = P.z + (Q.z - P.z) * a - tx * lat + t.off[1]; r.position.set(x, h, z); r.rotation.set(0, 0, 0); r.rotation.order = 'YXZ'; const yaw = Math.atan2(tx * t.dir, tz * t.dir); r.rotation.y = yaw + t.yawK; r.rotation.x = -Math.atan(slope * t.dir); r.visible = true; t.car.wheels.forEach((w, k) => { w.sp.rotation.x += t.v * dt / w.r; if (k < 2) w.piv.rotation.y = P.curv * t.dir * 2.7; }); t.car.lights(lights, br); t.car.inst.uDrop.value = 0; t.car.inst.uDirt.value = .4; t.car.sync();
      t.vel = [Math.sin(yaw) * t.v + t.kick[0], 0, Math.cos(yaw) * t.v + t.kick[1]]; t.yaw = yaw + t.yawK; t.pos = [x, h, z];
    }
  }
  bump(t, n, sp) { t.kick[0] -= n[0] * sp * .55; t.kick[1] -= n[2] * sp * .55; t.spin += (Math.random() - .5) * sp * .22; t.wreck = Math.max(t.wreck || 0, sp > 6 ? 7 : 1.2); }
  clear() { this.gen++; this.list.forEach(t => { this.scene.remove(t.car.root); t.car.dispose(); }); this.list = []; }
}
