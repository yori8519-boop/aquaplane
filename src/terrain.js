// Terrain, route et lointain. Hauteurs lues dans une texture par le vertex shader : une seule grille instanciée.
import * as THREE from '../vendor/three.module.js';
import { NOISE } from './map.js';

export const U = { // uniformes partagés par tous les matériaux du décor
  uTime: { value: 0 }, uWet: { value: 0 }, uPuddle: { value: 0 }, uRain: { value: 0 }, uSnow: { value: 0 }, uFogCol: { value: new THREE.Color() }, uFogSun: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uFogD: { value: .00022 }, uFogH: { value: .004 },
  uNoise: { value: null }, uPrev: { value: null }, uPrevDepth: { value: null }, uPrevVP: { value: new THREE.Matrix4() }, uPrevInv: { value: new THREE.Matrix4() }, uSSR: { value: 1 }, uCube: { value: null }, uCam: { value: new THREE.Vector3() }, uNF: { value: new THREE.Vector2(.1, 1e4) },
  uHead: { value: 0 }, uHeadPos: { value: new THREE.Vector3() }, uHeadDir: { value: new THREE.Vector3(0, 0, 1) }, uTrack: { value: null }, uTrackBox: { value: new THREE.Vector4(0, 0, 1, 0) }, uEnvI: { value: 1 }, uFlash: { value: 0 }, uTail: { value: 0 }, uShT: { value: null }, uShS: { value: 1 }, uPCar: { value: new THREE.Matrix4() }, uCubeP: { value: new THREE.Vector4(0, 0, 0, 0) }, uPl: { value: null }, uPlM: { value: new THREE.Matrix4() }, uPlP: { value: new THREE.Vector4(0, 1, 0, 0) }, uPlOn: { value: 0 },
};
export const FOG = /* glsl */`
uniform vec3 uFogCol, uFogSun, uSunDir; uniform float uFogD, uFogH, uFlash;
vec3 fogIt(vec3 c, vec3 wp, vec3 cam) { vec3 d = wp - cam; float l = length(d); d /= max(l, .001);
  float dy = d.y * l; float k = abs(dy) > .01 ? (1. - exp(-uFogH * dy)) / (uFogH * dy) : 1.; float f = 1. - exp(-uFogD * l * clamp(k, .15, 3.));
  float s = pow(max(dot(d, uSunDir), 0.), 6.); return mix(c, mix(uFogCol, uFogSun, s) * (1. + uFlash * 1.5), clamp(f, 0., 1.)); }`;
// Phares : éclairage analytique, bien moins cher qu'un projecteur three.js avec ombre.
export const HEAD = /* glsl */`
uniform float uHead, uTail; uniform vec3 uHeadPos, uHeadDir;
vec3 headlight(vec3 wp, vec3 n) { vec3 d = wp - uHeadPos; float l = length(d); d /= l; vec3 r = normalize(cross(uHeadDir, vec3(0, 1, 0))); float x = dot(d, r), y = dot(d, cross(r, uHeadDir)), z = dot(d, uHeadDir);
  vec3 o = vec3(0.); if (uHead > 0. && z > 0.) { float b = exp(-x * x * 5.) * smoothstep(.09, -.03, y) * smoothstep(-.6, -.05, y) + .35 * exp(-(x * x * 24. + y * y * 60.)); o += vec3(1., .93, .8) * uHead * b * 1500. / (45. + l * l) * (.25 + .75 * max(dot(n, -d), 0.)) * smoothstep(320., 80., l); }
  if (uTail > 0. && z < 0.) o += vec3(1., .03, .015) * uTail * 5. / (1.5 + l * l) * max(-z, 0.) * (.3 + .7 * max(dot(n, -d), 0.)); return o; }`;

