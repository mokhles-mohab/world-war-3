import * as THREE from 'three';
import { clone as skeletonClone } from 'three/addons/utils/SkeletonUtils.js';
import { rand, clamp, damp, pick } from './util.js';

const V3=THREE.Vector3;

const UNIFORM_TINTS=[0x6b7a55,0x55606b,0x6d6350,0x4d5a4a];

export class EnemyManager{
  constructor(scene,world,opts={}){
    this.scene=scene; this.world=world;
    this.list=[]; this.raycastTargets=[];
    this.baseModel=null; this.anims=[];
  }
  setModel(gltf){
    this.baseModel=gltf.scene;
    this.anims=gltf.animations||[];
  }
  spawn(pos,{wave=1}={}){
    if(!this.baseModel) return null;
    const root=skeletonClone(this.baseModel);
    const tint=UNIFORM_TINTS[Math.floor(Math.random()*UNIFORM_TINTS.length)];
    root.traverse(o=>{
      if(o.isMesh){
        o.castShadow=true; o.receiveShadow=true;
        o.material=o.material.clone();
        if(o.material.color) o.material.color.multiply(new THREE.Color(tint).lerp(new THREE.Color(0xffffff),0.55));
        o.material.roughness=0.85; o.material.metalness=0.05;
        o.frustumCulled=false;
      }
    });
    root.position.copy(pos);
    root.rotation.y=rand(0,6.28);
    this.scene.add(root);

    const mixer=new THREE.AnimationMixer(root);
    const actions={};
    for(const clip of this.anims){
      const a=mixer.clipAction(clip);
      actions[clip.name.toLowerCase()]=a;
    }
    const idle=actions['idle'], walk=actions['walk'], run=actions['run'];
    if(idle) idle.play();
    if(walk) walk.play();
    if(run) run.play();
    for(const k of ['walk','run']){ if(actions[k]) actions[k].setEffectiveWeight(0); }

    const hp=100+ (wave-1)*8;
    const e={root,mixer,actions,idle,walk,run,hp,maxHp:hp,state:'idle',dead:false,
      vel:new V3(), target:null, fireT:rand(0.6,1.8), speed:rand(2.0,2.7), deathT:0,
      strafe:rand(-1,1), aliveT:0, hitFlash:0};
    this.list.push(e);
    this.raycastTargets.push(root);
    return e;
  }
  remove(e){
    this.scene.remove(e.root);
    this.raycastTargets=this.raycastTargets.filter(r=>r!==e.root);
    this.list=this.list.filter(x=>x!==e);
  }
  damage(e,amount,isHead){
    if(e.dead) return false;
    e.hp-=amount;
    e.hitFlash=1;
    if(e.hp<=0){ this.kill(e,isHead); return true; }
    return false;
  }
  kill(e,isHead){
    e.dead=true; e.state='dead'; e.deathT=0; e.fallDir=rand(-1,1)>0?1:-1;
    if(e.mixer) e.mixer.stopAllAction();
    e.root.traverse(o=>{ if(o.isMesh&&o.material){ o.material=o.material.clone(); o.material.transparent=false; } });
  }
  update(dt,playerPos,onShoot,onHitPlayer){
    for(const e of this.list){
      if(e.dead){
        e.deathT+=dt;
        const t=clamp(e.deathT/0.85,0,1);
        const ease=1-Math.pow(1-t,3);
        e.root.rotation.x=e.fallDir*ease*Math.PI*0.47;
        e.root.position.y=e.root.userData.groundY!==undefined?e.root.userData.groundY-ease*0.15:e.root.position.y;
        if(e.deathT>6){ this.remove(e); }
        continue;
      }
      e.aliveT+=dt;
      const dx=playerPos.x-e.root.position.x, dz=playerPos.z-e.root.position.z;
      const dist=Math.hypot(dx,dz);
      const toP=Math.atan2(dx,dz);
      // face player when close
      if(dist<40){
        let d=toP-e.root.rotation.y;
        while(d>Math.PI)d-=Math.PI*2; while(d<-Math.PI)d+=Math.PI*2;
        e.root.rotation.y+=d*Math.min(1,dt*4.5);
      }
      let move=0;
      if(dist>11&&dist<70){
        e.state='chase';
        const sp=e.speed;
        const nx=e.root.position.x+Math.sin(toP)*sp*dt;
        const nz=e.root.position.z+Math.cos(toP)*sp*dt;
        const p=new V3(nx,e.root.position.y,nz);
        this.world.resolve(p,0.38,1.7);
        e.root.position.x=p.x; e.root.position.z=p.z;
        move=1;
      }else if(dist<=11){
        e.state='attack';
        // strafe
        e.strafe+=rand(-1,1)*dt*2;
        const sx=e.root.position.x+Math.cos(toP)*e.strafe*1.6*dt;
        const sz=e.root.position.z-Math.sin(toP)*e.strafe*1.6*dt;
        const p=new V3(sx,e.root.position.y,sz);
        this.world.resolve(p,0.38,1.7);
        e.root.position.x=p.x; e.root.position.z=p.z;
        move=0.35;
      }
      const gy=this.world.heightAt(e.root.position.x,e.root.position.z);
      e.root.userData.groundY=gy;
      e.root.position.y=damp(e.root.position.y,gy,12,dt);

      // animation weights
      if(e.walk&&e.run&&e.idle){
        const runW=move>0.8?1:0;
        const walkW=move>0&&move<=0.8?1:0;
        e.run.setEffectiveWeight(damp(e.run.getEffectiveWeight(),runW,8,dt));
        e.walk.setEffectiveWeight(damp(e.walk.getEffectiveWeight(),walkW,8,dt));
        e.idle.setEffectiveWeight(damp(e.idle.getEffectiveWeight(),move===0?1:0,8,dt));
        e.mixer.update(dt);
      }
      // shooting
      if(e.state==='attack'){
        e.fireT-=dt;
        if(e.fireT<=0){
          e.fireT=rand(1.1,2.0);
          if(onShoot) onShoot(e,dist);
          const hitChance=clamp(0.55-dist*0.02,0.12,0.5);
          if(Math.random()<hitChance && onHitPlayer) onHitPlayer(rand(5,11));
        }
      }
      if(e.hitFlash>0) e.hitFlash=Math.max(0,e.hitFlash-dt*4);
    }
  }
  get aliveCount(){ return this.list.filter(e=>!e.dead).length; }
  clear(){ for(const e of [...this.list]) this.remove(e); }
}
