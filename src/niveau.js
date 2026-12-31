// Niveaux de rendu : 0 légère, 1 moyenne, 2 haute, et « mini », le mode des petits PC (NIV.mini, avec q = 0) :
// mêmes scènes, mais éclairage simplifié, textures et modèles réduits (assets/mini), chaîne d'image courte.
import * as THREE from '../vendor/three.module.js';
export const NIV = { mini: false, q: 2, get k() { return this.mini ? '~m' : this.q ? '' : '~0'; } };
export const leger = u => NIV.mini ? u.replace('assets/', 'assets/mini/') : u;
export const AMB = { value: Array.from({ length: 6 }, () => new THREE.Vector3(.3, .3, .3)) }; // lumière d'ambiance reçue de six directions : +x -x +y -y +z -z

const FOG = /* glsl */`
uniform vec3 uFogCol, uFogSun, uSunDir; uniform float uFogD, uFogH, uFlash, uAer; uniform vec4 uNua; uniform vec3 uBru;
float nuage(vec2 p) { return 1.; }
vec3 fogIt(vec3 c, vec3 wp, vec3 cam) { vec3 d = wp - cam; float l = length(d); d /= max(l, .001); float dy = d.y * l, a = uFogH * dy; float k = abs(a) > .001 ? (1. - exp(-a)) / a : 1.; float t = uFogD * l * clamp(k, .15, 3.), tb = uBru.y * l * exp(-clamp((min(cam.y, wp.y) + abs(dy) * .3 - uBru.x) / uBru.z, -1.2, 30.));
  vec3 f = 1. - exp(-(t * mix(vec3(1.), vec3(.62, .95, 1.5), uAer) + tb)); float s = max(dot(d, uSunDir), 0.); s *= s; s *= s * s; return mix(c, mix(uFogCol, uFogSun, s) * (1. + uFlash * 1.5), f); }`;
const HEAD = /* glsl */`
uniform float uHead, uTail; uniform vec4 uHeadL; uniform vec3 uHeadPos, uHeadDir; uniform vec4 uFeu;
vec3 headlight(vec3 wp, vec3 n) { if (uHead + uTail + uFeu.w < .02) return vec3(0.); vec3 d = wp - uHeadPos; float l = length(d); d /= l; float z = dot(d, uHeadDir); vec3 o = vec3(0.); if (uFeu.w > .05) { vec3 q = uFeu.xyz - wp; float m = dot(q, q); o += vec3(1., .42, .09) * uFeu.w * 14. / (1.2 + m) * max(0., 1. - m / 900.); }
  if (uHead > 0. && z > .1) { vec3 r = normalize(vec3(-uHeadDir.z, 0., uHeadDir.x)); float az = dot(d, r) / z, el = dot(d, cross(r, uHeadDir)) / z + .011 - clamp(az, 0., .2) * .268, k = smoothstep(.012, -.012, el), e = min(el, 0.); float b = k * (2.6 * exp(-az * az * 38. - (e + .02) * (e + .02) * 700.) + .8 * exp(-az * az * 9. + e * 10.)) + .02 * exp(-az * az * 7.); o += uHeadL.rgb * uHead * b * 2600. / (30. + l * l) * (.3 + .7 * max(dot(n, -d), 0.)) * smoothstep(300., 80., l); }
  if (uTail > 0. && z < 0.) o += vec3(1., .03, .015) * uTail * 5. / (1.5 + l * l) * -z; return o; }`;
