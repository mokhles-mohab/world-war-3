import { rand, clamp } from './util.js';

export class Audio{
  constructor(){ this.ctx=null; this.master=null; this.vol=0.8; this.muted=false; this.started=false; }
  init(){
    if(this.started) return;
    const AC=window.AudioContext||window.webkitAudioContext; if(!AC) return;
    this.ctx=new AC();
    this.master=this.ctx.createGain(); this.master.gain.value=this.vol;
    const comp=this.ctx.createDynamicsCompressor();
    comp.threshold.value=-16; comp.knee.value=18; comp.ratio.value=5; comp.attack.value=0.003; comp.release.value=0.25;
    this.master.connect(comp); comp.connect(this.ctx.destination);
    // noise buffer
    const len=this.ctx.sampleRate*2;
    this.noise=this.ctx.createBuffer(1,len,this.ctx.sampleRate);
    const d=this.noise.getChannelData(0);
    for(let i=0;i<len;i++) d[i]=Math.random()*2-1;
    this.started=true;
    this.startAmbient();
  }
  resume(){ if(this.ctx&&this.ctx.state==='suspended') this.ctx.resume(); }
  // phones only start audio inside a real gesture, and re-suspend when the tab is backgrounded
  unlock(){
    if(!this.started) this.init();
    if(!this.ctx) return;
    if(this.ctx.state!=='running' && this.ctx.resume) this.ctx.resume();
    if(!this.unlocked){ this.unlocked=true; try{ const b=this.ctx.createBuffer(1,1,22050); const s=this.ctx.createBufferSource(); s.buffer=b; s.connect(this.ctx.destination); s.start(0); }catch(e){} }
  }
  setVolume(v){ this.vol=v; if(this.master) this.master.gain.value=this.muted?0:v; }
  setMuted(m){ this.muted=m; if(this.master) this.master.gain.value=m?0:this.vol; }
  now(){ return this.ctx.currentTime; }
  noiseSrc(){ const s=this.ctx.createBufferSource(); s.buffer=this.noise; s.loop=true; s.playbackRate.value=rand(.9,1.1); return s; }

