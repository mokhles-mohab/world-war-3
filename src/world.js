import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fbm, clamp, lerp, rand, randInt, pick, mulberry32 } from './util.js';
import { Q } from './assets.js';

const V3=THREE.Vector3;
const M4=THREE.Matrix4;

// ---------------------------------------------------------------- terrain
export function heightAt(x,z){
  const d=Math.hypot(x*0.9,z*1.0);
  const flat=THREE.MathUtils.smoothstep(d,30,86);
  let h=(fbm(x*0.0075+11,z*0.0075-4,4)*8.5 + fbm(x*0.028,z*0.028,3)*1.5)*flat;
  h+=fbm(x*0.0022+3,z*0.0022+7,3)*26*Math.pow(THREE.MathUtils.smoothstep(d,74,160),2);
  h+=fbm(x*0.055+21,z*0.055-9,2)*0.55;
  h-=1.2*(1-flat);
  return h;
}
export function normalAt(x,z){
  const e=0.6;
  const hL=heightAt(x-e,z),hR=heightAt(x+e,z),hD=heightAt(x,z-e),hU=heightAt(x,z+e);
  return new V3(hL-hR,2*e,hD-hU).normalize();
}

// procedural ground detail: blotches of soil and blade speckle, mid-grey so multiplying it in
// shifts brightness without tinting the terrain colour
function detailTexture(){
  const S=256, c=document.createElement('canvas'); c.width=c.height=S;
  const g=c.getContext('2d');
  g.fillStyle='#8c8c8c'; g.fillRect(0,0,S,S);
  const rnd=(a,b)=>a+Math.random()*(b-a);
  for(let i=0;i<2600;i++){
    const x=Math.random()*S, y=Math.random()*S, r=rnd(1.2,7);
    const v=Math.floor(rnd(70,175));
    g.fillStyle='rgba('+v+','+v+','+v+','+rnd(0.06,0.22).toFixed(2)+')';
    g.beginPath(); g.arc(x,y,r,0,6.2832); g.fill();
  }
  // short blades / stalks, the thing that reads at arm's length
  for(let i=0;i<900;i++){
    const x=Math.random()*S, y=Math.random()*S, h=rnd(2,6), lean=rnd(-2,2);
    const v=Math.floor(rnd(95,190));
    g.strokeStyle='rgba('+v+','+v+','+v+','+rnd(0.10,0.30).toFixed(2)+')';
    g.lineWidth=rnd(0.6,1.4);
    g.beginPath(); g.moveTo(x,y); g.lineTo(x+lean,y-h); g.stroke();
  }
  const t=new THREE.CanvasTexture(c);
  t.wrapS=t.wrapT=THREE.RepeatWrapping; t.colorSpace=THREE.SRGBColorSpace;
  t.anisotropy=4;
  return t;
}

// ---------------------------------------------------------------- materials
export function makeMaterials(tex){
  const mk=(base,{rough=1,metal=0,color=0xffffff,repeat=1,normalScale=1}={})=>{
    const t=tex[base]||{};
    const m=new THREE.MeshStandardMaterial({map:t.color||null,normalMap:t.normal||null,roughnessMap:t.rough||null,
      color,roughness:rough,metalness:metal});
    if(m.normalMap){ m.normalScale=new THREE.Vector2(normalScale,normalScale); }
    m.userData.key=base;
    return m;
  };
  const mats={
    brick: mk('brick',{rough:.95,color:0xd8d2c8}),
    concrete: mk('concrete',{rough:.92,color:0xcfcac2}),
    plaster: mk('concrete',{rough:.95,color:0xe6e0d2}),
    wood: mk('wood',{rough:.9,color:0xb08a5c}),
    metal: mk('metal2',{rough:.55,metal:.75,color:0x9aa2a6}),
    rust: mk('metal3',{rough:.8,metal:.5,color:0x8a6a52}),
    roof: mk('rock',{rough:.92,color:0x8b8f93}),
    tile: mk('paving',{rough:.85,color:0x7a6a5e}),
    ground: mk('grass',{rough:1,color:0xa9b07c}),
    dirt: mk('ground',{rough:1}),
    glass: new THREE.MeshStandardMaterial({color:0x0d1418,roughness:.08,metalness:.1,transparent:true,opacity:.55,envMapIntensity:1.4}),
    dark: new THREE.MeshStandardMaterial({color:0x1b1f22,roughness:.7,metalness:.3}),
    black: new THREE.MeshStandardMaterial({color:0x0a0c0d,roughness:.9})
  };
  for(const k in mats){ if(mats[k].map) mats[k].map.wrapS=mats[k].map.wrapT=THREE.RepeatWrapping; }
  return mats;
}

