// Données d'une carte : relief, route, requêtes de surface pour la physique.
import { GRIP } from './grip.js';
import { profil } from './jeux.js';
const inflate = async r => new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
function unpack(b, n, base, q) {
  const N = n * n, v = new Uint16Array(N), out = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const z = b[i] | b[i + N] << 8, d = (z >> 1) ^ -(z & 1), x = i % n;
    const a = x ? v[i - 1] : 0, u = i >= n ? v[i - n] : 0, c = x && i >= n ? v[i - n - 1] : 0;
    v[i] = (d + a + u - c) & 65535; out[i] = v[i] * q + base;
  }
  return out;
}
// Bruit de valeur lissé, périodique 256x256 : le même tableau sert à la physique et aux shaders (flaques).
export const NOISE = (() => {
  const n = 256, o = new Float32Array(n * n); let s = 1234567; const r = () => (s = (s * 48271) % 2147483647) / 2147483647;
  for (const [f, a] of [[8, .5], [16, .28], [32, .15], [64, .07]]) {
    const g = Array.from({ length: f * f }, r); const S = t => t * t * t * (t * (t * 6 - 15) + 10);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = x / n * f, v = y / n * f, i = u | 0, j = v | 0, a0 = S(u - i), b0 = S(v - j), k = (p, q) => g[(q % f) * f + p % f]; o[y * n + x] += a * ((k(i, j) * (1 - a0) + k(i + 1, j) * a0) * (1 - b0) + (k(i, j + 1) * (1 - a0) + k(i + 1, j + 1) * a0) * b0); }
  }
  let lo = 9, hi = -9; for (const v of o) { lo = Math.min(lo, v); hi = Math.max(hi, v); } return o.map(v => (v - lo) / (hi - lo));
})();
export const noise = (x, z) => { x = ((x % 1) + 1) % 1 * 256; z = ((z % 1) + 1) % 1 * 256; const i = x | 0, j = z | 0, a = x - i, b = z - j, g = (p, q) => NOISE[(q & 255) * 256 + (p & 255)]; return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b; };
const ss = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

