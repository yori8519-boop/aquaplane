// Chocs : chaque voiture est un corps solide entouré de huit points de carrosserie qui s'écrasent.
// Une zone froissable résiste avec une force finie (loi des essais de choc) : la voiture s'arrête
// en 0,5 m et 100 ms, pas en une image ; une fois la zone écrasée, le contact devient rigide.
// Aucune dépendance : testable sous Node.
import { V } from './physics.js';
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const FA = 75e3, FB = 230e3; // N et N/m par point de contact, pour 1300 kg
export const HP = .42; // hauteur des pare-chocs au-dessus du sol

export class Corps {
  constructor(v, dim, bb) {
    this.v = v; this.w = dim.x * .47; this.zf = bb.max.z - v.zc; this.zr = bb.min.z - v.zc; this.haut = dim.y; const { w, zf, zr } = this;
    // [x, z, nx, nz (vers l'extérieur), écrasement maximal]
    this.P = [[w * .82, zf, 0, 1, .75], [0, zf, 0, 1, .75], [-w * .82, zf, 0, 1, .75], [-w, zf * .45, -1, 0, .3], [-w, zr * .45, -1, 0, .3], [-w * .82, zr, 0, -1, .7], [0, zr, 0, -1, .7], [w * .82, zr, 0, -1, .7], [w, zr * .45, 1, 0, .3], [w, zf * .45, 1, 0, .3]].map(([x, z, nx, nz, m]) => ({ x, z, x0: x, z0: z, nx, nz, m, c: 0 }));
    this.R = Math.hypot(w, Math.max(zf, -zr)) + .1; this.plis = []; this.dv = 0; this.libre = 1;
  }
  get m() { return this.v.m; }
  monde(x, y, z) { const v = this.v, c = V.rot(v.q, x, y, z); return [v.pos[0] + c[0], v.pos[1] + c[1], v.pos[2] + c[2]]; }
  local(p) { const v = this.v; return V.inv(v.q, p[0] - v.pos[0], p[1] - v.pos[1], p[2] - v.pos[2]); }
  // limites actuelles de la carrosserie, écrasement compris
  bords(x, z) {
    const P = this.P, w = this.w * .82, t = clamp(x / w, -1, 1), li = (a, b, c) => t > 0 ? b + (a - b) * t : b + (c - b) * -t, cot = (a, b) => { const k = clamp((z - this.zr * .45) / ((this.zf - this.zr) * .45), 0, 1); return b + (a - b) * k; };
    return [li(P[0].z, P[1].z, P[2].z), -li(P[7].z, P[6].z, P[5].z), cot(P[9].x, P[8].x), -cot(P[3].x, P[4].x)]; // avant, arrière, gauche, droite (distances positives)
  }
  // force que la zone peut opposer avant de plier davantage
  force(q) { const u = Math.max(0, q.c / q.m - .7) / .3; /* l'habitacle, bien plus raide, prend le relais */ return q.c >= q.m ? 1e9 : (FA + FB * q.c) * (1 + 4 * u * u) * this.m / 1300; }
  // enfonce le point de carrosserie de d mètres dans la direction n (locale) et note le pli pour la tôle
  ecrase(q, d, n, R) { const a = Math.min(d, q.m - q.c); if (a <= 0) return 0; q.c += a; q.x = clamp(q.x + n[0] * a, -this.w * 1.02, this.w * 1.02); q.z += n[2] * a; const p = this.plis.find(o => o.q === q && o.n[0] * n[0] + o.n[2] * n[2] > .9); if (p) p.d += a; else this.plis.push({ q, p: [q.x - n[0] * a, HP - this.v.h, q.z - n[2] * a], n: [n[0], 0, n[2]], d: a, R }); return a; }
  // point de carrosserie le plus proche d'un impact local
  proche(l) { let b = null, m = 1e9; for (const q of this.P) { const d = Math.hypot(q.x - l[0], q.z - l[2]) - (Math.abs(q.nx * l[0] + q.nz * l[2]) > .7 * (q.nx ? this.w : this.zf) ? .5 : 0); if (d < m) { m = d; b = q; } } return b; }
  repare(k = 1) { for (const q of this.P) { q.c *= 1 - k; q.x += (q.x0 - q.x) * k; q.z += (q.z0 - q.z) * k; } if (k === 1) this.plis.length = 0; }
  get avant() { return Math.max(this.P[0].c, this.P[1].c, this.P[2].c); }
  get arriere() { return Math.max(this.P[5].c, this.P[6].c, this.P[7].c); }
}

