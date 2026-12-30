// Normalise les voitures : node tools/cars.mjs <dossier brut> <voiture>
// Échelle réelle, avant vers +Z, sol à y=0, roues séparées, simplification, occlusion ambiante, LOD.
import fs from 'fs';import {NodeIO,Document} from '@gltf-transform/core';import {ALL_EXTENSIONS,EXTTextureWebP,KHRMeshQuantization} from '@gltf-transform/extensions';
import {quantize} from '@gltf-transform/functions';import {MeshoptSimplifier as S} from 'meshoptimizer';import sharp from 'sharp';
import * as THREE from 'three';import {MeshBVH} from 'three-mesh-bvh';
const [,,RAW,K]=process.argv;await S.ready;
const C={
 p930:{L:4.29,tri:95e3,paint:/^paint$/,drop:/^(coat|material_0|930_wunderbaum)$/,glass:/^glass$/,lens:/930_lights/},
 p911:{L:4.52,tri:95e3,paint:/^Porsche/,glass:/^glass$/},
 ae86:{L:4.2,tri:3e4,paint:/Material\.001$/,glass:/Material\.011/,head:/Material\.005|Material\.012/,tail:/Material\.014/},
 r34:{L:4.6,tri:6e4,paint:/Material\.001$/,glass:/Material\.006/,lens:/^Material$/,tail:/Material\.015/},
 suprab:{L:4.51,tri:9e4,rot:1,paint:/Material_0/,glass:/^GlassK$/,lens:/GlassAdditive/,head:/GlowAvant/,tail:/GlowBack/},
 r8:{L:4.43,tri:11e4,paint:/^material$/,glass:/^glass$/,lens:/glass_lights|Material\.001|back_lights\.002/,head:/Material\.00[35]$/,tail:/BACK_LIGHTS|back_lights|backlight/},
 amgb:{L:4.55,tri:9e4,rot:1,paint:/Metal_Car_Color/,glass:/^Glass$/,head:/White_Emission/,tail:/Red_/,fixed:/Brake_Metal/},
 roadster:{L:4.5,tri:11e4,paint:/car_main_paint/,glass:/Glass_mid|Glass_Tint/,lens:/Glass_Clear/,head:/headlights/,tail:/rear_lights|ior_1/,fixed:/calipers/},
}[K];
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS);const src=await io.read(`${RAW}/cars/${K}.glb`);
// 1. aplatissement en triangles monde
const mats=[],P=[],N=[],U=[],M=[];const v=new THREE.Vector3(),m4=new THREE.Matrix4(),m3=new THREE.Matrix3();
const walk=n=>{const me=n.getMesh();if(me){m4.fromArray(n.getWorldMatrix());m3.getNormalMatrix(m4);const flip=m4.determinant()<0;
 for(const p of me.listPrimitives()){const mt=p.getMaterial(),nm=mt?.getName()||'';if(C.drop?.test(nm))continue;let mi=mats.indexOf(mt);if(mi<0)mi=mats.push(mt)-1;
  const a=p.getAttribute('POSITION'),b=p.getAttribute('NORMAL'),u=p.getAttribute('TEXCOORD_0'),ix=p.getIndices(),c=ix?ix.getCount():a.getCount(),e=[];
  for(let i=0;i<c;i++){const o=flip?i-i%3+[0,2,1][i%3]:i,k=ix?ix.getScalar(o):o;a.getElement(k,e);v.fromArray(e).applyMatrix4(m4);P.push(v.x,v.y,v.z);
   if(b){b.getElement(k,e);v.fromArray(e).applyMatrix3(m3).normalize()}else v.set(0,1,0);N.push(v.x,v.y,v.z);if(u){u.getElement(k,e);U.push(e[0],e[1])}else U.push(0,0)}
  for(let i=0;i<c/3;i++)M.push(mi)}}n.listChildren().forEach(walk)};
