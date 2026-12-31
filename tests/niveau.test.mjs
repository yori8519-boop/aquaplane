// Choix du niveau de qualité d'après le nom de la carte graphique : un petit PC ne doit jamais démarrer en haute qualité.
import test from 'node:test'; import assert from 'node:assert/strict';
const { classe } = await import('../src/niveau.js');
const pc = (c, m) => Object.defineProperty(globalThis, 'navigator', { value: { hardwareConcurrency: c, deviceMemory: m }, configurable: true }), A = n => `ANGLE (X, ${n} (0x00001234) Direct3D11 vs_5_0 ps_5_0, D3D11)`;
test('cartes graphiques reconnues', () => {
  pc(8, 8); for (const [n, c] of [['Intel(R) HD Graphics 4000', -1], ['Intel(R) UHD Graphics 620', -1], ['Intel(R) HD Graphics', -1], ['Microsoft Basic Render Driver', -1], ['Google SwiftShader', -1], ['NVIDIA GeForce GT 710', -1], ['AMD Radeon HD 7470', -1], ['AMD Radeon(TM) R5 Graphics', 0], ['Intel(R) Iris(R) Xe Graphics', 0], ['AMD Radeon(TM) Graphics', 0], ['AMD Radeon(TM) Vega 8 Graphics', 0], ['NVIDIA GeForce MX150', 0], ['NVIDIA GeForce GTX 750 Ti', 1], ['NVIDIA GeForce GTX 1060 6GB', 2], ['NVIDIA GeForce RTX 3060', 2], ['AMD Radeon RX 6700 XT', 2], ['AMD Radeon RX 580', 2]]) assert.equal(classe(A(n), false).c, c, n);
});
test('processeur ou mémoire trop justes', () => { pc(2, 4); assert.equal(classe(A('NVIDIA GeForce GTX 750'), false).c, -1); pc(4, 4); assert.equal(classe(A('NVIDIA GeForce GTX 750'), false).c, 0); pc(8, 2); assert.equal(classe(A('Intel(R) Iris(R) Xe Graphics'), false).c, -1); });
test('téléphones', () => { pc(8, 8); assert.equal(classe('Adreno (TM) 730', true).c, 0); assert.equal(classe('Mali-T830', true).c, -1); assert.equal(classe('Apple GPU', true).c, 0); });
