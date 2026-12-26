import * as THREE from 'three';
import { rand, clamp } from './util.js';

const V3=THREE.Vector3;

function glowTexture(){
  const c=document.createElement('canvas'); c.width=c.height=64;
  const g=c.getContext('2d');
  const grd=g.createRadialGradient(32,32,0,32,32,32);
  grd.addColorStop(0,'rgba(255,255,255,1)');
  grd.addColorStop(.25,'rgba(255,230,160,.95)');
  grd.addColorStop(.55,'rgba(255,150,40,.55)');
  grd.addColorStop(1,'rgba(255,90,0,0)');
  g.fillStyle=grd; g.fillRect(0,0,64,64);
  const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; return t;
}
function flashTexture(){
  const S=128, c=document.createElement('canvas'); c.width=c.height=S;
  const g=c.getContext('2d'), h=S/2;
  // soft hot core
  const grd=g.createRadialGradient(h,h,0,h,h,h*0.55);
  grd.addColorStop(0,'rgba(255,255,255,1)');
  grd.addColorStop(.22,'rgba(255,244,214,.98)');
  grd.addColorStop(.5,'rgba(255,186,90,.55)');
  grd.addColorStop(1,'rgba(255,120,20,0)');
  g.fillStyle=grd; g.beginPath(); g.arc(h,h,h*0.55,0,6.2832); g.fill();
  // irregular spikes, the thing that makes it read as burning gas rather than a ball
  g.globalCompositeOperation='lighter';
  for(let i=0;i<7;i++){
    const a=(i/7)*6.2832+rand(-0.25,0.25), len=h*rand(0.55,1.0), w=h*rand(0.06,0.14);
    const gx=Math.cos(a), gy=Math.sin(a);
    const lg=g.createLinearGradient(h,h,h+gx*len,h+gy*len);
    lg.addColorStop(0,'rgba(255,240,200,.95)');
    lg.addColorStop(.55,'rgba(255,170,60,.45)');
    lg.addColorStop(1,'rgba(255,110,0,0)');
    g.fillStyle=lg; g.beginPath();
    g.moveTo(h-gy*w,h+gx*w); g.lineTo(h+gx*len,h+gy*len); g.lineTo(h+gy*w,h-gx*w); g.closePath(); g.fill();
  }
  const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; return t;
}
function holeTexture(){
  const c=document.createElement('canvas'); c.width=c.height=64;
  const g=c.getContext('2d');
  g.clearRect(0,0,64,64);
  const grd=g.createRadialGradient(32,32,2,32,32,30);
  grd.addColorStop(0,'rgba(10,8,6,1)');
  grd.addColorStop(.35,'rgba(25,20,16,.95)');
  grd.addColorStop(.7,'rgba(60,50,40,.35)');
  grd.addColorStop(1,'rgba(80,70,60,0)');
  g.fillStyle=grd; g.beginPath(); g.arc(32,32,30,0,7); g.fill();
  for(let i=0;i<14;i++){ g.strokeStyle='rgba(20,16,12,'+(0.25+Math.random()*0.4)+')'; g.lineWidth=1+Math.random()*1.5;
    g.beginPath(); const a=Math.random()*6.28, r1=6+Math.random()*6, r2=14+Math.random()*16;
    g.moveTo(32+Math.cos(a)*r1,32+Math.sin(a)*r1); g.lineTo(32+Math.cos(a)*r2,32+Math.sin(a)*r2); g.stroke(); }
  const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; return t;
}
function bloodTexture(){
  const c=document.createElement('canvas'); c.width=c.height=64;
  const g=c.getContext('2d');
  const grd=g.createRadialGradient(32,32,1,32,32,30);
  grd.addColorStop(0,'rgba(120,8,8,.95)'); grd.addColorStop(.6,'rgba(90,6,6,.55)'); grd.addColorStop(1,'rgba(70,4,4,0)');
  g.fillStyle=grd; g.beginPath(); g.arc(32,32,30,0,7); g.fill();
  const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; return t;
}
function smokeTexture(){
  const c=document.createElement('canvas'); c.width=c.height=64;
  const g=c.getContext('2d');
  const grd=g.createRadialGradient(32,32,2,32,32,32);
  grd.addColorStop(0,'rgba(210,205,195,.85)'); grd.addColorStop(.5,'rgba(170,165,155,.35)'); grd.addColorStop(1,'rgba(150,145,135,0)');
  g.fillStyle=grd; g.fillRect(0,0,64,64);
  const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; return t;
}