// ---------------------------------------------------------------- geometry builder (merges per material)
export class GB{
  constructor(){ this.groups=new Map(); }
  add(geo,key,matrix,uvScale){
    if(uvScale){ const uv=geo.attributes.uv; const s=uvScale; for(let i=0;i<uv.count;i++){ uv.setXY(i,uv.getX(i)*s[0],uv.getY(i)*s[1]); } }
    if(matrix) geo.applyMatrix4(matrix);
    if(!this.groups.has(key)) this.groups.set(key,[]);
    this.groups.get(key).push(geo);
    return this;
  }
  box(w,h,d,key,x,y,z,ry=0,uvDiv=2.2){
    const g=new THREE.BoxGeometry(w,h,d);
    const m=new M4().makeRotationY(ry).setPosition(x,y,z);
    return this.add(g,key,m,[Math.max(w,d)/uvDiv,h/uvDiv]);
  }
  build(mats,parent=new THREE.Group()){
    for(const [key,list] of this.groups){
      if(!list.length) continue;
      const merged=mergeGeometries(list,false);
      if(!merged) continue;
      merged.computeBoundingSphere();
      const mesh=new THREE.Mesh(merged,mats[key]||mats.concrete);
      mesh.castShadow=key!=='glass'; mesh.receiveShadow=true;
      mesh.matrixAutoUpdate=false;
      parent.add(mesh);
      list.forEach(g=>g.dispose());
    }
    this.groups.clear();
    return parent;
  }
}

// ---------------------------------------------------------------- buildings
const WALL_T=0.28;

function wallWithOpenings(gb,key,len,h,openings,uvDiv=2.2){
  // openings: [{x,w,y0,y1}] in local wall coords (x from -len/2..len/2)
  const segs=[]; let cur=-len/2;
  const sorted=[...openings].sort((a,b)=>a.x-b.x);
  for(const o of sorted){
    const start=o.x-o.w/2, end=o.x+o.w/2;
    if(start>cur) segs.push({x0:cur,x1:start,y0:0,y1:h});
    if(o.y0>0) segs.push({x0:start,x1:end,y0:0,y1:o.y0});
    if(o.y1<h) segs.push({x0:start,x1:end,y0:o.y1,y1:h});
    cur=Math.max(cur,end);
  }
  if(cur<len/2) segs.push({x0:cur,x1:len/2,y0:0,y1:h});
  for(const s of segs){
    const w=s.x1-s.x0, hh=s.y1-s.y0;
    if(w<0.02||hh<0.02) continue;
    gb.box(w,hh,WALL_T,key,(s.x0+s.x1)/2,(s.y0+s.y1)/2,0,0,uvDiv);
  }
}

function addWall(gb,key,len,h,openings,cx,cz,ry,uvDiv){
  const before=gb.groups.get(key)?.length||0;
  wallWithOpenings(gb,key,len,h,openings,uvDiv);
  const list=gb.groups.get(key); const added=list.slice(before);
  const m=new M4().makeRotationY(ry).setPosition(cx,0,cz);
  for(const g of added) g.applyMatrix4(m);
}

