import * as THREE from 'three';
import { clamp, lerp, damp, rand } from './util.js';

const V3=THREE.Vector3;

function mat(opts){ return new THREE.MeshStandardMaterial(Object.assign({roughness:.6,metalness:.7},opts)); }

export function buildViewmodel(tex){
  const g=new THREE.Group();
  const metal=mat({color:0x707880,metalness:.62,roughness:.42,envMapIntensity:1.6,map:tex.metal3?.color||null,normalMap:tex.metal3?.normal||null});
  const poly=mat({color:0x2f3439,metalness:.15,roughness:.78,envMapIntensity:1.1});
  const steel=mat({color:0x9aa3aa,metalness:.9,roughness:.3,envMapIntensity:1.6});
  const tan=mat({color:0x6b5b43,metalness:.2,roughness:.8});
  const glove=mat({color:0x24211d,metalness:.05,roughness:.92});
  const skin=mat({color:0x8a6a4e,metalness:0,roughness:.85});
  const glassM=new THREE.MeshStandardMaterial({color:0x1a3a44,metalness:.4,roughness:.05,transparent:true,opacity:.55});

  const box=(w,h,d,m,x,y,z,rx=0,ry=0,rz=0)=>{
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);
    mesh.position.set(x,y,z); mesh.rotation.set(rx,ry,rz); mesh.castShadow=false; mesh.receiveShadow=false; g.add(mesh); return mesh;
  };
  const cyl=(r1,r2,h,m,x,y,z,rx=Math.PI/2)=>{
    const mesh=new THREE.Mesh(new THREE.CylinderGeometry(r1,r2,h,10),m);
    mesh.position.set(x,y,z); mesh.rotation.x=rx; g.add(mesh); return mesh;
  };

  // ---- receiver
  box(0.075,0.085,0.30,metal,0,0,-0.06);              // upper
  box(0.072,0.075,0.24,metal,0,-0.075,-0.03);         // lower
  box(0.078,0.012,0.30,poly,0,0.046,-0.06);           // top rail base
  for(let i=0;i<9;i++) box(0.086,0.008,0.012,steel,0,0.055,-0.19+i*0.032); // rail teeth
  // ---- handguard
  box(0.068,0.07,0.30,tan,0,0.004,-0.36);
  for(let i=0;i<6;i++) box(0.072,0.008,0.02,steel,0,0.042,-0.25-i*0.045);
  // ---- barrel + muzzle
  cyl(0.011,0.011,0.30,steel,0,0.008,-0.62);
  cyl(0.019,0.017,0.06,steel,0,0.008,-0.78);
  for(let i=0;i<3;i++) box(0.03,0.008,0.012,steel,0,0.026,-0.775+i*0.018);
  // ---- gas block / front sight
  box(0.03,0.05,0.05,steel,0,0.045,-0.66);
  // ---- magazine (curved: 3 segments)
  box(0.05,0.11,0.075,poly,0,-0.16,-0.02,0.12);
  box(0.048,0.10,0.07,poly,0,-0.25,-0.005,0.28);
  box(0.046,0.05,0.066,poly,0,-0.31,0.02,0.36);
  // ---- grip
  box(0.045,0.13,0.06,poly,0,-0.16,0.11,-0.32);
  // ---- trigger guard
  box(0.03,0.012,0.09,steel,0,-0.115,0.04);
  // ---- stock
  box(0.05,0.07,0.20,poly,0,-0.02,0.19);
  box(0.045,0.11,0.05,poly,0,-0.03,0.30);
  // ---- optic (red dot)
  box(0.05,0.02,0.10,steel,0,0.075,-0.02);
  const tube=cyl(0.032,0.032,0.10,metal,0,0.11,-0.02,Math.PI/2);
  const lens=new THREE.Mesh(new THREE.CircleGeometry(0.028,14),glassM);
  lens.position.set(0,0.11,-0.072); g.add(lens);
  const dot=new THREE.Mesh(new THREE.CircleGeometry(0.0035,8),new THREE.MeshBasicMaterial({color:0xff3322}));
  dot.position.set(0,0.11,-0.0735); g.add(dot); dot.visible=false; g.userData.dot=dot;
  // ---- charging handle
  box(0.012,0.012,0.05,steel,0.045,0.02,0.06);

  // ---- hands (gloved)
  const handR=new THREE.Mesh(new THREE.CapsuleGeometry(0.045,0.10,4,8),glove);
  handR.position.set(0.012,-0.135,0.115); handR.rotation.set(-0.5,0,0.1); g.add(handR);
  const handL=new THREE.Mesh(new THREE.CapsuleGeometry(0.05,0.11,4,8),glove);
  handL.position.set(-0.008,-0.065,-0.36); handL.rotation.set(0.15,0,1.45); g.add(handL);
  const armL=new THREE.Mesh(new THREE.CapsuleGeometry(0.03,0.20,4,8),skin);
  armL.position.set(-0.075,-0.115,-0.26); armL.rotation.set(1.2,0,0.3); g.add(armL);
  const armR=new THREE.Mesh(new THREE.CapsuleGeometry(0.03,0.18,4,8),skin);
  armR.position.set(0.085,-0.20,0.22); armR.rotation.set(-0.95,0,-0.25); g.add(armR);

  g.traverse(o=>{ if(o.isMesh){ o.frustumCulled=false; o.renderOrder=10; } });
  return g;
}

