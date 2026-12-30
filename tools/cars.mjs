// Normalise les voitures : node tools/cars.mjs <dossier brut> <voiture>
// Échelle réelle, avant vers +Z, sol à y=0, roues séparées, simplification, occlusion ambiante, LOD.
import fs from 'fs';import {NodeIO,Document} from '@gltf-transform/core';import {ALL_EXTENSIONS,EXTTextureWebP,KHRMeshQuantization} from '@gltf-transform/extensions';
import {quantize} from '@gltf-transform/functions';import {MeshoptSimplifier as S} from 'meshoptimizer';import sharp from 'sharp';
import * as THREE from 'three';import {MeshBVH} from 'three-mesh-bvh';
const [,,RAW,K]=process.argv;await S.ready;
const C={
 p930:{L:4.29,tri:95e3,vide:1,paint:/^paint$/,drop:/^(coat|material_0|930_wunderbaum)$/,glass:/^glass$/,lens:/930_lights/},
 p911:{L:4.52,tri:12e4,vol:{c:[.372,.813,.47],r:.24,t:24,d:.2},paint:/^Porsche/,glass:/^glass$/},
 ae86:{L:4.2,tri:3e4,paint:/Material\.001$/,glass:/Material\.011/,head:/Material\.005|Material\.012/,tail:/Material\.014/},
 r34:{L:4.6,tri:6e4,paint:/Material\.001$/,glass:/Material\.006/,lens:/^Material$/,tail:/Material\.015/},
 suprab:{L:4.51,tri:11e4,vol:{c:[.377,.8,.155],r:.24,t:22,d:.16},rot:1,paint:/Material_0/,glass:/^GlassK$/,lens:/GlassAdditive/,head:/GlowAvant/,tail:/GlowBack/},
 r8:{L:4.43,tri:11e4,paint:/^material$/,glass:/^glass$/,lens:/glass_lights|Material\.001|back_lights\.002/,head:/Material\.00[35]$/,tail:/BACK_LIGHTS|back_lights|backlight/},
 amgb:{L:4.55,tri:11e4,vol:{c:[.45,.837,-.07],r:.185,t:26,d:.09},rot:1,paint:/Metal_Car_Color/,glass:/^Glass$/,head:/White_Emission/,tail:/Red_/,fixed:/Brake_Metal/},
 roadster:{L:4.5,tri:12e4,vol:{c:[.323,.655,.36],r:.27,t:20,d:.4},paint:/car_main_paint/,glass:/Glass_mid|Glass_Tint/,lens:/Glass_Clear/,head:/headlights/,tail:/rear_lights|ior_1/,fixed:/calipers/},

 miata:{L:3.95,tri:15e4,vol:{c:[.365,.676,.043],r:.195,t:22,d:.09},drop:/seatbelt|thread|stitch|screw|gauges|needles|symbols|badges/,paint:/RRpbrPaintPrimary/,glass:/RLA_miata_glass/,tail:/brakelight/,head:/highbeam_halo/,fixed:/caliper/},
 ami:{file:'ami.gltf',L:2.41,tri:13e4,vol:{c:[.28,.905,.288],r:.16,t:18,d:.075},er:.0012,wh:{r:.265,x:.55,y:.265,z:.846,w:.26},paint:/^(body|white)$/,glass:/^(d_glass|glass)$/,tail:/^r_glass$/},
}[K];
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS);const src=await io.read(`${RAW}/cars/${C.file||K+'.glb'}`);
// 1. aplatissement en triangles monde
const mats=[],P=[],N=[],U=[],M=[];const v=new THREE.Vector3(),m4=new THREE.Matrix4(),m3=new THREE.Matrix3();
const walk=n=>{const me=n.getMesh();if(me){m4.fromArray(n.getWorldMatrix());m3.getNormalMatrix(m4);const flip=m4.determinant()<0;
 for(const p of me.listPrimitives()){const mt=p.getMaterial(),nm=mt?.getName()||'';if(C.drop?.test(nm))continue;let mi=mats.indexOf(mt);if(mi<0)mi=mats.push(mt)-1;
  const a=p.getAttribute('POSITION'),b=p.getAttribute('NORMAL'),u=p.getAttribute('TEXCOORD_0'),e=[];let ix=p.getIndices(),c=ix?ix.getCount():a.getCount();
  if(p.getMode()>=5){const g=i=>ix?ix.getScalar(i):i,o=[],fan=p.getMode()==6;for(let i=2;i<c;i++){const t=fan?[g(0),g(i-1),g(i)]:i&1?[g(i-1),g(i-2),g(i)]:[g(i-2),g(i-1),g(i)];if(t[0]!=t[1]&&t[1]!=t[2]&&t[0]!=t[2])o.push(...t)}ix={getScalar:i=>o[i]};c=o.length}/* bandes et éventails */
  for(let i=0;i<c;i++){const o=flip?i-i%3+[0,2,1][i%3]:i,k=ix?ix.getScalar(o):o;a.getElement(k,e);v.fromArray(e).applyMatrix4(m4);P.push(v.x,v.y,v.z);
   if(b){b.getElement(k,e);v.fromArray(e).applyMatrix3(m3).normalize()}else v.set(0,1,0);N.push(v.x,v.y,v.z);if(u){u.getElement(k,e);U.push(e[0],e[1])}else U.push(0,0)}
  for(let i=0;i<c/3;i++)M.push(mi);/* triangles invalides écartés */{let w=P.length/3-c;const s=w,m=M.length-c/3;let mw=m;for(let i=0;i<c;i+=3){let ok=1;for(let j=0;j<9;j++)if(!isFinite(P[(s+i)*3+j])||!isFinite(N[(s+i)*3+j]))ok=0;if(!ok)continue;for(let j=0;j<9;j++){P[w*3+j]=P[(s+i)*3+j];N[w*3+j]=N[(s+i)*3+j]}for(let j=0;j<6;j++)U[w*2+j]=U[(s+i)*2+j];w+=3;M[mw++]=mi}if(w!==s+c)console.log('triangles invalides',(s+c-w)/3,nm);P.length=N.length=w*3;U.length=w*2;M.length=mw}}}n.listChildren().forEach(walk)};