src.getRoot().listScenes()[0].listChildren().forEach(walk);
if(C.rot)for(const A of[P,N])for(let i=0;i<A.length;i+=3){const x=A[i];A[i]=-A[i+2];A[i+2]=x}
const bb=()=>{const a=[1e9,1e9,1e9],b=[-1e9,-1e9,-1e9];for(let i=0;i<P.length;i++){const k=i%3;if(P[i]<a[k])a[k]=P[i];if(P[i]>b[k])b[k]=P[i]}return[a,b]};
let [lo,hi]=bb();const s=C.L/(hi[2]-lo[2]);for(let i=0;i<P.length;i++)P[i]=(P[i]-(i%3==1?lo[1]:(lo[i%3]+hi[i%3])/2))*s;
// 2. composantes connexes -> roues
const T=M.length,key=new Map(),vid=new Int32Array(T*3);for(let i=0;i<T*3;i++){const k=Math.round(P[i*3]*5e3)+','+Math.round(P[i*3+1]*5e3)+','+Math.round(P[i*3+2]*5e3);let q=key.get(k);if(q===undefined)key.set(k,q=key.size);vid[i]=q}
const par=new Int32Array(key.size).map((_,i)=>i),fd=x=>{while(par[x]!=x)x=par[x]=par[par[x]];return x};for(let t=0;t<T;t++){const a=fd(vid[t*3]);par[fd(vid[t*3+1])]=a;par[fd(vid[t*3+2])]=fd(a)}
const co=new Map();for(let t=0;t<T;t++){const r=fd(vid[t*3]);let c=co.get(r);if(!c)co.set(r,c={a:[9,9,9],b:[-9,-9,-9],m:new Set()});c.m.add(M[t]);for(let j=0;j<9;j++){const q=P[t*9+j],k=j%3;if(q<c.a[k])c.a[k]=q;if(q>c.b[k])c.b[k]=q}}
const wh=[null,null,null,null]; // FL FR RL RR (gauche = +X, avant = +Z)
for(const c of co.values()){const d=c.b.map((q,i)=>q-c.a[i]),x=(c.a[0]+c.b[0])/2,z=(c.a[2]+c.b[2])/2,y=(c.a[1]+c.b[1])/2;if(d[1]>.5&&d[1]<.8&&Math.abs(d[1]-d[2])<.05&&d[0]<.5&&Math.abs(x)>.4&&Math.abs(z)>.7&&y<.5){const i=(z>0?0:2)+(x>0?0:1);if(!wh[i]||d[1]>wh[i].r*2)wh[i]={r:d[1]/2,c:[x,y,z],w:d[0]}}}
if(wh.some(w=>!w))throw Error('roues '+K+JSON.stringify(wh));
const y0=Math.min(...wh.map(w=>w.c[1]-w.r));const wOf=new Map();
for(const [r,c] of co){let w=-1;const fixed=[...c.m].every(m=>C.fixed?.test(mats[m]?.getName()));if(!fixed)for(let i=0;i<4;i++){const h=wh[i],R=h.r*1.02;if(c.a[1]>h.c[1]-R&&c.b[1]<h.c[1]+R&&c.a[2]>h.c[2]-R&&c.b[2]<h.c[2]+R&&c.a[0]>h.c[0]-h.w*.75&&c.b[0]<h.c[0]+h.w*.75)w=i}wOf.set(r,w)}
const zc=(wh[0].c[2]+wh[1].c[2]+wh[2].c[2]+wh[3].c[2])/4;const org=wh.map(w=>[w.c[0],w.c[1]-y0,w.c[2]-zc]);for(let i=0;i<P.length;i+=3){P[i+1]-=y0;P[i+2]-=zc}
// 3. groupes par nœud et matériau
const role=m=>{const n=m?.getName()||'';for(const r of['paint','glass','lens','head','tail'])if(C[r]?.test(n))return r;return'x'};
const G=new Map();for(let t=0;t<T;t++){const w=wOf.get(fd(vid[t*3])),k=w+'|'+M[t];let g=G.get(k);if(!g)G.set(k,g={w,m:M[t],t:[]});g.t.push(t)}
const texd=m=>!!(m?.getBaseColorTexture()||m?.getNormalTexture()||m?.getMetallicRoughnessTexture()||m?.getEmissiveTexture());
function build(target){const out=[];for(const g of G.values()){const map=new Map(),p=[],n=[],u=[],ix=[],tx=texd(mats[g.m]);
  for(const t of g.t)for(let j=0;j<3;j++){const i=t*3+j,q=[P[i*3],P[i*3+1],P[i*3+2]],nn=[N[i*3],N[i*3+1],N[i*3+2]],k=q.map(a=>Math.round(a*1e4)).join()+nn.map(a=>Math.round(a*20)).join()+(tx?Math.round(U[i*2]*4e3)+','+Math.round(U[i*2+1]*4e3):'');let id=map.get(k);if(id===undefined){map.set(k,id=p.length/3);p.push(...q);n.push(...nn);u.push(U[i*2],U[i*2+1])}ix.push(id)}
  out.push({g,p:new Float32Array(p),n,u,ix:new Uint32Array(ix),tx})}
 const r=Math.min(1,target/T);for(const o of out){const want=Math.max(36,Math.floor(o.ix.length*r/3)*3);if(want<o.ix.length){const paint=role(mats[o.g.m])=='paint';const f=target<2e4?'Sparse':'x';let [i]=S.simplify(o.ix,o.p,3,want,target<2e4?.06:paint?.0015:.008,[]);if(target<2e4&&i.length>want*1.6)[i]=S.simplifySloppy(o.ix,o.p,3,null,want,.08);o.ix=i}
  const re=new Map(),p=[],n=[],u=[],ix=[];for(const i of o.ix){let k=re.get(i);if(k===undefined){re.set(i,k=p.length/3);p.push(o.p[i*3],o.p[i*3+1],o.p[i*3+2]);n.push(o.n[i*3],o.n[i*3+1],o.n[i*3+2]);u.push(o.u[i*2],o.u[i*2+1])}ix.push(k)}Object.assign(o,{p,n,u,ix})}
 return out.filter(o=>o.ix.length)}
