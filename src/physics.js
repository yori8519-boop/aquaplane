// Simulation de véhicule : corps rigide 6 axes, 4 suspensions, pneus à glissement combiné,
// moteur + boîte, transmission, aéro. Aucune dépendance : testable sous Node.
// Repère voiture : +X gauche, +Y haut, +Z avant.

export const V = {
  rot(q, x, y, z) { // vecteur local -> monde
    const [a, b, c, w] = q, tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x);
    return [x + w * tx + b * tz - c * ty, y + w * ty + c * tx - a * tz, z + w * tz + a * ty - b * tx];
  },
  inv(q, x, y, z) { return V.rot([-q[0], -q[1], -q[2], q[3]], x, y, z); },
};
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const mix = (a, b, t) => a + (b - a) * t;

// Courbe de pneu : linéaire, pic à rho = 1, puis perte d'adhérence progressive.
const PEAK = .13; // angle de dérive au pic d'adhérence (rad)
const ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const CS = 1.4, BS = Math.tan(Math.PI / 2 / CS);
const grip = r => Math.sin(CS * Math.atan(BS * r));

export class Vehicle {
  constructor(spec, wheels) {
    this.spec = spec;
    this.pos = [0, 0, 0]; this.q = [0, 0, 0, 1]; this.v = [0, 0, 0]; this.w = [0, 0, 0];
    this.input = { throttle: 0, brake: 0, steer: 0, hand: 0 };
    this.assist = { abs: true, slip: .1, esc: .6, mu: 1.05 };
    this.gear = 1; this.rpm = spec.idle; this.shiftT = 0; this.auto = true; this.steer = 0;
    this.damage = { total: 0, engine: 0, steer: 0, hits: [] }; this.sport = false; this.nitro = 1; this.boost = 1; this.hold = 0; this.touch = 0;
    this.m = spec.mass; const m = spec.mass, L = 4.4, W = 1.8, H = 1.25;
    this.I = [m * (L * L + H * H) / 12 * 1.05, m * (L * L + W * W) / 12 * 1.02, m * (W * W + H * H) / 12 * 1.25];
    this.h = spec.cg; // hauteur du centre de gravité
    const zf = wheels[0].p[2], zr = wheels[2].p[2], wb = zf - zr;
    // le CG est décalé pour respecter la répartition des masses réelle
    this.zc = zr + wb * spec.front;
    const sag = 9.81 / Math.pow(2 * Math.PI * spec.freq, 2);
    this.wheels = wheels.map((w, i) => {
      const front = i < 2, load = m * (front ? spec.front : 1 - spec.front) / 2, k = load * Math.pow(2 * Math.PI * spec.freq, 2);
      return { i, front, x: w.p[0], y: w.p[1] - this.h, z: w.p[2] - this.zc, r: w.r, k, c: 2 * .38 * Math.sqrt(k * load), sag, load,
        arb: k * (front ? .55 : .4), x0: sag, comp: sag, om: 0, spin: 0, steer: 0, Fz: 0, kap: 0, alp: 0, slip: 0, slide: 0, ground: false, surf: null, I: 1.1 + spec.mass / 4000 };
    });
    this.maxComp = .16 + sag; this.acc = [0, 0, 0]; this.time = 0; this.air = 0;
  }
  place(x, y, z, yaw, speed = 0) {
    this.pos = [x, y + this.h, z]; this.q = [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)];
    this.v = [Math.sin(yaw) * speed, 0, Math.cos(yaw) * speed]; this.w = [0, 0, 0];
    for (const w of this.wheels) { w.om = speed / w.r; w.comp = w.sag; } this.gear = 1; this.steer = 0;
    if (speed > 5) for (let g = 1; g <= this.spec.gears.length; g++) { this.gear = g; if (this.wheelRpm(speed) < this.spec.red * .75) break; }
  }
  get speed() { return Math.hypot(...this.v); }
  get fwd() { return V.rot(this.q, 0, 0, 1); }
  ratio(g = this.gear) { return g < 0 ? -this.spec.gears[0] * this.spec.final * .95 : g === 0 ? 0 : this.spec.gears[g - 1] * this.spec.final; }
  wheelRpm(v) { return v / this.wheels[2].r * Math.abs(this.ratio()) * 9.549; }
  torque(rpm) { // Nm au vilebrequin (ou moteur électrique)
    const s = this.spec; if (s.ev) return Math.min(s.nm, s.kw * 9549 / Math.max(rpm, 1));
    const c = s.curve, x = rpm / s.red * (c.length - 1), i = clamp(Math.floor(x), 0, c.length - 2);
    return rpm > s.red * 1.02 ? 0 : s.nm * mix(c[i], c[i + 1], clamp(x - i, 0, 1));
  }
  velAt(rx, ry, rz) { const [a, b, c] = this.w; return [this.v[0] + b * rz - c * ry, this.v[1] + c * rx - a * rz, this.v[2] + a * ry - b * rx]; }
  impulse(rx, ry, rz, jx, jy, jz) {
    const im = 1 / this.m; this.v[0] += jx * im; this.v[1] += jy * im; this.v[2] += jz * im;
    const t = V.inv(this.q, ry * jz - rz * jy, rz * jx - rx * jz, rx * jy - ry * jx);
    const d = V.rot(this.q, t[0] / this.I[0], t[1] / this.I[1], t[2] / this.I[2]); this.w[0] += d[0]; this.w[1] += d[1]; this.w[2] += d[2];
  }
  invMassAt(rx, ry, rz, nx, ny, nz) {
    const t = V.inv(this.q, ry * nz - rz * ny, rz * nx - rx * nz, rx * ny - ry * nx);
    return 1 / this.m + t[0] * t[0] / this.I[0] + t[1] * t[1] / this.I[1] + t[2] * t[2] / this.I[2];
  }
  // Contact ponctuel (point monde, normale sortante, enfoncement). Renvoie la vitesse d'impact.
  contact(p, n, depth, { e = .15, mu = .35, va = null, push = .6, im = 0, jmax = 1e9 } = {}) {
    const r = [p[0] - this.pos[0], p[1] - this.pos[1], p[2] - this.pos[2]], v = this.velAt(...r);
    if (va) { v[0] -= va[0]; v[1] -= va[1]; v[2] -= va[2]; }
    const vn = v[0] * n[0] + v[1] * n[1] + v[2] * n[2];
    if (im || va) this.touch = .3; for (let i = 0; i < 3; i++) this.pos[i] += n[i] * depth * push;
    if (vn >= 0) return 0;
    const j = Math.min(jmax, -(1 + e) * vn / (this.invMassAt(...r, ...n) + im)); const t = [v[0] - vn * n[0], v[1] - vn * n[1], v[2] - vn * n[2]], tl = Math.hypot(...t) || 1;
    const jt = Math.min(mu * j, tl / this.invMassAt(...r, t[0] / tl, t[1] / tl, t[2] / tl)) / tl;
    this.impulse(...r, n[0] * j - t[0] * jt, n[1] * j - t[1] * jt, n[2] * j - t[2] * jt);
    return -vn;
  }
  hit(speed, worldPoint) { // dégâts : seulement en mode réaliste
    if (speed < 2.5) return 0; const d = Math.min(.6, Math.pow((speed - 2.5) / 24, 1.35)); const D = this.damage; D.total = Math.min(1, D.total + d);
    const l = V.inv(this.q, worldPoint[0] - this.pos[0], worldPoint[1] - this.pos[1], worldPoint[2] - this.pos[2]);
    const eng = this.spec.rearEngine ? l[2] < -.8 : l[2] > .8; if (eng) D.engine = Math.min(1, D.engine + d * 1.1); if (Math.abs(l[2]) > .6) D.steer = clamp(D.steer + (l[0] > 0 ? 1 : -1) * d * .05, -.06, .06);
    return d;
  }
  step(dt, surface) {
    const n = Math.max(1, Math.ceil(dt / .0034)), h = dt / n; const v0 = this.v.slice();
    for (let i = 0; i < n; i++) this.sub(h, surface);
    for (let i = 0; i < 3; i++) this.acc[i] = mix(this.acc[i], (this.v[i] - v0[i]) / dt, Math.min(1, dt * 12)); this.time += dt;
  }
  sub(dt, surface) {
    const s = this.spec, I = this.input, q = this.q, f = this.fwd, vf = this.v[0] * f[0] + this.v[1] * f[1] + this.v[2] * f[2], sp = Math.abs(vf);
    // Direction. À l'arrêt et au pas : braquage mécanique complet. En roulant : volant à fond = angle qui donne
    // le maximum d'adhérence aux pneus avant, mesuré depuis leur trajectoire réelle. Ni volant mou, ni pneus qui raclent.
    const lv = V.inv(q, ...this.v), yaw = V.inv(q, ...this.w)[1], fw = this.wheels[0], rw = this.wheels[2], den = Math.max(sp, 3), as = this.assist, moving = vf > 0 ? 1 : 0;
    const bf = Math.atan2(lv[0] + yaw * fw.z, den) * moving, br0 = Math.atan2(lv[0] + yaw * rw.z, den) * moving, beta = Math.atan2(lv[0], den) * moving; this.beta = beta;
    const soft = fw.surf?.soft || 1, peak = PEAK * soft * 1.05, u = I.steer, au = Math.abs(u), k = ss(3, 11, sp) * moving, slip = ss(.05, .16, Math.abs(br0));
    this.free = I.hand > .1 ? .9 : Math.max(0, (this.free || 0) - dt); const esc = as.esc * (this.free > 0 ? .2 : 1) * (this.sport ? .75 : 1);
    const grp = u * peak + bf * mix(.25 + .7 * slip * (.35 + .65 * as.esc), 1, au); let target = mix(u * s.lock, grp, k);
    target = clamp(target, -s.lock, s.lock) + this.damage.steer; const rate = 5.5 * dt; this.steer += clamp(target - this.steer, -rate, rate);
    const wb = this.wheels[0].z - this.wheels[2].z;
    // moteur et boîte
    const drv = this.wheels.filter(w => w.front ? s.split > 0 : s.split < 1); const om = drv.reduce((a, w) => a + w.om * (drv.length === 4 ? (w.front ? s.split : 1 - s.split) : 1) / 2, 0);
    let G = this.ratio(), thr = this.sport ? Math.pow(I.throttle, .7) : I.throttle; if (this.shiftT > 0) { this.shiftT -= dt; if (!s.ev) thr *= .05; }
    const wr = Math.abs(om * G) * 9.549; let rpm = wr; if (!s.ev && this.gear !== 0) { const launch = mix(s.idle, s.red * .52, thr); if (rpm < launch) rpm = mix(rpm, launch, clamp(1 - sp / 14, 0, 1) * .9 + .0); rpm = Math.max(rpm, s.idle); }
    this.rpm += (rpm - this.rpm) * Math.min(1, dt * (s.ev ? 40 : 14));
    let T = 0; const er = Math.max(this.rpm * .3 + rpm * .7, 1); if (G) { T = this.torque(er) * thr * (1 - this.damage.engine * .75) * this.boost * (this.sport ? 1.08 : 1); /* frein moteur : toujours opposé à la rotation, nul à l'arrêt */ const dir = Math.sign(om * G) * clamp(Math.abs(om) / 2, 0, 1); T -= dir * (1 - thr) * (s.ev ? Math.min(s.nm * .12, sp * 40) : s.nm * .11 * clamp(wr / s.red * 1.6, 0, 1)); }
    if (wr > s.red * 1.03) T = Math.min(T, -s.nm * .15);
    // antipatinage : le couple est borné par ce que les pneus moteurs peuvent réellement passer au sol
    const slipT = as.slip * (this.sport ? 1.5 : 1); let sl = 0, cap = 1e9; for (const w of drv) if (w.front || !I.hand) sl = Math.max(sl, Math.abs(w.kap) / (w.surf?.soft || 1));
    if (T > 0) { for (const fr of [true, false]) { const share = fr ? s.split : 1 - s.split; if (share <= 0) continue; let c = 0; for (const w of drv) if (w.front === fr) { const b = Math.min(.92, Math.abs(w.alp) / (PEAK * (w.surf?.soft || 1))); c += (w.D || w.load * 9.81 * s.mu * .6) * Math.sqrt(1 - b * b) * w.r; } cap = Math.min(cap, c / share); }
      cap *= 1.04 - .95 * clamp((sl - slipT * .55) / slipT, 0, 1); T = Math.min(T, Math.max(cap / Math.abs(G * s.eff), s.nm * .03)); }
    const axT = T * G * s.eff;
    if (this.auto && this.shiftT <= 0) this.autoShift(wr, vf, 0);
    // forces sur chaque roue
    let F = [0, -9.81 * this.m, 0], M = [0, 0, 0]; const up = V.rot(q, 0, 1, 0), lf = V.rot(q, 1, 0, 0); this.ground = 0;
    for (const w of this.wheels) {
      const c = V.rot(q, w.x, w.y, w.z), hx = this.pos[0] + c[0], hy = this.pos[1] + c[1], hz = this.pos[2] + c[2];
      const g = surface(hx, hz, w); w.surf = g; const gap = (hy - g.h) * g.n[1] - w.r; w._raw = clamp(w.sag - gap, 0, this.maxComp); w._over = Math.max(0, w.sag - gap - this.maxComp); w.c3 = c;
    }
    for (const w of this.wheels) {
      const o = this.wheels[w.i ^ 1], g = w.surf, x = w._raw, vx = clamp((x - w.comp) / dt, -6, 6); w.comp = x;
      let Fz = 0; if (x > 0) Fz = Math.max(0, w.k * x + w.c * (vx > 0 ? 1 : 1.35) * vx + w.arb * (x - o._raw) + w._over * w.k * 14);
      Fz = Math.min(Fz, this.m * 40); w.Fz = Fz; w.ground = x > 0; if (w.ground) this.ground++;
      // Ackermann
      let st = 0; if (w.front) { const a = this.steer; if (Math.abs(a) > .002) { const R = wb / Math.tan(a); st = Math.atan(wb / (R - w.x)); } } w.steer = st;
      const cr = [w.c3[0], w.c3[1] - w.r, w.c3[2]], vc = this.velAt(...cr), n = g.n;
      const cs = Math.cos(st), sn = Math.sin(st); let fx = f[0] * cs + lf[0] * sn, fy = f[1] * cs + lf[1] * sn, fz = f[2] * cs + lf[2] * sn;
      const dn = fx * n[0] + fy * n[1] + fz * n[2]; fx -= n[0] * dn; fy -= n[1] * dn; fz -= n[2] * dn; const l = Math.hypot(fx, fy, fz) || 1; fx /= l; fy /= l; fz /= l;
      const sx = n[1] * fz - n[2] * fy, sy = n[2] * fx - n[0] * fz, sz = n[0] * fy - n[1] * fx; // gauche
      const vl = vc[0] * fx + vc[1] * fy + vc[2] * fz, vs = vc[0] * sx + vc[1] * sy + vc[2] * sz, av = Math.abs(vl);
      // aquaplanage : au-delà d'une vitesse critique, l'eau porte le pneu
      const aq = g.water > 0 ? clamp((av - 28) / 40, 0, 1) * g.water * .28 : 0;
      const loadS = 1 - .12 * clamp(Fz / w.load - 1, -1, 1.6), mu = s.mu * g.mu * loadS * (1 - aq) * as.mu * (w.front ? 1 : 1.07); w.aq = aq; const cas = w.casse || 0;
      const kp = .095 * g.soft, ap = PEAK * g.soft, dv = Math.max(av, 3.2); const kap = (w.om * w.r - vl) / dv, alp = Math.atan2(vs, Math.max(av, 1.2)); w.kap = kap; w.alp = alp;
      const a = kap / kp, b = -alp / ap, rho = Math.hypot(a, b); w.slip = rho; const D = mu * Fz * (1 - .45 * cas); w.D = D; let Fl = 0, Fs = 0; if (rho > 1e-4) { const m = D * grip(rho) / rho; Fl = m * a; Fs = m * b; }
      const lim = this.m * .25 * Math.abs(vs) / dt * .45; Fs = clamp(Fs, -lim, lim);
      let colle = false; if (av < .6 && I.brake > .05 || (av < .4 && thr < .02)) { const li = this.m * .25 * av / dt * .4; Fl = clamp(-Math.sign(vl) * Math.min(li, D * .9), -D, D); colle = thr < .02; }
      w.slide = w.ground ? Math.hypot(w.om * w.r - vl, vs) * clamp(rho - .85, 0, 1) : 0; w.vl = vl; w.vs = vs;
      // couple sur la roue
      let Td = 0; if (w.front ? s.split > 0 : s.split < 1) { Td = axT * (w.front ? s.split : 1 - s.split) / 2; const lk = s.lsd * this.m * .16; Td += clamp((o.om - w.om) * lk, -this.m * .5, this.m * .5); }
      const cap = Math.sign(w.om) || 1; let Tb = I.brake * s.brake * (w.front ? .62 : .38) * this.m * 9.81 * w.r / 2 * 1.35; if (this.assist.abs && av > 3 && kap < -.13) Tb *= clamp(1 - (-kap - .13) * 9, .08, 1);
      if (!w.front && I.hand) Tb += I.hand * this.m * 9.81 * w.r * .55;
      const roll = (g.roll + .000004 * av * av + cas * .22) * Fz * w.r; const K = D * BS * CS / kp / dv * w.r * w.r / w.I * (rho > 1 ? .2 : 1);
      let no = w.om + dt * (Td - Fl * w.r) / w.I / (1 + dt * K); const br = (Tb + roll) / w.I * dt; no = Math.abs(no) < br && Tb > 1 ? 0 : no - Math.sign(no) * Math.min(Math.abs(no), br * (Tb > 1 ? 1 : .0)); if (colle) no = vl / w.r + (w.om - vl / w.r) * Math.exp(-dt * 25); /* pneu collé au sol : la force qui retient la voiture ne doit pas lancer la roue */ w.om = no; w.spin += no * dt;
      const Frr = -Math.sign(vl) * Math.min(Math.abs(vl) * this.m * .25 / dt, (g.roll + .000004 * av * av + cas * .22) * Fz + (g.water > 0 ? g.water * av * av * .22 : 0));
      const FX = n[0] * Fz + fx * (Fl + Frr) + sx * Fs, FY = n[1] * Fz + fy * (Fl + Frr) + sy * Fs, FZ = n[2] * Fz + fz * (Fl + Frr) + sz * Fs;
      F[0] += FX; F[1] += FY; F[2] += FZ; const ry = cr[1] * .92; M[0] += ry * FZ - cr[2] * FY; M[1] += cr[2] * FX - cr[0] * FZ; M[2] += cr[0] * FY - ry * FX;
    }
    // maintien de trajectoire : ramène le lacet vers celui demandé au volant, dans la limite de l'adhérence disponible
    if (this.ground > 2 && sp > 5 && vf > 0) { const mu = this.wheels.reduce((a, w) => a + (w.D || 0), 0) / (this.m * 9.81), lim = mu * 9.81 / sp, wt = clamp(vf * Math.tan(this.steer) / wb, -lim, lim); let e = yaw - wt; if (yaw * wt > 0 && Math.abs(yaw) < Math.abs(wt)) e *= .35;
      const over = Math.sign(beta) * Math.max(0, Math.abs(beta) - (as.esc > .6 ? .07 : .16)); const t = clamp(-e * 5 + over * 26, -9, 9) * esc * this.I[1], mx = mu * this.m * 9.81 * wb * .32, Y = clamp(t, -mx, mx) * ss(5, 11, sp); M[0] += up[0] * Y; M[1] += up[1] * Y; M[2] += up[2] * Y; }
    // aérodynamique
    const v = this.speed, dq = .6 * v * s.cda; F[0] -= this.v[0] * dq; F[1] -= this.v[1] * dq; F[2] -= this.v[2] * dq; const df = .6 * s.cla * vf * vf; F[0] -= up[0] * df; F[1] -= up[1] * df; F[2] -= up[2] * df;
    { const a = V.rot(q, 0, 0, -.12); M[0] += -(a[1] * up[2] - a[2] * up[1]) * df; M[2] += -(a[0] * up[1] - a[1] * up[0]) * df; }
    // turbo de l'Ami : réserve limitée, poussée dans l'axe et nez qui se lève
    const push = s.turbo && this.sport && I.throttle > .3 && this.nitro > 0 && this.gear > 0; this.burning = push; if (push) { const P = this.m * 8.5 * (this.ground ? 1 : .6); for (let i = 0; i < 3; i++) F[i] += f[i] * P; const k = P * (this.ground ? .2 : .02) * (sp < 45 ? 1 : 0); for (let i = 0; i < 3; i++) M[i] -= lf[i] * k; this.nitro = Math.max(0, this.nitro - dt / 4.5); if (!this.nitro) this.sport = false; } else if (s.turbo) this.nitro = Math.min(1, this.nitro + dt / 9);
    for (let i = 0; i < 3; i++) this.v[i] += F[i] / this.m * dt;
    const t = V.inv(q, ...M), wl = V.inv(q, ...this.w), J = this.I;
    wl[0] += (t[0] - (J[2] - J[1]) * wl[1] * wl[2]) / J[0] * dt; wl[1] += (t[1] - (J[0] - J[2]) * wl[2] * wl[0]) / J[1] * dt; wl[2] += (t[2] - (J[1] - J[0]) * wl[0] * wl[1]) / J[2] * dt;
    const dmp = this.ground ? .12 : .25; for (let i = 0; i < 3; i++) wl[i] *= 1 - dmp * dt; this.w = V.rot(q, ...wl);
    // à l'arrêt, un pneu ne glisse pas : la voiture reste où elle est tant que personne ne la pousse
    this.touch = Math.max(0, this.touch - dt); const quiet = this.ground > 2 && I.throttle < .02 && !I.rev && this.touch <= 0 && Math.hypot(this.v[0], this.v[2]) < .45 && (fw.surf?.n[1] || 1) > .86; this.hold = quiet ? this.hold + dt : 0;
    if (quiet) { const e = this.hold > .18 ? 0 : Math.exp(-dt * 16); this.v[0] *= e; this.v[2] *= e; this.w[1] *= e; for (const w of this.wheels) w.om *= e; }
    for (let i = 0; i < 3; i++) this.pos[i] += this.v[i] * dt;
    const [a, b, c] = this.w, e = dt / 2, [x, y, z, w] = q; const Q = [x + e * (a * w + b * z - c * y), y + e * (b * w + c * x - a * z), z + e * (c * w + a * y - b * x), w - e * (a * x + b * y + c * z)], l = Math.hypot(...Q); this.q = Q.map(k => k / l);
    this.air = this.ground ? 0 : this.air + dt;
  }
  shift(d) { const n = clamp(this.gear + d, -1, this.spec.gears.length); if (n !== this.gear && this.shiftT <= 0) { this.gear = n; this.shiftT = this.spec.shift * (this.sport ? .5 : 1); this.shifted = d; } }
  autoShift(wr, vf, sl) {
    const s = this.spec, I = this.input; if (this.gear < 0) { if (I.throttle > .1 && !I.rev) { this.gear = 1; } return; }
    if (I.rev && vf < 1.5) { this.gear = -1; return; } if (s.ev || this.gear < 1) { if (this.gear < 1) this.gear = 1; return; }
    const vr = Math.abs(vf) / this.wheels[2].r * 9.549, up = mix(this.sport ? .78 : .5, .97, clamp(I.throttle * 1.1, 0, 1)) * s.red; const now = this.time; if (now - (this.lastShift || 0) < .45) return;
    if (vr * this.ratio() > up && this.gear < s.gears.length && !(sl > .5)) { this.shift(1); this.lastShift = now; }
    else if (this.gear > 1) { const lo = vr * this.ratio(this.gear - 1); if (lo < mix(this.sport ? .62 : .42, this.sport ? .88 : .8, I.throttle) * s.red || (I.brake > .3 && lo < .82 * s.red)) { this.shift(-1); this.lastShift = now; } }
  }
}