src.getRoot().listScenes()[0].listChildren().forEach(walk);
if(C.rot)for(const A of[P,N])for(let i=0;i<A.length;i+=3){const x=A[i];A[i]=-A[i+2];A[i+2]=x}
const bb=()=>{const a=[1e9,1e9,1e9],b=[-1e9,-1e9,-1e9];for(let i=0;i<P.length;i++){const k=i%3;if(P[i]<a[k])a[k]=P[i];if(P[i]>b[k])b[k]=P[i]}return[a,b]};
let [lo,hi]=bb();const s=C.L/(hi[2]-lo[2]);for(let i=0;i<P.length;i++)P[i]=(P[i]-(i%3==1?lo[1]:(lo[i%3]+hi[i%3])/2))*s;
// 2. composantes connexes -> roues
const T=M.length,key=new Map(),vid=new Int32Array(T*3);for(let i=0;i<T*3;i++){const k=Math.round(P[i*3]*5e3)+','+Math.round(P[i*3+1]*5e3)+','+Math.round(P[i*3+2]*5e3);let q=key.get(k);if(q===undefined)key.set(k,q=key.size);vid[i]=q}
const par=new Int32Array(key.size).map((_,i)=>i),fd=x=>{while(par[x]!=x)x=par[x]=par[par[x]];return x};for(let t=0;t<T;t++){const a=fd(vid[t*3]);par[fd(vid[t*3+1])]=a;par[fd(vid[t*3+2])]=fd(a)}
const co=new Map();for(let t=0;t<T;t++){const r=fd(vid[t*3]);let c=co.get(r);if(!c)co.set(r,c={a:[9,9,9],b:[-9,-9,-9],m:new Set()});c.m.add(M[t]);for(let j=0;j<9;j++){const q=P[t*9+j],k=j%3;if(q<c.a[k])c.a[k]=q;if(q>c.b[k])c.b[k]=q}}
const wh=[null,null,null,null]; // FL FR RL RR (gauche = +X, avant = +Z)
for(const c of co.values()){const d=c.b.map((q,i)=>q-c.a[i]),x=(c.a[0]+c.b[0])/2,z=(c.a[2]+c.b[2])/2,y=(c.a[1]+c.b[1])/2;if(d[1]>.45&&d[1]<.8&&Math.abs(d[1]-d[2])<.05&&d[0]<.5&&Math.abs(x)>.4&&Math.abs(z)>.7&&y<.5){const i=(z>0?0:2)+(x>0?0:1);if(!wh[i]||d[1]>wh[i].r*2)wh[i]={r:d[1]/2,rz:Math.max(d[1],d[2])/2,c:[x,y,z],w:d[0],id:null}}}
if(C.wh)for(let i=0;i<4;i++)wh[i]={r:C.wh.r,rz:C.wh.r,c:[C.wh.x*(i&1?-1:1),C.wh.y,(C.wh.zo||0)+C.wh.z*(i<2?1:-1)],w:C.wh.w};
if(wh.some(w=>!w))throw Error('roues '+K+JSON.stringify(wh));
const y0=Math.min(...wh.map(w=>w.c[1]-w.r));const wOf=new Map();
for(const [r,c] of co){let w=-1;const fixed=[...c.m].every(m=>C.fixed?.test(mats[m]?.getName()));if(!fixed)for(let i=0;i<4;i++){const h=wh[i],R=h.rz*1.03;if(c.a[1]>h.c[1]-R&&c.b[1]<h.c[1]+R&&c.a[2]>h.c[2]-R&&c.b[2]<h.c[2]+R&&c.a[0]>h.c[0]-h.w*.75&&c.b[0]<h.c[0]+h.w*.75)w=i}wOf.set(r,w)}
const triW=C.wh&&(()=>{const o=new Int8Array(T).fill(-1);for(let t=0;t<T;t++)for(let i=0;i<4;i++){const h=wh[i];let ok=1;for(let j=0;j<3&&ok;j++){const k=(t*3+j)*3;if(Math.abs(P[k]-h.c[0])>h.w*.75||Math.hypot(P[k+1]-h.c[1],P[k+2]-h.c[2])>h.r*1.02)ok=0}if(ok&&!C.fixed?.test(mats[M[t]].getName()))o[t]=i}return o})();const wT=t=>C.wh?triW[t]:wOf.get(fd(vid[t*3]));
// roues braquées, carrossées ou ovales dans le modèle d'origine : axe remis exactement sur X et jante rendue circulaire
for(let i=0;i<4;i++){const h=wh[i],V=[];for(let t=0;t<T;t++)if(wT(t)==i)for(let j=0;j<3;j++)V.push(t*3+j);const O=V.filter(k=>Math.hypot(P[k*3+1]-h.c[1],P[k*3+2]-h.c[2])>h.r*.82).filter((_,j)=>j%3==0).map(k=>[P[k*3]-h.c[0],P[k*3+1]-h.c[1],P[k*3+2]-h.c[2]]);
 const wd=(y,c)=>{const sy=Math.sin(y),cy=Math.cos(y),sc=Math.sin(c),cc=Math.cos(c);let a=9,b=-9;for(const p of O){const x=(p[0]*cy+p[2]*sy)*cc+p[1]*sc;if(x<a)a=x;if(x>b)b=x}return b-a};let yw=0,cb=0,bw=wd(0,0);const w0=bw;for(const st of[.05,.01,.002])for(let y0=yw,c0=cb,a=-9;a<=9;a++)for(let b=-5;b<=5;b++){const w=wd(y0+a*st,c0+b*st*.4);if(w<bw-1e-5){bw=w;yw=y0+a*st;cb=c0+b*st*.4}}if(C.wh||w0-bw<.004)yw=cb=0;
 const yaw=yw*57.3,e=new THREE.Vector3(Math.cos(yw)*Math.cos(cb),Math.sin(cb),Math.sin(yw)*Math.cos(cb)),q=new THREE.Quaternion().setFromUnitVectors(e,new THREE.Vector3(1,0,0));for(const k of V){v.set(P[k*3]-h.c[0],P[k*3+1]-h.c[1],P[k*3+2]-h.c[2]).applyQuaternion(q);P[k*3]=v.x;P[k*3+1]=v.y;P[k*3+2]=v.z;v.set(N[k*3],N[k*3+1],N[k*3+2]).applyQuaternion(q);N[k*3]=v.x;N[k*3+1]=v.y;N[k*3+2]=v.z}
 const a=[9,9,9],b=[-9,-9,-9];for(const k of V)for(let j=0;j<3;j++){a[j]=Math.min(a[j],P[k*3+j]);b[j]=Math.max(b[j],P[k*3+j])}const H=b[1]-a[1],Z=b[2]-a[2],f=!C.wh&&Math.abs(Z/H-1)>.01?H/Z:1,m=a.map((x,j)=>(x+b[j])/2);h.r=H/2;for(const k of V){P[k*3]+=h.c[0];P[k*3+1]+=h.c[1]-m[1];P[k*3+2]=(P[k*3+2]-m[2])*f+h.c[2]}console.log('roue',i,'braquage',yaw.toFixed(1)+'°','largeur',w0.toFixed(3),'->',bw.toFixed(3),'ovalisation',(Z/H).toFixed(3),'tri',V.length/3)}
