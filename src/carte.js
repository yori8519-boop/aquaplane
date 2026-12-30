// Carte dessinée à partir du relief réel : estompage, teintes, courbes de niveau, route vectorielle. Nette à toutes les échelles.
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const PAL = { ete: [[214, 222, 190], [196, 209, 170], [222, 216, 190], [205, 200, 190], [236, 236, 232]], hiver: [[226, 233, 240], [217, 227, 236], [235, 240, 244], [240, 243, 246], [250, 251, 252]] };
export class Carte {
  constructor(map, winter) { this.m = map; this.pal = winter ? PAL.hiver : PAL.ete; this.winter = winter; let lo = 1e9, hi = -1e9; for (let i = 0; i < map.H.length; i += 97) { lo = Math.min(lo, map.H[i]); hi = Math.max(hi, map.H[i]); } this.lo = lo; this.hi = hi; this.step = hi - lo > 400 ? 20 : 5; this.tile = null; this.job = null; this.occ = null; this.forest(); }
  forest() { const { trees: A } = this.m, n = 512, o = this.occ = new Uint8Array(n * n); for (let i = 0; i < A.length; i += 3) { const k = (A[i + 1] * n >> 16) * n + (A[i] * n >> 16); if (o[k] < 250) o[k] += 1; } }
  slope(x, z) { const { m } = this, e = 7; this.g_ ||= [0, 0]; this.g_[0] = (m.height(x + e, z) - m.height(x - e, z)) / 14; this.g_[1] = (m.height(x, z + e) - m.height(x, z - e)) / 14; return this.g_; }
  // dessine les lignes [y0, y1[ d'une image de n pixels couvrant w mètres centrés sur cx, cz
  rows(D, n, w, cx, cz, y0, y1) {
    const { m, lo, hi, step, pal } = this, r = m.base = m.info.base, px = w / n, Np = 512, wd = this.winter ? [205, 216, 222] : [158, 186, 138];
    for (let y = y0; y < y1; y++) for (let x = 0; x < n; x++) { const X = cx + (x + .5 - n / 2) * px, Z = cz + (y + .5 - n / 2) * px, h = m.height(X, Z), gr = this.slope(X, Z), gx = gr[0], gz = gr[1], g = Math.hypot(gx, gz), sh = clamp(.93 + (gx * .55 + gz * .55) / Math.sqrt(1 + g * g) * .75, .5, 1.16); const t = clamp((h - lo) / (hi - lo + 1), 0, .999) * 4, a = t | 0, f = t - a, p = pal[a], q = pal[a + 1]; let R = p[0] + (q[0] - p[0]) * f, G = p[1] + (q[1] - p[1]) * f, B = p[2] + (q[2] - p[2]) * f;
      const u = (X / m.S + .5) * Np - .5, v = (Z / m.S + .5) * Np - .5; if (u > 0 && v > 0 && u < Np - 1 && v < Np - 1) { const i = u | 0, j = v | 0, fa = u - i, fb = v - j, O = this.occ, k = j * Np + i, c = clamp(((O[k] * (1 - fa) + O[k + 1] * fa) * (1 - fb) + (O[k + Np] * (1 - fa) + O[k + Np + 1] * fa) * fb) / 3 - .25, 0, 1); R += (wd[0] - R) * c; G += (wd[1] - G) * c; B += (wd[2] - B) * c; }
      R *= sh; G *= sh; B *= sh * 1.01; const alt = h + r, d = Math.abs(alt / step - Math.round(alt / step)) * step / Math.max(g, .004) / px, mj = Math.round(alt / step) % 5 === 0, cv = clamp((mj ? 1.25 : .85) - d, 0, 1) * (mj ? .5 : .26) * clamp(g * 30, 0, 1); const T = this.winter ? [110, 135, 160] : [140, 100, 60]; R += (T[0] - R) * cv; G += (T[1] - G) * cv; B += (T[2] - B) * cv; const k = (y * n + x) * 4; D[k] = R; D[k + 1] = G; D[k + 2] = B; D[k + 3] = 255; }
  }
  image(n, w, cx, cz) { const c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'), I = x.createImageData(n, n); this.rows(I.data, n, w, cx, cz, 0, n); x.putImageData(I, 0, 0); return c; }
  // tuile locale : recalculée par tranches pour ne jamais bloquer une image
  follow(x, z) {
    const N = 880, W = 1500; if (!this.tile) { this.tile = { c: this.image(N, W, x, z), x, z, w: W }; return; } if (this.job) { const J = this.job; this.rows(J.I.data, N, W, J.x, J.z, J.y, Math.min(N, J.y + 24)); J.y += 24; if (J.y >= N) { const c = document.createElement('canvas'); c.width = c.height = N; c.getContext('2d').putImageData(J.I, 0, 0); this.tile = { c, x: J.x, z: J.z, w: W }; this.job = null; } return; }
    if (Math.hypot(x - this.tile.x, z - this.tile.z) > 1800) this.tile = null; else if (Math.hypot(x - this.tile.x, z - this.tile.z) > 190) this.job = { I: new ImageData(N, N), x, z, y: 0 };
  }
  road(x, k, cx = 0, cz = 0, r = 1e9) { const { m } = this, R = m.road; x.lineJoin = x.lineCap = 'round'; const path = () => { x.beginPath(); let on = false; for (let j = 0; j <= m.n + 1; j += 2) { if (j >= m.n && !m.loop) break; const i = Math.min(j, m.n - 1) % m.n * 4 && (j % m.n) * 4, X = R[i], Z = R[i + 2]; if (Math.abs(X - cx) > r || Math.abs(Z - cz) > r) { on = false; continue; } on ? x.lineTo(X, Z) : x.moveTo(X, Z); on = true; } }; path(); x.strokeStyle = '#28323a'; x.lineWidth = 7.2 / k; x.stroke(); x.strokeStyle = '#fff'; x.lineWidth = 4.2 / k; x.stroke(); }
}
