import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const GradeShader={
  uniforms:{ tDiffuse:{value:null}, contrast:{value:1.05}, sat:{value:1.12}, lift:{value:0.022}, gain:{value:1.03} },
  vertexShader:`varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader:`
    uniform sampler2D tDiffuse; uniform float contrast; uniform float sat; uniform float lift; uniform float gain;
    varying vec2 vUv;
    void main(){
      vec3 c=texture2D(tDiffuse,vUv).rgb;
      c=(c-0.5)*contrast+0.5;
      float l=dot(c,vec3(0.299,0.587,0.114));
      c=mix(vec3(l),c,sat);
      // cool shadows, warm highlights
      c+=vec3(-0.006,0.0,0.014)*(1.0-l);
      c+=vec3(0.030,0.012,-0.020)*l;
      c=c*lift+c*gain;
      // gentle vignette
      vec2 d=vUv-0.5; float v=1.0-dot(d,d)*0.55; c*=v;
      gl_FragColor=vec4(c,1.0);
    }`
};
import { loadAll, Q, QUALITY } from './assets.js';
import { buildWorld, heightAt } from './world.js';
import { Weapon } from './weapon.js';
import { FX } from './fx.js';
import { EnemyManager } from './enemies.js';
import { Audio } from './audio.js';
import { HUD } from './hud.js';
import { clamp, damp, rand, ar } from './util.js';

const V3=THREE.Vector3;
const $=id=>document.getElementById(id);

const state={
  mode:'loading', // loading|menu|playing|dead
  hp:100, armor:50, kills:0, wave:1, score:0, waveActive:false,
  bot:false, ads:false, firing:false, paused:false
};

let renderer,scene,camera,composer,bloomPass,gradePass,clock;
let world,weapon,fx,enemies,audio,hud;
let assets;
let raycaster=new THREE.Raycaster();
let camYaw=0,camPitch=0;
let moveInput=new THREE.Vector2();
let keys={};
let lastLook=new THREE.Vector2();
let bobT=0, stepT=0;
let fpsAcc=0,fpsFrames=0,fpsTimer=0;

function writePerf(){
  try{
    let d=document.getElementById('perf');
    if(!d){ d=document.createElement('div'); d.id='perf';
      d.style.cssText='position:fixed;left:0;bottom:0;z-index:99999;font:9px monospace;color:#0f0;background:rgba(0,0,0,.75);padding:2px;white-space:pre-wrap;max-width:100%';
      document.body.appendChild(d); }
    const lt=window.__LT||[];
    const longest=lt.length?Math.max.apply(null,lt):0;
    d.textContent='PERF '+JSON.stringify({marks:window.__M,longest:longest,longTasks:lt.length,worst:lt.slice().sort((a,b)=>b-a).slice(0,6)});
  }catch(e){}
}
// on-device diagnostics: readable at phone size, in Arabic, toggled by ?stats=1
// or by tapping the top-right corner three times (a phone has no keyboard)
function statsOverlay(){
  if(document.getElementById('stats')) return;
  const el=document.createElement('div'); el.id='stats';
  el.style.cssText='position:fixed;left:8px;bottom:8px;z-index:99998;font:600 13px/1.55 system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif;color:#eaf4ff;background:rgba(8,12,16,.80);border:1px solid rgba(120,200,255,.35);border-radius:12px;padding:9px 12px;direction:rtl;text-align:right;pointer-events:none;display:none;text-shadow:0 1px 2px #000;min-width:132px';
  document.body.appendChild(el);
  const qName={high:'عالية',mid:'متوسطة',low:'منخفضة'}[window.__quality]||'—';
  const secs=v=>(v==null?'—':(v/1000).toFixed(1)+' ث');
  const paint=()=>{
    const mm={}; (window.__M||[]).forEach(pair=>{ mm[pair[0]]=pair[1]; });   // marks arrive after this overlay is built
    el.textContent=[
      'القائمة: '+secs(mm.menu),
      'أول إطار: '+secs(mm.frame1),
      'السرعة: '+Math.round(window.__fps||0)+' إطار/ث',
      'أوامر الرسم: '+(window.__calls||0),
      'المثلثات: '+((window.__tris||0)>=1000?Math.round((window.__tris||0)/1000)+' ألف':(window.__tris||0)),
      'الصور: '+(window.__texs||0),
      'الجودة: '+qName
    ].join('\n');
  };
  window.__statsEl=el;
  window.__statsPaint=paint;
  window.__statsShow=on=>{ el.style.display=on?'block':'none'; paint(); };
  setInterval(()=>{ if(el.style.display!=='none') paint(); },500);
  let taps=[];
  const hit=e=>{
    const t=(e.touches&&e.touches[0])||e;
    const x=t.clientX, y=t.clientY;
    if(x>innerWidth-80&&y<80){
      taps.push(performance.now()); taps=taps.filter(v=>performance.now()-v<1500);
      if(taps.length>=3){ taps=[]; window.__statsShow(el.style.display==='none'); }
    }
  };
  addEventListener('touchstart',hit,{passive:true});
  addEventListener('pointerdown',hit,{passive:true});
  if(/[?&]stats=1/.test(location.search)) window.__statsShow(true);
}

// ---------------------------------------------------------------- boot
async function boot(){
  const T0=performance.now(); window.__t={};
  window.__mark('boot');
  const qs0=new URLSearchParams(location.search);
  // pick a starting quality: URL wins, then the saved setting, then a device guess.
  // Without this the game ran at 'high' (2048 shadow map + bloom + 4x MSAA + 2x pixel ratio)
  // on a phone, and the first frame alone blocked the main thread for tens of seconds.
  const isMobile=/(android|iphone|ipad|ipod|mobile|opera mini)/i.test(navigator.userAgent)||
    (window.matchMedia&&matchMedia('(pointer:coarse)').matches);
  const savedQ=localStorage.getItem('ww3.quality');
  const startQ=(qs0.get('q')&&QUALITY[qs0.get('q')])?qs0.get('q'):((savedQ&&QUALITY[savedQ])?savedQ:(isMobile?'mid':'high'));
  Object.assign(Q,QUALITY[startQ]);
  if(isMobile){ Q.pixelRatio=Math.min(Q.pixelRatio,1); Q.shadowSize=Math.min(Q.shadowSize,1024); }
  // verification-only: ?sh=1 forces shadows on so a shadowed frame can be captured at low geometry
  if(/[?&]sh=1/.test(location.search)){ Q.shadows=true; Q.shadowSize=1024; }
  window.__quality=startQ; window.__mobile=!!isMobile;
  window.__mark('quality:'+startQ);
  if(qs0.get('frames')) window.__maxFrames=parseInt(qs0.get('frames'));
  if(qs0.get('fx')==='grade'){ Q.bloom=true; window.__gradeOnly=true; }
  if(qs0.get('shot')){ window.__shotAt=parseInt(qs0.get('shot')); window.__wantShot=true; }
  hud=new HUD();
  const canvas=$('gl');
  const wantShot=new URLSearchParams(location.search).has('shot');
  renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance',preserveDrawingBuffer:wantShot});
  window.__r=renderer;
  renderer.info.autoReset=false;   // count every pass in a frame, not just the last one
  renderer.setPixelRatio(Q.pixelRatio);
  renderer.setSize(innerWidth,innerHeight);
  renderer.shadowMap.enabled=Q.shadows;
  renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.32;
  renderer.outputColorSpace=THREE.SRGBColorSpace;

  scene=new THREE.Scene();
  camera=new THREE.PerspectiveCamera(72,innerWidth/innerHeight,0.04,600);
  camera.rotation.order='YXZ';
  scene.add(camera);
  clock=new THREE.Clock();

  assets=await loadAll(p=>{ const f=$('load-fill'); if(f) f.style.width=Math.round(p*100)+'%'; });
  window.__t.assets=Math.round(performance.now()-T0);
  window.__mark('assets');

  // show the menu as soon as the assets are in, and build the world behind it with a real percentage
  const playBtn=$('btn-play');
  try{ hud.show('start'); if(playBtn){ playBtn.disabled=true; playBtn.textContent='تجهيز الميدان ٠٪'; } }catch(e){}
  window.__mark('menu');

  world=await buildWorld(scene,assets,{renderer,onProgress:(p,label)=>{
    const f=$('load-fill'); if(f) f.style.width=Math.round(p*100)+'%';
    if(playBtn) playBtn.textContent='تجهيز الميدان '+Math.round(p*100)+'٪';
    if(label){ const n=$('load-note'); if(n) n.textContent='بنجهّز '+label+'…'; }
  }});
  window.__t.world=Math.round(performance.now()-T0);
  window.__mark('world');
  if(playBtn){ playBtn.disabled=false; playBtn.textContent='ابدأ الحرب'; }
  { const n=$('load-note'); if(n) n.textContent=''; }
  fx=new FX(scene);
  enemies=new EnemyManager(scene,world);
  if(assets.models.soldier) enemies.setModel(assets.models.soldier);
  weapon=new Weapon(camera,assets.tex);
  audio=new Audio();
  // first real gesture anywhere unlocks audio, and returning to the tab re-unlocks it
  const unlockAudio=()=>{ try{ audio.unlock(); }catch(e){} };
  for(const ev of ['pointerdown','touchstart','keydown','click']) window.addEventListener(ev,unlockAudio,{passive:true});
  document.addEventListener('visibilitychange',()=>{ if(!document.hidden) unlockAudio(); });

  // post
  composer=new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene,camera));
  bloomPass=new UnrealBloomPass(new THREE.Vector2(innerWidth,innerHeight),0.42,0.55,0.86);
  bloomPass.enabled=!window.__gradeOnly;
  composer.addPass(bloomPass);
  gradePass=new ShaderPass(GradeShader);
  composer.addPass(gradePass);
  composer.addPass(new OutputPass());

  camera.position.copy(world.playerStart);
  if(new URLSearchParams(location.search).has('debug')){
    const d=document.createElement('div');
    d.style.cssText='position:fixed;left:3px;top:3px;z-index:9999;font:9px monospace;color:#0f0;background:rgba(0,0,0,.65);padding:3px;max-width:62%;white-space:pre-wrap';
    const total=Object.keys(assets.models).length;
    const ok=Object.values(assets.models).filter(Boolean).length;
    let inst=0; world.root.traverse(o=>{ if(o.isInstancedMesh) inst+=o.count; });
    d.textContent='models '+ok+'/'+total+' inst '+inst+' t_assets='+(window.__t.assets||0)+'ms t_world='+(window.__t.world||0)+'ms t_now='+Math.round(performance.now()-T0)+'ms\n'+(window.__errs||[]).slice(0,4).join('\n');
    document.body.appendChild(d);
    window.__dbgEl=d; window.__dbgTxt='models '+ok+'/'+total+' inst '+inst;
  }
  window.__mark('systems');
  bindUI();
  addEventListener('resize',onResize);
  state.mode='menu';
  if(!playBtn) hud.show('start');
  writePerf();
  const qs=new URLSearchParams(location.search);
  if(qs.has('bot')){ state.bot=true; hud.bot(true); }
  if(qs.has('auto')){ setTimeout(()=>startGame(),400); }
  if(qs.has('wpn')){   // isolate the viewmodel against a flat background to check its pose
    try{ world.root.visible=false; scene.fog=null; scene.background=new THREE.Color(0x5a6672);
      document.querySelectorAll('#hud,#start,#loading,#touch').forEach(e=>e.classList.add('hidden')); }catch(e){}
  }
  if(qs.has('demo')){
    setTimeout(()=>{
      startGame(); state.bot=false;
      enemies.clear();
      const p=new V3(camera.position.x-1.5,0,camera.position.z-6);
      p.y=world.heightAt(p.x,p.z);
      const e=enemies.spawn(p,{wave:1});
      if(e){ e.state='idle'; e.speed=0; e.root.rotation.y=Math.PI; }
    },600);
  }
  const best=localStorage.getItem('ww3.best');
  if(best) $('start-best').textContent='أفضل نتيجة: '+ar(best);
  statsOverlay();
  // compile the shader programs through the parallel-compile path where the driver supports it,
  // instead of letting the first draw block the main thread with all of them at once
  try{
    if(renderer.compileAsync){ await Promise.race([renderer.compileAsync(scene,camera), new Promise(r=>setTimeout(r,4000))]); window.__mark('compiled'); }
  }catch(e){ window.__errs.push('compile '+e.message); }
  animate();
}

function onResize(){
  camera.aspect=innerWidth/innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth,innerHeight);
  composer.setSize(innerWidth,innerHeight);
  bloomPass.setSize(innerWidth,innerHeight);
}

// ---------------------------------------------------------------- UI
function bindUI(){
  $('btn-play').onclick=()=>{ startGame(); };
  $('btn-settings').onclick=()=>$('settings').classList.remove('hidden');
  $('btn-howto').onclick=()=>$('howto').classList.remove('hidden');
  $('btn-close-settings').onclick=()=>$('settings').classList.add('hidden');
  $('btn-close-howto').onclick=()=>$('howto').classList.add('hidden');
  $('btn-again').onclick=()=>{ $('result').classList.add('hidden'); startGame(); };
  $('btn-menu').onclick=()=>{ $('result').classList.add('hidden'); state.mode='menu'; hud.show('start'); };
  $('opt-quality').onchange=e=>{ applyQuality(e.target.value); };
  $('opt-sens').oninput=e=>{ settings.sens=parseFloat(e.target.value); };
  $('opt-vol').oninput=e=>{ settings.vol=parseFloat(e.target.value); audio.setVolume(settings.vol); };
  $('bot-btn').onclick=()=>{ state.bot=!state.bot; hud.bot(state.bot); };
  $('btn-pause').onclick=()=>{ state.paused=!state.paused; if(state.paused){ $('settings').classList.remove('hidden'); } };
  $('btn-fire').addEventListener('pointerdown',e=>{ e.preventDefault(); state.firing=true; });
  $('btn-fire').addEventListener('pointerup',e=>{ e.preventDefault(); state.firing=false; });
  $('btn-fire').addEventListener('pointercancel',()=>{ state.firing=false; });
  $('btn-ads').addEventListener('pointerdown',e=>{ e.preventDefault(); state.ads=!state.ads; });
  $('btn-reload').addEventListener('pointerdown',e=>{ e.preventDefault(); doReload(); });
  $('btn-jump').addEventListener('pointerdown',e=>{ e.preventDefault(); jump(); });
  bindControls();
}

const settings={sens:1,vol:0.8};

function applyQuality(q){
  Object.assign(Q,QUALITY[q]);
  // verification-only: ?sh=1 forces shadows on at the chosen geometry budget so a shadowed
  // frame can be captured in a software renderer that cannot finish q=high
  if(/[?&]sh=1/.test(location.search)){ Q.shadows=true; Q.shadowSize=1024; }
  renderer.setPixelRatio(Q.pixelRatio);
  renderer.shadowMap.enabled=Q.shadows;
  scene.traverse(o=>{ if(o.isLight&&o.shadow) o.castShadow=Q.shadows; });
  bloomPass.enabled=Q.bloom;
  localStorage.setItem('ww3.quality',q);
}

function startGame(){
  audio.init(); audio.resume();
  state.mode='playing'; state.hp=100; state.armor=50; state.kills=0; state.wave=1; state.score=0;
  enemies.clear();
  hud.hideScreens(); hud.health(state.hp); hud.armor(state.armor); hud.wave(1); hud.bot(state.bot);
  weapon.mag=30; weapon.reserve=210; weapon.reloading=false;
  camera.position.copy(world.playerStart); camYaw=0; camPitch=0;
  if(isTouch) $('touch').classList.remove('hidden');
  startWave(1);
  try{ if(document.body.requestPointerLock && !isTouch){ const _p=document.body.requestPointerLock(); if(_p&&_p.catch)_p.catch(()=>{}); } }catch(e){}
}

function startWave(n){
  state.wave=n; state.waveActive=true;
  hud.wave(n); audio.wave(); audio.setTension(clamp(n/8,0,1));
  const count=3+n*2;
  const spawns=[...world.spawns].sort(()=>Math.random()-0.5).slice(0,count);
  for(const s of spawns){
    const p=s.clone();
    // keep spawns away from the player
    if(p.distanceTo(camera.position)<32){ p.x*=-1; p.z*=-1; }
    enemies.spawn(p,{wave:n});
  }
  hud.enemies(enemies.aliveCount);
  hud.float('الموجة '+ar(n));
}

// ---------------------------------------------------------------- controls
const isTouch=matchMedia('(pointer: coarse)').matches;
let stick={active:false,id:null,cx:0,cy:0,x:0,y:0};
let lookTouch={id:null,x:0,y:0};

function bindControls(){
  addEventListener('keydown',e=>{ keys[e.code]=true;
    if(e.code==='KeyR') doReload();
    if(e.code==='Space') jump();
    if(e.code==='KeyB'){ state.bot=!state.bot; hud.bot(state.bot); }
    if(e.code==='Escape'){ state.paused=!state.paused; }
  });
  addEventListener('keyup',e=>{ keys[e.code]=false; });

  const canvas=renderer.domElement;
  canvas.addEventListener('mousedown',e=>{
    if(state.mode!=='playing') return;
    if(!document.pointerLockElement && !isTouch){ try{ const _p=document.body.requestPointerLock(); if(_p&&_p.catch)_p.catch(()=>{}); }catch(e){} }
    if(e.button===0) state.firing=true;
    if(e.button===2) state.ads=true;
  });
  addEventListener('mouseup',e=>{ if(e.button===0) state.firing=false; if(e.button===2) state.ads=false; });
  addEventListener('contextmenu',e=>e.preventDefault());
  addEventListener('mousemove',e=>{
    if(state.mode!=='playing'||!document.pointerLockElement) return;
    onLook(e.movementX*0.0022*settings.sens, e.movementY*0.0022*settings.sens);
  });

  // touch look (right half)
  const hudEl=$('hud');
  hudEl.addEventListener('touchstart',e=>{
    for(const t of e.changedTouches){
      if(t.target.closest('#stick-zone,#touch-btns,#bot-btn')) continue;
      if(t.clientX>innerWidth*0.42){ lookTouch.id=t.identifier; lookTouch.x=t.clientX; lookTouch.y=t.clientY; }
    }
  },{passive:true});
  hudEl.addEventListener('touchmove',e=>{
    for(const t of e.changedTouches){
      if(t.identifier===lookTouch.id){
        const dx=(t.clientX-lookTouch.x)/innerWidth, dy=(t.clientY-lookTouch.y)/innerHeight;
        onLook(dx*2.6*settings.sens,dy*2.6*settings.sens);
        lookTouch.x=t.clientX; lookTouch.y=t.clientY;
      }
    }
  },{passive:true});
  hudEl.addEventListener('touchend',e=>{
    for(const t of e.changedTouches){ if(t.identifier===lookTouch.id) lookTouch.id=null; }
  },{passive:true});

  // joystick
  const zone=$('stick-zone'), base=$('stick-base'), knob=$('stick-knob');
  const startStick=(t)=>{
    stick.active=true; stick.id=t.identifier;
    const r=base.getBoundingClientRect();
    stick.cx=r.left+r.width/2; stick.cy=r.top+r.height/2;
    base.classList.add('active');
    moveStick(t);
  };
  const moveStick=(t)=>{
    const dx=t.clientX-stick.cx, dy=t.clientY-stick.cy;
    const max=44; const d=Math.hypot(dx,dy);
    const k=d>max?max/d:1;
    stick.x=dx*k; stick.y=dy*k;
    knob.style.transform=`translate(${stick.x}px,${stick.y}px)`;
    moveInput.set(clamp(stick.x/max,-1,1),clamp(-stick.y/max,-1,1));
  };
  zone.addEventListener('touchstart',e=>{ e.preventDefault(); if(stick.id===null) startStick(e.changedTouches[0]); },{passive:false});
  zone.addEventListener('touchmove',e=>{ e.preventDefault(); for(const t of e.changedTouches) if(t.identifier===stick.id) moveStick(t); },{passive:false});
  const endStick=()=>{ stick.active=false; stick.id=null; moveInput.set(0,0); knob.style.transform='translate(0,0)'; base.classList.remove('active'); };
  zone.addEventListener('touchend',endStick); zone.addEventListener('touchcancel',endStick);
}

function onLook(dx,dy){
  camYaw-=dx; camPitch=clamp(camPitch-dy,-1.3,1.3);
  lastLook.set(dx,dy);
}

let vel=new V3();
function jump(){ if(state.mode!=='playing') return; if(camera.position.y<=heightAt(camera.position.x,camera.position.z)+1.75){ vel.y=4.6; } }
function doReload(){ if(weapon.reload()){ audio.reload(); } }

// ---------------------------------------------------------------- shooting
const shootDir=new V3();
function tryShoot(){
  if(!weapon.fire()) return;
  audio.shot('rifle');
  weapon.getWorldPosition; // no-op
  const origin=new V3(); camera.getWorldPosition(origin);
  const dir=new V3(0,0,-1).applyQuaternion(camera.quaternion);
  const spread=weapon.ads>0.5?0.002:0.011;
  dir.x+=rand(-spread,spread); dir.y+=rand(-spread,spread); dir.normalize();
  raycaster.set(origin,dir); raycaster.far=220;
  const targets=[world.ground,...enemies.raycastTargets];
  const hits=raycaster.intersectObjects(targets,true);
  const muzzle=new V3(); weapon.model.localToWorld(muzzle.set(0,0.02,-0.8));
  fx.flashAt(muzzle,1);
  fx.casing(muzzle.clone().add(new V3(0.05,0,0.1)),dir);
  if(hits.length){
    const h=hits[0];
    const end=h.point.clone();
    fx.tracer(muzzle,end);
    let enemyHit=null;
    for(const e of enemies.list){ if(e.dead) continue; let found=false; e.root.traverse(o=>{ if(o===h.object) found=true; }); if(found){ enemyHit=e; break; } }
    if(enemyHit){
      const localY=h.point.y-enemyHit.root.position.y;
      const head=localY>1.35;
      fx.impact(h.point,h.face?h.face.normal.clone().transformDirection(h.object.matrixWorld):dir.clone().negate(),{blood:true});
      const killed=enemies.damage(enemyHit,head?120:34,head);
      hud.hit(killed); audio.hit();
      if(killed){ state.kills++; audio.kill(); hud.kill('انت ✕ عدو'); hud.float(head?'هيدشوت!':'قتل'); }
    }else{
      fx.impact(h.point,h.face?h.face.normal.clone().transformDirection(h.object.matrixWorld):dir.clone().negate(),{});
    }
  }else{
    fx.tracer(muzzle,origin.clone().addScaledVector(dir,120));
  }
  // recoil on view
  camPitch=clamp(camPitch+0.012+rand(0,0.006),-1.3,1.3);
  camYaw+=rand(-0.006,0.006);
  if(settings.shake) addShake(0.06);
}

let shake=0;
function addShake(v){ shake=Math.min(0.4,shake+v); }

// ---------------------------------------------------------------- player
function updatePlayer(dt){
  const speed=keys['ShiftLeft']?6.4:4.3;
  let mx=moveInput.x, mz=moveInput.y;
  if(keys['KeyW']) mz-=1; if(keys['KeyS']) mz+=1;
  if(keys['KeyA']) mx-=1; if(keys['KeyD']) mx+=1;
  const len=Math.hypot(mx,mz);
  if(len>1){ mx/=len; mz/=len; }
  const moving=len>0.05;

  const forward=new V3(-Math.sin(camYaw),0,-Math.cos(camYaw));
  const right=new V3(Math.cos(camYaw),0,-Math.sin(camYaw));
  const wish=new V3().addScaledVector(forward,-mz).addScaledVector(right,mx);
  if(wish.lengthSq()>0) wish.normalize().multiplyScalar(speed);

  vel.x=damp(vel.x,wish.x,12,dt);
  vel.z=damp(vel.z,wish.z,12,dt);
  vel.y-=18*dt;

  camera.position.x+=vel.x*dt;
  camera.position.z+=vel.z*dt;
  camera.position.y+=vel.y*dt;

  const gy=world.resolve(camera.position,0.36,1.7);
  const eye=gy+1.72;
  if(camera.position.y<eye){ camera.position.y=eye; vel.y=0; }

  // head bob + footsteps
  if(moving){
    bobT+=dt*(speed>5?11:8);
    stepT-=dt*(speed>5?1.5:1);
    if(stepT<=0){ stepT=0.42; audio.step(); }
  }
  const bob=Math.sin(bobT)*0.018*(moving?1:0)*(1-weapon.ads*0.7);
  const swayRoll=Math.cos(bobT*0.5)*0.004*(moving?1:0);

  camera.rotation.set(camPitch+shake*rand(-1,1),camYaw+shake*rand(-1,1),swayRoll+shake*rand(-1,1));
  shake=Math.max(0,shake-dt*1.6);
  camera.position.y+=bob;

  weapon.adsTarget=state.ads?1:0;
  weapon.update(dt,moving?1:0,speed>5,lastLook.x*60,lastLook.y*60);
  lastLook.set(0,0);
  if(state.ads) hud.crosshair(true); else hud.crosshair(false);

  if(state.firing) tryShoot();
  hud.ammo(weapon.mag,weapon.reserve,weapon.reloading);
  hud.compass(((-camYaw*180/Math.PI)%360+360)%360);
}

// ---------------------------------------------------------------- bot
let botTarget=null;
function updateBot(dt){
  if(!state.bot||state.mode!=='playing') return;
  let best=null,bd=1e9;
  for(const e of enemies.list){ if(e.dead) continue;
    const d=e.root.position.distanceTo(camera.position); if(d<bd){ bd=d; best=e; } }
  botTarget=best;
  if(!best) return;
  const target=new V3(best.root.position.x,best.root.position.y+1.3,best.root.position.z);
  const dir=target.clone().sub(camera.position).normalize();
  const wantYaw=Math.atan2(-dir.x,-dir.z);
  const wantPitch=Math.asin(clamp(dir.y,-1,1));
  camYaw=damp(camYaw,wantYaw,6,dt);
  camPitch=damp(camPitch,wantPitch,6,dt);
  if(bd<60){ state.firing=true; if(weapon.mag<=0) doReload(); } else state.firing=false;
}

// ---------------------------------------------------------------- enemy hooks
function onEnemyShoot(e,dist){
  const muzzle=new V3(e.root.position.x,e.root.position.y+1.4,e.root.position.z);
  const target=camera.position.clone();
  fx.tracer(muzzle,target);
  fx.flashAt(muzzle,0.5);
  audio.shot('enemy');
}
function onHitPlayer(dmg){
  if(state.armor>0){ const a=Math.min(state.armor,dmg*0.6); state.armor-=a; dmg-=a; }
  state.hp-=dmg;
  hud.flashDamage(0.7); audio.hurt(); addShake(0.12);
  hud.health(state.hp); hud.armor(state.armor);
  if(state.hp<=0) die();
}
function die(){
  state.mode='dead';
  audio.explosion(0);
  state.score=state.kills*100+state.wave*50;
  const best=parseInt(localStorage.getItem('ww3.best')||'0');
  if(state.score>best) localStorage.setItem('ww3.best',String(state.score));
  $('res-kills').textContent=ar(state.kills);
  $('res-wave').textContent=ar(state.wave);
  $('res-score').textContent=ar(state.score);
  $('result').classList.remove('hidden'); $('hud').classList.add('hidden');
  document.exitPointerLock && document.exitPointerLock();
}

// ---------------------------------------------------------------- loop
let frameCount=0;
function animate(){
  try{ renderer.info.reset(); }catch(e){}
  if(!window.__stopFrames){
    if(!window.__firstFrame){ window.__firstFrame=1; window.__mark('frame1'); writePerf(); if(window.__statsPaint) window.__statsPaint(); }
    requestAnimationFrame(animate);
  }
  frameCount++; if(window.__maxFrames&&frameCount>=window.__maxFrames) window.__stopFrames=true;
  const dt=Math.min(0.05,clock.getDelta());
  if(state.mode==='playing'&&!state.paused){
    updateBot(dt);
    updatePlayer(dt);
    enemies.update(dt,camera.position,onEnemyShoot,onHitPlayer);
    fx.update(dt);
    world.update(dt,camera.position);
    if(enemies.aliveCount===0&&state.waveActive&&enemies.list.length===0){
      state.waveActive=false;
      setTimeout(()=>{ if(state.mode==='playing') startWave(state.wave+1); },2200);
    }
    hud.enemies(enemies.aliveCount);
  }else if(state.mode==='menu'){
    camYaw+=dt*0.035;
    const r=38;
    camera.position.set(Math.sin(camYaw)*r,heightAt(Math.sin(camYaw)*r,Math.cos(camYaw)*r)+11,Math.cos(camYaw)*r);
    camera.lookAt(0,3,0);
    weapon.model.visible=false;
    fx.update(dt);
  }
  // fps
  fpsTimer+=dt; fpsFrames++;
  if(fpsTimer>0.5){ hud.fps(Math.round(fpsFrames/fpsTimer)); fpsTimer=0; fpsFrames=0; }

  if(Q.bloom) composer.render(); else renderer.render(scene,camera);
  try{
    const inf=renderer.info;
    window.__calls=inf.render.calls; window.__tris=inf.render.triangles; window.__texs=inf.memory.textures;
    window.__fps=fpsTimer>0?fpsFrames/fpsTimer:(window.__fps||0);
    // repaint the overlay from inside the frame loop: setInterval starves while the main thread is blocked
    if((frameCount%30)===0&&window.__statsEl&&window.__statsEl.style.display!=='none'&&window.__statsPaint) window.__statsPaint();
  }catch(e){}
  if(window.__dbgEl){ window.__dbgEl.textContent='f'+frameCount+' models '+(window.__dbgTxt||''); }
  if(window.__wantShot&&frameCount>=window.__shotAt&&(frameCount%2===0)){
    try{
      const url=renderer.domElement.toDataURL('image/jpeg',0.72);
      let d=document.getElementById('shotdata');
      if(!d){ d=document.createElement('div'); d.id='shotdata'; d.style.display='none'; document.body.appendChild(d); }
      d.textContent=url;
    }catch(e){ window.__errs.push('shot fail '+e.message); }
  }
}

boot().catch(e=>{ console.error(e); const n=$('load-note'); if(n) n.textContent='حصل خطأ في التحميل: '+e.message; });