const zc=(wh[0].c[2]+wh[1].c[2]+wh[2].c[2]+wh[3].c[2])/4;const org=wh.map(w=>[w.c[0],w.c[1]-y0,w.c[2]-zc]);for(let i=0;i<P.length;i+=3){P[i+1]-=y0;P[i+2]-=zc}
// volant isolé (il tournera dans la vue cockpit) et fausse tablette de la 930 retirée
const LO0=process.argv[4]=='lod',vT=new Int8Array(T);if(C.vol&&!LO0){const V=C.vol,t0=V.t*Math.PI/180,nx=[0,-Math.sin(t0),Math.cos(t0)],bad=new Set(),seen=new Map();for(let t=0;t<T;t++){const r=fd(vid[t*3]);if(bad.has(r))continue;for(let j=0;j<3;j++){const k=(t*3+j)*3,a=P[k]-V.c[0],b=P[k+1]-V.c[1],c=P[k+2]-V.c[2],h=b*nx[1]+c*nx[2];if(Math.abs(h)>V.d||a*a+b*b+c*c-h*h>V.r*V.r){bad.add(r);break}}seen.set(r,1)}let n=0;for(let t=0;t<T;t++)if(!bad.has(fd(vid[t*3]))){vT[t]=1;n++}console.log('volant',n,'tri')}
if(C.vide){let n=0;for(let t=0;t<T;t++){if(wT(t)>=0||/^(glass|lens|head|tail|paint)/.test((mats[M[t]]?.getName()||'').replace('930_lights','lens')))continue;let a=1,b=1;for(let j=0;j<3;j++){const k=(t*3+j)*3,x=Math.abs(P[k]),y=P[k+1],z=P[k+2];if(!(x<.64&&y>.3&&y<1.0&&z>-1&&z<.55))a=0;if(!(x<.86&&y>.70&&y<.83&&z>-1.3&&z<.62))b=0}if(a||b&&Math.abs(N[t*9+1])>.8){vT[t]=2;n++}}console.log('retirés',n)}
// 3. groupes par nœud et matériau
const role=m=>{const n=m?.getName()||'';for(const r of['paint','glass','lens','head','tail'])if(C[r]?.test(n))return r;return'x'};
const G=new Map();for(let t=0;t<T;t++){if(vT[t]==2)continue;const w=vT[t]==1?5:wT(t),k=w+'|'+M[t];let g=G.get(k);if(!g)G.set(k,g={w,m:M[t],t:[]});g.t.push(t)}
const texd=m=>!!(m?.getBaseColorTexture()||m?.getNormalTexture()||m?.getMetallicRoughnessTexture()||m?.getEmissiveTexture());
function build(target){const out=[];for(const g of G.values()){const map=new Map(),p=[],n=[],u=[],ix=[],tx=texd(mats[g.m]);
  for(const t of g.t)for(let j=0;j<3;j++){const i=t*3+j,q=[P[i*3],P[i*3+1],P[i*3+2]],nn=[N[i*3],N[i*3+1],N[i*3+2]],k=q.map(a=>Math.round(a*1e4)).join()+nn.map(a=>Math.round(a*20)).join()+(tx?Math.round(U[i*2]*4e3)+','+Math.round(U[i*2+1]*4e3):'');let id=map.get(k);if(id===undefined){map.set(k,id=p.length/3);p.push(...q);n.push(...nn);u.push(U[i*2],U[i*2+1])}ix.push(id)}
  out.push({g,p:new Float32Array(p),n,u,ix:new Uint32Array(ix),tx})}
 const r=Math.min(1,target/T);for(const o of out){const want=Math.max(36,Math.floor(o.ix.length*r/3)*3);if(want<o.ix.length){const paint=role(mats[o.g.m])=='paint';const f=target<2e4?'Sparse':'x';let [i]=S.simplify(o.ix,o.p,3,want,target<2e4?.06:paint?(C.er||.0015):(C.er?C.er*3:.008),C.er?['Prune']:[]);if(C.er&&i.length>want*1.5&&!paint)[i]=S.simplifySloppy(o.ix,o.p,3,null,want,.03);if(target<2e4&&i.length>want*1.6)[i]=S.simplifySloppy(o.ix,o.p,3,null,want,.08);o.ix=i}
  const re=new Map(),p=[],n=[],u=[],ix=[];for(const i of o.ix){let k=re.get(i);if(k===undefined){re.set(i,k=p.length/3);p.push(o.p[i*3],o.p[i*3+1],o.p[i*3+2]);n.push(o.n[i*3],o.n[i*3+1],o.n[i*3+2]);u.push(o.u[i*2],o.u[i*2+1])}ix.push(k)}Object.assign(o,{p,n,u,ix})}
 return out.filter(o=>o.ix.length)}
