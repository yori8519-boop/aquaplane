// Un petit coup de marche arrière puis plus rien : la voiture s'arrête et les roues aussi.
import test from 'node:test'; import assert from 'node:assert';
globalThis.addEventListener ||= () => {}; globalThis.document ||= { getElementById: () => ({ addEventListener() {} }) };
const { Vehicle } = await import('../src/physics.js'), { Input } = await import('../src/input.js'), { CARS } = await import('../src/specs.js'), { GRIP } = await import('../src/grip.js');
const roues = s => [[.75, .32, 1.25], [-.75, .32, 1.25], [.75, .32, -1.25], [-.75, .32, -1.25]].map(p => ({ p, r: .32 }));
export function essai(id, pente, mu, mode, touche, auto = true) {
  const v = new Vehicle(CARS[id], roues()), I = new Input({ state: 'drive', key() {}, turn() {} }), n = [0, 1 / Math.hypot(1, pente), -pente / Math.hypot(1, pente)]; v.assist = { ...GRIP.assist[mode] }; v.auto = auto; v.place(0, 0, 0, 0);
  const sol = (x, z) => ({ h: pente * z, n, mu, roll: .012, soft: 1, water: 0, on: true }), va = (t, k, f) => { I.k = Object.fromEntries(k.map(x => [x, 1])); for (let i = 0; i < t * 60; i++) { I.read(1 / 60, v); v.step(1 / 60, sol); f?.(); } };
  va(1.5, []); if (!auto) { v.shift(-1); va(.4, []); v.shift(-1); } va(.5, touche); va(5, []); let glisse = 0; va(4, [], () => { for (const w of v.wheels) glisse = Math.max(glisse, Math.abs(w.om * w.r - w.vl)); });
  const z0 = v.pos[2]; va(3, []); return { glisse, recul: v.pos[2] - z0, vit: v.speed, v, va };
}
for (const mode of ['chill', 'real']) test('coup de marche arrière puis relâché, roues immobiles : ' + mode, () => {
  const rate = []; for (const id of Object.keys(CARS)) for (const pente of [0, .06, -.06, .12, -.12]) for (const mu of [1, .35]) for (const t of ['ArrowDown', 'ArrowUp']) { const r = essai(id, pente, mu, mode, [t]); if (!(r.glisse < .3)) rate.push(`${id} pente ${pente} mu ${mu} ${t} : ${(r.glisse * 3.6).toFixed(0)} km/h`); }
  assert.equal(rate.length, 0, rate.length + ' cas, dont ' + rate.slice(0, 12).join(' ; '));
});
test('la marche arrière et la marche avant repartent normalement', () => {
  for (const id of Object.keys(CARS)) { const r = essai(id, 0, 1, 'chill', ['ArrowDown']); r.va(2, ['ArrowDown']); assert.ok(r.v.v[2] < -2, id + ' recule'); r.va(4, ['ArrowUp']); assert.ok(r.v.v[2] > 3, id + ' avance'); r.va(6, ['ArrowDown']); assert.ok(r.v.v[2] < -2, id + ' recule encore'); }
});