export class FX{
  constructor(scene){
    this.scene=scene;
    this.glowTex=glowTexture(); this.flashTex=flashTexture(); this.holeTex=holeTexture(); this.bloodTex=bloodTexture(); this.smokeTex=smokeTexture();
    this.tracers=[]; this.parts=[]; this.casings=[]; this.decals=[]; this.flashes=[];
    this.maxDecals=60;

    // muzzle flash sprite
    const mat=new THREE.SpriteMaterial({map:this.flashTex,color:0xffe0a8,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false});
    this.muzzle=new THREE.Sprite(mat); this.muzzle.scale.set(0.16,0.16,1); this.muzzle.visible=false;
    scene.add(this.muzzle);
    this.muzzleLight=new THREE.PointLight(0xffb060,0,7,2); scene.add(this.muzzleLight);

    // pooled point clouds for sparks/blood/smoke
    this.pool=[];
  }

  flashAt(pos,scale=1){
    this.muzzle.position.copy(pos); this.muzzle.visible=true;
    this.muzzle.material.rotation=rand(0,6.28);
    this.muzzle.scale.set(rand(.06,.085)*scale,rand(.045,.065)*scale,1);
    this.muzzle.userData.t=location.search.includes('flashhold')?1.5:0.045;
    this.muzzleLight.position.copy(pos); this.muzzleLight.intensity=2.6*scale;
  }

  tracer(from,to,color=0xffd9a0){
    const dir=new V3().subVectors(to,from);
    const len=dir.length(); if(len<0.2) return;
    const g=new THREE.CylinderGeometry(0.012,0.012,len,5,1,true);
    g.translate(0,len/2,0);
    const m=new THREE.MeshBasicMaterial({color,transparent:true,opacity:.9,blending:THREE.AdditiveBlending,depthWrite:false});
    const mesh=new THREE.Mesh(g,m);
    mesh.position.copy(from);
    mesh.quaternion.setFromUnitVectors(new V3(0,1,0),dir.clone().normalize());
    this.scene.add(mesh);
    this.tracers.push({mesh,t:0.06,life:0.06});
  }

  impact(pos,normal,{blood=false,dust=true}={}){
    // decal
    const geo=new THREE.PlaneGeometry(blood?0.32:0.18,blood?0.32:0.18);
    const mat=new THREE.MeshBasicMaterial({map:blood?this.bloodTex:this.holeTex,transparent:true,depthWrite:false,
      polygonOffset:true,polygonOffsetFactor:-4,opacity:blood?0.85:0.95});
    const d=new THREE.Mesh(geo,mat);
    d.position.copy(pos).addScaledVector(normal,0.012);
    d.lookAt(pos.clone().add(normal));
    d.rotateZ(rand(0,6.28));
    this.scene.add(d);
    this.decals.push(d);
    if(this.decals.length>this.maxDecals){ const old=this.decals.shift(); this.scene.remove(old); old.geometry.dispose(); old.material.dispose(); }

    // particles
    const n=blood?9:7;
    for(let i=0;i<n;i++){
      const s=new THREE.Sprite(new THREE.SpriteMaterial({map:blood?this.bloodTex:this.smokeTex,
        color:blood?0xb02020:0xb9ae9c,transparent:true,opacity:blood?.9:.5,depthWrite:false,blending:blood?THREE.NormalBlending:THREE.NormalBlending}));
      s.position.copy(pos);
      s.scale.setScalar(blood?rand(.08,.2):rand(.12,.3));
      this.scene.add(s);
      this.parts.push({s,v:normal.clone().multiplyScalar(rand(1,3)).add(new V3(rand(-1.4,1.4),rand(.4,2.2),rand(-1.4,1.4))),
        t:blood?.5:.7,life:blood?.5:.7,g:blood?9:2.2});
    }
    if(dust && !blood){
      const s=new THREE.Sprite(new THREE.SpriteMaterial({map:this.smokeTex,color:0xcfc6b6,transparent:true,opacity:.35,depthWrite:false}));
      s.position.copy(pos).addScaledVector(normal,0.1); s.scale.setScalar(rand(.3,.5));
      this.scene.add(s); this.parts.push({s,v:normal.clone().multiplyScalar(0.6).add(new V3(0,0.5,0)),t:1.1,life:1.1,g:-0.2});
    }
  }

