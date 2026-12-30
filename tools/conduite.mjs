// Banc de mesure de la conduite, sans affichage : node tools/conduite.mjs
import { Vehicle, V } from '../src/physics.js'; import { CARS } from '../src/specs.js'; import { GRIP } from '../src/grip.js';
const W = [[.76, .32, 1.28], [-.76, .32, 1.28], [.76, .32, -1.28], [-.76, .32, -1.28]].map(p => ({ p, r: .32 }));
const surf = o => () => ({ h: 0, n: [0, 1, 0], ...o });
const G = GRIP, S = { sec: surf(G.road(0, 0, false, 0)), mouille: surf(G.road(1, 0, false, 0)), flaque: surf(G.road(1, 1, false, 0)), neige: surf(G.road(0, 0, true, 0)) };
const AS = { chill: G.assist.chill, real: G.assist.real };
const mk = (k, sp, a) => { const c = new Vehicle(CARS[k], W); c.place(0, 0, 0, 0, sp); c.assist = { ...AS[a] }; return c; };
const cars = process.argv[2] ? [process.argv[2]] : ['p930', 'ae86', 'amgb', 'roadster'];
for (const a of ['chill', 'real']) { console.log('\n== ' + a + '\nvoiture  sol      0-50 s  0-100 s  patin.max | plein braquage 30/60/90/130 km/h : g latéral, rayon m, t(80% lacet) s, dérive°');
  for (const k of cars) for (const [n, s] of Object.entries(S)) {
    let c = mk(k, 0, a), t50 = 0, t100 = 0, sl = 0; c.input.throttle = 1; for (let i = 0; i < 60 * 30 && !t100; i++) { c.step(1 / 60, s); if (!t50 && c.speed > 13.9) t50 = i / 60; if (c.speed > 27.8) t100 = i / 60; for (const w of c.wheels) if (c.speed > 3) sl = Math.max(sl, w.om * w.r / Math.max(c.speed, 1) - 1); }
    const r = [30, 60, 90, 130].map(v => { const c = mk(k, v / 3.6, a), h = []; let st = 0, dm = 0; for (let i = 0; i < 180; i++) { st = Math.min(1, st + 4 / 60); c.input.steer = st; c.input.throttle = c.speed < v / 3.6 ? .5 : .1; c.step(1 / 60, s); h.push(c.w[1]); const l = V.inv(c.q, ...c.v); dm = Math.max(dm, Math.abs(Math.atan2(l[0], l[2])) * 57.3); } const m = h.slice(90, 170).reduce((x, y) => x + y, 0) / 80, t = h.findIndex(x => x > m * .8) / 60; return `${(m * c.speed / 9.81).toFixed(2)}g R${(c.speed / Math.max(m, .001)).toFixed(0)} ${t.toFixed(2)}s ${dm.toFixed(0)}°`; });
    console.log(k.padEnd(9) + n.padEnd(8), t50.toFixed(1).padStart(6), t100.toFixed(1).padStart(7), (sl * 100).toFixed(0).padStart(7) + '%  |', r.join('  ·  ')); } }