const SSS = 'vec3 neigeSSS(vec3 n, vec3 v, vec3 l, vec3 sol, float creux) { float w = max(0., (dot(n, l) + .55) / 1.55); return sol * .3183 * max(w * w - max(dot(n, l), 0.), 0.) * vec3(.31, .43, .62); }';
export const PETIT = { FOG, HEAD, SSS };
// éclairage physique remplacé : reflet du soleil sans terme géométrique, ciel lu dans six couleurs au lieu de huit lectures de texture
const PARS = THREE.ShaderChunk.lights_physical_pars_fragment.replace(/reflectedLight\.directSpecular \+= irradiance \* BRDF_GGX\([^;]*;/, `{ vec3 hv = normalize(directLight.direction + geometryViewDir); float nh = saturate(dot(geometryNormal, hv)), lh = saturate(dot(directLight.direction, hv)), a = material.roughness * material.roughness, a2 = a * a, d = nh * nh * (a2 - 1.) + 1.; reflectedLight.directSpecular += irradiance * material.specularColor * min(a2 / (d * d * max(.1, lh * lh) * (material.roughness * 4. + 2.)) * .3183, 40.); }`);
const MAPS = `
vec3 nMonde = inverseTransformDirection(geometryNormal, viewMatrix); iblIrradiance += ambiance(nMonde) * PI * envMapIntensity; radiance += ambiance(inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix)) * envMapIntensity;`;
const AMBG = 'uniform vec3 uAmb[6]; vec3 ambiance(vec3 n) { vec3 q = n * n; return q.x * (n.x > 0. ? uAmb[0] : uAmb[1]) + q.y * (n.y > 0. ? uAmb[2] : uAmb[3]) + q.z * (n.z > 0. ? uAmb[4] : uAmb[5]); }\n';
export function alleger(s, O) {
  s.uniforms.uAmb = AMB; let f = s.fragmentShader; for (const k in PETIT) f = f.replace(O[k], () => PETIT[k]);
  s.fragmentShader = f.replace('#include <lights_physical_pars_fragment>', () => PARS + AMBG).replace('#include <lights_fragment_maps>', () => MAPS);
}
// relève l'éclairage diffus du ciel (PMREM) dans les six directions
let sonde = null;
export function mesureCiel(r, tex) {
  if (!sonde) { const h = 1024, m = new THREE.ShaderMaterial({ uniforms: { envMap: { value: null } }, defines: { ENVMAP_TYPE_CUBE_UV: '', CUBEUV_TEXEL_WIDTH: 1 / 768, CUBEUV_TEXEL_HEIGHT: 1 / h, CUBEUV_MAX_MIP: '8.0' }, depthTest: false, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: `uniform sampler2D envMap; #include <common>\n#include <cube_uv_reflection_fragment>\nvoid main() { int i = int(gl_FragCoord.x); vec3 d = i == 0 ? vec3(1., 0., 0.) : i == 1 ? vec3(-1., 0., 0.) : i == 2 ? vec3(0., 1., 0.) : i == 3 ? vec3(0., -1., 0.) : i == 4 ? vec3(0., 0., 1.) : vec3(0., 0., -1.); gl_FragColor = vec4(textureCubeUV(envMap, d, 1.).rgb, 1.); }`.replace('envMap; #', 'envMap;\n#') }); const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); q.frustumCulled = false; const s = new THREE.Scene(); s.add(q); sonde = { m, s, c: new THREE.Camera(), rt: new THREE.WebGLRenderTarget(6, 1, { type: THREE.FloatType, depthBuffer: false }), b: new Float32Array(24) }; }
  const old = r.getRenderTarget(), { height: h, width: w } = tex.image; Object.assign(sonde.m.defines, { CUBEUV_TEXEL_WIDTH: 1 / w, CUBEUV_TEXEL_HEIGHT: 1 / h, CUBEUV_MAX_MIP: (Math.log2(h) - 2).toFixed(1) }); sonde.m.uniforms.envMap.value = tex; r.setRenderTarget(sonde.rt); r.render(sonde.s, sonde.c); r.readRenderTargetPixels(sonde.rt, 0, 0, 6, 1, sonde.b); r.setRenderTarget(old); for (let i = 0; i < 6; i++) AMB.value[i].fromArray(sonde.b, i * 4);
}

// Classe de la machine d'après le nom de la carte graphique, le processeur et la mémoire : -1 mini … 2 haute
export function classe(gpu, coarse) {
  const n = navigator, coeurs = n.hardwareConcurrency || 4, mem = n.deviceMemory || 8; let c = 1, sur = false; const t = r => r.test(gpu);
  if (t(/SwiftShader|Basic Render|llvmpipe|softpipe|WARP|Software/i)) return { c: -1, sur: true };
  if (t(/RTX|\bRX [5-9]\d{3}|\bRX [5-9]\d0\b|GTX (9[678]|10[678]|16)|TITAN|Arc\(TM\) [AB][57]|Apple M\d (Pro|Max|Ultra)|Radeon Pro/i)) { c = 2; sur = true; }
  else if (t(/GTX|Arc|Apple M\d|Radeon R9|\bRX\b|Quadro (P[2-6]|RTX)/i)) c = 1;
  else if (t(/Iris|Radeon.*(Vega|Graphics)|GeForce MX|GT 10|\b[678]\d0M\b/i)) c = 0;
  else if (t(/Intel|GeForce|Radeon|AMD|NVIDIA|Quadro|Mesa/i)) c = -1;
  if (coarse) { c = t(/Apple|Adreno \(TM\) [67]|Mali-G[67]|Xclipse/i) ? 0 : -1; sur = false; } else if (t(/Adreno|Mali|PowerVR/i)) c = -1;
  if (coeurs <= 2 || mem <= 2) c = -1; else if (!sur && (coeurs <= 4 || mem <= 4)) c = Math.min(c, 0); return { c, sur };
}
