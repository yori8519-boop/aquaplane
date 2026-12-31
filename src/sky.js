import * as THREE from '../vendor/three.module.js';
import { U } from './terrain.js'; import { NIV, leger, mesureCiel } from './niveau.js';
// Réglages lumière par ambiance : [soleil, couleur, ciel, environnement, exposition, brouillard (densité, couleur, couleur côté soleil)]
const LOOK = {
  eclaircie: { sun: 6.6, col: [1, .93, .83], sky: 1.7, env: 2.3, exp: 1.36, fog: .00007, fc: [.50, .58, .68], fs: [1.0, .94, .82], az: 2.3, nua: .85, bru: .0032, aer: .9 },
  sec: { sun: 10.5, col: [1, .955, .88], sky: 1.8, env: 2.3, exp: 1.42, fog: .000042, fc: [.42, .56, .78], fs: [.86, .88, .86], az: 2.3, nua: .8, bru: .00022, aer: 1 },
  averse: { sun: .5, col: [.9, .95, 1], sky: .8, env: 1.9, exp: 2.15, fog: .00062, fc: [.27, .30, .335], fs: [.31, .335, .36], az: 0 },
  crepuscule: { sun: 3.2, col: [1, .58, .36], sky: .85, env: 2.1, exp: 2.2, fog: .00019, fc: [.25, .255, .32], fs: [1.25, .52, .3], az: 1.2, nua: 0, bru: .0018, aer: .45 },
  soirpluie: { sun: .35, col: [.75, .7, .9], sky: .3, env: .9, exp: 2.9, fog: .0005, fc: [.085, .085, .12], fs: [.13, .105, .12], az: 0 },
  nuitclaire: { sun: .8, col: [.55, .68, 1], sky: .08, env: .5, exp: 4.6, fog: .00012, fc: [.012, .017, .03], fs: [.025, .032, .05], az: 4 },
  nuit: { sun: .55, col: [.55, .68, 1], sky: .035, env: .3, exp: 4.6, fog: .00055, fc: [.013, .017, .027], fs: [.03, .035, .05], az: 4 },
};
const GLSL = `uniform sampler2D uSky; uniform float uSkyH, uSkyI, uRot, uClip, uFlashS; uniform vec3 uHor; varying vec3 vD;
vec3 sky(vec3 d) { float a = atan(d.z, d.x) + uRot, v = acos(clamp(d.y, -1., 1.)) / 3.14159265; vec2 uv = vec2(fract(a / 6.2831853 + .5), 1. - min(v, .5 + .012) / uSkyH); vec3 e = textureLod(uSky, uv, 0.).rgb; vec3 c = (exp2(e * 8.9098) - 1.) / 8.; c = min(c, vec3(uClip)); c = mix(c, uHor, smoothstep(.004, -.05, d.y)); return c * uSkyI * (1. + uFlashS * (2. + 5. * smoothstep(.9, 0., abs(d.y - .25)))); }`;
export class Sky {
  constructor(renderer, scene) {
    this.r = renderer; this.scene = scene; this.u = { uSky: { value: null }, uSkyH: { value: .53 }, uSkyI: { value: 1 }, uRot: { value: 0 }, uClip: { value: 60 }, uHor: { value: new THREE.Color() }, uFlashS: U.uFlash };
    const g = new THREE.SphereGeometry(1, 48, 32), m = new THREE.ShaderMaterial({ uniforms: this.u, side: THREE.BackSide, depthWrite: false, depthTest: false, vertexShader: 'varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position * 100., 1.); gl_Position = p; }', fragmentShader: GLSL + ' void main() { vec3 d = normalize(vD); gl_FragColor = vec4(sky(d), 1.); }' });
    this.dome = new THREE.Mesh(g, m); this.dome.frustumCulled = false; this.dome.renderOrder = -10; scene.add(this.dome);
    this.sun = new THREE.DirectionalLight(0xffffff, 1); this.sun.castShadow = true; const s = this.sun.shadow; s.mapSize.set(2048, 2048); s.bias = -.0004; s.normalBias = .12; const c = s.camera; c.left = c.bottom = -46; c.right = c.top = 46; c.near = 1; c.far = 320; scene.add(this.sun, this.sun.target);
    this.pm = new THREE.PMREMGenerator(renderer); this.cache = {}; this.dir = new THREE.Vector3();
  }
  async set(id, wx, winter, az) {
    this.info ||= await (await fetch('assets/sky/sky.json')).json(); const I = this.info[wx.sky], L = this.look = { ...LOOK[id], ...(az == null ? {} : { az }) }; const t = this.cache[wx.sky + NIV.mini] ||= await new THREE.TextureLoader().loadAsync(leger(`assets/sky/${wx.sky}.webp`)); t.colorSpace = THREE.NoColorSpace; t.wrapS = THREE.RepeatWrapping; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter;
    const u = this.u; u.uSky.value = t; u.uSkyH.value = I.h; u.uSkyI.value = L.sky; u.uClip.value = wx.night ? 9 : 26;
    const a0 = Math.atan2(I.sun[2], I.sun[0]); u.uRot.value = a0 - L.az; const hl = Math.hypot(I.sun[0], I.sun[2]); let y = I.sun[1], h = hl; if (wx.grey) { y = .8; h = .6; } if (id === 'eclaircie') { y = .62; h = .8; } this.dir.set(Math.cos(L.az) * h, y, Math.sin(L.az) * h).normalize();
    const hc = I.horizon; u.uHor.value.setRGB(hc[0] * .45, hc[1] * .45, hc[2] * .5); this.sun.color.setRGB(...L.col); this.sun.intensity = L.sun * (winter ? .85 : 1); U.uSunDir.value.copy(this.dir); U.uFogCol.value.setRGB(...L.fc); U.uFogSun.value.setRGB(...L.fs); if (winter && !wx.night && !wx.dusk) U.uFogCol.value.lerp(new THREE.Color(.62, .68, .76), .45);
    U.uNua.value.z = L.nua || 0; U.uBru.value.y = (L.bru || 0) * (winter ? .6 : 1); U.uAer.value = L.aer || 0; U.uFogD.value = L.fog * (winter && wx.rain ? 2.1 : 1); U.uFogH.value = wx.grey ? .0012 : .0028; this.exposure = L.exp * (winter && !wx.night ? .68 : 1);
    const sc = new THREE.Scene(); const d = this.dome.clone(); sc.add(d); const f = U.uFlash.value; U.uFlash.value = 0; this.rt?.dispose(); this.rt = this.pm.fromScene(sc, 0, .1, 200); U.uFlash.value = f; this.scene.environment = this.rt.texture; if (NIV.mini) mesureCiel(this.r, this.rt.texture); this.scene.environmentIntensity = L.env / L.sky * 1;
  }
  follow(p, shadow) { // calage au texel pour éviter le scintillement des ombres
    const s = this.sun, t = 92 / 2048 * 4; const x = Math.round(p.x / t) * t, z = Math.round(p.z / t) * t; s.target.position.set(x, p.y, z); s.position.set(x, p.y, z).addScaledVector(this.dir, 150); s.castShadow = shadow; }
}