  casing(pos,dir){
    if(this.casings.length>24) return;
    const g=new THREE.CylinderGeometry(0.011,0.011,0.042,6);
    const m=new THREE.MeshStandardMaterial({color:0xc9a227,metalness:1,roughness:.35});
    const mesh=new THREE.Mesh(g,m); mesh.position.copy(pos);
    mesh.rotation.set(rand(0,3),rand(0,3),rand(0,3));
    this.scene.add(mesh);
    this.casings.push({mesh,v:new V3(dir.x*rand(1.4,2.4)+rand(-.6,.6),rand(1.2,2.2),dir.z*rand(1.4,2.4)+rand(-.6,.6)),
      spin:new V3(rand(-14,14),rand(-14,14),rand(-14,14)),t:2.4});
  }

  explosion(pos,scale=1){
    for(let i=0;i<16;i++){
      const s=new THREE.Sprite(new THREE.SpriteMaterial({map:this.glowTex,color:0xffa040,transparent:true,
        opacity:.9,depthWrite:false,blending:THREE.AdditiveBlending}));
      s.position.copy(pos); s.scale.setScalar(rand(.4,1.1)*scale);
      this.scene.add(s);
      this.parts.push({s,v:new V3(rand(-4,4),rand(1,5),rand(-4,4)),t:.55,life:.55,g:-3});
    }
    const l=new THREE.PointLight(0xff8030,40*scale,18,2); l.position.copy(pos); this.scene.add(l);
    this.flashes.push({l,t:.25,life:.25,i:40*scale});
    for(let i=0;i<10;i++){
      const s=new THREE.Sprite(new THREE.SpriteMaterial({map:this.smokeTex,color:0x3a3630,transparent:true,opacity:.6,depthWrite:false}));
      s.position.copy(pos).add(new V3(rand(-1,1),rand(0,2),rand(-1,1))); s.scale.setScalar(rand(.8,1.8)*scale);
      this.scene.add(s); this.parts.push({s,v:new V3(rand(-1.2,1.2),rand(.8,2),rand(-1.2,1.2)),t:1.6,life:1.6,g:-.3});
    }
  }

  update(dt){
    if(this.muzzle.visible){ this.muzzle.userData.t-=dt; if(this.muzzle.userData.t<=0) this.muzzle.visible=false; }
    this.muzzleLight.intensity=Math.max(0,this.muzzleLight.intensity-dt*120);

    for(let i=this.tracers.length-1;i>=0;i--){
      const t=this.tracers[i]; t.t-=dt;
      t.mesh.material.opacity=Math.max(0,t.t/t.life)*0.9;
      if(t.t<=0){ this.scene.remove(t.mesh); t.mesh.geometry.dispose(); t.mesh.material.dispose(); this.tracers.splice(i,1); }
    }
    for(let i=this.parts.length-1;i>=0;i--){
      const p=this.parts[i]; p.t-=dt;
      p.v.y-=p.g*dt;
      p.s.position.addScaledVector(p.v,dt);
      p.s.material.opacity=Math.max(0,p.t/p.life)*(p.s.material.blending===THREE.AdditiveBlending?1:0.75);
      const k=1+dt*0.9; p.s.scale.multiplyScalar(k);
      if(p.t<=0){ this.scene.remove(p.s); p.s.material.dispose(); this.parts.splice(i,1); }
    }
    for(let i=this.casings.length-1;i>=0;i--){
      const c=this.casings[i]; c.t-=dt;
      c.v.y-=16*dt; c.mesh.position.addScaledVector(c.v,dt);
      c.mesh.rotation.x+=c.spin.x*dt; c.mesh.rotation.y+=c.spin.y*dt; c.mesh.rotation.z+=c.spin.z*dt;
      if(c.t<=0){ this.scene.remove(c.mesh); c.mesh.geometry.dispose(); c.mesh.material.dispose(); this.casings.splice(i,1); }
    }
    for(let i=this.flashes.length-1;i>=0;i--){
      const f=this.flashes[i]; f.t-=dt; f.l.intensity=Math.max(0,f.i*(f.t/f.life));
      if(f.t<=0){ this.scene.remove(f.l); this.flashes.splice(i,1); }
    }
  }
}