// Obstacle dont on ne connaît que la position et la vitesse (voiture d'un ami, simulée chez lui)
const invA = (c, r, n) => c.v.invMassAt(...r, ...n);
// rebond : un choc lent rend un peu d'énergie, un choc violent presque rien
export const rebond = s => .02 + .24 * Math.exp(-s / 3.2);

// Résout les contacts d'une paire. L : [{ p, n (de B vers A), d (recouvrement), qa, qb }] ; B null = obstacle fixe.
// Renvoie { s : vitesse de rapprochement au premier contact, p, n }.
export function resout(A, B, L, dt, { mu = .38, va = null, imB = 0, R = .5 } = {}) {
  const a = A.v, b = B?.v; let pire = 0, wp = null, wn = null;
  for (const c of L) {
    c.ra = [c.p[0] - a.pos[0], c.p[1] - a.pos[1], c.p[2] - a.pos[2]]; if (b) c.rb = [c.p[0] - b.pos[0], c.p[1] - b.pos[1], c.p[2] - b.pos[2]];
    c.K = invA(A, c.ra, c.n) + (b ? invA(B, c.rb, c.n) : imB); const u = rel(A, B, c, va), vn = u[0] * c.n[0] + u[1] * c.n[1] + u[2] * c.n[2]; c.v0 = -vn; c.e = vn < 0 ? rebond(-vn) : 0; c.J = 0;
    if (-vn > pire) { pire = -vn; wp = c.p; wn = c.n; }
    const fa = c.qa ? A.force(c.qa) : 1e9, fb = c.qb && B ? B.force(c.qb) : 1e9; c.fa = fa; c.fb = fb; c.max = Math.min(fa, fb) * dt; c.plie = false;
  }
  for (let it = 0; it < 6; it++) for (const c of L) {
    const u = rel(A, B, c, va), n = c.n, vn = u[0] * n[0] + u[1] * n[1] + u[2] * n[2]; let j = -(vn - c.e * Math.max(0, c.v0 - .4)) / c.K; const o = c.J; c.J = clamp(c.J + j, 0, c.max); j = c.J - o; c.plie = c.J >= c.max * .999;
    const t = [u[0] - vn * n[0], u[1] - vn * n[1], u[2] - vn * n[2]], tl = Math.hypot(...t); let jt = 0; if (tl > .02 && it > 2) { const T = t.map(k => k / tl), Kt = invA(A, c.ra, T) + (b ? invA(B, c.rb, T) : imB); c.F = c.F || 0; jt = Math.min(mu * c.J - c.F, tl / Kt / L.length); if (jt > 0) c.F += jt; else jt = 0; jt /= tl; }
    const J = [n[0] * j - t[0] * jt, n[1] * j - t[1] * jt, n[2] * j - t[2] * jt]; a.impulse(...c.ra, ...J); if (b) b.impulse(...c.rb, -J[0], -J[1], -J[2]);
  }
  const ma = 1 / A.m, mb = b ? 1 / B.m : imB, somme = ma + mb;
  for (const c of L) {
    let d = c.d; // la tôle la plus faible plie ; ce qui reste de recouvrement écarte les voitures
    if (c.plie) { const na = V.inv(a.q, ...c.n), pa = c.fb >= 9e8 ? 1 : c.fa >= 9e8 ? 0 : c.fb / (c.fa + c.fb); if (c.qa && pa) d -= A.ecrase(c.qa, c.d * pa, na, R); if (c.qb && B && pa < 1) d -= B.ecrase(c.qb, c.d * (1 - pa), V.inv(b.q, -c.n[0], -c.n[1], -c.n[2]), .5); }
    d = Math.max(0, d - .005) * .5 / L.length * 1.5; for (let i = 0; i < 3; i++) { a.pos[i] += c.n[i] * d * ma / somme; if (b) b.pos[i] -= c.n[i] * d * mb / somme; }
  }
  if (pire > .3 && (b || va)) { a.touch = .3; if (b) b.touch = .3; }
  return { s: pire, p: wp, n: wn };
}
function rel(A, B, c, va) { const u = A.v.velAt(...c.ra); if (B) { const k = B.v.velAt(...c.rb); u[0] -= k[0]; u[1] -= k[1]; u[2] -= k[2]; } else if (va) { u[0] -= va[0]; u[1] -= va[1]; u[2] -= va[2]; } return u; }