export const SSS = /* glsl */`
vec3 neigeSSS(vec3 n, vec3 v, vec3 l, vec3 sol, float creux) { float nl = dot(n, l), w = max(0., (nl + .55) / 1.55), d = max(nl, 0.); vec3 enveloppe = max(w * w - d, 0.) * vec3(.50, .70, 1.); float dos = pow(max(dot(v, -normalize(l + n * .45)), 0.), 3.) * (.35 + .65 * creux); return sol * .3183 * (enveloppe * .62 + dos * vec3(.62, .80, 1.) * .42); }`;
export const HD = []; const tex = (l, u, srgb, aniso = 12) => { const t = l.load(u); HD.push(t); t.nom = u.split('/').pop(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
export const hook = (m, fn, key) => { m.onBeforeCompile = s => { Object.assign(s.uniforms, U); fn(s); }; m.customProgramCacheKey = () => key; return m; };

const G = 64; // cellules par côté d'un bloc
export class Terrain {
  constructor(map, renderer, texs) {
    this.map = map; this.group = new THREE.Group(); const { N, S, H } = map;
    U.uNoise.value ||= (() => { const d = new Uint8Array(256 * 256); NOISE.forEach((v, i) => d[i] = v * 255); const t = new THREE.DataTexture(d, 256, 256, THREE.RedFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; })();
    const ht = this.ht = new THREE.DataTexture(H, N, N, THREE.RedFormat, THREE.FloatType); ht.minFilter = ht.magFilter = THREE.NearestFilter; ht.needsUpdate = true;
    this.normales(); const nt = this.nt;
        const un = this.un = { uH: { value: ht }, uN: { value: nt }, uPhoto: { value: null }, uS: { value: S }, uNn: { value: N }, uGd: { value: texs.grassD }, uGn: { value: texs.grassN }, uRd: { value: texs.rockD }, uRn: { value: texs.rockN }, uSd: { value: texs.gravelD }, uWd: { value: texs.snowD }, uWn: { value: texs.snowN }, uForest: { value: map.id === 'galibier' ? 0 : 1 }, uTrou: { value: -1 }, uPx: { value: 1 / 4096 } };
    U.uShT.value = nt; U.uShS.value = S; this.mat = this.makeMat(un); this.build(); this.buildRoad(texs); this.buildFar(texs);
  }
  normales() { const { N, H } = this.map, map = this.map; const nm = this.nm = new Uint8Array(N * N * 4), c2 = 2 * map.cell; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const k = y * N + x, a = -(H[k + (x < N - 1 ? 1 : 0)] - H[k - (x ? 1 : 0)]) / c2, b = -(H[k + (y < N - 1 ? N : 0)] - H[k - (y ? N : 0)]) / c2, l = 1 / Math.sqrt(a * a + b * b + 1); nm[k * 4] = (a * l * .5 + .5) * 255; nm[k * 4 + 1] = (b * l * .5 + .5) * 255; nm[k * 4 + 2] = 255; nm[k * 4 + 3] = 255; } const nt = this.nt = new THREE.DataTexture(nm, N, N, THREE.RGBAFormat); nt.minFilter = THREE.LinearMipmapLinearFilter; nt.magFilter = THREE.LinearFilter; nt.generateMipmaps = true; nt.anisotropy = 4; }
  // ombre du relief pour une direction de soleil donnée
  bakeShadow(sun) {
    this.loin?.bakeShadow(sun); const { N, cell, H } = this.map, nm = this.nm, st = this.trou ? 4 : 2, M = N / st, sh = new Float32Array(M * M).fill(1), hl = Math.hypot(sun.x, sun.z) || 1e-3, dx = sun.x / hl, dz = sun.z / hl, tan = sun.y / hl;
    if (tan < 4) for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) { let h0 = H[y * st * N + x * st] + .6, o = 1, d = 3; for (let i = 0; i < 34; i++) { const u = x * st + dx * d, v = y * st + dz * d; if (u < 0 || v < 0 || u >= N || v >= N) break; const e = H[(v | 0) * N + (u | 0)] - h0 - tan * d * cell; if (e > 0) { o = 0; break; } o = Math.min(o, -e / (d * cell) * 28); d *= 1.17; } sh[y * M + x] = o; }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = Math.min(M - 1.001, x / st), v = Math.min(M - 1.001, y / st), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * M + i, r = i < M - 1 ? 1 : 0, s = j < M - 1 ? M : 0; nm[(y * N + x) * 4 + 2] = 255 * ((sh[k] * (1 - a) + sh[k + r] * a) * (1 - b) + (sh[k + s] * (1 - a) + sh[k + s + r] * a) * b); }
    this.nt.needsUpdate = true;
  }
  // azimut du soleil qui éclaire le plus de route
  bestAz(id) { this.azc ||= {}; if (this.azc[id] != null) return this.azc[id]; const m = this.map, tan = id === 'sec' ? .99 : .538; let b = 0, bs = -1; for (let a = 0; a < 6.28; a += .2618) { let n = 0; const dx = Math.cos(a), dz = Math.sin(a); for (let i = 0; i < m.n; i += 45) { const x = m.road[i * 4], y = m.road[i * 4 + 1] + 1, z = m.road[i * 4 + 2]; let ok = 1; for (let d = 12; d < 2600 && ok; d *= 1.2) if (m.height(x + dx * d, z + dz * d) - y > d * tan) ok = 0; n += ok; } if (n > bs) { bs = n; b = a; } } return this.azc[id] = b; }
  shadowAt(x, z) { const { N, S, cell } = this.map, i = Math.max(0, Math.min(N - 1, Math.floor((x + S / 2) / cell))), j = Math.max(0, Math.min(N - 1, Math.floor((z + S / 2) / cell))); return this.nm[(j * N + i) * 4 + 2] / 255; }
  makeMat(un) {
    const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
    return hook(m, s => {
      Object.assign(s.uniforms, un);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        attribute vec3 aT; uniform sampler2D uH; uniform float uS, uNn; varying vec3 vW; varying vec2 vU; varying vec3 vNN;`)
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0., 1., 0.);')
        .replace('#include <begin_vertex>', `vec2 g = aT.xy + position.xz * aT.z; g = min(g, vec2(uNn - 1.)); float hh = texelFetch(uH, ivec2(g + .5), 0).r;
          vec3 transformed = vec3((g.x + .5) / uNn * uS - uS * .5, hh - position.y * aT.z * 6., (g.y + .5) / uNn * uS - uS * .5); vW = transformed; vU = (g + .5) / uNn;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vW; varying vec2 vU; uniform sampler2D uN, uPhoto, uGd, uGn, uRd, uRn, uSd, uNoise, uWd, uWn, uTrack; uniform vec4 uTrackBox; uniform float uWet, uSnow, uForest, uTime; vec3 gN; float gSh; float gRough; float gNei = 0., gCr = 0.; uniform float uTrou, uPx; ${FOG}${HEAD}${SSS}
        // deux tirages décalés de la même texture, mélangés par un bruit : la répétition disparaît
        vec3 Wx, Wy; vec4 libre(sampler2D t, vec2 u, vec2 dx, vec2 dy) { float k = textureGrad(uNoise, u * .043, dx * .043, dy * .043).r * 9., f = fract(k), i = floor(k); vec2 a = u + sin(vec2(3.1, 7.7) * i) * 7., b = u + sin(vec2(3.1, 7.7) * (i + 1.)) * 7.; if (f < .26) return textureGrad(t, a, dx, dy); if (f > .74) return textureGrad(t, b, dx, dy); vec4 p = textureGrad(t, a, dx, dy), q = textureGrad(t, b, dx, dy); return mix(p, q, smoothstep(.38, .62, f - .06 * (p.g + p.r - q.g - q.r))); }
        vec4 plat(sampler2D t, float s) { return libre(t, vW.xz * s, Wx.xz * s, Wy.xz * s); }
        void roche(sampler2D t, float s, vec3 w, out vec4 a, out vec4 b, out vec4 c) { a = b = c = vec4(.5, .5, 1., 1.); if (w.x > 0.) a = libre(t, vW.zy * s, Wx.zy * s, Wy.zy * s); if (w.y > 0.) b = libre(t, vW.xz * s, Wx.xz * s, Wy.xz * s); if (w.z > 0.) c = libre(t, vW.xy * s, Wx.xy * s, Wy.xy * s); }
        vec3 lum1(vec3 c, float k) { return c / max(dot(c, vec3(.33)), .02) * .0 + vec3(dot(c, vec3(.33)) / k); }`)
        .replace('#include <map_fragment>', `
        Wx = dFdx(vW); Wy = dFdy(vW); if (max(abs(vW.x), abs(vW.z)) < uTrou) discard; vec4 nd = texture2D(uN, vU); gSh = nd.b; vec3 wn; wn.xz = nd.rg * 2. - 1.; wn.y = sqrt(max(0., 1. - dot(wn.xz, wn.xz))); float dist = distance(vW, cameraPosition); float slope = 1. - wn.y;
        vec3 ph = texture2D(uPhoto, vU).rgb; ph = pow(ph, vec3(1.12)); float lum = dot(ph, vec3(.3, .59, .11)); vec3 ph0 = ph; if (uForest > .5) { ph *= min(1., .2 / max(lum, .01)); lum = min(lum, .2); } // toits et routes de la photo ne bavent pas sur l'herbe
        float n1 = texture2D(uNoise, vW.xz / 61.).r, n2 = texture2D(uNoise, vW.xz / 7.3).r; float green = clamp((ph.g - max(ph.r, ph.b) * .93) * 22., 0., 1.);
        float rock = smoothstep(.25, .42, slope + (n2 - .5) * .12); float grav = (1. - green) * (1. - rock) * smoothstep(.14, .34, lum + (n2 - .5) * .1) * (1. - uForest * .7);
        float nearK = smoothstep(260., 25., dist); vec2 uvg = vW.xz / 2.1; vec4 gd4 = vec4(.115, .115, .115, .9); vec3 gd2 = gd4.rgb; if (rock < .99) { gd4 = plat(uGd, 1. / 2.1); gd2 = plat(uGd, 1. / 13.7).rgb; } vec3 gd = gd4.rgb; vec3 tw = pow(abs(wn), vec3(5.)); tw /= tw.x + tw.y + tw.z; tw = max(tw - .06, 0.); tw /= tw.x + tw.y + tw.z;
        vec4 rx4 = vec4(.2, .2, .2, .9), rA, rB, rC; vec3 rx = rx4.rgb, rx2 = rx, rnx = vec3(0., 0., 1.), rny = rnx, rnz = rnx; if (rock > .01) { roche(uRd, 1. / 7.5, tw, rA, rB, rC); rx4 = rA * tw.x + rB * tw.y + rC * tw.z; rx = rx4.rgb; if (dist < 900.) { roche(uRd, 1. / 31., tw, rA, rB, rC); rx2 = rA.rgb * tw.x + rB.rgb * tw.y + rC.rgb * tw.z; } if (dist < 420.) { roche(uRn, 1. / 7.5, tw, rA, rB, rC); float k = smoothstep(420., 260., dist); rnx = mix(rnx, rA.xyz * 2. - 1., k); rny = mix(rny, rB.xyz * 2. - 1., k); rnz = mix(rnz, rC.xyz * 2. - 1., k); } }
        vec4 sd4 = vec4(.16, .16, .16, .9); if (grav > .01) sd4 = plat(uSd, 1. / 2.7); vec3 sd = sd4.rgb;
        float dl = mix(mix(dot(gd, vec3(.33)) / .115, dot(sd, vec3(.33)) / .16, grav), dot(rx, vec3(.33)) / .2, rock); float dl2 = mix(mix(1., dot(gd2, vec3(.33)) / .115, .6), mix(1., dot(rx2, vec3(.33)) / .2, .35 * smoothstep(900., 120., dist)), rock);
        vec3 col = ph * mix(1., mix(dl, dl * dl2, .5), mix(.35, .92, nearK)) * (.82 + .36 * n1); { float cv = (rnx.z * tw.x + rny.z * tw.y + rnz.z * tw.z) * .5 + .5; col *= mix(1., mix(.42, 1.18, cv), rock * nearK); vec3 rk = vec3(dot(rx, vec3(.33))) * vec3(1.18, 1.1, .98) * 1.25; col = mix(col, rk, rock * (.25 + .4 * nearK)); }
        // relief fin : normales de détail projetées sur la pente
        vec3 dn = texture2D(uGn, uvg).xyz; float aoS = mix(1., mix(dn.z, 1., max(rock, grav)), nearK * .75), rgS = mix(mix(gd4.a, sd4.a, grav), rx4.a, rock); dn = dn * 2. - 1.;
        vec3 pert = mix(vec3(dn.x, 0., -dn.y) * .8, vec3(0., rnx.y, rnx.x) * 1.7 * tw.x + vec3(rny.x, 0., -rny.y) * tw.y + vec3(rnz.x, rnz.y, 0.) * 1.7 * tw.z, rock) * mix(.25 + .75 * nearK, .05 + .95 * nearK, rock) * (1. - uSnow * .65); gN = normalize(wn + pert * mix(.75, 1.15, rock));
        { float lk = smoothstep(120., 700., dist); if (lk > .01) { vec3 q = vec3(.3, .59, .11); vec2 e = vec2(uPx * 1.2, 0.); float gx = dot(texture2D(uPhoto, vU + e).rgb - texture2D(uPhoto, vU - e).rgb, q), gz = dot(texture2D(uPhoto, vU + e.yx).rgb - texture2D(uPhoto, vU - e.yx).rgb, q); gN = normalize(gN - vec3(gx, 0., gz) * lk * (1.6 + 2.6 * rock) * (1. - uSnow * .5)); col *= 1. + lk * rock * (texture2D(uNoise, vec2(vW.x + vW.z, vW.y * 3.) / 190.).r - .5) * .5; } }
        if (uForest > .5) { vec3 gc = gd * 1.9 * mix(vec3(.60, .92, .34), vec3(.92, .98, .52), n1) * (.75 + .5 * n2); col = mix(col * 1.55, gc, (1. - rock) * (.35 + .4 * nearK) * (1. - smoothstep(.3, .5, lum)));
          float lf = smoothstep(350., 1300., dist); if (lf > .01) { float l0 = dot(ph0, vec3(.3, .59, .11)), bois = smoothstep(.13, .06, l0) * (1. - rock); vec2 h = vec2(texture2D(uNoise, vW.xz / 95.).r, texture2D(uNoise, vW.zx / 80. + .4).r) - .5; col = mix(col, mix(vec3(l0), ph0, 1.25) * vec3(1.08, 1.1, .88) * (1. + bois * (h.x + h.y) * .9), lf); gN = normalize(gN + vec3(h.x, 0., h.y) * bois * lf * 1.1); } } col *= mix(1., .7, uWet * (1. - rock * .3)); col *= aoS; gRough = mix(rgS, rgS * .5, uWet * (.4 + .6 * n2));
        float sn = uSnow * smoothstep(.62, .3, slope + (n2 - .5) * .22 - gN.y * .12 + .1); sn *= smoothstep(-.1, .25, n1 * .5 + .35 - (1. - uSnow));
        if (sn > .01) { // neige photographiée : grain, relief du vent, creux bleutés, traces de roues
          vec4 wd4 = texture2D(uWd, vW.xz / 3.4); vec3 wh = texture2D(uWn, vW.xz / 3.4).xyz, wf = texture2D(uWn, vW.xz / 19. + .3).xyz; float wl = mix(1., dot(wd4.rgb, vec3(.33)) / .62, nearK); float e0 = 1. / 34.; vec2 dr = vec2(texture2D(uNoise, vW.xz * e0 + vec2(.012, 0.)).r, texture2D(uNoise, vW.xz * e0 + vec2(0., .012)).r) - texture2D(uNoise, vW.xz * e0).r;
          float tr = 0.; vec2 tg = vec2(0.), tu = (vW.xz - uTrackBox.xy) / uTrackBox.z + .5; if (all(greaterThan(tu, vec2(.01))) && all(lessThan(tu, vec2(.99)))) { tr = texture2D(uTrack, tu).r; float e = 1. / 1024.; tg = vec2(texture2D(uTrack, tu + vec2(e, 0.)).r - texture2D(uTrack, tu - vec2(e, 0.)).r, texture2D(uTrack, tu + vec2(0., e)).r - texture2D(uTrack, tu - vec2(0., e)).r); }
          vec3 snowC = vec3(.905, .905, .91) * mix(1., wl, .6) * mix(vec3(.80, .87, .97), vec3(1.03), smoothstep(.15, .7, wh.z)) * (.95 + .08 * n2) * (1. - .22 * tr); vec2 sx = (wh.xy * 2. - 1.) * nearK * 1.05 + (wf.xy * 2. - 1.) * .4 * smoothstep(320., 60., dist); vec3 sN = normalize(wn + vec3(sx.x - dr.x * 2.2 + tg.x * 1.3, 0., -sx.y - dr.y * 2.2 + tg.y * 1.3));
          float edge = smoothstep(.15, .75, sn + (dl - 1.) * .35 * nearK * (1. - sn)); col = mix(col, snowC, edge); gRough = mix(gRough, mix(.8, wd4.a, .8), edge); gN = normalize(mix(gN, sN, edge)); gNei = edge * (1. - tr * .5); gCr = 1. - wh.z; }
        float sp = step(.9965, texture2D(uNoise, vW.xz * 1.9).r * .5 + texture2D(uNoise, vW.xz * 3.7 + cameraPosition.xz * .05).r * .5) * sn * nearK; col += sp * 1.5;
        diffuseColor.rgb = col;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;')
        .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize((viewMatrix * vec4(gN, 0.)).xyz); vec3 nonPerturbedNormal = normal;').replace('#include <normal_fragment_maps>', '')
        .replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>
          reflectedLight.directDiffuse *= gSh; reflectedLight.directSpecular *= gSh; reflectedLight.directDiffuse += headlight(vW, gN) * diffuseColor.rgb * .32; if (gNei > .02) reflectedLight.directDiffuse += neigeSSS(gN, normalize(cameraPosition - vW), uSunDir, directionalLights[0].color, gCr) * diffuseColor.rgb * gSh * gNei;`)
        .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.rgb = fogIt(gl_FragColor.rgb, vW, cameraPosition); gl_FragColor.a = 1.;');
    }, 'terrain');
  }
  grid() { // grille + jupe : position.y = 1 sur la jupe
    const n = G + 1, p = [], ix = []; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) p.push(x, 0, y); const id = (x, y) => y * n + x;
    for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) { const a = id(x, y), b = a + 1, c = a + n, d = c + 1; ix.push(a, c, b, b, c, d); }
    const edge = (f) => { let prev = -1, pv = -1; for (let i = 0; i <= G; i++) { const [x, y] = f(i), k = p.length / 3; p.push(x, 1, y); const v = id(x, y); if (i) ix.push(pv, prev, v, v, prev, k, pv, v, prev, v, k, prev); prev = k; pv = v; } };
    edge(i => [i, 0]); edge(i => [i, G]); edge(i => [0, i]); edge(i => [G, i]); const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); return g;
  }
  build() {
    const { N, H, S } = this.map; this.lods = [1, 2, 4, 8, 16].map(st => { const g = this.grid(), max = 420; g.setAttribute('aT', new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.instanceCount = 0; const m = new THREE.Mesh(g, this.mat); m.renderOrder = 2 + Math.log2(st); m.frustumCulled = false; m.receiveShadow = st < 4; this.group.add(m); return { st, g, m }; });
    // quadtree : bornes par nœud
    const box = (x, y, st) => { let lo = 1e9, hi = -1e9; const e = Math.max(1, st >> 1); for (let j = 0; j <= G * st; j += e * 2) for (let i = 0; i <= G * st; i += e * 2) { const h = H[Math.min(N - 1, y + j) * N + Math.min(N - 1, x + i)]; if (h < lo) lo = h; if (h > hi) hi = h; } const k = S / N; return new THREE.Box3(new THREE.Vector3(x * k - S / 2, lo - 4, y * k - S / 2), new THREE.Vector3((x + G * st) * k - S / 2, hi + 2, (y + G * st) * k - S / 2)); };
    const node = (x, y, l) => { const st = 1 << l, n = { x, y, l, b: box(x, y, st), c: null }; if (l) { const h = G * st / 2; n.c = [node(x, y, l - 1), node(x + h, y, l - 1), node(x, y + h, l - 1), node(x + h, y + h, l - 1)]; } return n; };
    this.roots = []; for (let y = 0; y < N; y += G * 16) for (let x = 0; x < N; x += G * 16) this.roots.push(node(x, y, 4));
  }
  update(cam, frustum, quality = 1) {
    this.loin?.update(cam, frustum, quality * .9); const cnt = [0, 0, 0, 0, 0], T = this.trou; const go = n => { if (!frustum.intersectsBox(n.b)) return; if (T && n.b.min.x > -T && n.b.max.x < T && n.b.min.z > -T && n.b.max.z < T) return; const size = n.b.max.x - n.b.min.x, d = n.b.distanceToPoint(cam); if (n.c && d < size * 1.25 * quality) { n.c.forEach(go); return; } const L = this.lods[n.l], i = cnt[n.l]++; if (i < 420) L.g.attributes.aT.array.set([n.x, n.y, L.st], i * 3); };
    this.roots.forEach(go); this.lods.forEach((L, i) => { L.g.instanceCount = Math.min(420, cnt[i]); L.m.visible = cnt[i] > 0; const a = L.g.attributes.aT; a.clearUpdateRanges(); a.addUpdateRange(0, cnt[i] * 3); a.needsUpdate = true; });
  }
  // montagnes lointaines (40 km) : même grille adaptative et même matière que le terrain proche, relief à 20 m
  buildFar(texs) {
    const { info: I, FH, S, id } = this.map, F = this.loin = Object.create(Terrain.prototype), N = I.fN; F.map = { N, S: I.fS, H: FH, cell: I.fS / N, id }; F.group = new THREE.Group(); F.trou = S / 2 - 45; F.raccord(this.map); const t = F.ht = new THREE.DataTexture(FH, N, N, THREE.RedFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; F.normales(); F.un = { ...this.un, uH: { value: t }, uN: { value: F.nt }, uPhoto: { value: null }, uS: { value: I.fS }, uNn: { value: N }, uTrou: { value: F.trou }, uPx: { value: 1 / 6144 } }; F.mat = F.makeMat(F.un); F.build(); F.lods.forEach(l => { l.m.renderOrder += 6; l.m.receiveShadow = false; }); this.group.add(F.group);
  }
  // au bord du terrain détaillé, le lointain reprend exactement sa hauteur, puis s'en écarte en douceur
  raccord(m) { const { N, S, H, cell } = this.map, h = m.S / 2 - 8, B = 700; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const X = (x + .5) * cell - S / 2, Z = (y + .5) * cell - S / 2, d = Math.max(Math.abs(X), Math.abs(Z)); if (d > h + B) continue; const px = Math.max(-h, Math.min(h, X)), pz = Math.max(-h, Math.min(h, Z)), k = y * N + x; if (d <= h) { H[k] = m.height(X, Z) - (d < h - 60 ? 25 : 1.2); continue; } const w = 1 - (d - h) / B, u = (px + S / 2) / cell - .5, v = (pz + S / 2) / cell - .5, a = u | 0, b = v | 0, f = u - a, g = v - b, q = b * N + a, loc = this.b0 ||= H.slice(); const hf = (loc[q] * (1 - f) + loc[q + 1] * f) * (1 - g) + (loc[q + N] * (1 - f) + loc[q + N + 1] * f) * g; H[k] = loc[k] + (m.height(px, pz) - hf) * w * w * (3 - 2 * w); } this.b0 = null; }
  buildRoad(texs) {
    const { n, road: R, dir2: D, hw, loop } = this.map, CH = 128, off = [-2.6, -1.3, 0].map(v => -hw + v).concat([-.5, 0, .5].map(k => k * hw), [0, 1.3, 2.6].map(v => hw + v)), K = off.length; this.roadMeshes = [];
    const m = this.roadMat = new THREE.MeshStandardMaterial({ roughness: .9, metalness: 0 }); const un = { uAd: { value: texs.asphaltD }, uAn: { value: texs.asphaltN }, uSd: { value: texs.gravelD }, uKd: { value: texs.packD }, uKn: { value: texs.packN }, uN: this.un.uN, uS: this.un.uS, uHw: { value: hw }, uCircuit: { value: loop ? 1 : 0 }, uLen: { value: n * 2 } }; this.roadUn = un;
    hook(m, s => {
      Object.assign(s.uniforms, un); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aR; attribute vec2 aD; varying vec3 vW; varying vec2 vR; varying vec2 vD; varying vec3 vN2;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position; vR = aR; vD = aD; vN2 = normal;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vW; varying vec2 vR; varying vec2 vD; varying vec3 vN2; uniform sampler2D uAd, uAn, uSd, uKd, uKn, uNoise, uN, uPrev, uPrevDepth, uTrack; uniform samplerCube uCube; uniform sampler2D uPl; uniform mat4 uPrevVP, uPrevInv, uPCar, uPlM; uniform vec4 uPlP; uniform float uPlOn; uniform vec4 uTrackBox; uniform float uHw, uS, uWet, uPuddle, uRain, uSnow, uTime, uSSR, uCircuit, uEnvI, uLen; float gNei = 0., gCr = 0.; ${FOG}${HEAD}${SSS}
        vec2 vT; vec3 gN; float gSh, gWater, gRough; float sq(float x) { return x * x; } float nz(vec2 p) { return texture2D(uNoise, p).r; }
        vec2 ripple(vec2 p, float t) { vec2 o = vec2(0.); for (int k = 0; k < 3; k++) { float sc = 3.2 + float(k) * 1.7; vec2 q = p * sc + float(k) * 17.3, i = floor(q), f = fract(q) - .5; vec3 h = fract(sin(vec3(dot(i, vec2(127.1, 311.7)), dot(i, vec2(269.5, 183.3)), dot(i, vec2(419.2, 371.9)))) * 43758.5453); vec2 d = f - (h.xy - .5) * .5; float r = length(d), T = fract(t * 1.35 + h.z), w = r - T * .5; o += d / max(r, .02) * sin(w * 46.) * exp(-w * w * 260.) * (1. - T) * step(.35, h.x); } return o; }
        vec3 pos2(vec2 uv, float z) { vec4 p = uPrevInv * vec4(uv * 2. - 1., z * 2. - 1., 1.); return p.xyz / p.w; }
        // réflexions en espace écran sur l'image précédente, repli sur la cubemap en direct
        // le dessous de la voiture n'est jamais à l'écran : on teste sa boîte pour ne pas y refléter le ciel
        float under(vec3 p, vec3 r) { vec3 o = (uPCar * vec4(p, 1.)).xyz - vec3(0., .55, 0.), d = mat3(uPCar) * r; d += vec3(1e-5); vec3 h = vec3(.86, .4, 2.05), a = (-h - o) / d, b = (h - o) / d, mn = min(a, b), mx = max(a, b); float n = max(mn.x, max(mn.y, mn.z)), f = min(mx.x, min(mx.y, mx.z)); return step(0., f) * smoothstep(0., .25, f - max(n, 0.)); }
        vec3 reflection(vec3 p, vec3 r, float rough) { float pk = 0.; vec3 pc = vec3(0.); if (uPlOn > .5) { pk = smoothstep(.6, .14, abs(dot(uPlP, vec4(p, 1.)))); if (pk > .01) { vec3 r0 = reflect(normalize(p - cameraPosition), uPlP.xyz); vec4 c = uPlM * vec4(p + (r - r0) * 3.2, 1.); vec2 q = c.xy / c.w, e = smoothstep(vec2(-.01), vec2(.04), q) * smoothstep(vec2(-.01), vec2(.04), 1. - q); pk *= e.x * e.y * step(0., c.w); pc = min(textureLod(uPl, clamp(q, .002, .998), rough * 7.).rgb, vec3(14.)); if (pk > .97) return pc; } } vec3 base = textureLod(uCube, vec3(r.x, max(r.y, .015), r.z), rough * 6.).rgb; base *= 1. - .9 * under(p, r); if (uSSR < .5) return base; float st = .1, t = .03 + .1 * fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))); vec2 hit = vec2(-1.); float ok = 0.;
          for (int i = 0; i < 32; i++) { vec3 q = p + r * t; vec4 c = uPrevVP * vec4(q, 1.); if (c.w <= 0.) break; vec3 s = c.xyz / c.w * .5 + .5; if (s.x < 0. || s.x > 1. || s.y > 1. || s.y < 0.) break; float z = textureLod(uPrevDepth, s.xy, 0.).r;
            if (z < s.z && z < 1.) { float dz = distance(pos2(s.xy, z), pos2(s.xy, s.z)); if (dz < max(st * 1.6 + t * .12, .55)) { float a = t - st, b = t; for (int j = 0; j < 4; j++) { float mm = (a + b) * .5; vec4 e = uPrevVP * vec4(p + r * mm, 1.); vec3 u = e.xyz / e.w * .5 + .5; if (textureLod(uPrevDepth, u.xy, 0.).r < u.z) { b = mm; s = u; } else a = mm; } hit = s.xy; ok = 1.; break; } } t += st; st *= 1.23; }
          if (ok > 0.) { vec2 e = smoothstep(vec2(0.), vec2(.09), hit) * smoothstep(vec2(0.), vec2(.09), 1. - hit); ok *= e.x * e.y; base = mix(base, min(textureLod(uPrev, hit, rough * 5.).rgb, vec3(14.)), ok); } return mix(base, pc, pk); }`)
        .replace('#include <map_fragment>', `
        { vec2 a1 = dFdx(vR), a2 = dFdy(vR); vec2 w1 = dFdx(vW.xz), w2 = dFdy(vW.xz); float dt = a1.x * a2.y - a1.y * a2.x; vT = abs(dt) > 1e-12 ? normalize((w2 * a1.x - w1 * a2.x) * sign(dt) + 1e-9) : vec2(0., 1.); } float lat = vR.x, S = vR.y, a = abs(lat), dist = distance(vW, cameraPosition); vec3 wn = normalize(vN2); gSh = texture2D(uN, vW.xz / uS + .5).b; vec2 uv = vec2(lat, S) / 2.6;
        float n1 = nz(vW.xz / 46.), n2 = nz(vW.xz / 11.), n3 = nz(vW.xz / 2.7); float nearK = smoothstep(120., 12., dist);
        vec4 as4 = texture2D(uAd, uv); vec3 as = as4.rgb, as2 = texture2D(uAd, uv * .23 + .37).rgb; vec3 col = mix(as, as2, .45) * (.72 + .5 * n1) * .92; vec3 an = texture2D(uAn, uv).xyz; float aoB = mix(1., an.z, .8 * nearK); an = an * 2. - 1.; col *= aoB;
        float rut = exp(-sq((abs(a - uHw * .5) - .72) / .34)); col *= 1. - .16 * rut; // roulage
        float patchy = smoothstep(.62, .66, nz(vec2(lat / 40., S / 210.) + .3)); col = mix(col, col * .72, patchy);
        float cr = abs(nz(vec2(lat / 9. + n3 * .02, S / 23.)) - .5); col *= 1. - .5 * smoothstep(.012, .0, cr) * step(.55, n1);
        // marquage
        float px = fwidth(lat) + .004, worn = smoothstep(.12, .5, n3 + n2 * .5); float ln = smoothstep(px, 0., abs(a - (uHw - .28)) - .075) ; float dash = uCircuit > .5 ? 0. : step(fract(S / 13.), .24); ln = max(ln, smoothstep(px, 0., a - .06) * dash);
        if (uCircuit > .5) { float k = smoothstep(px, 0., abs(S - 6.) - .4) * step(a, uHw); ln = max(ln, k); }
        col = mix(col, vec3(.72, .71, .67), ln * (.55 + .4 * worn));
        float shoulder = smoothstep(uHw - .1, uHw + .25, a + (n3 - .5) * .5 * (1. - uCircuit)); vec3 sc = texture2D(uSd, vW.xz / 2.7).rgb * vec3(.95, .9, .8); if (uCircuit > .5) { sc = mix(sc * .8, vec3(.125, .15, .055) * (.55 + n3), .78); }
        float kerb = 0.; if (uCircuit > .5) { kerb = step(.5, vD.y) * smoothstep(.0, .03, a - uHw) * smoothstep(.95, .9, a - uHw); vec3 kc = mix(vec3(.72, .05, .04), vec3(.8), step(.5, fract(S / 3.))); sc = mix(sc, kc * (.8 + .3 * n3), kerb); shoulder = max(shoulder, kerb); }
        col = mix(col, sc, shoulder); 
        // eau : film humide + flaques (même formule que GameMap.puddleAt)
        float edge = smoothstep(uHw - 1.5, uHw - .1, a) * .14, rut2 = exp(-sq((abs(a - uHw * .5) - .72) / .3)) * .1; float pp = n1 * .62 + n2 * .3 + rut2 + edge; float w = uPuddle > .0 ? smoothstep(1. - uPuddle * .56, 1.06 - uPuddle * .56, pp + (n3 - .5) * .035) * smoothstep(uHw + .7, uHw + .1, a) : 0.; w *= 1. - uSnow;
        gWater = w; float film = uWet * (1. - .4 * shoulder); col *= mix(1., .5, film); col = mix(col, col * .55, w);
        vec3 pert = vec3(an.x * vD.x, 0., 0.); vec3 T = normalize(vec3(dFdx(vW.x), 0., dFdx(vW.z)) + 1e-5); float bump = mix(1.1, .28, film) * (1. - w) * (.2 + .8 * nearK); gN = normalize(wn + vec3(an.x, 0., an.y) * bump * .55);
        vec2 rp = vec2(0.); if (uRain > .02 && dist < 34.) rp = ripple(vW.xz, uTime) * uRain * smoothstep(34., 10., dist); float wv = nz(vW.xz / 1.7 + uTime * .02) - .5; gN = normalize(gN + vec3(rp.x + wv * .012, 0., rp.y + wv * .01) * (w * .55 + film * .1));
        float rB = clamp(as4.a * 1.06 - .10 * rut, .3, 1.); gRough = mix(mix(rB, rB * .42 + .16 * n3, film), .02, w);
        // neige : damée, ornières, traces laissées par les voitures
        if (uSnow > .01) { vec2 ku = vec2(lat, S) / 2.7; vec3 kn = texture2D(uKn, ku).xyz; vec4 kd = texture2D(uKd, ku); float kl = dot(kd.rgb, vec3(.33)) / .6; float tr = 0.; vec2 tu = (vW.xz - uTrackBox.xy) / uTrackBox.z + .5; vec2 tg = vec2(0.); if (all(greaterThan(tu, vec2(.01))) && all(lessThan(tu, vec2(.99)))) { tr = texture2D(uTrack, tu).r; float e = 1. / 1024.; tg = vec2(texture2D(uTrack, tu + vec2(e, 0.)).r - texture2D(uTrack, tu - vec2(e, 0.)).r, texture2D(uTrack, tu + vec2(0., e)).r - texture2D(uTrack, tu - vec2(0., e)).r); }
          // la neige s'use d'abord sur les bosses et dans les ornières : l'enrobé mouillé réapparaît par plaques
          float wear = max(rut * (1. - shoulder), tr * .55), bare = smoothstep(.62, .92, wear * .75 + n1 * .28 + n2 * .22 + (1. - kn.z) * .22 - .12) * (1. - shoulder); float cov = uSnow * (1. - bare * .92); float pack = max(wear, .25 * (1. - shoulder));
          vec3 sn = mix(vec3(.905, .905, .91), vec3(.70, .705, .72), pack) * mix(1., kl, .75 * nearK + .1) * mix(vec3(.72, .79, .9), vec3(1.05), smoothstep(.1, .7, kn.z)); sn *= .93 + .12 * n3; col = mix(col * .62, sn, cov); gRough = mix(.3, mix(mix(.82, kd.a, .7), .42, pack), cov); gNei = cov * (1. - .6 * pack); gCr = 1. - kn.z;
          vec2 kk = (kn.xy * 2. - 1.) * (1.15 - .5 * pack) * (.25 + .75 * nearK); vec3 Lv = vec3(-vT.y, 0., vT.x), Fv = vec3(vT.x, 0., vT.y); gN = normalize(mix(gN, wn, cov * .85) + (Lv * -kk.x + Fv * kk.y) * cov + vec3(tg.x, 0., tg.y) * 1.25 * cov); }
        diffuseColor.rgb = col;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(gRough, .05, 1.);')
        .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize((viewMatrix * vec4(gN, 0.)).xyz); vec3 nonPerturbedNormal = normal;').replace('#include <normal_fragment_maps>', '')
        .replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>
          reflectedLight.directDiffuse *= gSh; reflectedLight.directSpecular *= gSh; vec3 hl = headlight(vW, gN); reflectedLight.directDiffuse += hl * diffuseColor.rgb * .32 * (1. - gWater * .6); if (gNei > .02) reflectedLight.directDiffuse += neigeSSS(gN, normalize(cameraPosition - vW), uSunDir, directionalLights[0].color, gCr) * diffuseColor.rgb * gSh * gNei;`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          vec3 V = normalize(cameraPosition - vW); float nv = max(dot(gN, V), 0.02); float refl = max(gWater, uWet * (1. - uSnow) * (.62 + .35 * n2) * (1. - shoulder * .85)); float Fr = .02 + .98 * pow(1. - nv, 5.); vec3 R = reflect(-V, gN); R.y = abs(R.y);
          if (refl > .02 && dist < 420.) { float rr = mix(.4, .0, gWater); vec3 rn = reflection(vW + wn * .03, normalize(R), rr); float amt = smoothstep(0., .12, refl) * smoothstep(420., 200., dist); reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, rn * mix(Fr * .85 * refl, min(1., Fr * 1.1 + .02), gWater), amt); reflectedLight.directDiffuse *= 1. - Fr * gWater; reflectedLight.indirectDiffuse *= 1. - Fr * gWater; }`)
        .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.rgb = fogIt(gl_FragColor.rgb, vW, cameraPosition); gl_FragColor.a = 1.;');
    }, 'road');
    const kerb = new Float32Array(n); if (loop) { for (let i = 0; i < n; i++) { let c = 0; for (let k = -6; k <= 6; k++) c = Math.max(c, Math.abs(this.map.curv[this.map.wrap(i + k)])); kerb[i] = c > .0045 ? 1 : 0; } }
    for (let s0 = 0; s0 < (loop ? n : n - 1); s0 += CH) { const p = [], nn = [], r = [], d = [], ix = []; const e = Math.min(CH, (loop ? n : n - 1) - s0);
      for (let q = 0; q <= e; q++) { const i = this.map.wrap(s0 + q), tx = D[i * 2], tz = D[i * 2 + 1], bk = R[i * 4 + 3], a = this.map.wrap(i - 1), b = this.map.wrap(i + 1), gr = (R[b * 4 + 1] - R[a * 4 + 1]) / 4; const c = this.map.curv[i];
        off.forEach(o0 => { let o = o0; const lim = Math.abs(c) > .01 ? .93 / Math.abs(c) : 1e9; if (o * Math.sign(c) > lim) o = lim * Math.sign(c); const ab = Math.abs(o), dr = ab > hw ? .42 * Math.pow(Math.min(1, (ab - hw) / 2.6), 1.6) : 0; p.push(R[i * 4] + tz * o, R[i * 4 + 1] - bk * o - dr, R[i * 4 + 2] - tx * o); const sd = -bk - (ab > hw ? Math.sign(o) * .16 : 0), x = -(gr * tx + sd * tz), z = -(gr * tz - sd * tx), l = Math.hypot(x, 1, z); nn.push(x / l, 1 / l, z / l); r.push(o, (s0 + q) * 2); d.push(tx, kerb[i]); }); }
      for (let q = 0; q < e; q++) for (let k = 0; k < K - 1; k++) { const a = q * K + k; ix.push(a, a + K, a + 1, a + 1, a + K, a + K + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3)); g.setAttribute('aR', new THREE.Float32BufferAttribute(r, 2)); g.setAttribute('aD', new THREE.Float32BufferAttribute(d, 2)); g.setIndex(ix); const me = new THREE.Mesh(g, m); me.receiveShadow = true; me.renderOrder = 1; this.group.add(me); this.roadMeshes.push(me); }
  }
  dispose() { this.group.traverse(o => o.geometry?.dispose()); this.ht.dispose(); this.nt.dispose(); this.mat.dispose(); this.roadMat.dispose(); { const F = this.loin; F.ht.dispose(); F.nt.dispose(); F.mat.dispose(); F.un.uPhoto.value?.dispose(); } this.un.uPhoto.value?.dispose(); }
}
export async function chargerHD(renderer) { // 4K pour le bitume, l'herbe, la roche et la neige
  for (const t of HD.splice(0)) { try { const r = await fetch('assets/tex/hd/' + t.nom); if (!r.ok) continue; const b = await createImageBitmap(await r.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); t.dispose(); t.image = b; t.source.data = b; t.flipY = false; t.needsUpdate = true; renderer.initTexture(t); await new Promise(r => setTimeout(r, 220)); } catch (e) { console.warn('hd', t.nom, e.message); } }
}
export const loadTextures = (l) => ({ asphaltD: tex(l, 'assets/tex/asphalt_02_d.webp', 1), asphaltN: tex(l, 'assets/tex/asphalt_02_n.webp'), grassD: tex(l, 'assets/tex/sparse_grass_d.webp', 1), grassN: tex(l, 'assets/tex/sparse_grass_n.webp'), rockD: tex(l, 'assets/tex/cliff_side_d.webp', 1), rockN: tex(l, 'assets/tex/cliff_side_n.webp'), snowD: tex(l, 'assets/tex/snow_02_d.webp', 1), snowN: tex(l, 'assets/tex/snow_02_n.webp'), packD: tex(l, 'assets/tex/snow_01_d.webp', 1), packN: tex(l, 'assets/tex/snow_01_n.webp'), gravelD: tex(l, 'assets/tex/gravel_stones_d.webp', 1) });