function ao(list,rays){const all=[];for(const o of list){const r=role(mats[o.g.m]);if(r=='glass'||r=='lens')continue;for(const i of o.ix)all.push(o.p[i*3],o.p[i*3+1],o.p[i*3+2])}
 all.push(-9,-.005,-9,-9,-.005,9,9,-.005,9,-9,-.005,-9,9,-.005,9,9,-.005,-9);
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(all,3));const bvh=new MeshBVH(g),ray=new THREE.Ray(),d=new THREE.Vector3(),nn=new THREE.Vector3();
 const dirs=[];for(let i=0;i<rays;i++){const z=1-(i+.5)/rays*2,a=i*2.399963,r=Math.sqrt(1-z*z);dirs.push([r*Math.cos(a),r*Math.sin(a),z])}
 for(const o of list){o.c=[];for(let i=0;i<o.p.length/3;i++){nn.set(o.n[i*3],o.n[i*3+1],o.n[i*3+2]);ray.origin.set(o.p[i*3],o.p[i*3+1],o.p[i*3+2]).addScaledVector(nn,.006);let h=0;for(const q of dirs){d.fromArray(q).add(nn).normalize();ray.direction.copy(d);const x=bvh.raycastFirst(ray,THREE.DoubleSide,0,1.2);if(x&&x.point.y>-.004)h+=1-x.distance/1.2;else if(x)h+=.35}const a=Math.max(.04,1-h/rays);o.c.push(a,a,a,1)}}}