export class Weapon{
  constructor(camera,tex){
    this.camera=camera;
    this.model=buildViewmodel(tex);
    this.basePos=new V3(0.155,-0.205,-0.46);
    this.adsPos=new V3(0,-0.095,-0.28);
    this.model.position.copy(this.basePos);
    this.model.scale.setScalar(0.32);
    camera.add(this.model);
    this.magSize=30; this.mag=30; this.reserve=210;
    this.fireDelay=0.088; this.cool=0; this.reloading=false; this.reloadT=0;
    this.recoil=0; this.recoilVel=0; this.kickZ=0; this.kickRot=0;
    this.ads=0; this.adsTarget=0; this.sway=new THREE.Vector2();
    this.bobT=0; this.shots=0;
    this.muzzleWorld=new V3();
    this.spread=0.006;
  }
  get canFire(){ return this.cool<=0 && this.mag>0 && !this.reloading; }
  fire(){
    if(!this.canFire) return false;
    this.mag--; this.cool=this.fireDelay; this.shots++;
    this.recoil=Math.min(1,this.recoil+0.85);
    this.recoilVel+=rand(2.4,3.6);
    this.kickZ=Math.min(0.055,this.kickZ+0.05);
    this.kickRot=Math.min(0.20,this.kickRot+0.15);
    return true;
  }
  reload(){
    if(this.reloading||this.mag>=this.magSize||this.reserve<=0) return false;
    this.reloading=true; this.reloadT=1.9;
    return true;
  }
  update(dt,moveAmt,sprinting,lookDX,lookDY){
    this.cool=Math.max(0,this.cool-dt);
    this.adsTarget=this.adsTarget; // set externally
    this.ads=damp(this.ads,this.adsTarget,14,dt);
    if(this.reloading){
      this.reloadT-=dt;
      if(this.reloadT<=0){
        const need=this.magSize-this.mag, take=Math.min(need,this.reserve);
        this.mag+=take; this.reserve-=take; this.reloading=false;
      }
    }
    this.recoil=damp(this.recoil,0,9,dt);
    this.kickZ=damp(this.kickZ,0,11,dt);
    this.kickRot=damp(this.kickRot,0,11,dt);
    this.sway.x=damp(this.sway.x,clamp(-lookDX*0.02,-0.03,0.03),8,dt);
    this.sway.y=damp(this.sway.y,clamp(-lookDY*0.02,-0.03,0.03),8,dt);
    this.bobT+=dt*(sprinting?13:8)*clamp(moveAmt,0,1);
    const bobX=Math.cos(this.bobT)*0.012*clamp(moveAmt,0,1)*(1-this.ads*0.8);
    const bobY=Math.abs(Math.sin(this.bobT))*0.012*clamp(moveAmt,0,1)*(1-this.ads*0.8);

    const p=new V3().lerpVectors(this.basePos,this.adsPos,this.ads);
    p.x+=bobX+this.sway.x; p.y+=bobY+this.sway.y; p.z+=this.kickZ*(1-this.ads*0.4);
    if(this.reloading){ const t=1-Math.abs(this.reloadT/1.9-0.5)*2; p.y-=0.13*t; p.z+=0.05*t; }
    this.model.position.copy(p);
    this.model.rotation.set(-this.kickRot+this.sway.y*1.4,-0.05+(this.ads*-0.02)+this.sway.x*2.2,this.ads*-0.03+this.recoil*0.02);
    if(this.model.userData.dot) this.model.userData.dot.visible=this.ads>0.6;
    this.model.visible=true;
    this.model.getWorldPosition(this.muzzleWorld);
    this.muzzleWorld.z-=0.75;
    this.model.localToWorld(this.muzzleWorld.set(0,0.008,-0.80));
  }
  get reloadProgress(){ return this.reloading?1-this.reloadT/1.9:1; }
}