// Contacts entre deux carrosseries (écrasées ou non). memo garde la face touchée tant que le contact dure.
export function contacts(A, B, memo) {
  const a = A.v, b = B.v, dx = a.pos[0] - b.pos[0], dz = a.pos[2] - b.pos[2]; if (dx * dx + dz * dz > (A.R + B.R) ** 2 || Math.abs(a.pos[1] - b.pos[1]) > 1.15) { memo.f = null; return []; }
  const T = []; const teste = (X, Y, s) => { for (const q of X.P) { const p = X.monde(q.x, HP - X.v.h, q.z), l = Y.local(p), e = Y.bords(l[0], l[2]), d = [e[0] - l[2], e[1] + l[2], e[2] - l[0], e[3] + l[0]]; if (d[0] > 0 && d[1] > 0 && d[2] > 0 && d[3] > 0) T.push({ p, l, d, q, s }); } };
  teste(A, B, 1); teste(B, A, -1); if (!T.length) { memo.f = null; return []; }
  if (!memo.f) { // face d'entrée : celle que l'on vient de franchir, d'après la vitesse relative
    const v = [a.v[0] - b.v[0], 0, a.v[2] - b.v[2]]; let bt = 1e9; const N = [[0, 0, 1], [0, 0, -1], [1, 0, 0], [-1, 0, 0]];
    for (const t of T) { const Y = t.s > 0 ? B : A; N.forEach((n, i) => { const w = V.rot(Y.v.q, ...n), c = -(v[0] * w[0] + v[2] * w[2]) * t.s, k = t.d[i] / Math.max(c, .6); if (k < bt) { bt = k; memo.f = { s: t.s, i, n }; } }); }
  }
  const f = memo.f, Y = f.s > 0 ? B : A, w = V.rot(Y.v.q, ...f.n), h = Math.hypot(w[0], w[2]) || 1, n = [w[0] / h * f.s, 0, w[2] / h * f.s]; // de B vers A
  const L = []; for (const t of T) { let d; if (t.s === f.s) d = t.d[f.i]; else { const X = t.s > 0 ? B : A, ln = V.inv(X.v.q, -n[0] * t.s, 0, -n[2] * t.s); // distance à parcourir pour sortir de l'autre boîte le long de n
      const kz = ln[2] < 0 ? t.d[0] / -ln[2] : ln[2] > 0 ? t.d[1] / ln[2] : 1e9, kx = ln[0] < 0 ? t.d[2] / -ln[0] : ln[0] > 0 ? t.d[3] / ln[0] : 1e9; d = Math.min(kx, kz); }
    if (d > 0 && d < 1.6) { const Z = t.s > 0 ? B : A, q2 = Z.proche(t.l); L.push({ p: t.p, n, d, qa: t.s > 0 ? t.q : q2, qb: t.s > 0 ? q2 : t.q }); } }
  return L;
}

// Obstacle rond (arbre, poteau, rocher) : point de la carrosserie le plus proche de son axe
export function rond(A, x, z, r) {
  const v = A.v, l = A.local([x, v.pos[1], z]); if (Math.abs(l[0]) > A.w + r || l[2] > A.zf + r || l[2] < A.zr - r) return null; const e = A.bords(l[0], l[2]), cx = clamp(l[0], -e[3], e[2]), cz = clamp(l[2], -e[1], e[0]); let nx = cx - l[0], nz = cz - l[2], d = Math.hypot(nx, nz), rec;
  if (d > r) return null; if (d > 1e-3) { nx /= d; nz /= d; rec = r - d; } else { const D = [e[0] - l[2], e[1] + l[2], e[2] - l[0], e[3] + l[0]], i = D.indexOf(Math.min(...D)); nx = [0, 0, -1, 1][i]; nz = [-1, 1, 0, 0][i]; rec = D[i] + r; }
  const w = V.rot(v.q, nx, 0, nz), h = Math.hypot(w[0], w[2]) || 1, p = A.monde(cx, HP - v.h, cz), q = A.proche([cx, 0, cz]); return { p, n: [w[0] / h, 0, w[2] / h], d: rec, qa: q, l: [cx, cz] };
}