async function write(list,file,tex){const d=new Document();d.createExtension(KHRMeshQuantization).setRequired(true);const wx=d.createExtension(EXTTextureWebP).setRequired(true);const buf=d.createBuffer(),sc=d.createScene();
 const V=tex&&C.vol,vq=V&&new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),V.t*Math.PI/180),vi=vq&&vq.clone().invert();const nodes=[...Array(V?6:5)].map((_,i)=>{const n=d.createNode(i<4?'wheel'+i:i<5?'body':'volant');if(i<4)n.setTranslation(org[i]);if(i==5)n.setTranslation(V.c).setRotation(vq.toArray());sc.addChild(n);n.setMesh(d.createMesh());return n});
 const tc=new Map(),mc=new Map();const cvt=async(t,sz,q)=>{if(!t)return null;if(!tc.has(t)){const im=await sharp(Buffer.from(t.getImage())).resize(sz,sz,{fit:'inside',withoutEnlargement:true}).webp({quality:q}).toBuffer();tc.set(t,d.createTexture().setImage(im).setMimeType('image/webp'))}return tc.get(t)};
 for(const o of list){const m=mats[o.g.m],w=o.g.w;if(!mc.has(m)){const n=d.createMaterial(role(m)+'|'+m.getName()).setBaseColorFactor(m.getBaseColorFactor()).setMetallicFactor(m.getMetallicFactor()).setRoughnessFactor(m.getRoughnessFactor()).setEmissiveFactor(m.getEmissiveFactor()).setAlphaMode(m.getAlphaMode()).setDoubleSided(m.getDoubleSided());
   const sg=m.getExtension('KHR_materials_pbrSpecularGlossiness');if(sg){n.setBaseColorFactor(sg.getDiffuseFactor()).setMetallicFactor(0).setRoughnessFactor(1-sg.getGlossinessFactor())}
   if(tex){n.setBaseColorTexture(await cvt(m.getBaseColorTexture()||sg?.getDiffuseTexture(),1024,86)).setNormalTexture(await cvt(m.getNormalTexture(),1024,88)).setMetallicRoughnessTexture(await cvt(m.getMetallicRoughnessTexture(),1024,84)).setEmissiveTexture(await cvt(m.getEmissiveTexture(),512,84))}
   else n.setBaseColorTexture(await cvt(m.getBaseColorTexture()||sg?.getDiffuseTexture(),256,80));mc.set(m,n)}
  const p=o.p.slice();if(w==5&&!V);else if(w==5){for(let i=0;i<p.length;i+=3){v.set(p[i]-V.c[0],p[i+1]-V.c[1],p[i+2]-V.c[2]).applyQuaternion(vi);p[i]=v.x;p[i+1]=v.y;p[i+2]=v.z;v.set(o.n[i],o.n[i+1],o.n[i+2]).applyQuaternion(vi);o.n[i]=v.x;o.n[i+1]=v.y;o.n[i+2]=v.z}}else if(w>=0)for(let i=0;i<p.length;i+=3)for(let k=0;k<3;k++)p[i+k]-=org[w][k];
  const A=(t,a)=>d.createAccessor().setType(t).setArray(a).setBuffer(buf);const pr=d.createPrimitive().setMaterial(mc.get(m)).setIndices(A('SCALAR',o.p.length/3<65535?new Uint16Array(o.ix):new Uint32Array(o.ix))).setAttribute('POSITION',A('VEC3',new Float32Array(p))).setAttribute('NORMAL',A('VEC3',new Float32Array(o.n))).setAttribute('COLOR_0',A('VEC4',new Uint8Array(o.c.map(x=>x*255))).setNormalized(true));
  if(o.tx)pr.setAttribute('TEXCOORD_0',A('VEC2',new Float32Array(o.u)));nodes[w<0||w==5&&!V?4:w].getMesh().addPrimitive(pr)}
 await d.transform(quantize({quantizePosition:14,quantizeNormal:8,quantizeTexcoord:12,quantizationVolume:'scene'}));await new NodeIO().registerExtensions(ALL_EXTENSIONS).write(file,d);return fs.statSync(file).size}
fs.mkdirSync('assets/cars',{recursive:true});const nt=l=>l.reduce((a,o)=>a+o.ix.length/3,0)|0;
const LO=process.argv[4]=="lod",h=LO?[]:build(C.tri);if(!LO)ao(h,C.wh?24:40);const a=LO?0:await write(h,`assets/cars/${K}.glb`,true);const l=build(7e3);ao(l,24);const b=await write(l,`assets/cars/${K}_lod.glb`,false);
[lo,hi]=bb();console.log(K,'tri',T,'->',nt(h),(a/1e6).toFixed(1)+'Mo LOD',nt(l),(b/1e6).toFixed(2)+'Mo prims',h.length,'dim',hi.map((q,i)=>(q-lo[i]).toFixed(2)).join('x'),'ymin',lo[1].toFixed(2),'roues',wh.map((w,i)=>org[i].map(q=>q.toFixed(2)).join(',')+' r'+w.r.toFixed(3)).join(' | '));