export function makeBuilding({w=9,d=7,h=3.2,kind='house',rot=0,floors=1,seed=1}){
  const rnd=mulberry32(seed);
  const gb=new GB();
  const group=new THREE.Group();
  const cols=[];
  const halfW=w/2, halfD=d/2;
  const doorW=1.25, doorH=2.15;
  const winW=1.15, winH=1.15, sill=1.0;

  // foundation
  gb.box(w+0.5,0.45,d+0.5,'concrete',0,0.05,0,0,1.6);
  cols.push({x1:-halfW-0.25,z1:-halfD-0.25,x2:halfW+0.25,z2:halfD+0.25,y2:0.5,solid:true});

  const wallKey = kind==='warehouse'?'metal':(kind==='ruin'?'concrete':(rnd()<0.5?'brick':'plaster'));
  const totalH=h*floors;

  // ---- four walls with openings
  // front (z=+halfD) with door + windows
  const frontOpen=[{x:0,w:doorW,y0:0,y1:doorH}];
  if(w>7){ frontOpen.push({x:-w*0.3,w:winW,y0:sill,y1:sill+winH},{x:w*0.3,w:winW,y0:sill,y1:sill+winH}); }
  addWall(gb,wallKey,w,totalH,kind==='ruin'?[{x:0,w:doorW,y0:0,y1:doorH}]:frontOpen,0,halfD,0,2.2);
  // back (z=-halfD)
  const backOpen=[{x:0,w:winW,y0:sill,y1:sill+winH}];
  if(w>8) backOpen.push({x:-w*0.28,w:winW,y0:sill,y1:sill+winH},{x:w*0.28,w:winW,y0:sill,y1:sill+winH});
  addWall(gb,wallKey,w,totalH,kind==='ruin'?[]:backOpen,0,-halfD,Math.PI,2.2);
  // sides
  const sideOpen=[{x:0,w:winW,y0:sill,y1:sill+winH}];
  if(d>7) sideOpen.push({x:-d*0.26,w:winW,y0:sill,y1:sill+winH},{x:d*0.26,w:winW,y0:sill,y1:sill+winH});
  addWall(gb,wallKey,d,totalH,kind==='ruin'?[]:sideOpen,halfW,0,Math.PI/2,2.2);
  addWall(gb,wallKey,d,totalH,kind==='ruin'?[{x:d*0.2,w:1.0,y0:0,y1:2.0}]:sideOpen,-halfW,0,-Math.PI/2,2.2);

  // wall colliders (thin boxes, split so the door gap stays open)
  const pushWallCol=(cx,cz,ry,len,openings)=>{
    const c=Math.cos(ry),s=Math.sin(ry);
    const segs=[]; let cur=-len/2;
    for(const o of [...openings].sort((a,b)=>a.x-b.x)){ segs.push([cur,o.x-o.w/2]); cur=o.x+o.w/2; }
    segs.push([cur,len/2]);
    for(const [a,b] of segs){
      if(b-a<0.05) continue;
      const mid=(a+b)/2, half=(b-a)/2;
      const px=cx+Math.cos(ry)*mid, pz=cz-Math.sin(ry)*mid;
      // axis aligned approximation for rotated walls
      const ex=Math.abs(c)*half+Math.abs(s)*WALL_T/2;
      const ez=Math.abs(s)*half+Math.abs(c)*WALL_T/2;
      cols.push({x1:px-ex,z1:pz-ez,x2:px+ex,z2:pz+ez,y2:totalH,solid:true});
    }
  };
  pushWallCol(0,halfD,0,w,kind==='ruin'?[{x:0,w:doorW}]:frontOpen);
  pushWallCol(0,-halfD,0,w,kind==='ruin'?[]:backOpen);
  pushWallCol(halfW,0,Math.PI/2,d,kind==='ruin'?[]:sideOpen);
  pushWallCol(-halfW,0,Math.PI/2,d,kind==='ruin'?[{x:d*0.2,w:1.0}]:sideOpen);

  // interior floor + partition
  gb.box(w-0.3,0.12,d-0.3,'wood',0,0.12,0,0,1.4);
  if(kind==='house'&&w>7){
    gb.box(0.22,totalH-0.2,d*0.55,'plaster',-w*0.18,totalH/2,0,0,2.0);
    const px=-w*0.18, halfd=d*0.275;
    cols.push({x1:px-0.16,z1:-halfd,x2:px+0.16,z2:halfd,y2:totalH,solid:true});
  }
  // ceiling / floor of upper level
  if(floors>1) gb.box(w-0.2,0.16,d-0.2,'wood',0,h+0.05,0,0,1.6);

  // ---- roof
  if(kind!=='ruin'){
    const overhang=0.45;
    if(kind==='warehouse'){
      gb.box(w+overhang*2,0.22,d+overhang*2,'metal',0,totalH+0.11,0,0,1.4);
      // slight slope
    }else{
      const rise=h*0.46, ov=0.5;
      const shape=new THREE.Shape();
      shape.moveTo(-(halfD+ov),0); shape.lineTo(halfD+ov,0); shape.lineTo(0,rise); shape.closePath();
      const rg=new THREE.ExtrudeGeometry(shape,{depth:w+ov*2,bevelEnabled:false,steps:1});
      rg.rotateY(Math.PI/2);
      rg.translate(-(w/2+ov),totalH,0);
      const uv=rg.attributes.uv; for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)*0.45,uv.getY(i)*0.45);
      gb.add(rg,'roof',null,null);
    }
    // chimney
    if(kind==='house'&&rnd()<0.6){
      gb.box(0.7,1.5,0.7,'brick',w*0.28,totalH+0.9,-d*0.22,0,1.2);
    }
  }else{
    // rubble in ruin
    for(let i=0;i<10;i++){
      const bw=rand(0.4,1.4),bh=rand(0.2,0.6);
      gb.box(bw,bh,bw*rand(.6,1.2),'concrete',rand(-halfW+1,halfW-1),bh/2+0.2,rand(-halfD+1,halfD-1),rand(0,3),1.5);
    }
  }

  // door frame + step
  gb.box(doorW+0.3,0.14,0.6,'concrete',0,0.09,halfD+0.28,0,1.2);
  gb.box(0.1,doorH,0.34,'dark',-doorW/2,halfD+0.02,0,0,1);
  gb.box(0.1,doorH,0.34,'dark',doorW/2,halfD+0.02,0,0,1);

  // window glass panes (thin)
  const glassAt=(x,y,z,ry,ww,hh)=>{
    const g=new THREE.PlaneGeometry(ww,hh);
    g.applyMatrix4(new M4().makeRotationY(ry).setPosition(x,y,z));
    gb.add(g,'glass',null,null);
  };
  if(kind!=='ruin'){
    glassAt(0,sill+winH/2,-halfD+0.02,0,winW,winH);
    glassAt(halfW-0.02,sill+winH/2,0,Math.PI/2,winW,winH);
    glassAt(-halfW+0.02,sill+winH/2,0,Math.PI/2,winW,winH);
    if(w>7){ glassAt(-w*0.3,sill+winH/2,halfD-0.02,0,winW,winH); glassAt(w*0.3,sill+winH/2,halfD-0.02,0,winW,winH); }
  }

  group.userData.colliders=cols;
  group.userData.size={w,d,h:totalH};
  group.userData.gb=gb;
  group.userData.rot=rot;
  return group;
}

// ---------------------------------------------------------------- instancing helper
function plainify(g){
  const attrs=g.attributes;
  for(const name in attrs){
    const a=attrs[name];
    if(!a.isInterleavedBufferAttribute) continue;
    const n=a.count, size=a.itemSize, arr=new Float32Array(n*size);
    for(let i=0;i<n;i++){
      arr[i*size]=a.getX(i);
      if(size>1) arr[i*size+1]=a.getY(i);
      if(size>2) arr[i*size+2]=a.getZ(i);
      if(size>3) arr[i*size+3]=a.getW(i);
    }
    g.setAttribute(name,new THREE.BufferAttribute(arr,size));
  }
  return g;
}