  shot(kind='rifle'){
    if(!this.started) return;
    const t=this.now(), g=this.ctx.createGain();
    g.connect(this.master);
    const n=this.noiseSrc();
    const bp=this.ctx.createBiquadFilter(); bp.type='bandpass'; bp.frequency.value=kind==='rifle'?1500:900; bp.Q.value=0.8;
    const lp=this.ctx.createBiquadFilter(); lp.type='lowpass'; lp.frequency.value=4200;
    n.connect(bp); bp.connect(lp); lp.connect(g);
    const dur=kind==='rifle'?0.16:0.24;
    g.gain.setValueAtTime(0.0001,t);
    g.gain.exponentialRampToValueAtTime(0.9,t+0.004);
    g.gain.exponentialRampToValueAtTime(0.0008,t+dur);
    n.start(t); n.stop(t+dur+0.02);
    // body thump
    const o=this.ctx.createOscillator(), og=this.ctx.createGain();
    o.type='sine'; o.frequency.setValueAtTime(160,t); o.frequency.exponentialRampToValueAtTime(48,t+0.09);
    og.gain.setValueAtTime(0.55,t); og.gain.exponentialRampToValueAtTime(0.001,t+0.12);
    o.connect(og); og.connect(this.master); o.start(t); o.stop(t+0.14);
  }
  click(freq=1800,dur=0.04,vol=0.25){
    if(!this.started) return;
    const t=this.now(), g=this.ctx.createGain(), o=this.ctx.createOscillator();
    o.type='square'; o.frequency.value=freq;
    g.gain.setValueAtTime(vol,t); g.gain.exponentialRampToValueAtTime(0.001,t+dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t+dur+0.01);
  }
  reload(){
    if(!this.started) return;
    this.click(1200,0.05,0.3);
    setTimeout(()=>this.click(800,0.06,0.28),180);
    setTimeout(()=>this.click(1500,0.05,0.3),620);
    setTimeout(()=>this.click(950,0.05,0.26),1150);
  }
  hit(){
    if(!this.started) return;
    const t=this.now(), o=this.ctx.createOscillator(), g=this.ctx.createGain();
    o.type='triangle'; o.frequency.setValueAtTime(2200,t); o.frequency.exponentialRampToValueAtTime(1200,t+0.06);
    g.gain.setValueAtTime(0.25,t); g.gain.exponentialRampToValueAtTime(0.001,t+0.08);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t+0.1);
  }
  kill(){
    if(!this.started) return;
    const t=this.now();
    [660,880,1320].forEach((f,i)=>{
      const o=this.ctx.createOscillator(), g=this.ctx.createGain();
      o.type='sine'; o.frequency.value=f;
      g.gain.setValueAtTime(0.0001,t+i*0.05); g.gain.exponentialRampToValueAtTime(0.22,t+i*0.05+0.01);
      g.gain.exponentialRampToValueAtTime(0.001,t+i*0.05+0.18);
      o.connect(g); g.connect(this.master); o.start(t+i*0.05); o.stop(t+i*0.05+0.2);
    });
  }
  hurt(){
    if(!this.started) return;
    const t=this.now(), n=this.noiseSrc(), g=this.ctx.createGain(), lp=this.ctx.createBiquadFilter();
    lp.type='lowpass'; lp.frequency.value=600;
    n.connect(lp); lp.connect(g); g.connect(this.master);
    g.gain.setValueAtTime(0.5,t); g.gain.exponentialRampToValueAtTime(0.001,t+0.22);
    n.start(t); n.stop(t+0.24);
  }
  step(){
    if(!this.started) return;
    const t=this.now(), n=this.noiseSrc(), g=this.ctx.createGain(), bp=this.ctx.createBiquadFilter();
    bp.type='bandpass'; bp.frequency.value=rand(300,600); bp.Q.value=1.2;
    n.connect(bp); bp.connect(g); g.connect(this.master);
    g.gain.setValueAtTime(0.14,t); g.gain.exponentialRampToValueAtTime(0.001,t+0.09);
    n.start(t); n.stop(t+0.1);
  }
  explosion(dist=0){
    if(!this.started) return;
    const t=this.now(), n=this.noiseSrc(), g=this.ctx.createGain(), lp=this.ctx.createBiquadFilter();
    lp.type='lowpass'; lp.frequency.setValueAtTime(1200,t); lp.frequency.exponentialRampToValueAtTime(120,t+0.6);
    n.connect(lp); lp.connect(g); g.connect(this.master);
    const v=clamp(1-dist/60,0.05,1);
    g.gain.setValueAtTime(0.8*v,t); g.gain.exponentialRampToValueAtTime(0.001,t+0.8);
    n.start(t); n.stop(t+0.85);
    const o=this.ctx.createOscillator(), og=this.ctx.createGain();
    o.type='sine'; o.frequency.setValueAtTime(90,t); o.frequency.exponentialRampToValueAtTime(28,t+0.5);
    og.gain.setValueAtTime(0.7*v,t); og.gain.exponentialRampToValueAtTime(0.001,t+0.6);
    o.connect(og); og.connect(this.master); o.start(t); o.stop(t+0.62);
  }
  wave(){
    if(!this.started) return;
    const t=this.now();
    [392,523,659].forEach((f,i)=>{
      const o=this.ctx.createOscillator(), g=this.ctx.createGain();
      o.type='sawtooth'; o.frequency.value=f;
      g.gain.setValueAtTime(0.0001,t+i*0.12); g.gain.linearRampToValueAtTime(0.12,t+i*0.12+0.04);
      g.gain.exponentialRampToValueAtTime(0.001,t+i*0.12+0.5);
      o.connect(g); g.connect(this.master); o.start(t+i*0.12); o.stop(t+i*0.12+0.55);
    });
  }
  startAmbient(){
    // wind bed
    const n=this.noiseSrc(), lp=this.ctx.createBiquadFilter(), g=this.ctx.createGain();
    lp.type='lowpass'; lp.frequency.value=420;
    g.gain.value=0.05;
    n.connect(lp); lp.connect(g); g.connect(this.master); n.start();
    this.windGain=g; this.windFilter=lp;
    // distant battle: scheduled random booms
    const tick=()=>{
      if(!this.started) return;
      if(Math.random()<0.55){
        const t=this.now(), n2=this.noiseSrc(), g2=this.ctx.createGain(), lp2=this.ctx.createBiquadFilter();
        lp2.type='lowpass'; lp2.frequency.value=rand(180,420);
        n2.connect(lp2); lp2.connect(g2); g2.connect(this.master);
        const v=rand(0.03,0.12);
        g2.gain.setValueAtTime(v,t); g2.gain.exponentialRampToValueAtTime(0.001,t+rand(0.3,0.7));
        n2.start(t); n2.stop(t+0.8);
      }
      setTimeout(tick,rand(2600,7000));
    };
    setTimeout(tick,3000);
  }
  setTension(v){
    if(!this.started||!this.windGain) return;
    this.windGain.gain.value=0.04+v*0.05;
    this.windFilter.frequency.value=380+v*400;
  }
}