function ao(list,rays){const all=[];for(const o of list){const r=role(mats[o.g.m]);if(r=='glass'||r=='lens')continue;for(const i of o.ix)all.push(o.p[i*3],o.p[i*3+1],o.p[i*3+2])}
 all.push(-9,-.005,-9,-9,-.005,9,9,-.005,9,-9,-.005,-9,9,-.005,9,9,-.005,-9);
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(all,3));const bvh=new MeshBVH(g),ray=new THREE.Ray(),d=new THREE.Vector3(),nn=new THREE.Vector3();
 const dirs=[];for(let i=0;i<rays;i++){const z=1-(i+.5)/rays*2,a=i*2.399963,r=Math.sqrt(1-z*z);dirs.push([r*Math.cos(a),r*Math.sin(a),z])}
 for(const o of list){o.c=[];for(let i=0;i<o.p.length/3;i++){nn.set(o.n[i*3],o.n[i*3+1],o.n[i*3+2]);ray.origin.set(o.p[i*3],o.p[i*3+1],o.p[i*3+2]).addScaledVector(nn,.006);let h=0;for(const q of dirs){d.fromArray(q).add(nn).normalize();ray.direction.copy(d);const x=bvh.raycastFirst(ray,THREE.DoubleSide,0,1.2);if(x&&x.point.y>-.004)h+=1-x.distance/1.2;else if(x)h+=.35}const a=Math.max(.04,1-h/rays);o.c.push(a,a,a,1)}}}