function prepModel(gltfScene){
  const parts=[];
  gltfScene.updateMatrixWorld(true);
  const byMat=new Map();
  gltfScene.traverse(o=>{
    if(!o.isMesh) return;
    const mat=o.material;
    if(!byMat.has(mat)) byMat.set(mat,[]);
    let g=o.geometry.clone();
    plainify(g);
    g.applyMatrix4(o.matrixWorld);
    for(const k of Object.keys(g.attributes)) if(!['position','normal','uv'].includes(k)) g.deleteAttribute(k);
    if(!g.index){ const n=g.attributes.position.count; const idx=new Uint32Array(n); for(let i=0;i<n;i++) idx[i]=i; g.setIndex(new THREE.BufferAttribute(idx,1)); }
    else if(!(g.index.array instanceof Uint32Array)){ g.setIndex(new THREE.BufferAttribute(new Uint32Array(g.index.array),1)); }
    if(!g.attributes.normal) g.computeVertexNormals();
    if(!g.attributes.uv){ g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(g.attributes.position.count*2),2)); }
    byMat.get(mat).push(g);
  });
  for(const [mat,list] of byMat){
    const merged=mergeGeometries(list,false);
    if(!merged) continue;
    merged.computeBoundingBox();
    mat.envMapIntensity=mat.envMapIntensity??0.7;
    parts.push({geo:merged,mat});
    list.forEach(g=>g.dispose());
  }
  const box=new THREE.Box3();
  parts.forEach(p=>{ p.geo.computeBoundingBox(); box.union(p.geo.boundingBox); });
  return {parts,box};
}

class Scatter{
  constructor(model, count){
    this.model=model; this.count=count;
    this.items=[]; // {x,z,y,s,ry}
  }
  add(x,z,s,ry,y){ this.items.push({x,z,s,ry,y}); }
  finalize(parent){
    if(!this.items.length) return;
    const {parts}=this.model;
    const m=new M4(), q=new THREE.Quaternion(), sc=new V3();
    for(const p of parts){
      const inst=new THREE.InstancedMesh(p.geo,p.mat,this.items.length);
      inst.castShadow=true; inst.receiveShadow=true;
      inst.frustumCulled=true;
      for(let i=0;i<this.items.length;i++){
        const it=this.items[i];
        const y=it.y!==undefined?it.y:heightAt(it.x,it.z);
        q.setFromAxisAngle(new V3(0,1,0),it.ry);
        sc.set(it.s,it.s,it.s);
        m.compose(new V3(it.x,y,it.z),q,sc);
        inst.setMatrixAt(i,m);
      }
      inst.instanceMatrix.needsUpdate=true;
      inst.computeBoundingSphere();
      parent.add(inst);
    }
  }
}

