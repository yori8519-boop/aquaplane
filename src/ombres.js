// Ombres douces à pénombre variable (PCSS) : nettes au contact, de plus en plus floues avec la distance à l'objet.
import * as THREE from '../vendor/three.module.js';
export function ombresDouces(fort) {
  const k = 'shadowmap_pars_fragment', s = THREE.ShaderChunk[k], a = s.indexOf('#elif defined( SHADOWMAP_TYPE_PCF_SOFT )'), b = s.indexOf('#elif defined( SHADOWMAP_TYPE_VSM )', a); if (a < 0 || b < 0) return false; const B = fort ? 14 : 6, P = fort ? 22 : 9;
  const corps = `#elif defined( SHADOWMAP_TYPE_PCF_SOFT )
    { float ang = 6.2831853 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), zr = shadowCoord.z, som = 0., nb = 0.;
      for (int i = 0; i < ${B}; i++) { float t = float(i) * 2.3999632 + ang, r = sqrt((float(i) + .5) / ${B}.) * .0105; vec2 o = vec2(cos(t), sin(t)) * r; float d = unpackRGBAToDepth(textureLod(shadowMap, shadowCoord.xy + o, 0.)), z = zr + clamp(dot(o, pente), -.004, .004) - .0002; if (d < z) { som += d; nb += 1.; } }
      if (nb < .5) shadow = 1.; else { float pen = clamp((zr - som / nb) * 319. * .055, .055, 1.15) / 92.; shadow = 0.; for (int i = 0; i < ${P}; i++) { float t = float(i) * 2.3999632 + ang, r = sqrt((float(i) + .5) / ${P}.) * pen; vec2 o = vec2(cos(t), sin(t)) * r; float z = zr + clamp(dot(o, pente), -.004, .004) - .00012; shadow += step(z, unpackRGBAToDepth(textureLod(shadowMap, shadowCoord.xy + o, 0.))); } shadow /= ${P}.; } }
  `; let t = s.slice(0, a) + corps + s.slice(b); const fr = 'bool inFrustum = shadowCoord.x >= 0.0'; const n = t.indexOf(fr); t = t.slice(0, n) + `vec2 pente = vec2(0.); { vec3 dx = dFdx(shadowCoord.xyz), dy = dFdy(shadowCoord.xyz); float dt = dx.x * dy.y - dx.y * dy.x; if (abs(dt) > 1e-14) pente = vec2(dy.y * dx.z - dx.y * dy.z, dx.x * dy.z - dy.x * dx.z) / dt; pente = clamp(pente, -3., 3.); }\n` + t.slice(n); THREE.ShaderChunk[k] = t; return true;
}