export class GameMap {
  static async load(id, progress = () => {}) {
    const m = new GameMap(), D = `assets/maps/${id}/`; m.id = id; m.dir = D; let k = 0; const G = async (f, how) => { const r = await fetch(D + f); if (!r.ok) throw Error(f + ' ' + r.status); const v = await how(r); progress(++k / 6); return v; };
    const J = m.info = await (await fetch(D + 'map.json')).json(); Object.assign(m, { N: J.N, S: J.S, cell: J.S / J.N, hw: J.hw, loop: J.loop, n: J.n });
    const [h, fh, rd, tr, ba] = await Promise.all([G('h.bin', inflate), G('fh.bin', inflate), G('road.bin', r => r.arrayBuffer()), G('trees.bin', inflate), G('bat.json', r => r.json())]);
    m.H = unpack(h, J.N, 0, J.q); m.FH = unpack(fh, J.fN, J.fbase, J.fq); m.road = new Float32Array(rd); m.trees = new Uint16Array(tr.buffer, 0, tr.byteLength >> 1); m.buildings = ba; m.index(); m.relief(); return m;
  }
  // Relief fin : ravines et bosses de 4 à 20 m que le relevé IGN ne contient pas, sur les pentes et loin de la route
  relief() {
    const A = { galibier: 2.6, turini: 1.1 }[this.id]; if (!A) return; const { N, S, H, cell, road: R, n, hw } = this, D = new Float32Array(N * N).fill(1), r0 = hw + 7, r1 = hw + 32, r = Math.ceil(r1 / cell);
    for (let i = 0; i < n; i += 2) { const u = (R[i * 4] + S / 2) / cell - .5, v = (R[i * 4 + 2] + S / 2) / cell - .5; for (let y = Math.max(0, Math.round(v) - r); y <= Math.min(N - 1, Math.round(v) + r); y++) for (let x = Math.max(0, Math.round(u) - r); x <= Math.min(N - 1, Math.round(u) + r); x++) { const d = (Math.hypot(x - u, y - v) * cell - r0) / (r1 - r0); if (d < D[y * N + x]) D[y * N + x] = Math.max(0, d); } }
    const h0 = Float32Array.from(H); for (let y = 2; y < N - 2; y++) for (let x = 2; x < N - 2; x++) { const k = y * N + x, m = D[k]; if (!m) continue; const gx = (h0[k + 2] - h0[k - 2]) / cell / 4, gz = (h0[k + 2 * N] - h0[k - 2 * N]) / cell / 4, sl = Math.hypot(gx, gz), w = ss(.12, .75, sl); if (w < .01) continue; const X = x * cell, Z = y * cell, a = noise(X / 210, Z / 210), b = noise(X / 83 + a * .12, Z / 83); H[k] += A * w * m * ((Math.abs(a * 2 - 1) * -1.1 + .35) + (b - .5) * .85); }
  }
  index() {
    const { n, road: R } = this; this.gs = 16; this.gn = Math.ceil(this.S / this.gs); this.grid = new Map();
    const reach = this.hw + 14; for (let i = 0; i < n; i++) { const x = R[i * 4], z = R[i * 4 + 2]; const a = this.gi(x - reach), b = this.gi(x + reach), c = this.gi(z - reach), d = this.gi(z + reach); for (let v = c; v <= d; v++) for (let u = a; u <= b; u++) { const k = v * this.gn + u; let l = this.grid.get(k); l ? l.push(i) : this.grid.set(k, [i]); } }
    this.dir2 = new Float32Array(n * 2); this.curv = new Float32Array(n); for (let i = 0; i < n; i++) { const a = this.wrap(i - 1), b = this.wrap(i + 1), dx = R[b * 4] - R[a * 4], dz = R[b * 4 + 2] - R[a * 4 + 2], l = Math.hypot(dx, dz) || 1; this.dir2[i * 2] = dx / l; this.dir2[i * 2 + 1] = dz / l; }
    for (let i = 0; i < n; i++) { const a = this.wrap(i - 2), b = this.wrap(i + 2), D = this.dir2; this.curv[i] = Math.asin(Math.max(-1, Math.min(1, D[a * 2 + 1] * D[b * 2] - D[a * 2] * D[b * 2 + 1]))) / 8; }
    this.length = n * 2;
  }
  gi(x) { return Math.max(0, Math.min(this.gn - 1, Math.floor((x + this.S / 2) / this.gs))); }
  wrap(i) { return this.loop ? ((i % this.n) + this.n) % this.n : Math.max(0, Math.min(this.n - 1, i)); }
  height(x, z) {
    const { N, cell, H } = this, u = (x + this.S / 2) / cell - .5, v = (z + this.S / 2) / cell - .5, i = Math.max(0, Math.min(N - 2, Math.floor(u))), j = Math.max(0, Math.min(N - 2, Math.floor(v))), a = Math.max(0, Math.min(1, u - i)), b = Math.max(0, Math.min(1, v - j)), k = j * N + i;
    return (H[k] * (1 - a) + H[k + 1] * a) * (1 - b) + (H[k + N] * (1 - a) + H[k + N + 1] * a) * b;
  }
  // Projection sur la route : i (échantillon), lat (gauche positive), s (mètres), h (altitude chaussée)
  locate(x, z, hint = -1) {
    const R = this.road, l = this.grid.get(this.gi(z) * this.gn + this.gi(x)); let bi = -1, bd = 1e9;
    if (l) for (const i of l) { const dx = R[i * 4] - x, dz = R[i * 4 + 2] - z, d = dx * dx + dz * dz; if (d < bd) { bd = d; bi = i; } }
    if (bi < 0) return null; const i = bi, tx = this.dir2[i * 2], tz = this.dir2[i * 2 + 1], dx = x - R[i * 4], dz = z - R[i * 4 + 2], al = dx * tx + dz * tz; const o = this.wrap(i + (al > 0 ? 1 : -1)), t = Math.min(1, Math.abs(al) / 2);
    const fx = tx + (this.dir2[o * 2] - tx) * t, fz = tz + (this.dir2[o * 2 + 1] - tz) * t, L = Math.hypot(fx, fz) || 1, px = R[i * 4] + (R[o * 4] - R[i * 4]) * t, pz = R[i * 4 + 2] + (R[o * 4 + 2] - R[i * 4 + 2]) * t;
    const lat = (x - px) * fz / L - (z - pz) * fx / L, bank = R[i * 4 + 3] + (R[o * 4 + 3] - R[i * 4 + 3]) * t; const y = R[i * 4 + 1] + (R[o * 4 + 1] - R[i * 4 + 1]) * t;
    return { i, s: i * 2 + al, lat, tx: fx / L, tz: fz / L, y, bank, over: Math.abs(al) > 3 };
  }
  // Même formule que le shader de route : c'est ici que se forment les flaques.
  puddleAt(x, z, lat) {
    const p = noise(x / 46, z / 46) * .62 + noise(x / 11, z / 11) * .3, rut = Math.exp(-Math.pow((Math.abs(Math.abs(lat) - this.hw * .5) - .72) / .3, 2)) * .1, edge = ss(this.hw - 1.5, this.hw - .1, Math.abs(lat)) * .14;
    return ss(1 - this.wx.puddle * .56, 1.06 - this.wx.puddle * .56, p + rut + edge);
  }
  setConditions(wx, winter) { this.wx = wx; this.winter = winter; }
  roadHeight(L) { const a = Math.abs(L.lat), hw = this.hw; return L.y - L.bank * L.lat - (a > hw ? .42 * Math.min(1, (a - hw) / 2.6) ** 1.6 : 0); }
  bankAt(s, sd) { return .42 * (.65 + .7 * noise(s / 60, sd * .31 + .5)); } // hauteur de la congère
  surface(x, z, out = {}) {
    const L = this.locate(x, z), hw = this.hw, W = this.wx; out.L = L; let h, nx = 0, nz = 0, ny = 1; const n = out.n || (out.n = [0, 1, 0]);
    if (L && !L.over && Math.abs(L.lat) < hw + 2.6) {
      const a = Math.abs(L.lat); h = this.roadHeight(L); let rs = 0; if (this.ramps?.length) for (const r of this.ramps) { const d = L.s - r.s; if (d > -r.len && d < r.len && Math.abs(L.lat - r.lat) < r.w / 2) { h += profil(r, d); rs = (profil(r, d + .1) - profil(r, d - .1)) / .2; out.ramp = r; } } const j = this.wrap(L.i + 1), k = this.wrap(L.i - 1), R = this.road, gr = (R[j * 4 + 1] - R[k * 4 + 1]) / 4 + rs, side = -L.bank - (a > hw ? Math.sign(L.lat) * .16 : 0);
      nx = -(gr * L.tx + side * L.tz); nz = -(gr * L.tz - side * L.tx); const l = Math.hypot(nx, 1, nz); n[0] = nx / l; n[1] = 1 / l; n[2] = nz / l; const on = a < hw + .15; out.on = on;
      const pud = on && W.puddle > 0 && !this.winter ? this.puddleAt(x, z, L.lat) : 0; out.water = pud; h += on ? noise(x / 3.1, z / 3.1) * .008 : noise(x / 2, z / 2) * .05; const cg = this.winter && !this.loop && a > hw - .2 ? Math.exp(-(((a - hw - .95) / .7) ** 2)) : 0; h += cg * this.bankAt(L.s, Math.sign(L.lat)) * .55;
      const track = this.winter ? Math.exp(-Math.pow((Math.abs(a - hw * .5) - .75) / .34, 2)) : 0; Object.assign(out, on ? GRIP.road(W.wet, pud, this.winter, track) : GRIP.off(W.wet, this.winter)); out.roll += cg * .22; out.kind = this.winter ? 'neige' : on ? 'route' : 'terre';
    } else {
      h = this.height(x, z); const e = 1.2, dx = (this.height(x + e, z) - this.height(x - e, z)) / 2 / e, dz = (this.height(x, z + e) - this.height(x, z - e)) / 2 / e, l = Math.hypot(dx, 1, dz); n[0] = -dx / l; n[1] = 1 / l; n[2] = -dz / l; h += (noise(x / 2, z / 2) - .5) * .09;
      out.on = false; Object.assign(out, GRIP.off(W.wet, this.winter)); out.kind = this.winter ? 'neige' : 'herbe';
    }
    out.h = h; return out;
  }
  at(s) { const i = this.wrap(Math.round(s / 2)); const R = this.road; return { i, x: R[i * 4], y: R[i * 4 + 1], z: R[i * 4 + 2], tx: this.dir2[i * 2], tz: this.dir2[i * 2 + 1], yaw: Math.atan2(this.dir2[i * 2], this.dir2[i * 2 + 1]), bank: R[i * 4 + 3], curv: this.curv[i] }; }
}