// ---------------------------------------------------------------- world
export async function buildWorld(scene,assets,opts={}){
  // build in slices: every step yields to the browser so the page can paint and take taps
  // yield to the browser: give it a frame if one is coming, but never wait on one that is not
  const yieldUI=()=>new Promise(r=>{ let d=false; const f=()=>{ if(!d){ d=true; r(); } };
    requestAnimationFrame(f); setTimeout(f,16); });
  let __stage=0; const STAGES=9;
  const step=async(label)=>{ __stage++; try{ opts.onProgress&&opts.onProgress(__stage/STAGES,label); }catch(e){} await yieldUI(); };
  const {models,tex}=assets;
  const mats=makeMaterials(tex);
  const root=new THREE.Group(); root.name='world'; scene.add(root);
  const colliders=[];
  const blockRects=[]; // for placement rejection {x1,z1,x2,z2}
  const prep={};
  const __mk=Object.keys(models).filter(k=>models[k]);
  for(let __i=0;__i<__mk.length;__i++){
    prep[__mk[__i]]=prepModel(models[__mk[__i]].scene);
    if((__i%4)===3) await step('المجسمات '+(__i+1)+'/'+__mk.length);
  }
  await step('المجسمات');

  const layout=[
    {x:-27,z:13,w:10,d:7.5,h:3.3,rot:0.12,kind:'house'},
    {x:-9,z:14,w:9,d:7,h:3.2,rot:-0.08,kind:'house'},
    {x:10,z:12.5,w:11,d:8,h:3.4,rot:0.05,kind:'house'},
    {x:30,z:15,w:17,d:11,h:5.2,rot:0.02,kind:'warehouse'},
    {x:-25,z:-13,w:9.5,d:7,h:3.3,rot:3.05,kind:'house'},
    {x:-5,z:-12.5,w:10,d:7.5,h:3.2,rot:3.18,kind:'house'},
    {x:15,z:-13.5,w:9,d:7,h:3.1,rot:2.98,kind:'house'},
    {x:33,z:-12,w:9,d:7,h:3.0,rot:2.9,kind:'ruin'},
    {x:-44,z:3,w:6.5,d:5.5,h:2.9,rot:1.6,kind:'house'},
    {x:2,z:31,w:9,d:7,h:3.2,rot:1.62,kind:'house'},
    {x:-40,z:-31,w:15,d:10,h:4.8,rot:0.7,kind:'warehouse'},
    {x:46,z:33,w:8,d:6.5,h:3.0,rot:2.2,kind:'ruin'},
    {x:-18,z:34,w:7,d:6,h:2.8,rot:1.4,kind:'house'}
  ];
  // ---------------- terrain
  const SIZE=330, SEG=170;
  const geo=new THREE.PlaneGeometry(SIZE,SIZE,SEG,SEG);
  geo.rotateX(-Math.PI/2);
  const pos=geo.attributes.position;
  for(let i=0;i<pos.count;i++){ pos.setY(i,heightAt(pos.getX(i),pos.getZ(i))); }
  geo.computeVertexNormals();
  const nrm=geo.attributes.normal;
  const colors=new Float32Array(pos.count*3);
  // these are TINT FACTORS (near 1.0), multiplied with the grass colour map - not absolute colours,
  // otherwise map * dark vertex colour double-darkens the whole ground to black.
  const cGrass=new THREE.Color().setRGB(0.90,0.95,0.78), cDry=new THREE.Color().setRGB(1.08,1.02,0.80), cDirt=new THREE.Color().setRGB(0.86,0.70,0.52), cRock=new THREE.Color().setRGB(0.92,0.92,0.88);
  const sm=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i), z=pos.getZ(i);
    const slope=1-nrm.getY(i);
    let roadBand=sm(1-Math.abs(z)/6.0)*0.9;
    for(const L of layout){
      const dx=Math.abs(x-L.x), z0=Math.min(0,L.z), z1=Math.max(0,L.z);
      const dz=z<z0?z0-z:(z>z1?z-z1:0);
      roadBand=Math.max(roadBand,sm(1-Math.hypot(dx,dz)/3.6)*0.85);
    }
    const macro=fbm(x*0.012+31,z*0.012-17,2)*0.5+0.5;
    const dirtMix=clamp(slope*2.6+roadBand*0.85+macro*0.12,0,0.92);
    const c=cGrass.clone().lerp(cDry,clamp(macro*0.55+0.3,0,1)).lerp(cDirt,clamp(dirtMix,0,1)).lerp(cRock,clamp((slope-0.3)*2.2,0,1));
    c.multiplyScalar(0.95+macro*0.08);
    colors[i*3]=c.r; colors[i*3+1]=c.g; colors[i*3+2]=c.b;
  }
  geo.setAttribute('color',new THREE.BufferAttribute(colors,3));
  geo.computeVertexNormals();
  const groundMat=mats.ground.clone();
  groundMat.envMapIntensity=0.18;
  groundMat.roughnessMap=null;  // the grass roughness map is dark -> near-zero roughness -> a wet mirror sheen across the whole field
  groundMat.vertexColors=true; groundMat.color.setRGB(1.02,1.05,0.86); groundMat.roughness=1; groundMat.metalness=0;
  if(groundMat.map){ groundMat.map=groundMat.map.clone(); groundMat.map.wrapS=groundMat.map.wrapT=THREE.RepeatWrapping; groundMat.map.repeat.set(70,70); groundMat.map.needsUpdate=true; }
  if(groundMat.normalMap){ groundMat.normalScale.set(0.35,0.35); groundMat.normalMap=groundMat.normalMap.clone(); groundMat.normalMap.wrapS=groundMat.normalMap.wrapT=THREE.RepeatWrapping; groundMat.normalMap.repeat.set(70,70); groundMat.normalMap.needsUpdate=true; }
  // a second, much tighter detail layer multiplied into the grass so the ground has texture under the
  // player's feet instead of flat colour and an obvious 70x70 tile
  const detTex=detailTexture();
  groundMat.onBeforeCompile=(sh)=>{
    sh.uniforms.detailMap={value:detTex};
    sh.uniforms.detailScale={value:52.0};
    sh.fragmentShader='uniform sampler2D detailMap;\nuniform float detailScale;\n'+sh.fragmentShader
      .replace('#include <map_fragment>',`#include <map_fragment>
      {
        vec2 duv=vMapUv*detailScale;
        float d1=texture2D(detailMap,duv).r;
        float d2=texture2D(detailMap,duv*2.9+vec2(0.37,0.71)).g;
        float d=mix(d1,d2,0.45);
        diffuseColor.rgb*=mix(1.0,d*1.7,0.5);
      }`);
  };
  groundMat.customProgramCacheKey=()=>'ground-detail-1';
  const ground=new THREE.Mesh(geo,groundMat);
  ground.receiveShadow=true; ground.castShadow=false;
  root.add(ground);

  await step('الأرض');

  // ---------------- roads & paths (draped over the terrain)
  const roadMat=(()=>{
    const m=mats.dirt.clone();
    m.color.setRGB(1.25,1.10,0.92); m.roughness=1; m.metalness=0; m.roughnessMap=null;
    if(m.map){ m.map=m.map.clone(); m.map.wrapS=m.map.wrapT=THREE.RepeatWrapping; m.map.repeat.set(1,1); }
    if(m.normalMap){ m.normalMap=m.normalMap.clone(); m.normalMap.wrapS=m.normalMap.wrapT=THREE.RepeatWrapping; }
    m.side=THREE.DoubleSide;
    m.polygonOffset=true; m.polygonOffsetFactor=-2; m.polygonOffsetUnits=-2;
    return m;
  })();
  function roadQuad(x1,z1,x2,z2,width){
    const dx=x2-x1, dz=z2-z1, len=Math.hypot(dx,dz);
    const nx=-dz/len, nz=dx/len;
    const segs=Math.max(2,Math.ceil(len/2.5));
    const pos=[],uv=[],idx=[];
    for(let i=0;i<=segs;i++){
      const t=i/segs, cx=x1+dx*t, cz=z1+dz*t;
      for(const sgn of [-1,1]){
        const px=cx+nx*sgn*width/2, pz=cz+nz*sgn*width/2;
        pos.push(px,heightAt(px,pz)+0.035,pz);
        uv.push(t*len/3.2, sgn>0?1:0);
      }
      if(i<segs){ const a=i*2; idx.push(a,a+1,a+2,a+1,a+3,a+2); }
    }
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    g.setIndex(idx); g.computeVertexNormals();
    const nrm=g.attributes.normal;
    for(let i=0;i<nrm.count;i++) nrm.setXYZ(i,0,1,0);
    nrm.needsUpdate=true;
    return g;
  }
  {
    const roadGeos=[];
    roadGeos.push(roadQuad(-78,0,78,0,4.4));
    roadGeos.push(roadQuad(0,0,0,52,3.4));
    roadGeos.push(roadQuad(0,0,-34,0,4.2));
    for(const L of layout){
      roadGeos.push(roadQuad(L.x,L.z*0.98,L.x,0,2.2));
    }
    const merged=mergeGeometries(roadGeos,false);
    const roadMesh=new THREE.Mesh(merged,roadMat);
    roadMesh.receiveShadow=true; roadMesh.renderOrder=1;
    root.add(roadMesh);
    roadGeos.forEach(g=>g.dispose());
  }

  await step('الطرق');

  // ---------------- sky + lights
  const pmrem=new THREE.PMREMGenerator(opts.renderer);
  pmrem.compileEquirectangularShader();
  if(tex.sky){
    const envRT=pmrem.fromEquirectangular(tex.sky);
    scene.environment=envRT.texture;
    tex.sky.mapping=THREE.EquirectangularReflectionMapping;
    scene.background=tex.sky;
    scene.backgroundIntensity=1.0;
  }else{
    scene.background=new THREE.Color(0x8fa6b8);
  }
  pmrem.dispose();
  scene.fog=new THREE.Fog(0xd8cdb8,42,Q.fogFar);

  const hemi=new THREE.HemisphereLight(0xa8c8ff,0x7a6848,1.05); scene.add(hemi);
  const sun=new THREE.DirectionalLight(0xffd7a0,3.4);
  sun.position.set(78,34,44);
  sun.castShadow=Q.shadows;
  sun.shadow.mapSize.set(Q.shadowSize,Q.shadowSize);
  sun.shadow.camera.near=1; sun.shadow.camera.far=180;
  const sc=42; sun.shadow.camera.left=-sc; sun.shadow.camera.right=sc; sun.shadow.camera.top=sc; sun.shadow.camera.bottom=-sc;
  sun.shadow.bias=-0.0006; sun.shadow.normalBias=0.035;
  scene.add(sun); scene.add(sun.target);
  const fill=new THREE.DirectionalLight(0x7fa4d8,0.45); fill.position.set(-60,22,-40); scene.add(fill);
  const rim=new THREE.DirectionalLight(0xffc98a,0.5); rim.position.set(-30,18,60); scene.add(rim);

  await step('السماء');

  // ---------------- village
  const buildings=[];
  let bseed=7;
  for(const L of layout){
    const b=makeBuilding({w:L.w,d:L.d,h:L.h,kind:L.kind,rot:L.rot,seed:bseed++});
    const y=heightAt(L.x,L.z);
    b.position.set(L.x,y-0.15,L.z);
    b.rotation.y=L.rot;
    b.userData.gb.build(mats,b);
    b.traverse(o=>{ if(o.isMesh){ o.castShadow=true; o.receiveShadow=true; } });
    root.add(b);
    buildings.push(b);
    // world-space colliders
    const c=Math.cos(L.rot),s=Math.sin(L.rot);
    for(const col of b.userData.colliders){
      const cx=(col.x1+col.x2)/2, cz=(col.z1+col.z2)/2;
      const hx=(col.x2-col.x1)/2, hz=(col.z2-col.z1)/2;
      const wx=L.x+cx*c+cz*s, wz=L.z-cx*s+cz*c;
      const ex=Math.abs(hx*c)+Math.abs(hz*s), ez=Math.abs(hx*s)+Math.abs(hz*c);
      colliders.push({x1:wx-ex,z1:wz-ez,x2:wx+ex,z2:wz+ez,y1:y-0.3,y2:y+col.y2,solid:col.solid});
    }
    blockRects.push({x1:L.x-L.w/2-2,z1:L.z-L.d/2-2,x2:L.x+L.w/2+2,z2:L.z+L.d/2+2});
  }

  const blocked=(x,z,pad=0)=>blockRects.some(r=>x>r.x1-pad&&x<r.x2+pad&&z>r.z1-pad&&z<r.z2+pad);

  await step('القرية');

  // ---------------- props
  const propScatter={};
  const addProp=(name,x,z,s=1,ry=rand(0,6.28),y)=>{
    if(!prep[name]) return;
    (propScatter[name]=propScatter[name]||new Scatter(prep[name],0));
    propScatter[name].add(x,z,s,ry,y);
  };
  const rnd=mulberry32(4242);
  const spots=[
    ['old_military_crate',-13,7.5],['old_military_crate',-12.2,6.6],['wooden_crate_01',9,7.4],
    ['Barrel_01',12,6.8],['Barrel_01',11.3,7.6],['barrel_03',-30,9],['metal_jerrycan',-29.4,8.2],
    ['covered_car',24,7.5],['covered_car',-36,-6],['old_tyre',21,9],['old_tyre',25,10.5],
    ['concrete_road_barrier',-20,4],['concrete_road_barrier',-18.6,3.2],['concrete_road_barrier_02',6,-4.5],
    ['ammo_box',-6.5,7],['ammo_box',-5.8,7.4],['cement_bag',31,8.5],['cement_bag',31.9,9.1],
    ['trashbag',-9,9.6],['trashbag',-8.3,9.2],['metal_trash_can',-27,9.4],
    ['utility_box_01',-21,10],['utility_box_01',17,-9],
    ['street_lamp_01',-16,5.2],['street_lamp_01',8,5.2],['street_lamp_01',-1,-5.2],
    ['wooden_bucket_01',-3,9.8],['tree_stump_01',18,26],['dead_tree_trunk',-32,22],
    ['rock_09',-52,18],['rock_09',48,14],['rock_09',40,-30],['rock_09',-46,-24]
  ];
  for(const [n,x,z] of spots){ addProp(n,x+rand(-.3,.3),z+rand(-.3,.3),rand(.9,1.15)); }
  // street clutter: crates, barrels, tyres, bags, barriers along both kerbs
  const clutter=['old_military_crate','wooden_crate_01','Barrel_01','barrel_03','old_tyre','cement_bag',
                 'trashbag','ammo_box','metal_jerrycan','concrete_road_barrier','concrete_road_barrier_02'];
  for(let i=0;i<46;i++){
    const x=rand(-58,58);
    const side=Math.random()<0.5?1:-1;
    const z=side*rand(5.6,9.4);
    if(blocked(x,z,0.4)) continue;
    addProp(pick(clutter),x,z,rand(.85,1.2),rand(0,6.28));
  }
  // low walls and fence runs close to the street for cover and depth
  for(let i=0;i<10;i++){
    const x=-50+i*11+rand(-1.5,1.5), side=Math.random()<0.5?1:-1;
    addProp('concrete_road_barrier',x,side*6.2,1,side>0?0:Math.PI);
  }
  // sandbag-ish barriers from cement bags around the square
  for(let i=0;i<14;i++){ addProp('cement_bag',-4+i*0.62,-3.6,1,rand(0,3)); }
  for(const name in propScatter){ const sc=propScatter[name]; sc.count=sc.items.length; sc.finalize(root); }

  // fences: chainlink segments around the village edge
  const fenceScatter=new Scatter(prep.modular_chainlink_fence,0);
  const fenceRuns=[
    {x:-52,z:24,len:30,rot:0.1},{x:52,z:-24,len:26,rot:0.05},{x:-14,z:44,len:22,rot:1.5}
  ];
  for(const f of fenceRuns){
    const n=Math.floor(f.len/3);
    for(let i=0;i<n;i++){
      const t=(i-(n-1)/2)*3;
      const x=f.x+Math.cos(f.rot)*t, z=f.z-Math.sin(f.rot)*t;
      fenceScatter.add(x,z,1,f.rot);
    }
  }
  fenceScatter.count=fenceScatter.items.length; fenceScatter.finalize(root);

  // power poles along the road (only if the model is present)
  if(prep.modular_electricity_poles){
    const poleScatter=new Scatter(prep.modular_electricity_poles,0);
    for(let i=0;i<5;i++){ poleScatter.add(-40+i*20,6.5,1,0); }
    poleScatter.count=poleScatter.items.length; poleScatter.finalize(root);
  }

  await step('الأغراض');

  // ---------------- vegetation
  const treeKinds=['quiver_tree_01','island_tree_01','island_tree_02','tree_small_02','fir_sapling'];
  const treeScatters=treeKinds.map(k=>prep[k]?new Scatter(prep[k],0):null);
  const placed=[];
  let tries=0;
  while(placed.length<Q.trees && tries<Q.trees*30){
    tries++;
    const a=rand(0,Math.PI*2), r=rand(7,150);
    const x=Math.cos(a)*r, z=Math.sin(a)*r;
    if(blocked(x,z,1.2)) continue;
    if(placed.some(p=>Math.hypot(p.x-x,p.z-z)<3.6)) continue;
    const kind=randInt(0,treeKinds.length-1);
    const sc=treeScatters[kind]; if(!sc) continue;
    sc.add(x,z,rand(1.1,2.1),rand(0,6.28));
    placed.push({x,z});
    if((placed.length%25)===0) await step('الشجر '+placed.length+'/'+Q.trees);
  }
  // hand-placed trees along the street so a street-level view has depth
  const streetTrees=[[-34,9.5],[-30,10.5],[-19,-9.5],[-14,-10.5],[-2,10.5],[2,11.5],[6,-10],[11,-10.5],
    [19,9],[23,9.8],[27,-9.5],[31,-8.8],[38,10],[42,9],[46,-9.5],[-46,-9],[-40,-10],[52,8],[56,9],[60,-9],[-52,10]];
  for(const [tx,tz] of streetTrees){
    if(blocked(tx,tz,0.5)) continue;
    const kind=randInt(0,treeKinds.length-1), sc=treeScatters[kind];
    if(sc){ sc.add(tx,tz,rand(1.3,2.2),rand(0,6.28)); placed.push({x:tx,z:tz}); }
  }
  treeScatters.forEach(sc=>{ if(sc){ sc.count=sc.items.length; sc.finalize(root); } });

  // shrub_01 is 45k triangles for a bush; fern_02 is 6k and nettle_plant 10k, and at this size
  // on a phone the difference is invisible while the cost is not
  const bushKinds=['fern_02','nettle_plant','fern_02'];
  const bushScatters=bushKinds.map(k=>prep[k]?new Scatter(prep[k],0):null);
  // these models are 25k-45k triangles each, so the count has to follow the quality level:
  // at 340 bushes they alone were about ten million triangles a frame
  const bushN=Math.max(60,Math.round(Q.grass*1.3));
  for(let i=0;i<bushN;i++){
    const a=rand(0,Math.PI*2), r=rand(4,130);
    const x=Math.cos(a)*r, z=Math.sin(a)*r;
    if(blocked(x,z,0.2)) continue;
    const k=randInt(0,2), sc=bushScatters[k]; if(!sc) continue;
    sc.add(x,z,rand(.7,1.4),rand(0,6.28));
  }
  bushScatters.forEach(sc=>{ if(sc){ sc.count=sc.items.length; sc.finalize(root); } });

  if(prep.grass_medium_01){
    const gs=new Scatter(prep.grass_medium_01,0);
    for(let i=0;i<Q.grass;i++){
      const a=rand(0,Math.PI*2), r=rand(2,95);
      const x=Math.cos(a)*r, z=Math.sin(a)*r;
      if(blocked(x,z,-0.5)) continue;
      gs.add(x,z,rand(.9,2.0),rand(0,6.28));
    }
    gs.count=gs.items.length; gs.finalize(root);
  }

  // rubble/detail near ruins
  for(let i=0;i<40;i++){
    const b=buildings[randInt(0,buildings.length-1)];
    const x=b.position.x+rand(-8,8), z=b.position.z+rand(-8,8);
    addProp('rock_09',x,z,rand(.3,.8),rand(0,6));
  }
  for(const name in propScatter){
    if(propScatter[name]._done) continue;
    propScatter[name].count=propScatter[name].items.length;
  }
  // rebuild any scatter that gained items after finalize
  for(const name in propScatter){
    if(propScatter[name].items.length && !propScatter[name].finalized){
      // already finalized ones are skipped by flag below
    }
  }

  await step('النباتات');

  // ---------------- collision
  const tmpV=new V3();
  function resolve(pos,radius=0.36,height=1.7){
    // ground
    const gy=heightAt(pos.x,pos.z);
    let groundY=gy;
    // building floors
    for(const b of buildings){
      const s=b.userData.size, c=Math.cos(b.rotation.y), sn=Math.sin(b.rotation.y);
      const dx=pos.x-b.position.x, dz=pos.z-b.position.z;
      const lx=dx*c-dz*sn, lz=dx*sn+dz*c;
      if(Math.abs(lx)<s.w/2-0.2&&Math.abs(lz)<s.d/2-0.2){ groundY=Math.max(groundY,b.position.y+0.3); }
    }
    if(pos.y<groundY+height*0.5) pos.y=groundY+height*0.5;
    for(const c of colliders){
      if(!c.solid) continue;
      if(pos.y-height*0.5>c.y2||pos.y+height*0.5<c.y1) continue;
      const cx=clamp(pos.x,c.x1,c.x2), cz=clamp(pos.z,c.z1,c.z2);
      const dx=pos.x-cx, dz=pos.z-cz;
      const d2=dx*dx+dz*dz;
      if(d2>radius*radius) continue;
      if(d2>1e-6){
        const d=Math.sqrt(d2); pos.x=cx+dx/d*radius; pos.z=cz+dz/d*radius;
      }else{
        // inside: push out along smallest axis
        const l=pos.x-c.x1, r=c.x2-pos.x, t=pos.z-c.z1, b=c.z2-pos.z;
        const m=Math.min(l,r,t,b);
        if(m===l) pos.x=c.x1-radius; else if(m===r) pos.x=c.x2+radius;
        else if(m===t) pos.z=c.z1-radius; else pos.z=c.z2+radius;
      }
    }
    return groundY;
  }

  await step('التصادم');

  // ---------------- spawn points (outside village, on open ground)
  const spawns=[];
  for(let i=0;i<24;i++){
    const a=(i/24)*Math.PI*2, r=rand(58,86);
    const x=Math.cos(a)*r, z=Math.sin(a)*r;
    if(blocked(x,z,1)) continue;
    spawns.push(new V3(x,heightAt(x,z),z));
  }

  const playerStart=new V3(0,heightAt(0,4)+1.7,8);

  function update(dt,camPos){
    // keep the sun shadow frustum around the player
    sun.target.position.set(camPos.x,0,camPos.z);
    sun.position.set(camPos.x+78,camPos.y+34,camPos.z+44);
    sun.target.updateMatrixWorld();
  }

  return {root,ground,colliders,buildings,heightAt,normalAt,resolve,spawns,playerStart,update,sun,mats,prep,blocked};
}