async function write(list,file,tex){const d=new Document();d.createExtension(KHRMeshQuantization).setRequired(true);const wx=d.createExtension(EXTTextureWebP).setRequired(true);const buf=d.createBuffer(),sc=d.createScene();
 const nodes=[...Array(5)].map((_,i)=>{const n=d.createNode(i<4?'wheel'+i:'body');if(i<4)n.setTranslation(org[i]);sc.addChild(n);n.setMesh(d.createMesh());return n});
 const tc=new Map(),mc=new Map();const cvt=async(t,sz,q)=>{if(!t)return null;if(!tc.has(t)){const im=await sharp(Buffer.from(t.getImage())).resize(sz,sz,{fit:'inside',withoutEnlargement:true}).webp({quality:q}).toBuffer();tc.set(t,d.createTexture().setImage(im).setMimeType('image/webp'))}return tc.get(t)};
 for(const o of list){const m=mats[o.g.m],w=o.g.w;if(!mc.has(m)){const n=d.createMaterial(role(m)+'|'+m.getName()).setBaseColorFactor(m.getBaseColorFactor()).setMetallicFactor(m.getMetallicFactor()).setRoughnessFactor(m.getRoughnessFactor()).setEmissiveFactor(m.getEmissiveFactor()).setAlphaMode(m.getAlphaMode()).setDoubleSided(m.getDoubleSided());
   const sg=m.getExtension('KHR_materials_pbrSpecularGlossiness');if(sg){n.setBaseColorFactor(sg.getDiffuseFactor()).setMetallicFactor(0).setRoughnessFactor(1-sg.getGlossinessFactor())}
   if(tex){n.setBaseColorTexture(await cvt(m.getBaseColorTexture()||sg?.getDiffuseTexture(),1024,86)).setNormalTexture(await cvt(m.getNormalTexture(),1024,88)).setMetallicRoughnessTexture(await cvt(m.getMetallicRoughnessTexture(),1024,84)).setEmissiveTexture(await cvt(m.getEmissiveTexture(),512,84))}
   else n.setBaseColorTexture(await cvt(m.getBaseColorTexture()||sg?.getDiffuseTexture(),256,80));mc.set(m,n)}
  const p=o.p.slice();if(w>=0)for(let i=0;i<p.length;i+=3)for(let k=0;k<3;k++)p[i+k]-=org[w][k];
  const A=(t,a)=>d.createAccessor().setType(t).setArray(a).setBuffer(buf);const pr=d.createPrimitive().setMaterial(mc.get(m)).setIndices(A('SCALAR',o.p.length/3<65535?new Uint16Array(o.ix):new Uint32Array(o.ix))).setAttribute('POSITION',A('VEC3',new Float32Array(p))).setAttribute('NORMAL',A('VEC3',new Float32Array(o.n))).setAttribute('COLOR_0',A('VEC4',new Uint8Array(o.c.map(x=>x*255))).setNormalized(true));
  if(o.tx)pr.setAttribute('TEXCOORD_0',A('VEC2',new Float32Array(o.u)));nodes[w<0?4:w].getMesh().addPrimitive(pr)}
 await d.transform(quantize({quantizePosition:14,quantizeNormal:8,quantizeTexcoord:12,quantizationVolume:'scene'}));await new NodeIO().registerExtensions(ALL_EXTENSIONS).write(file,d);return fs.statSync(file).size}
fs.mkdirSync('assets/cars',{recursive:true});const nt=l=>l.reduce((a,o)=>a+o.ix.length/3,0)|0;
const LO=process.argv[4]=="lod",h=LO?[]:build(C.tri);if(!LO)ao(h,40);const a=LO?0:await write(h,`assets/cars/${K}.glb`,true);const l=build(7e3);ao(l,24);const b=await write(l,`assets/cars/${K}_lod.glb`,false);
[lo,hi]=bb();console.log(K,'tri',T,'->',nt(h),(a/1e6).toFixed(1)+'Mo LOD',nt(l),(b/1e6).toFixed(2)+'Mo prims',h.length,'dim',hi.map((q,i)=>(q-lo[i]).toFixed(2)).join('x'),'ymin',lo[1].toFixed(2),'roues',wh.map((w,i)=>org[i].map(q=>q.toFixed(2)).join(',')+' r'+w.r.toFixed(3)).join(' | '));
