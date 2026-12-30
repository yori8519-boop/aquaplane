// Moteur : de vraies détonations d'échappement rejouées cylindre par cylindre, dans l'ordre d'allumage, puis passées dans des tubes d'échappement simulés.
// Fonctionne dans un AudioWorklet (fil audio séparé) ; la classe Moteur se teste aussi sous Node.
export const MOTEURS = { // angles d'allumage sur 720°, banc de chaque cylindre, longueur des tubes (m), banque, hauteur, caractère
  f6: { ang: [0, 120, 240, 360, 480, 600], banc: [0, 1, 0, 1, 0, 1], tube: [1.05, 1.17], banque: 'v8', ton: 1.12, rauque: .55, grave: .9, adm: .9 },
  v8: { ang: [0, 90, 180, 270, 360, 450, 540, 630], banc: [0, 1, 1, 0, 1, 0, 0, 1], tube: [1.5, 1.72], banque: 'v8', ton: .86, rauque: .8, grave: 1.25, adm: .6 },
  v10: { ang: [0, 54, 144, 198, 288, 342, 432, 486, 576, 630], banc: [0, 1, 0, 1, 0, 1, 0, 1, 0, 1], tube: [.8, .88], banque: 'vif', ton: 1.05, rauque: .6, grave: .7, adm: 1.1 },
  i6: { ang: [0, 120, 240, 360, 480, 600], banc: [0, 0, 0, 1, 1, 1], tube: [1.7, 1.72], banque: 'quatre', ton: 1.2, rauque: .5, grave: 1, adm: .8 },
  i4: { ang: [0, 180, 360, 540], banc: [0, 0, 0, 0], tube: [1.4, 1.4], banque: 'vif', ton: .92, rauque: .5, grave: .8, adm: 1 },
  i4t: { ang: [0, 180, 360, 540], banc: [0, 0, 0, 0], tube: [1.75, 1.75], banque: 'quatre', ton: 1.05, rauque: .75, grave: 1.05, adm: .7 },
  bi: { ang: [0, 270], banc: [0, 1], tube: [.7, .9], banque: 'quatre', ton: 1.35, rauque: 1, grave: 1, adm: .5 },
};
export class Moteur {
  constructor(sr, banque, cfg) { // banque : { x: Float32Array, n: longueur d'un grain, de: nombre, sr }
    this.sr = sr; this.b = banque; this.c = cfg; this.ph = 0; this.k = 0; this.r = 900; this.l = 0; this.V = Array.from({ length: 56 }, () => ({ on: false, p: 0, v: 0, g: 0, a: null, c: null, q: 0, b: 0 })); this.vi = 0; this.va = cfg.ang.map((_, i) => .88 + .24 * ((i * 7.31) % 1)); this.seed = 7; const D = 4096; this.D = D; this.tu = cfg.tube.map((L, i) => ({ d: new Float32Array(D), w: 0, n: Math.min(D - 2, Math.round(2 * L / 520 * sr)), lp: 0, i })); this.n1 = this.n2 = this.lo = this.lo2 = this.hp = this.hx = this.a1 = this.a2 = 0; this.env = 0; this.coupe = 0; this.dc = 0; this.br = 0; this.voix(cfg.ang.length);
  }
  // une voix stable par cylindre et par charge (doux, moyen, fort) : la détonation moyenne recalée, colorée par un grain propre au cylindre
  voix(na) {
    const { b, c } = this, n = b.n, G = this.G = []; for (let L = 0; L < 3; L++) { const a = Math.floor(L * b.de / 3), e = Math.floor((L + 1) * b.de / 3), ref = b.x.subarray((a + e >> 1) * n, ((a + e >> 1) + 1) * n), moy = new Float32Array(n), cal = []; for (let g = a; g < e; g++) { let best = -1e9, bs = 0; for (let s = -90; s <= 90; s += 3) { let q = 0; for (let i = 100; i < 700; i += 2) q += ref[i] * (b.x[g * n + Math.max(0, i + s)] || 0); if (q > best) { best = q; bs = s; } } cal.push(bs); for (let i = 0; i < n; i++) { const j = i + bs; if (j >= 0 && j < n) moy[i] += b.x[g * n + j] / (e - a); } }
      let k = 0, q = 0; for (let i = 0; i < n; i++) { k += moy[i] * moy[i]; q += ref[i] * ref[i]; } const gm = Math.sqrt(q / (k + 1e-9)); for (let y = 0; y < na; y++) { const w = new Float32Array(n), g = a + (y * 5 + 2) % (e - a), s = cal[g - a], pr = .30 + .16 * c.rauque; let m = 0; for (let i = 0; i < n; i++) { const j = i + s; w[i] = moy[i] * gm * (1 - pr) + (j >= 0 && j < n ? b.x[g * n + j] : 0) * pr; m += w[i]; } m /= n; for (let i = 0; i < n; i++) w[i] = (w[i] - m) * Math.min(1, i / 40, (n - i) / 300); G.push(w); } } this.na = na;
  }
  rnd() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }
  // rpm visé, charge 0..1, coupure (changement de rapport, rupteur) 0..1, petarade 0..1
  rendre(out, rpm, charge, coupure = 0, petarade = 0, red = 7000) {
    const { sr, c, b, V, tu } = this, N = out.length, r0 = this.r, l0 = this.l, na = c.ang.length; this.r += (rpm - this.r) * Math.min(1, N / sr * 28); this.l += (charge * (1 - coupure) - this.l) * Math.min(1, N / sr * 34); const x = Math.min(1.1, this.r / red);
    for (let i = 0; i < N; i++) {
      const f = i / N, r = r0 + (this.r - r0) * f, l = l0 + (this.l - l0) * f; this.ph += r / 120 / sr * 720; if (this.ph >= 720) { this.ph -= 720; this.k = 0; }
      while (this.k < na && this.ph >= c.ang[this.k]) { const cy = this.k++, rat = l < .12 && x < .3 && c.rauque > .7 && this.rnd() < .06; if (rat) continue; const v = V[this.vi = (this.vi + 1) % V.length], cl = Math.min(1.999, Math.max(0, .15 + 1.55 * l + .35 * x)), ly = Math.floor(cl); v.on = true; v.p = (this.ph - c.ang[cy]) / 720 * 120 * sr / r * (b.sr / sr); v.a = this.G[ly * na + cy]; v.c = this.G[(ly + 1) * na + cy]; v.q = cl - ly; v.v = b.sr / sr * c.ton * (.92 + .55 * x) * (.998 + this.rnd() * .004); v.g = this.va[cy] * (.96 + this.rnd() * .08) * (.30 + .70 * l) * (petarade > this.rnd() ? 2.6 : 1); v.b = c.banc[cy]; this.env = Math.max(this.env, .35 + .65 * l); }
      let e0 = 0, e1 = 0; for (const v of V) { if (!v.on) continue; const j = v.p | 0; if (j >= b.n - 2) { v.on = false; continue; } const q = v.p - j, A = v.a, B = v.c, s = ((A[j] * (1 - q) + A[j + 1] * q) * (1 - v.q) + (B[j] * (1 - q) + B[j + 1] * q) * v.q) * v.g; v.p += v.v; v.b ? e1 += s : e0 += s; }
      // souffle des gaz, modulé par chaque détonation
      const w = this.rnd() * 2 - 1; this.env *= 1 - 260 / sr; this.n1 += (w - this.n1) * .42; this.n2 += (this.n1 - this.n2) * .06; const souffle = (this.n1 - this.n2) * this.env * (.022 + .07 * l) * (.4 + x);
      // tubes : aller-retour de l'onde de pression, amorti aux aigus
      let y = 0; for (let t = 0; t < 2; t++) { const T = tu[t], e = (t ? e1 : e0) + souffle * .5, d = T.d[(T.w - T.n + this.D) & 4095]; T.lp += (d - T.lp) * .46; const s = e - T.lp * (.50 + .14 * l); T.d[T.w] = s; T.w = (T.w + 1) & 4095; y += s * (t ? .92 : 1); }
      // caractère : saturation de l'échappement, grave du silencieux, admission
      const dr = 1.1 + c.rauque * (2.2 * l + 1.4 * x); y = Math.tanh(y * dr) / (.55 + .45 * dr); this.lo += (y - this.lo) * .018; this.lo2 += (this.lo - this.lo2) * .03; const fa = 2 * Math.sin(Math.PI * Math.min(.16, (260 + 620 * x) / sr)); this.a1 += fa * this.a2; const ah = (e0 + e1 + souffle * 2) - this.a1 - .32 * this.a2; this.a2 += fa * ah; let o = y * .72 + (this.lo - this.lo2) * 1.5 * c.grave + this.a2 * .42 * c.adm * l * (.5 + x);
      const cut = .16 + .42 * l + .22 * x; this.br += (o - this.br) * Math.min(.96, cut); o = this.br; this.dc += (o - this.dc) * .0015; o -= this.dc; out[i] = Math.tanh(o * .95) * .8;
    }
    return out;
  }
}
if (typeof AudioWorkletProcessor !== 'undefined') registerProcessor('moteur', class extends AudioWorkletProcessor {
  constructor(o) { super(); const p = o.processorOptions; this.m = new Moteur(sampleRate, p.banque, p.cfg); this.red = p.red; this.S = { rpm: 900, charge: 0, coupure: 0, petarade: 0 }; this.port.onmessage = e => { if (e.data === 'stop') this.fin = true; else Object.assign(this.S, e.data); }; }
  process(_, out) { const S = this.S; this.m.rendre(out[0][0], S.rpm, S.charge, S.coupure, S.petarade, this.red); return !this.fin; }
});
