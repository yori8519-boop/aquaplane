// Chargement et rendu des voitures : peinture vernie, gouttelettes, givre, feux, carrosserie déformable.
import * as THREE from '../vendor/three.module.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { U, FOG, hook } from './terrain.js';
import { CARS } from './specs.js';
import { CAB, Cockpit } from './cockpit.js';
const cuir = new THREE.TextureLoader().load('assets/tex/cuir_n.webp'); const cache = {}; const L = new GLTFLoader();
const get = u => cache[u] ||= L.loadAsync(u);
const DROPS = /* glsl */`
vec3 hd(vec2 p) { return fract(sin(vec3(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)), dot(p, vec2(419.2, 371.9)))) * 43758.5453); }
vec3 beads(vec2 p, float sc, float dens) { p *= sc; vec2 i = floor(p), o = vec2(0.); float m = 0.; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 c = i + vec2(x, y); vec3 h = hd(c); if (h.z > dens) continue; vec2 f = p - c - .15 - h.xy * .7; float r = .12 + .34 * fract(h.z * 57.3) * fract(h.x * 13.7); float d = length(f); if (d < r) { float k = d / r; o = f / r * k * k; m = 1.; } } return vec3(o, m); }
vec3 runs(vec2 p, float t, float sc) { p *= vec2(sc, sc * .22); float c = floor(p.x); vec3 g = hd(vec2(c, 3.)); p.y += t * (.25 + g.x) + g.y * 9.; vec2 i = vec2(c, floor(p.y)); vec3 h = hd(i); if (h.x < .62) return vec3(0.); float w = sin(p.y * 7. + h.y * 20.) * .18; vec2 f = vec2(fract(p.x) - .5 + w, (fract(p.y) - .2)); float r = .2 + .12 * h.z; vec2 q = vec2(f.x, f.y * 4.2); float d = length(q); if (d < r) return vec3(q / r * d / r, 1.); float tr = step(0., f.y) * smoothstep(r * .7, 0., abs(f.x)) * smoothstep(.75, .0, f.y); return vec3(f.x / r * tr * .6, 0., tr * .5); }
vec3 dropN(vec3 lp, vec3 ln, float t, float sp, float amt) { vec3 a = abs(ln); vec3 r; vec3 o; if (a.y > a.x && a.y > a.z * .8) { r = beads(lp.xz, 62., amt * .75); if (r.z < .5) r = beads(lp.xz + 3.7, 135., amt * .8); o = vec3(r.x, 0., r.y); vec3 k = runs(vec2(lp.x, -lp.z), t * sp, 24.) * step(.05, sp); if (k.z > r.z) { r = k; o = vec3(k.x, 0., -k.y); } }
  else if (a.x > a.z) { r = beads(lp.zy, 70., amt * .6); if (r.z < .5) r = beads(lp.zy + 1.3, 140., amt * .7); o = vec3(0., r.y, r.x); vec3 k = runs(vec2(lp.y + lp.z * min(sp * .5, 1.) , -lp.z * min(sp, 1.) + lp.y), t * .5 * max(sp, .4), 26.); if (k.z > r.z) { r = k; o = vec3(0., k.x, -k.y); } }
  else { r = beads(lp.xy, 66., amt * .7); if (r.z < .5) r = beads(lp.xy + 2.1, 135., amt * .75); o = vec3(r.x, r.y, 0.); vec3 k = runs(lp.xy, t * .6, 26.); if (k.z > r.z) { r = k; o = vec3(k.x, k.y, 0.); } } return o * r.z; }`;
