// Flammes d'échappement : panneaux orientés le long du jet, bruit animé, couleur selon la température. Elles éclairent la route via U.uFeu.
import * as THREE from '../vendor/three.module.js';
import { U } from './terrain.js';
const VS = `uniform vec3 uP, uAx; uniform float uL, uW; varying vec2 vQ; void main() { float t = position.y; vec3 c = uP + uAx * uL * t; vec3 s = cross(uAx, normalize(cameraPosition - c)); s /= max(length(s), .25); vQ = position.xy; gl_Position = projectionMatrix * viewMatrix * vec4(c + s * position.x * uW, 1.); }`;
const FS = `uniform float uL, uT, uG, uForce; varying vec2 vQ;
float h(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + 1.), f.x), f.y); }
float fb(vec2 p) { return n(p) * .5 + n(p * 2.1 + 3.7) * .27 + n(p * 4.3 + 9.1) * .15 + n(p * 8.7) * .08; }
void main() { float y = vQ.y, l = max(uL, .4); vec2 q = vec2(vQ.x * 2.2 + uG, y * l * 1.5 - uT * 9.); float a = fb(q), b = fb(q * vec2(1.7, 1.2) + vec2(5.2, -uT * 6.));
  float x = vQ.x + (a - .5) * 1.5 * y + (b - .5) * .5 * y; float w = mix(.16, .62, smoothstep(0., .45, y)) * (1. - .55 * smoothstep(.5, 1., y)); float d = 1. - abs(x) / w;
  float ch = smoothstep(-.05, .85, d) * (1.15 - y * .75) + (b - .5) * (.35 + y * 1.5) - y * y * .55; float al = smoothstep(.10, .42, ch) * smoothstep(1., .82, y) * smoothstep(0., .02, y) * smoothstep(1., .8, abs(vQ.x)); if (al < .004) discard;
  vec3 c = mix(vec3(.75, .035, .004), vec3(2.2, .34, .02), smoothstep(.12, .45, ch)); c = mix(c, vec3(3.6, 1.15, .12), smoothstep(.45, .80, ch)); c = mix(c, vec3(5., 3.1, 1.1), smoothstep(.85, 1.2, ch)); c *= .72 + .56 * b;
  float bl = smoothstep(.24, .0, y) * (1. - smoothstep(.35, .95, d) * .5); c = mix(c, vec3(.25, .8, 4.2), bl * .85); gl_FragColor = vec4(c * al * uForce, al * .7); }`;
export class Flammes {
  constructor(scene) { this.expo = 1; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.l = Array.from({ length: 10 }, (_, i) => { const u = { uP: { value: new THREE.Vector3() }, uAx: { value: new THREE.Vector3(0, 1, 0) }, uL: { value: 0 }, uW: { value: .3 }, uT: U.uTime, uG: { value: i * 7.7 }, uForce: { value: 1 } }, m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor })); m.frustumCulled = false; m.renderOrder = 16; m.visible = false; m.layers.set(1); scene.add(m); return { m, u }; }); this.k = 0; this.lum = 0; this.p = new THREE.Vector3(); }
  debut() { this.k = 0; this.lum = 0; }
  jet(p, d, v, L) { if (L < .12 || this.k >= this.l.length) return; const f = this.l[this.k++], t = U.uTime.value * 31 + this.k * 5, L2 = L * (.84 + .16 * Math.sin(t) * Math.sin(t * 1.73 + 1)); f.m.visible = true; f.u.uP.value.set(...p); f.u.uAx.value.set(d[0] * 9 - v[0] * .3, d[1] * 9 - v[1] * .3, d[2] * 9 - v[2] * .3).normalize(); f.u.uL.value = L2; f.u.uW.value = .16 + L2 * .20; f.u.uForce.value = Math.min(1, .5 + L * .4) * this.expo; if (L2 > this.lum) { this.lum = L2; this.p.copy(f.u.uP.value).addScaledVector(f.u.uAx.value, L2 * .35); } }
  fin() { for (let i = this.k; i < this.l.length; i++) this.l[i].m.visible = false; const F = U.uFeu.value; F.set(this.p.x, this.p.y, this.p.z, this.lum * 1.1 * this.expo); }
}