function carShader(m, kind, inst) { // kind : paint | glass | other
  hook(m, s => {
    Object.assign(s.uniforms, inst); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW, vL, vLn; uniform mat4 uCarInv;').replace('#include <project_vertex>', '#include <project_vertex>\nvW = (modelMatrix * vec4(transformed, 1.)).xyz; vL = (uCarInv * vec4(vW, 1.)).xyz; vLn = mat3(uCarInv) * mat3(modelMatrix) * objectNormal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n varying vec3 vW, vL, vLn; uniform mat4 uCarInv; uniform samplerCube uCube; uniform vec4 uCubeP;
 vec3 refl(vec3 r, float lod) { vec3 d = r; float up = uCubeP.y - uCubeP.w; if (r.y < -.02) { float t = min(max(vW.y - uCubeP.w, .02) / -r.y, 60.); d = vW + r * t - uCubeP.xyz; d.y = min(d.y, -.05); } vec3 c = min(textureLod(uCube, d, lod).rgb, vec3(24.)); if (r.y < 0.) c *= mix(1., .55, smoothstep(0., -.5, r.y) * smoothstep(.7, .1, vW.y - uCubeP.w)); return c; }
 uniform sampler2D uNoise; uniform float uIn, uDrop, uTime, uSp, uSnow, uDirt, uSunK, uWet; ${FOG}${DROPS} float gAO; vec3 gDrop = vec3(0.), gDropW = vec3(0.);`)
      .replace('#include <color_fragment>', `float ao = 1.;\n#if defined(USE_COLOR_ALPHA) || defined(USE_COLOR)\n ao = vColor.r;\n#endif\n gAO = ao; diffuseColor.rgb *= mix(ao, 1., .25);
        ${kind === 'paint' ? 'float dehors = gl_FrontFacing ? 1. : 0.; if (dehors < .5) diffuseColor.rgb = vec3(.05, .05, .054);' : 'float dehors = 1.;'}
        float dirt = uDirt * smoothstep(.75, .1, vL.y + texture2D(uNoise, vL.zy * .9).r * .4 - .1); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.09, .08, .068), dirt * .75);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 lnn = normalize(vLn); float dc = distance(vW, cameraPosition); float frost = uSnow * smoothstep(.55, .95, lnn.y) * smoothstep(.35, .6, texture2D(uNoise, vL.xz * .55).r + .12);
        if (uDrop > .01 && dc < 16. && ${kind === 'paint' ? 'dehors > .5' : 'uIn < .5'}) { vec3 o = dropN(vL, lnn, uTime, uSp, uDrop) * smoothstep(12., 3.5, dc); vec3 ov = (viewMatrix * vec4(transpose(mat3(uCarInv)) * o, 0.)).xyz;
          gDrop = ov; gDropW = transpose(mat3(uCarInv)) * o;
        #ifndef USE_CLEARCOAT
          normal = normalize(normal + ov * ${kind === 'glass' ? '.9' : '.35'});
        #endif
        }`)
      .replace('#include <clearcoat_normal_fragment_maps>', '#include <clearcoat_normal_fragment_maps>\n#ifdef USE_CLEARCOAT\n clearcoatNormal = normalize(clearcoatNormal + gDrop * .55); { vec3 VV = normalize(vViewPosition); float nv = dot(clearcoatNormal, VV); if (nv < .3) clearcoatNormal = normalize(clearcoatNormal + VV * (.3 - nv)); } diffuseColor.rgb *= clamp(1. - 1.1 * dot(gDropW, normalize(uSunDir + vec3(0., .5, 0.))), .55, 1.7);\n#endif')
      .replace('#include <lights_fragment_begin>', '#include <lights_fragment_begin>\n reflectedLight.directDiffuse *= uSunK; reflectedLight.directSpecular *= uSunK;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        float so = clamp(gAO * 1.25, 0., 1.); reflectedLight.indirectSpecular *= so; reflectedLight.indirectDiffuse *= mix(gAO, 1., .15); vec3 Vv = normalize(vViewPosition);
        #if ${kind === 'paint' || kind === 'glass' ? 1 : 0}
          #ifdef USE_CLEARCOAT
            vec3 Nc = clearcoatNormal;
          #else
            vec3 Nc = normal;
          #endif
          vec3 rw = inverseTransformDirection(reflect(-Vv, Nc), viewMatrix); float fr = .04 + .96 * pow(1. - clamp(dot(Nc, Vv), 0., 1.), 5.); vec3 cr = refl(rw, 0.); cr *= so * fr * (1. - dirt * .8) * dehors;
          #ifdef USE_CLEARCOAT
            clearcoatSpecularIndirect = cr; clearcoatSpecularDirect *= uSunK * dehors;
            if (dehors > .5) { float near2 = smoothstep(9., 2., dc); vec3 fk = hd(floor(vL.xy * 900.) + floor(vL.z * 900.) * 7.) - .5; vec3 Nb = normalize(normal + (viewMatrix * vec4(fk, 0.)).xyz * .045 * near2); vec3 rb = inverseTransformDirection(reflect(-Vv, Nb), viewMatrix); vec3 tint = mix(vec3(.045), diffuseColor.rgb, .42); float fb = pow(1. - clamp(dot(normal, Vv), 0., 1.), 4.);
              reflectedLight.indirectSpecular = refl(rb, 3.8) * (tint + (.3 - tint * .3) * fb) * so * (1. - dirt); reflectedLight.indirectDiffuse *= .85; reflectedLight.directSpecular += directionalLights[0].color * uSunK * tint * pow(max(dot(rb, uSunDir), 0.), 60.) * step(.82, fk.x + .5) * near2 * .7; }
          #else
            reflectedLight.indirectSpecular = cr * 1.15; diffuseColor.a = clamp(diffuseColor.a + dot(cr, vec3(.5)), 0., 1.);
          #endif
        #endif
        #if ${kind === 'other' ? 1 : 0}
          { vec3 ro = inverseTransformDirection(reflect(-Vv, normal), viewMatrix); vec3 f0 = mix(vec3(.04), diffuseColor.rgb, 0.); float mt = metalnessFactor; vec3 sp = mix(vec3(.04), material.specularColor, 1.); float ff = pow(1. - clamp(dot(normal, Vv), 0., 1.), 5.) * (1. - roughnessFactor); reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, refl(ro, roughnessFactor * 7.) * mix(1., .12, uIn * step(.12, roughnessFactor)) * (sp + (1. - sp) * ff) * so, smoothstep(.85, .45, roughnessFactor)); }
        #endif
        reflectedLight.indirectDiffuse *= mix(1., 2.1, uIn * step(-9., vL.y)); reflectedLight.directDiffuse *= mix(1., 1.25, uIn);
        if (frost > 0. && uIn < .5) { reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, iblIrradiance * .26 * vec3(.85, .9, 1.), frost * .85); }`)
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.rgb = fogIt(gl_FragColor.rgb, vW, cameraPosition);');
  }, 'car-' + kind); return m;
}
const glow = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(.18, 'rgba(255,255,255,.55)'); g.addColorStop(.5, 'rgba(255,255,255,.1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const blob = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 128; const x = c.getContext('2d'); x.filter = 'blur(7px)'; x.fillStyle = '#000'; x.fillRect(12, 12, 40, 104); return new THREE.CanvasTexture(c); })();

export async function loadCar(id, { lod = false, color, deform = false } = {}) {
  const g = await get(`assets/cars/${id}${lod ? '_lod' : ''}.glb`), spec = CARS[id], root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const inst = { uCarInv: { value: new THREE.Matrix4() }, uDrop: { value: 0 }, uSp: { value: 0 }, uDirt: { value: 0 }, uSunK: { value: 1 }, uCube: U.uCube, uIn: { value: 0 } }; const mats = new Map(), wheels = [], paints = [], heads = [], tails = [];
  const conv = src => { if (mats.has(src)) return mats.get(src); const [role] = src.name.split('|'); let m;
    if (role === 'paint') { m = new THREE.MeshPhysicalMaterial({ color: spec.color ? (color || spec.color) : 0xffffff, map: src.map, metalness: spec.color ? .3 : src.metalness * .5, roughness: spec.color ? .38 : .4, roughnessMap: spec.color ? null : src.roughnessMap, clearcoat: 1, clearcoatRoughness: .03, vertexColors: true, side: deform ? THREE.DoubleSide : THREE.FrontSide }); if (spec.color) { m.map = null; paints.push(m); } carShader(m, lod ? 'paintl' : 'paint', inst); if (lod) carShader(m, 'paint', inst); }
    else if (role === 'glass') { m = new THREE.MeshStandardMaterial({ color: 0x05070a, transparent: true, opacity: lod ? .92 : .62, roughness: .04, metalness: 0, vertexColors: true, side: THREE.DoubleSide, depthWrite: lod }); carShader(m, 'glass', inst); }
    else if (role === 'lens') { m = new THREE.MeshStandardMaterial({ color: 0xdfe6ee, map: src.map, transparent: true, opacity: src.map ? .8 : .28, roughness: .03, depthWrite: false, vertexColors: true }); carShader(m, 'glass', inst); }
    else { m = src.clone(); m.name = src.name; m.vertexColors = true; m.envMapIntensity = 1; if (m.metalness > .9 && m.roughness > .95 && !m.metalnessMap) { m.metalness = .3; m.roughness = .7; } if (role === 'head') { m.transparent = false; m.color.set(0xcfd6dd); m.emissive.set(0xfff1dc); m.emissiveMap = null; heads.push(m); } if (role === 'tail') { m.transparent = false; m.opacity = 1; m.color.lerp(new THREE.Color(.5, .02, .02), .7); m.emissive.set(0xff0d06); tails.push(m); } carShader(m, 'other', inst); }
    mats.set(src, m); return m; };
  const box = { head: null, tail: null };
  g.scene.updateMatrixWorld(true); const parts = {}; g.scene.traverse(o => { if (/^(wheel[0-3]|body|volant)$/.test(o.name)) parts[o.name] = o; });
  const bake = (o, inv) => { const list = []; o.traverse(x => { if (!x.isMesh) return; let ge = x.geometry; const M = inv.clone().multiply(x.matrixWorld); const c = ge.clone(); for (const k of ['position', 'normal']) { const a = ge.attributes[k], f = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) { f[i * 3] = a.getX(i); f[i * 3 + 1] = a.getY(i); f[i * 3 + 2] = a.getZ(i); } c.setAttribute(k, new THREE.BufferAttribute(f, 3)); } c.applyMatrix4(M); c.computeBoundingBox(); c.computeBoundingSphere(); const me = new THREE.Mesh(c, conv(x.material)); me.castShadow = !/^(glass|lens)/.test(x.material.name); me.receiveShadow = !lod; if (/^(glass|lens)/.test(x.material.name)) me.renderOrder = 5; const r = x.material.name.split('|')[0]; if (box[r] !== undefined) box[r] = (box[r] || new THREE.Box3()).union(c.boundingBox); list.push(me); }); return list; };
  bake(parts.body, new THREE.Matrix4()).forEach(m => body.add(m)); const cab = new THREE.Group(); root.add(cab); let volant = null, cadransM = null, ecranM = null; const colonne = (o, B) => { const p = new THREE.Group(), H = CAB[id].vol; p.position.set(H[0], H[1], H[2]); p.rotation.x = H[3] * Math.PI / 180; p.updateMatrix(); volant = new THREE.Group(); p.add(volant); B(o, p.matrix.clone().invert()).forEach(m => volant.add(m)); cab.add(p); }; if (parts.volant) colonne(parts.volant, bake);
  if (deform && CAB[id].int) { const G = await get(`assets/cars/int_${id}.glb`); G.scene.updateMatrixWorld(true); cuir.wrapS = cuir.wrapT = THREE.RepeatWrapping; for (const o of [...G.scene.children]) { if (o.name === 'volant') { colonne(o, bake); continue; } const l = bake(o, new THREE.Matrix4()); if (o.name === 'cadrans') cadransM = l[0]; if (o.name === 'ecran') ecranM = l[0]; l.forEach(m => { m.receiveShadow = true; cab.add(m); }); } for (const m of mats.values()) if (/cuir|beige|tissu|plastique/.test(m.name) && !m.normalMap && m.name.startsWith('x|')) { m.normalMap = cuir; m.normalScale.setScalar(/plastique/.test(m.name) ? .35 : .8); } }
  if (CAB[id].teinte) for (const m of mats.values()) if (m.name === 'x|Glass') { m.color.set(CAB[id].teinte); m.roughness = .75; }
  for (let i = 0; i < 4; i++) { const w = parts['wheel' + i], p = new THREE.Vector3().setFromMatrixPosition(w.matrixWorld), piv = new THREE.Group(), sp = new THREE.Group(); const inv = new THREE.Matrix4().makeTranslation(-p.x, -p.y, -p.z); /* centre réel */ const ms = bake(w, inv); const b = new THREE.Box3(); ms.forEach(m => b.union(m.geometry.boundingBox)); const c = b.getCenter(new THREE.Vector3()); ms.forEach(m => { m.geometry.translate(-c.x, -c.y, -c.z); sp.add(m); }); p.add(c); piv.position.copy(p); piv.add(sp); root.add(piv); wheels.push({ piv, sp, p: [p.x, p.y, p.z], r: (b.max.y - b.min.y) / 2 }); }
  const bb = new THREE.Box3().setFromObject(body); const dim = bb.getSize(new THREE.Vector3()); const flare = (x, y, z, col, s) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: col, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 })); m.position.set(x, y, z); m.scale.setScalar(s); m.renderOrder = 8; root.add(m); return m; };
  const hy = box.head && id !== 'ae86' ? box.head.getCenter(new THREE.Vector3()).y : dim.y * .5, ty = box.tail ? box.tail.getCenter(new THREE.Vector3()).y : dim.y * .52; const FIX = { p930: [.66, .6], roadster: [.62, .8] }[id]; const hx = dim.x * (id === 'amgb' || id === 'r8' ? .34 : .35), zf = bb.max.z - .28, zr = bb.min.z + .02;
  const fl = { head: [flare(hx, FIX ? FIX[0] : hy, zf, 0xfff0d8, .9), flare(-hx, FIX ? FIX[0] : hy, zf, 0xfff0d8, .9)], tail: [flare(hx, FIX ? FIX[1] : ty, zr, 0xff1408, .6), flare(-hx, FIX ? FIX[1] : ty, zr, 0xff1408, .6)] };
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(dim.x * 1.22, dim.z * 1.14).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blob, transparent: true, opacity: .8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); sh.position.y = .035; sh.renderOrder = 3; root.add(sh);
  const pipes = []; if (id === 'ami') pipes.push([.53, 1.37, -1.26], [-.53, 1.37, -1.26]);
  else for (const s of spec.ev ? [] : id === 'ae86' || id === 'miata' ? [-1] : [1, -1]) pipes.push([s * (id === 'p911' || id === 'amgb' ? .3 : .5), .27, bb.min.z - .04]);
  const orig = deform ? body.children.map(m => m.geometry.attributes.position.array.slice()) : null;
  const car = { volant, cadransM, ecranM, cab, verres: body.children.filter(m => m.renderOrder === 5), pipes, id, spec, root, body, wheels, inst, fl, dim, bb, shadow: sh, wheelInfo: wheels.map(w => ({ p: w.p, r: w.r })),
    paint(c) { paints.forEach(p => p.color.set(c)); },
    lights(on, brake) { heads.forEach(m => m.emissiveIntensity = on ? 7 : .05); tails.forEach(m => m.emissiveIntensity = brake ? 5 : on ? 1.1 : .04); fl.head.forEach(s => s.material.opacity = on ? .95 : 0); fl.tail.forEach(s => { s.material.opacity = brake ? .95 : on ? .35 : 0; s.scale.setScalar(brake ? .85 : .5); }); },
    dent(p, n, amt) { // p : point local, n : direction locale de l'enfoncement
      body.children.forEach(m => { const a = m.geometry.attributes.position, A = a.array, r = .55 + amt * 1.3; let ch = false; for (let i = 0; i < A.length; i += 3) { const dx = A[i] - p[0], dy = A[i + 1] - p[1], dz = A[i + 2] - p[2], d = Math.sqrt(dx * dx + dy * dy * .5 + dz * dz); if (d > r) continue; const w = (1 - d / r) ** 1.5, j = Math.sin(A[i] * 23 + A[i + 2] * 17) * Math.cos(A[i + 1] * 31); const k = amt * .62 * w * (1 + .5 * j); A[i] += n[0] * k; A[i + 1] += n[1] * k - k * .12; A[i + 2] += n[2] * k; ch = true; } if (ch) { a.needsUpdate = true; m.geometry.computeVertexNormals(); } }); },
    repair() { if (orig) body.children.forEach((m, i) => { m.geometry.attributes.position.array.set(orig[i]); m.geometry.attributes.position.needsUpdate = true; m.geometry.computeVertexNormals(); }); },
    glare(cam) { const f = new THREE.Vector3(0, 0, 1).applyQuaternion(root.quaternion), d = cam.clone().sub(root.position).normalize().dot(f); const a = Math.max(0, d) ** 2, b = Math.max(0, -d) ** 1.5; fl.head.forEach(s => s.material.opacity *= a); fl.tail.forEach(s => s.material.opacity *= b); },
    sync() { root.updateMatrixWorld(true); inst.uCarInv.value.copy(root.matrixWorld).invert(); },
    dispose() { this.poste?.dispose(); root.traverse(o => { o.geometry?.dispose(); }); mats.forEach(m => m.dispose()); } };
  if (!deform) for (const m of body.children) m.geometry.attributes.position.array = m.geometry.attributes.position.array; if (deform) car.poste = new Cockpit(car, id); return car;
}
